import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, rmSync, writeFileSync, chmodSync } from 'node:fs'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { Inbox } from '../inbox.js'
import { githubEvent, githubRoute, imListener, readSources } from '../sources.js'

const rule = { repository: 'example/project', repositoryId: 42, project: 'test', users: ['7'], secret: crypto.randomUUID() }
const sender = { type: 'User', id: 7 }
const issue = { id: 101, number: 15, user: sender, title: '/ticket fix pagination', body: 'Check last page' }
const payload = { issue, sender, action: 'opened', repository: { id: 42, full_name: rule.repository } }
const comment = (id, body) => ({ ...payload, action: 'created', comment: { id, body: '/ticket ' + body, user: sender } })
const cmd = (task, action, extra) => ({ action, ticket: task.id, revision: task.revision, request: crypto.randomUUID(), ...extra })
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'meshfin-source-'))
  let inbox = new Inbox(dir)
  t.after(() => { inbox.close(); rmSync(dir, { recursive: true, force: true }) })
  return { dir, inbox, restart() { inbox.close(); inbox = new Inbox(dir); return inbox } }
}

for (const bot of ['qq:001', 'lark:cli_001']) {
  test(bot + ' · nested replies, alias deduplication, durable association and scoped admission', async t => {
    const { inbox, restart } = fixture(t)
    const routes = [{ project: 'test', bot, chat: 'group', users: ['a', 'b'] }]
    const chat = { bot, key: bot + '|group' }
    const message = {
      key: bot + '|original', chat, via: 'platform', addressed: true, sender: { id: 'a', self: false },
      command: { name: 'ticket', rawInput: ' test one' },
    }
    let listener = imListener(routes, inbox)
    const send = changes => listener({ message: { ...message, ...changes } }, async () => 'next')
    assert.equal(await send({ addressed: false }), 'next')
    assert.equal(await send({ command: { name: 'help' } }), 'next')
    for (const change of [{ sender: { id: 'x' } }, { sender: { id: 'a', isBot: true } }, { via: 'self' },
      { chat: { ...chat, key: bot + '|other' } }, { quote: { key: bot + '|unmapped' } }]) {
      assert.equal((await send(change)).kind, 'ignored')
    }
    assert.deepEqual(inbox.list(), [])
    await send({ aliases: [bot + '|alias'] })
    await send({ key: bot + '|alias' })
    const [task] = inbox.list()
    assert.equal(task.stage, 'pending')
    const reopened = restart()
    listener = imListener(routes, reopened)
    await send({ key: bot + '|second', quote: { key: bot + '|alias' }, sender: { id: 'b' } })
    await send({ key: bot + '|third', quote: { key: bot + '|second' } })
    await send({ key: bot + '|thread', chat: { bot, key: bot + '|sub', parent: chat.key, rootMessage: message.key } })
    const record = reopened.detail(task.id)
    assert.equal(record.history.length, 4)
    assert.equal(record.history[1].origin.sender, 'b')
    assert.equal(record.history[0].origin.source, bot.split(':')[0])
    assert.equal(reopened.list().length, 1)
    await send({ key: bot + '|unrelated' })
    assert.equal(reopened.list().length, 2)
  })
}

test('GitHub accepts explicit allowlisted human actions only and protects origin fields', t => {
  const { inbox } = fixture(t)
  for (const invalid of [
    { sender: { id: 99, type: 'User' } }, { sender: { id: 7, type: 'Bot' } },
    { repository: { ...payload.repository, id: 777 } }, { action: 'edited' },
    { issue: { ...issue, pull_request: {} } }, { issue: { ...issue, title: 'discussion' } },
    { issue: { ...issue, user: { id: 2 } } },
  ]) assert.equal(githubEvent(rule, 'issues', { ...payload, ...invalid }, inbox), 'ignored')
  assert.throws(() => inbox.dispatch({ action: 'create', request: 'fake', project: 'test', title: 'fake', text: 'x', origin: {} }), /invalid/)
  assert.throws(() => inbox.dispatch({ action: 'create', request: 'intake:x', project: 'test', title: 'fake', text: 'x' }), /invalid/)
  assert.deepEqual(inbox.list(), [])
})

