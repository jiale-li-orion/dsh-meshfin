import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { Inbox } from '../inbox.js'
import { Workers } from '../workers.js'
import { workerPrompt } from '../memory.js'

const create = { action: 'create', request: 'one', title: 'Inspect fixture', text: 'Report test outcome', project: 'fixture' }
const command = (task, action, more = {}) => ({ ticket: task.id, action, revision: task.revision, request: crypto.randomUUID(), ...more })
const launch = task => command(task, 'run', { target: 'test' })

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'meshfin-worker-'))
  const repository = join(dir, 'source')
  const workRoot = join(dir, 'work')
  const git = (...args) => execFileSync('git', ['-C', repository, ...args], { encoding: 'utf8' }).trim()
  execFileSync('git', ['init','-q',repository])
  writeFileSync(join(repository, 'a.txt'), 'original')
  git('add','a.txt')
  git('-c','user.name=Meshfin','-c','user.email=fixture@example.invalid','commit','-qm','fixture')
  const patch = join(dir, 'mock.yml')
  const mock = fileURLToPath(new URL('../../../../packages/experimental/llm-mock/lib/index.js', import.meta.url))
  writeFileSync(patch, JSON.stringify([{ insert: [{ id: 'inbox-mock', name: mock, config: { reply: 'MESHFIN_WORKER_OK' } }] }]))
  const target = { id: 'test', project: 'fixture', provider: 'mock', model: 'mock', repository, workRoot, patch, ...options }
  writeFileSync(join(dir, 'workers.json'), JSON.stringify([target]))
  const box = new Inbox(dir)
  const workers = new Workers(box, dir)
  t.after(async () => { await workers.close(); box.close(); rmSync(dir, { recursive: true, force: true }) })
  return { dir, box, workers, git, workRoot, target }
}

async function settle(box, id) {
  for (let i = 0; i < 400; i++) {
    const task = box.detail(id)
    if (task.worker.status !== 'active') return task
    await delay(75)
  }
  throw new Error('Worker timeout')
}

test('a real headless run resumes its ticket session and separate checkout on revision', async t => {
  const { box, workers, git, workRoot } = fixture(t)
  const task = box.dispatch(create)
  const req = launch(task)
  const started = box.dispatch(req, workers)
  assert.equal(started.worker.status, 'active')
  assert.equal(box.dispatch(req, workers).revision, started.revision)
  assert.throws(() => box.dispatch(launch(started), workers), /busy/)
  assert.throws(() => box.dispatch(command(started, 'draft', { text: 'forged' })), /busy/)
  const first = await settle(box, task.id)
  assert.equal(first.stage, 'review', JSON.stringify(first))
  assert.equal(first.history.at(-1).text, 'MESHFIN_WORKER_OK')
  assert.equal(first.worker.base, git('rev-parse', 'HEAD'))
  assert.equal(first.worker.worktree, join(workRoot, task.id, 'checkout'))
  assert.match(first.worker.session, /^session-/)
  writeFileSync(join(first.worker.worktree, 'a.txt'), 'revision')
  const revised = box.dispatch(command(first, 'append', { text: 'Check the change' }))
  box.dispatch(launch(revised), workers)
  const second = await settle(box, task.id)
  assert.equal(second.stage, 'review', JSON.stringify(second))
  assert.equal(second.worker.session, first.worker.session)
  assert.match(second.history.at(-1).changes, /M a.txt/)
  assert.equal(git('status','--porcelain'), '')
  assert.equal(box.dispatch(command(second, 'approve')).stage, 'completed')
  const other = box.dispatch({ ...create, request: 'two' })
  box.dispatch(launch(other), workers)
  const third = await settle(box, other.id)
  assert.equal(third.stage, 'review')
  assert.notEqual(third.worker.session, first.worker.session)
  assert.notEqual(third.worker.worktree, first.worker.worktree)
})

test('a missing or foreign route cannot claim a ticket or start a process', t => {
  const { box, workers, workRoot } = fixture(t)
  const task = box.dispatch({ ...create, project: 'different' })
  assert.throws(() => box.dispatch(launch(task), workers), /denied/)
  assert.throws(() => box.dispatch({ ...launch(task), cli: '/tmp/forged' }, workers), /invalid/)
  assert.deepEqual(box.detail(task.id), task)
  assert.equal(existsSync(workRoot), false)
})

