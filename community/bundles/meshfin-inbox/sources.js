/** Inbound policy. Only operator configuration can associate a platform identity with a project. */
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { key } from './core/ids.js'

const identifier = value => typeof value === 'string' && value.trim() === value && value.length > 0 &&
  value.length <= 256 && !/[\u0000-\u001f|*]/u.test(value)
const githubId = value => Number.isSafeInteger(value) && value > 0
const allowedBody = text => typeof text === 'string' && text.trim().length > 0 && text.length <= 16000 && !text.includes('\0')

/** No file means no listeners, hooks or secrets. Fail at load for overlapping scopes. */
export function readSources(directory) {
  let raw
  try { raw = readFileSync(join(directory, 'sources.json'), 'utf8') }
  catch (error) { if (error.code === 'ENOENT') return { im: [], github: [] }; throw error }
  const config = JSON.parse(raw)
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
    Object.keys(config).some(name => !['im', 'github'].includes(name))) throw new Error('Invalid sources.json')
  const { im = [], github = [] } = config
  if (!Array.isArray(im) || !Array.isArray(github)) throw new Error('Expected arrays in sources.json')
  const seen = new Set()
  function validate(rule, fields, scope) {
    if (!rule || typeof rule !== 'object' || Object.keys(rule).some(k => !fields.includes(k)) ||
      !identifier(rule.project) || rule.project.length > 120 || !Array.isArray(rule.users) ||
      !rule.users.length || !rule.users.every(identifier) || seen.has(scope)) throw new Error('Invalid or duplicate inbox source')
    seen.add(scope)
  }
  for (const rule of im) {
    validate(rule, ['bot', 'chat', 'project', 'users'], JSON.stringify([rule?.bot, rule?.chat]))
    if (!identifier(rule.bot) || !/^(lark|qq):.+$/.test(rule.bot) || !identifier(rule.chat)) throw new Error('Invalid IM identity')
  }
  for (const rule of github) {
    validate(rule, ['repositoryId', 'repository', 'project', 'users'], rule?.repositoryId)
    if (!githubId(rule.repositoryId) || !identifier(rule.repository) ||
      !/^[\w.-]+\/[\w.-]+$/.test(rule.repository) || !rule.users.every(user => /^[1-9]\d*$/.test(user))) {
      throw new Error('Invalid GitHub repository or actor')
    }
    const file = join(directory, 'github-' + rule.repositoryId + '.secret')
    const info = statSync(file)
    if (!info.isFile() || (info.mode & 0o077)) throw new Error('GitHub secret must be owner-only')
    const secret = readFileSync(file, 'utf8').trim()
    if (Buffer.byteLength(secret) < 32) throw new Error('GitHub secret must contain at least 32 bytes')
    Object.defineProperty(rule, 'secret', { value: secret })
  }
  return { im, github }
}

const messageKey = (scope, id) => key('meshfin-intake', scope, id)

/** Consume only addressed /ticket messages. Unrelated IM traffic follows the normal waterfall. */
export function imListener(rules, inbox) {
  return async ({ message: m }, next) => {
    if (!m.addressed || m.command?.name !== 'ticket') return next()
    const bot = m.chat.bot
    const scope = m.chat.parent ?? m.chat.key
    const rule = rules.find(item => item.bot === bot && bot + '|' + item.chat === scope)
    const ignored = { kind: 'ignored', reason: 'meshfin-inbox' }
    if (!rule || m.via !== 'platform' || m.sender.self || m.sender.isBot || !rule.users.includes(m.sender.id)
      || !m.key.startsWith(bot + '|') || !allowedBody(m.command.rawInput)) return ignored
    const ref = m.chat.rootMessage ?? m.quote?.key
    if (m.chat.parent && !ref) return ignored
    const body = m.command.rawInput.trim()
    const outcome = inbox.ingest({
      project: rule.project, title: body.split('\n')[0].slice(0, 200), text: body,
      source: bot.split(':')[0], sender: m.sender.id, location: scope, nativeId: m.key,
      message: messageKey(scope, m.key),
      aliases: (m.aliases ?? []).map(alias => messageKey(scope, alias)),
      parent: ref ? messageKey(scope, ref) : undefined,
    })
    return outcome === 'ignored' ? ignored : { kind: 'handled', by: 'meshfin-inbox' }
  }
}

/** A GitHub object ID survives retries even if delivery headers are replaced. */
export function githubEvent(rule, event, payload, inbox) {
  const { repository, sender, issue, action, comment } = payload ?? {}
  if (repository?.id !== rule.repositoryId || repository.full_name !== rule.repository) return 'ignored'
  if (event === 'ping') return 'ping'
  const opened = event === 'issues' && action === 'opened'
  const commented = event === 'issue_comment' && action === 'created'
  if ((!opened && !commented) || !githubId(issue?.id) || !githubId(issue.number) || issue.pull_request ||
    !githubId(sender?.id) || sender.type !== 'User' || !rule.users.includes(String(sender.id))) return 'ignored'
  const object = opened ? issue : comment
  if (!githubId(object?.id) || object.user?.id !== sender.id) return 'ignored'
  const command = opened ? issue.title : comment.body
  if (typeof command !== 'string' || !/^\/ticket\s+\S/u.test(command)) return 'ignored'
  const request = command.slice(7).trim()
  const body = opened && issue.body ? request + '\n\n' + issue.body : request
  if (!allowedBody(body) || (opened && issue.body != null && typeof issue.body !== 'string')) return 'ignored'
  const scope = 'github:' + rule.repositoryId
  return inbox.ingest({
    project: rule.project, title: request.split('\n')[0].slice(0, 200), text: body,
    source: 'github', sender: String(sender.id), location: repository.full_name + '#' + issue.number,
    nativeId: String(object.id), message: messageKey(scope, event + ':' + object.id), aliases: [],
    thread: messageKey(scope, 'issue:' + issue.id),
  })
}

/** GitHub cannot use a browser cookie. Authenticate the exact bytes before parsing the payload. */
export function githubRoute(rule, inbox) {
  return {
    kind: 'exact', auth: 'anonymous', path: '/meshfin/hooks/github/' + rule.repositoryId,
    async handler(req, res) {
      const end = status => { res.writeHead(status, { 'cache-control': 'no-store' }); res.end() }
      if (req.method !== 'POST') return end(405)
      const signature = req.headers['x-hub-signature-256']
      if (typeof signature !== 'string' || !/^sha256=[0-9a-f]{64}$/.test(signature)) return end(401)
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 1024 * 1024) return end(413)
        chunks.push(chunk)
      }
      const bytes = Buffer.concat(chunks)
      const mac = createHmac('sha256', rule.secret).update(bytes).digest()
      if (!timingSafeEqual(mac, Buffer.from(signature.slice(7), 'hex'))) return end(401)
      let payload
      try { payload = JSON.parse(bytes.toString('utf8')) }
      catch { return end(400) }
      try {
        const result = githubEvent(rule, req.headers['x-github-event'], payload, inbox)
        end(result === 'ignored' ? 204 : 200)
      } catch { end(503) }
    },
  }
}
