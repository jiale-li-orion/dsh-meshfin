import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Inbox } from '../inbox.js'
import { apply } from '../index.js'

const create = { action: 'create', request: 'first', title: 'Inspect', project: 'Meshfin', text: 'Read the original record' }
function command(task, action, text) {
  return { ticket: task.id, action, revision: task.revision, request: crypto.randomUUID(), ...(text ? { text } : {}) }
}
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'meshfin-inbox-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

test('owner can recover the same ticket and revise a draft across host restarts', t => {
  const root = fixture(t)
  let box = new Inbox(root)
  try {
    const initial = box.dispatch(create)
    assert.equal(initial.stage, 'pending')
    assert.deepEqual(box.dispatch(create), initial)
    const running = box.dispatch(command(initial, 'claim'))
    box.close()
    box = new Inbox(root)
    assert.deepEqual(box.detail(initial.id), running)
    const draft = box.dispatch(command(running, 'draft', 'First result'))
    assert.equal(draft.stage, 'review')
    const next = box.dispatch(command(draft, 'append', 'Include the file path'))
    assert.equal(next.stage, 'running')
    assert.throws(() => box.dispatch(command(next, 'approve')), /transition/)
    const ready = box.dispatch(command(next, 'draft', 'Final result'))
    const approve = command(ready, 'approve')
    const completed = box.dispatch(approve)
    assert.equal(completed.stage, 'completed')
    assert.deepEqual(box.dispatch(approve), completed)
    assert.deepEqual(box.dispatch(create), completed)
    assert.equal(box.list().length, 1)
    assert.deepEqual(completed.history.map(row => row.text).filter(Boolean),
      [create.text, 'First result', 'Include the file path', 'Final result'])
    assert.throws(() => box.dispatch(command(completed, 'append', 'extra')), /closed/)
  } finally { box.close() }
})

test('two owner connections cannot both claim or approve an outdated revision', t => {
  const root = fixture(t)
  const first = new Inbox(root)
  const second = new Inbox(root)
  try {
    const task = first.dispatch(create)
    const copy = second.detail(task.id)
    const claim = command(task, 'claim')
    const running = first.dispatch(claim)
    assert.deepEqual(second.dispatch(claim), running)
    assert.throws(() => second.dispatch(command(copy, 'claim')), /stale/)
    assert.throws(() => second.dispatch(command(running, 'claim')), /transition/)
    const draft = first.dispatch(command(running, 'draft', 'Done'))
    const change = command(draft, 'append', 'Check again')
    const revised = second.dispatch(change)
    assert.throws(() => first.dispatch(command(draft, 'approve')), /stale/)
    const stopped = first.dispatch(command(revised, 'stop'))
    assert.equal(stopped.stage, 'stopped')
    assert.throws(() => second.dispatch(command(stopped, 'claim')), /closed/)
    assert.deepEqual(second.dispatch(change), stopped)
    assert.equal(stopped.history.length, 5)
  } finally { second.close(); first.close() }
})

test('invalid commands, forged actors and conflicting retries do not change the journal', t => {
  const box = new Inbox(fixture(t))
  try {
    for (const value of [null, {}, { ...create, actor: 'other' }, { ...create, text: ' ' }, { ...create, request: 2 },
      { ...create, action: 'execute' }, { ...create, title: 'x'.repeat(201) }]) {
      assert.throws(() => box.dispatch(value), /invalid/)
    }
    assert.deepEqual(box.list(), [])
    const task = box.dispatch(create)
    assert.throws(() => box.dispatch({ ...create, title: 'Overwrite' }), /reused/)
    assert.throws(() => box.detail('absent'), /missing/)
    assert.deepEqual(box.detail(task.id), task)
  } finally { box.close() }
})