test('failed and incomplete headless streams never publish a result', async t => {
  const { box, workers, dir } = fixture(t)
  const fake = join(dir, 'failure.mjs')
  const owner = {
    resolve: (...args) => ({ ...workers.resolve(...args), cli: fake }),
    start: job => workers.start(job),
  }
  for (const [reason, exit] of [['completed', 2], ['aborted', 0]]) {
    writeFileSync(fake, `
      const sessionId = 'session-check'
      console.log(JSON.stringify({ type: 'session', sessionId, cwd: process.cwd() }))
      console.log(JSON.stringify({ type: 'final', text: 'partial', sessionId, reason: {kind:'${reason}'} }))
      process.exitCode = ${exit}
    `)
    const task = box.dispatch({ ...create, request: reason })
    box.dispatch(launch(task), owner)
    const failed = await settle(box, task.id)
    assert.equal(failed.worker.status, 'failed')
    assert.equal(failed.history.at(-1).text, 'incomplete')
    assert.throws(() => box.dispatch(command(failed, 'approve')), /transition/)
  }
})

test('a stopped ticket refuses late results from its original run', async t => {
  const { box, workers } = fixture(t)
  const task = box.dispatch(create)
  const running = box.dispatch(launch(task), workers)
  const stopped = box.dispatch(command(running, 'stop'), workers)
  assert.equal(stopped.stage, 'stopped')
  assert.equal(stopped.worker.status, 'stopped')
  assert.equal(box.finishWorker(running.worker.seq, { result: 'too late' }), false)
  assert.deepEqual(box.detail(task.id), stopped)
})

test('a lost Host leaves a recoverable failed attempt, never an automatic duplicate', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'meshfin-recovery-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const first = new Inbox(dir)
  const task = first.dispatch(create)
  const req = launch(task)
  const running = first.dispatch(req, { resolve: () => ({ id: 'test', binding: 'original' }), start() {} })
  first.recordWorker(running.worker.seq, { session: 'session-original' })
  first.close()
  const next = new Inbox(dir)
  const workers = new Workers(next, dir)
  try {
    assert.throws(() => new Workers(next, dir), /locked/)
    const recovered = next.dispatch(req, workers)
    assert.equal(recovered.worker.status, 'failed')
    assert.equal(recovered.history.at(-1).text, 'interrupted')
    assert.equal(recovered.worker.session, 'session-original')
    assert.equal(next.finishWorker(running.worker.seq, { result: 'obsolete' }), false)
    assert.throws(() => next.dispatch(launch(recovered), { resolve: () => ({ id: 'test', binding: 'different' }) }), /binding/)
    assert.deepEqual(next.detail(task.id), recovered)
  } finally { await workers.close(); next.close() }
})

test('a timed-out process releases its checkout and records no draft', async t => {
  const { box, workers, dir } = fixture(t, { timeoutMs: 500 })
  const fake = join(dir, 'waiting.mjs')
  writeFileSync(fake, "console.log(JSON.stringify({type:'session',sessionId:'session-test',cwd:process.cwd()})); setInterval(()=>{},1000)")
  const task = box.dispatch(create)
  box.dispatch(launch(task), {
    resolve: (...args) => ({ ...workers.resolve(...args), cli: fake }),
    start: job => workers.start(job),
  })
  const failed = await settle(box, task.id)
  assert.equal(failed.worker.status, 'failed')
  assert.equal(failed.history.at(-1).text, 'timeout')
  assert.equal(failed.history.some(item => item.action === 'draft'), false)
})

test('routes cannot supply a shell command and duplicate ids fail during startup', t => {
  const { dir, box, target } = fixture(t)
  const path = join(dir, 'workers.json')
  for (const reviewer of [null, {}, { provider: 'mock', model: 'mock', patch: './local' }, { ...target }]) {
    writeFileSync(path, JSON.stringify([{ ...target, reviewer }]))
    assert.throws(() => new Workers(box, dir), /Invalid reviewer/)
  }
  for (const settings of [
    [target, target], [{ ...target, ssh: '-F' }], [{ ...target, ssh: 'train2', node: 'node; false', cli: '/cli.js' }],
    [{ ...target, ssh: 'train2' }], [{ ...target, repository: '../source' }], [{ ...target, timeoutMs: 0 }],
    [{ ...target, command: 'arbitrary' }],
  ]) {
    writeFileSync(path, JSON.stringify(settings))
    assert.throws(() => new Workers(box, dir), /Invalid or duplicate/)
  }
})

