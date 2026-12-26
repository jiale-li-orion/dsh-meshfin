/** Dispatch only to operator-configured routes. Worktree and model settings never come from the browser. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { DatabaseSync } from 'node:sqlite'
import { taskRequirements, workerPrompt } from './memory.js'
import { InboxError } from './inbox.js'

const entry = fileURLToPath(new URL('worker-entry.mjs', import.meta.url))
const cli = fileURLToPath(new URL('../../../apps/cli/lib/bin.js', import.meta.url))
const fields = new Set(['id','project','repository','workRoot','provider','model','cli','node','ssh','sshConfig','timeoutMs','patch','reviewer'])

function validText(value) {
  return typeof value === 'string' && value.trim() && value.length <= 16000 && !value.includes('\0')
}

function validSetting(value) {
  return typeof value === 'string' && value.trim() === value && value && !value.includes('\0')
}

/** The config is a trusted launch policy. A missing file keeps manual mode. */
export function readRoutes(directory) {
  let source
  try { source = readFileSync(join(directory, 'workers.json'), 'utf8') }
  catch (error) { if (error.code === 'ENOENT') return []; throw error }
  const routes = JSON.parse(source)
  if (!Array.isArray(routes)) throw new Error('workers.json must be an array')
  const ids = new Set()
  return routes.map(item => {
    const { id, project, repository, workRoot, provider, model, ssh, sshConfig, patch, timeoutMs = 900000 } = item
    const node = item.node ?? (ssh ? 'node' : process.execPath)
    const binary = item.cli ?? (ssh ? undefined : cli)
    if (Object.keys(item).some(key => !fields.has(key)) || ids.has(id)
      || ![id, project, provider, model, repository, workRoot, binary, node].every(validSetting)
      || id.length > 128 || ![repository, workRoot, binary].every(isAbsolute)
      || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147400000
      || (ssh !== undefined && (typeof ssh !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(ssh)))
      || (sshConfig !== undefined && (!ssh || !isAbsolute(sshConfig)))
      || (patch !== undefined && !isAbsolute(patch))
      || (ssh && !/^(?:node|\/[a-zA-Z0-9_./-]+)$/.test(node))) throw new Error('Invalid or duplicate worker route: ' + id)
    if (item.reviewer !== undefined) {
      const r = item.reviewer
      if (!r || typeof r !== 'object' || Object.keys(r).some(k => !['model', 'provider', 'patch'].includes(k))
        || ![r.model, r.provider].every(validSetting)
        || (r.patch !== undefined && (!validSetting(r.patch) || !isAbsolute(r.patch)))) throw new Error('Invalid reviewer: ' + id)
    }
    ids.add(id)
    return { id, project, reviewer: item.reviewer, repository, workRoot, provider, model, ssh, sshConfig, patch, node, cli: binary, timeoutMs,
      binding: JSON.stringify([ssh ?? null, sshConfig, repository, workRoot]) }
  })
}

async function run(job, signal, update) {
  const { route, task, previous, seq } = job
  const { ssh, sshConfig, node } = route
  const args = ssh ? ['-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=15',
    ...(sshConfig ? ['-F', sshConfig] : []), ssh,
    `exec ${node} --input-type=module -e 'import "data:text/javascript;base64,${readFileSync(entry).toString('base64')}"'`] : [entry]
  const child = spawn(ssh ? 'ssh' : node, args, { stdio: ['pipe','pipe','ignore'] })
  const closed = once(child, 'close')
  let done, rejected, force, session
  const shutdown = reason => {
    if (force) return
    rejected = reason
    child.stdin.end()
    force = setTimeout(() => child.kill('SIGKILL'), 8000)
  }
  const abort = () => shutdown('interrupted')
  const timer = setTimeout(() => shutdown('timeout'), route.timeoutMs + 40000)
  signal.addEventListener('abort', abort, { once: true })
  const lines = createInterface({ input: child.stdout })
  lines.on('line', line => {
    if (rejected) return
    try {
      const event = JSON.parse(line)
      if (done) throw new Error('duplicate worker response')
      if (event.type === 'prepared') update({ worktree: event.worktree, base: event.base })
      else if (event.type === 'session') {
        if (session || typeof event.session !== 'string' || !/^session-[\w-]+$/.test(event.session)) throw new Error('Invalid session')
        session = event.session
        update({ session })
      }
      else if (event.type === 'done') done = event
      else throw new Error('unknown worker response')
    } catch { shutdown('protocol') }
  })
  child.stdin.on('error', () => shutdown('transport'))
  try {
    const { repository, workRoot, cli, patch, timeoutMs, provider, model, reviewer } = route
    child.stdin.write(JSON.stringify({
      id: task.id, seq, route: { repository, workRoot, cli, patch, timeoutMs, provider, model, reviewer },
      previous: previous && { base: previous.base, session: previous.session, worktree: previous.worktree },
      prompt: workerPrompt(task, previous?.session),
      requirements: reviewer ? taskRequirements(task) : undefined,
    }) + '\n')
    const [code] = await closed
    if (rejected) return { failure: rejected }
    if (code !== 0 || !done) return { failure: 'transport' }
    if (done.failure) return { failure: done.failure }
    if (!session || !validText(done.result) || (done.question !== undefined && !validText(done.question))) {
      return { failure: 'protocol' }
    }
    if (reviewer && !done.question) {
      const review = done.review
      if (!review || !['pass', 'revise', 'unavailable'].includes(review.verdict)
        || !validText(review.evidence) || review.session === session
        || (review.verdict === 'pass' && (!validText(review.session) || review.diffCheck !== 'pass'))) return { failure: 'protocol' }
    } else if (done.review !== undefined) return { failure: 'protocol' }
    return done
  } finally {
    clearTimeout(timer)
    clearTimeout(force)
    signal.removeEventListener('abort', abort)
    lines.close()
  }
}

export class Workers {
  #active = new Map()
  #routes
  #lock
  #inbox
  #closed = false

  constructor(inbox, directory) {
    this.#routes = readRoutes(directory)
    this.#inbox = inbox
    // Only the process holding this transaction may declare an earlier Host interrupted.
    const lock = new DatabaseSync(join(directory, 'worker-owner.sqlite'))
    try {
      lock.exec('BEGIN EXCLUSIVE')
      inbox.recoverWorkers()
      this.#lock = lock
    } catch (error) { lock.close(); throw error }
  }

  choices() {
    return this.#routes.map(({ id, project, ssh, provider, model, repository, reviewer }) => ({
      id, project, host: ssh ?? 'local', provider, model, repository, reviewer: reviewer && reviewer.provider + '/' + reviewer.model,
    }))
  }

  resolve(id, project) {
    if (this.#closed) throw new InboxError(503, 'unavailable')
    return this.#routes.find(route => route.id === id && route.project === project)
  }

  start(job) {
    const controller = new AbortController()
    const { seq, task } = job
    const record = event => this.#inbox.recordWorker(seq, event)
    const operation = run(job, controller.signal, record)
      .catch(() => ({ failure: 'transport' }))
      .then(result => this.#inbox.finishWorker(seq, result))
      .catch(error => { console.error('Meshfin worker settlement failed', seq, error.message) })
      .finally(() => this.#active.delete(task.id))
    this.#active.set(task.id, { controller, operation })
  }

  cancel(ticket) { this.#active.get(ticket)?.controller.abort() }

  async close() {
    this.#closed = true
    const pending = [...this.#active.values()]
    for (const job of pending) job.controller.abort()
    await Promise.allSettled(pending.map(job => job.operation))
    this.#lock.close()
  }
}