test('a journal failure rolls back every core mutation before a retry', t => {
  const root = fixture(t)
  const box = new Inbox(root)
  const db = new DatabaseSync(join(root, 'inbox.sqlite'))
  try {
    db.exec("CREATE TRIGGER fail BEFORE INSERT ON actions BEGIN SELECT RAISE(ABORT, 'test failure'); END")
    assert.throws(() => box.dispatch(create), /test failure/)
    assert.equal(db.prepare('SELECT count(*) AS n FROM records').get().n, 0)
    db.exec('DROP TRIGGER fail')
    assert.equal(box.dispatch(create).revision, 1)
  } finally { box.close(); db.close() }
})

test('an unknown storage version stays untouched', t => {
  const root = fixture(t)
  const db = new DatabaseSync(join(root, 'inbox.sqlite'))
  try {
    db.exec('PRAGMA user_version = 42')
    assert.throws(() => new Inbox(root), /Unsupported/)
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 42)
  } finally { db.close() }
})

test('the exact POST route rejects foreign origins, missing headers and malformed JSON', async t => {
  const root = fixture(t)
  let route, lifecycle, disposed = false
  apply({
    effect: callback => { lifecycle = callback() },
    connection: { fetch: { register(value) { route = value; return () => { disposed = true } } } },
  }, { directory: root })
  const teardown = [...lifecycle].reverse()
  try {
    assert.deepEqual(route.methods, ['POST'])
    const request = (body, headers = {}) => route.fetch(new Request('http://localhost' + route.path, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-meshfin-inbox': '1', ...headers }, body,
    }))
    assert.equal((await request('{}', { 'x-meshfin-inbox': '' })).status, 403)
    assert.equal((await request('{}', { 'sec-fetch-site': 'cross-site' })).status, 403)
    assert.equal((await request('broken')).status, 400)
    const response = await request(JSON.stringify(create))
    assert.equal(response.status, 200)
    const ticket = await response.json()
    assert.equal((await (await request(JSON.stringify({ action: 'detail', ticket: ticket.id }))).json()).id, ticket.id)
    assert.equal((await (await request('{"action":"list"}')).json()).length, 1)
  } finally { for (const stop of teardown) await stop() }
  assert.equal(disposed, true)
})

test('attention previews survive restart, omit stale drafts and leave active work alone', t => {
  const root = fixture(t)
  const workers = { resolve: () => ({ id: 'test', binding: 'test' }), start() {} }
  let box = new Inbox(root)
  const add = title => box.dispatch({ ...create, title, request: title })
  const run = task => box.dispatch({ ...command(task, 'run'), target: 'test' }, workers)
  try {
    const question = run(add('question'))
    box.finishWorker(question.worker.seq, { result: 'private report', question: 'Which version?' })
    const failed = run(add('failure'))
    box.finishWorker(failed.worker.seq, { failure: 'timeout' })
    const reviewed = run(add('review'))
    box.finishWorker(reviewed.worker.seq, { result: 'Short result\ninternal details', head: 'hidden', changes: 'private path' })
    const working = run(add('active'))
    add('new')
    box.close()
    box = new Inbox(root)
    const rows = box.list()
    assert.deepEqual(rows.map(row => row.title), ['question', 'failure', 'review', 'new', 'active'])
    assert.deepEqual(rows[0].focus, { kind: 'decision', preview: 'Which version?' })
    assert.deepEqual(rows[1].focus, { kind: 'failed', reason: 'timeout' })
    assert.deepEqual(rows[2].focus, { kind: 'review', preview: 'Short result…' })
    assert.doesNotMatch(JSON.stringify(rows), /private report|internal details|hidden|private path/)
    assert.equal(rows[4].executing, true)
    assert.equal(rows[4].focus, undefined)
    box.dispatch(command(rows[0], 'answer', 'Latest'))
    box.dispatch(command(rows[2], 'append', 'New scope'))
    run(rows[1])
    assert.equal(box.list().some(row => row.focus), false)
    box.finishWorker(working.worker.seq, { result: '🙂'.repeat(200) })
    const [ready] = box.list()
    assert.equal(ready.focus.preview, '🙂'.repeat(120) + '…')
    box.dispatch(command(ready, 'approve'))
    assert.equal(box.list().some(row => row.focus), false)
  } finally { box.close() }
})