test('an existing manual inbox upgrades without rewriting its ticket journal', async t => {
  const { DatabaseSync } = await import('node:sqlite')
  const root = mkdtempSync(join(tmpdir(), 'meshfin-v1-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const first = new Inbox(root)
  const ticket = first.dispatch(create)
  first.close()
  const db = new DatabaseSync(join(root, 'inbox.sqlite'))
  db.exec('DROP TABLE runs; PRAGMA user_version=1')
  db.close()
  const upgraded = new Inbox(root)
  try { assert.deepEqual(upgraded.detail(ticket.id), ticket) } finally { upgraded.close() }
})

test('review uses a separate headless session and keeps the human approval step', async t => {
  const { box, workers, dir } = fixture(t)
  const patch = join(dir, 'verifier.yml')
  const mock = fileURLToPath(new URL('../../../../packages/experimental/llm-mock/lib/index.js', import.meta.url))
  const review = reply => writeFileSync(patch, JSON.stringify([{ insert: [{
    id: 'verify', name: mock, config: { reply },
  }] }]))
  const owner = {
    resolve: (...args) => ({ ...workers.resolve(...args), reviewer: { provider: 'mock', model: 'mock', patch } }),
    start: job => workers.start(job),
  }
  let task = box.dispatch(create)
  review(JSON.stringify({ verdict: 'revise', evidence: 'Missing acceptance evidence' }))
  box.dispatch(launch(task), owner)
  const blocked = await settle(box, task.id)
  assert.equal(blocked.stage, 'decision', JSON.stringify(blocked))
  assert.equal(blocked.history.at(-1).review.verdict, 'revise')
  assert.throws(() => box.dispatch(command(blocked, 'approve')), /transition/)
  const answer = box.dispatch(command(blocked, 'answer', { text: 'Review the unchanged file' }))
  assert.equal(answer.stage, 'running')
  assert.deepEqual(blocked.actions, ['answer', 'stop'])
  assert.equal(answer.memory.decisions[0].answer, 'Review the unchanged file')
  review(JSON.stringify({ verdict: 'pass', evidence: 'a.txt is unchanged' }))
  const file = join(blocked.worker.worktree, 'a.txt')
  writeFileSync(file, 'trailing spaces  \n')
  box.dispatch(launch(answer), owner)
  const dirty = await settle(box, task.id)
  assert.equal(dirty.stage, 'decision')
  assert.equal(dirty.history.at(-1).review.diffCheck, 'revise')
  assert.match(dirty.history.at(-1).question, /a.txt/)
  writeFileSync(file, 'original')
  const retry = box.dispatch(command(dirty, 'answer', { text: 'Check the restored file' }))
  box.dispatch({ ...launch(retry), fresh: true }, owner)
  const done = await settle(box, task.id)
  assert.equal(done.stage, 'review')
  const item = done.history.at(-1)
  assert.equal(item.text, 'MESHFIN_WORKER_OK')
  assert.equal(item.review.verdict, 'pass')
  assert.notEqual(item.review.session, done.worker.session)
  assert.notEqual(done.worker.session, blocked.worker.session)
  assert.equal(done.worker.worktree, blocked.worker.worktree)
  assert.equal(box.dispatch(command(done, 'approve')).stage, 'completed')
})

test('a malformed reviewer response is not a pass', async t => {
  const { box, workers, target } = fixture(t)
  const task = box.dispatch(create)
  box.dispatch(launch(task), {
    resolve: (...args) => ({ ...workers.resolve(...args), reviewer: { provider: 'mock', model: 'mock', patch: target.patch } }),
    start: job => workers.start(job),
  })
  const result = await settle(box, task.id)
  assert.equal(result.stage, 'decision')
  assert.equal(result.history.at(-1).review.verdict, 'unavailable')
  assert.equal(result.history.at(-1).text, 'MESHFIN_WORKER_OK')
})

test('an explicit decision request is held for the owner and survives a reload', async t => {
  const { box, workers, target, dir } = fixture(t)
  const config = JSON.parse(readFileSync(target.patch, 'utf8'))
  config[0].insert[0].config.reply = 'NEEDS_DECISION: Which branch?'
  writeFileSync(target.patch, JSON.stringify(config))
  const pinned = box.dispatch(command(box.dispatch(create), 'memory', { text: 'No merges' }))
  box.dispatch(launch(pinned), workers)
  const waiting = await settle(box, pinned.id)
  assert.equal(waiting.stage, 'decision')
  assert.throws(() => box.dispatch(launch(waiting), workers), /transition/)
  const reloaded = new Inbox(dir)
  try {
    const updated = reloaded.dispatch(command(reloaded.detail(pinned.id), 'answer', { text: 'main' }))
    assert.equal(updated.memory.pinned, 'No merges')
    assert.equal(updated.memory.decisions[0].question, 'Which branch?')
    for (const resume of [false, true]) {
      const prompt = workerPrompt(updated, resume)
      assert.ok(prompt.includes('No merges') && prompt.includes('Which branch?') && prompt.includes('main'))
      assert.ok(prompt.includes(create.text))
    }
  } finally { reloaded.close() }
})

test('a resumed worker gets the delta while a new reviewer sees the full brief without prior verdicts', async t => {
  const { box, workers, dir } = fixture(t)
  const cli = join(dir, 'capture.mjs')
  writeFileSync(cli, `
    import { readFileSync, writeFileSync } from 'node:fs'
    const reviewing = process.argv.includes('read-only')
    const sessionId = reviewing ? 'session-reviewer' : 'session-worker'
    const prompt = readFileSync(0, 'utf8')
    writeFileSync(new URL(sessionId, import.meta.url), prompt)
    const text = reviewing ? JSON.stringify({ verdict: 'pass', evidence: 'prior review evidence' }) : 'current report'
    console.log(JSON.stringify({ type: 'session', sessionId, cwd: process.cwd() }))
    console.log(JSON.stringify({ type: 'final', sessionId, text, reason: { kind: 'completed' } }))
  `)
  const route = {
    resolve: (...args) => ({ ...workers.resolve(...args), cli, reviewer: { provider: 'mock', model: 'mock' } }),
    start: job => workers.start(job),
  }
  const read = name => JSON.parse(readFileSync(join(dir, 'session-' + name), 'utf8').split('\n').at(-1))
  let task = box.dispatch(create)
  task = box.dispatch(command(task, 'append', { text: 'Keep the original' }))
  box.dispatch(launch(task), route)
  task = await settle(box, task.id)
  assert.equal(task.stage, 'review')
  task = box.dispatch(command(task, 'memory', { text: 'Do not merge' }))
  task = box.dispatch(command(task, 'append', { text: 'Check for duplicates' }))
  box.dispatch(launch(task), route)
  task = await settle(box, task.id)
  assert.equal(task.stage, 'review')
  const worker = read('worker')
  const review = read('reviewer')
  assert.deepEqual(worker.updates, [{ source: 'owner', text: 'Check for duplicates' }])
  assert.equal(worker.previousReport.review.evidence, 'prior review evidence')
  assert.deepEqual(review.ticket, {
    project: create.project, task: create.title, goal: create.text, source: 'owner',
    ownerConstraints: 'Do not merge', decisions: [],
    updates: [{ source: 'owner', text: 'Keep the original' }, ...worker.updates],
  })
  assert.equal(review.report, 'current report')
  assert.doesNotMatch(JSON.stringify(review), /prior review evidence|NEEDS_DECISION/)
  assert.deepEqual(JSON.parse(workerPrompt(task, false).split('\n').at(-1)).updates, review.ticket.updates)
})

test('a passing review cannot cover a second edit hidden by the same Git status', async t => {
  const { box, workers, dir } = fixture(t)
  const cli = join(dir, 'change-during-review.mjs')
  writeFileSync(cli, `
    import { readFileSync, writeFileSync } from 'node:fs'
    import { execFileSync } from 'node:child_process'
    const reviewing = process.argv.includes('read-only')
    const sessionId = reviewing ? 'session-review' : 'session-work'
    const prompt = readFileSync(0, 'utf8')
    const file = prompt.includes('untracked-case') ? 'new file.txt' : 'a.txt'
    writeFileSync(file, reviewing ? 'later' : 'first')
    if (prompt.includes('index-case')) {
      execFileSync('git', ['add', file])
      writeFileSync(file, 'unchanged')
    }
    const text = reviewing ? JSON.stringify({ verdict: 'pass', evidence: 'checked' }) : 'done'
    console.log(JSON.stringify({ type: 'session', sessionId, cwd: process.cwd() }))
    console.log(JSON.stringify({ type: 'final', sessionId, text, reason: { kind: 'completed' } }))
  `)
  const route = {
    resolve: (...args) => ({ ...workers.resolve(...args), cli, reviewer: { provider: 'mock', model: 'mock' } }),
    start: job => workers.start(job),
  }
  for (const title of ['tracked-case', 'untracked-case', 'index-case']) {
    const task = box.dispatch({ ...create, title, request: title })
    box.dispatch(launch(task), route)
    const result = await settle(box, task.id)
    assert.equal(result.stage, 'decision', title)
    assert.equal(result.history.at(-1).question, 'checkoutChanged')
    assert.throws(() => box.dispatch(command(result, 'approve')), /transition/)
  }
})