test('signed webhook deduplicates redelivery and appends to the original issue after restart', async t => {
  const f = fixture(t)
  let inbox = f.inbox
  const server = createServer((req, res) => githubRoute(rule, inbox).handler(req, res))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections(); server.close() })
  const send = async (data, event = 'issues', signed = data) => {
    const body = JSON.stringify(data)
    const signature = createHmac('sha256', rule.secret).update(JSON.stringify(signed)).digest('hex')
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/meshfin/hooks/github/42', {
      method: 'POST', body, headers: { 'x-github-event': event, 'x-hub-signature-256': 'sha256=' + signature },
    })
    return response.status
  }
  assert.equal(await send(payload, 'issues', {}), 401)
  assert.equal(await send(payload, 'ping'), 200)
  assert.deepEqual(inbox.list(), [])
  assert.equal(await send(payload), 200)
  inbox = f.restart()
  assert.equal(await send(payload), 200)
  assert.equal(await send(comment(91, 'check empty response'), 'issue_comment'), 200)
  assert.equal(await send(comment(91, 'check empty response'), 'issue_comment'), 200)
  const [row] = inbox.list()
  const task = inbox.detail(row.id)
  assert.equal(task.history.length, 2)
  assert.equal(task.history[1].origin.location, 'example/project#15')
  assert.equal(task.history[1].text, 'check empty response')
  assert.equal(task.worker, undefined)
  inbox.dispatch(cmd(task, 'stop'))
  assert.equal(await send(comment(92, 'another'), 'issue_comment'), 204)
  assert.equal(inbox.list().length, 1)
})

test('new requirements during execution invalidate the draft without losing the worker report', t => {
  const { inbox } = fixture(t)
  githubEvent(rule, 'issues', payload, inbox)
  const [task] = inbox.list()
  const active = inbox.dispatch(cmd(task, 'run', { target: 'test' }), {
    resolve: () => ({ id: 'test', binding: 'test' }), start() {},
  })
  githubEvent(rule, 'issue_comment', comment(1, 'followup'), inbox)
  inbox.finishWorker(active.worker.seq, { result: 'old output' })
  const updated = inbox.detail(task.id)
  assert.equal(updated.stage, 'running')
  assert.equal(updated.history.at(-1).action, 'superseded')
  assert.deepEqual(inbox.list()[0].focus, { kind: 'superseded' })
  assert.equal(updated.history.at(-1).text, 'old output')
  assert.throws(() => inbox.dispatch(cmd(updated, 'approve')), /transition/)
  const draft = inbox.dispatch(cmd(updated, 'draft', { text: 'new result' }))
  githubEvent(rule, 'issue_comment', comment(2, 'more'), inbox)
  assert.equal(inbox.detail(task.id).stage, 'running')
  assert.throws(() => inbox.dispatch(cmd(draft, 'approve')), /stale/)
})

test('configuration defaults to off and rejects wildcard, overlapping, and unprotected sources', t => {
  const { dir } = fixture(t)
  assert.deepEqual(readSources(dir), { github: [], im: [] })
  const read = config => { writeFileSync(join(dir, 'sources.json'), JSON.stringify(config)); return readSources(dir) }
  const im = { bot: 'qq:001', chat: 'a', users: ['b'], project: 'test' }
  for (const config of [{ im: [im, im] }, { im: [{ ...im, users: [] }] }, { im: [{ ...im, chat: '*' }] }, { wrong: [] }]) {
    assert.throws(() => read(config))
  }
  const { secret, ...github } = rule
  const file = join(dir, 'github-42.secret')
  writeFileSync(file, secret)
  chmodSync(file, 0o644)
  assert.throws(() => read({ github: [github] }), /owner-only/)
  chmodSync(file, 0o600)
  assert.equal(read({ im: [im], github: [github] }).github[0].secret, secret)
  assert.ok(!JSON.stringify(readSources(dir)).includes(secret))
})

test('an external reply cannot answer an owner question or restore an obsolete draft', t => {
  const { inbox } = fixture(t)
  githubEvent(rule, 'issues', payload, inbox)
  const [task] = inbox.list()
  const active = inbox.dispatch(cmd(task, 'run', { target: 'test' }), {
    resolve: () => ({ id: 'test', binding: 'test' }), start() {},
  })
  inbox.finishWorker(active.worker.seq, { result: 'NEEDS_DECISION: Where?', question: 'Where?' })
  githubEvent(rule, 'issue_comment', comment(1, 'approved'), inbox)
  const waiting = inbox.detail(task.id)
  assert.equal(waiting.stage, 'decision')
  assert.equal(inbox.list()[0].focus.preview, 'Where?')
  assert.deepEqual(waiting.actions, ['answer', 'stop'])
  const answered = inbox.dispatch(cmd(waiting, 'answer', { text: 'Here' }))
  const draft = inbox.dispatch(cmd(answered, 'draft', { text: 'done' }))
  const changed = inbox.dispatch(cmd(draft, 'memory', { text: 'Additional tests required' }))
  assert.equal(changed.stage, 'running')
  assert.equal(changed.actions.includes('approve'), false)
  assert.throws(() => inbox.dispatch(cmd(draft, 'approve')), /stale/)
  assert.throws(() => inbox.dispatch(cmd(changed, 'approve')), /transition/)
})
