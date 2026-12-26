/** Standalone Linux execution host. One JSON request on stdin, then EOF means the supervisor left. */
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, relative, dirname, delimiter } from 'node:path'
import { createInterface } from 'node:readline'
import { once } from 'node:events'

const emit = event => process.stdout.write(JSON.stringify(event) + '\n')
const input = createInterface({ input: process.stdin })
let child, cancelled, killTimer
function stop(reason) {
  cancelled ??= reason
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null || killTimer) return
  const kill = signal => {
    try { process.kill(-child.pid, signal) }
    catch (error) { if (error.code !== 'ESRCH') throw error }
  }
  kill('SIGTERM')
  killTimer = setTimeout(() => kill('SIGKILL'), 4000)
}
process.on('SIGTERM', () => stop('interrupted'))
process.on('SIGHUP', () => stop('interrupted'))
input.on('close', () => stop('interrupted'))
process.stdout.on('error', () => stop('interrupted'))

function git(cwd, ...args) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1024 * 1024,
  }).trimEnd()
}

function prepare({ route, id, previous }) {
  const repo = realpathSync(route.repository)
  if (realpathSync(git(repo, 'rev-parse', '--show-toplevel')) !== repo) throw new Error('not-root')
  mkdirSync(route.workRoot, { recursive: true, mode: 0o700 })
  const root = realpathSync(route.workRoot)
  if (!relative(repo, root).startsWith('../')) throw new Error('nested')
  const dir = join(root, id)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  if (realpathSync(dir) !== dir) throw new Error('unsafe')
  const worktree = join(dir, 'checkout')
  const home = join(dir, 'state')
  mkdirSync(home, { recursive: true, mode: 0o700 })
  if (realpathSync(home) !== home) throw new Error('unsafe')
  const base = previous?.base ?? git(repo, 'rev-parse', '--verify', 'HEAD^{commit}')
  if (!existsSync(worktree)) {
    if (previous?.worktree) throw new Error('missing prior checkout')
    git(repo, 'worktree', 'add', '--detach', '--', worktree, base)
  } else if (!previous) throw new Error('unexpected checkout')
  const common = cwd => realpathSync(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'))
  if (realpathSync(worktree) !== worktree || realpathSync(git(worktree, 'rev-parse', '--show-toplevel')) !== worktree
    || common(worktree) !== common(repo) || worktree === repo || (previous?.worktree && previous.worktree !== worktree)) {
    throw new Error('unexpected worktree')
  }
  return { dir, worktree, base, home }
}

async function execute(job) {
  const { route, previous, prompt } = job
  const { dir, worktree, base, home } = prepare(job)
  emit({ type: 'prepared', worktree, base })
  const patch = join(dir, 'model-' + job.seq + '.yml')
  writeFileSync(patch, JSON.stringify([{ id: 'agent-default-model', config: {
    provider: route.provider, model: route.model,
  } }]), { mode: 0o600 })
  const args = ['-n', '-F', join(dir, 'worker.lock'), process.execPath, route.cli, 'headless']
  if (route.patch) args.push('--patch', route.patch)
  args.push('--patch', patch, '--json', '--permission-mode', 'workspace-write', '--approval-policy', 'never')
  if (previous?.session) args.push('--session-id', previous.session)
  args.push('-')
  if (cancelled) return { failure: cancelled }
  const env = { ...process.env, DSH_HOME: home, DSH_PERMISSION_MODE: 'workspace-write',
    PATH: dirname(process.execPath) + delimiter + process.env.PATH }
  for (const name of ['DSH_SESSION_ID', 'DSH_SESSION_JSONL', 'DSH_SHELL', 'DSH_WEB_URL', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) {
    delete env[name]
  }
  child = spawn('flock', args, { cwd: worktree, env, stdio: ['pipe', 'pipe', 'ignore'], detached: true })
  const closed = once(child, 'close')
  child.stdin.on('error', () => stop('input'))
  child.stdin.end(prompt)
  let session, final
  const lines = createInterface({ input: child.stdout })
  lines.on('line', line => {
    let event
    try { event = JSON.parse(line) } catch { stop('protocol'); return }
    if (!event || typeof event !== 'object' || final) { stop('protocol'); return }
    if (event.type === 'session') {
      if (session || !/^session-[\w-]+$/.test(event.sessionId) || event.cwd !== worktree
        || (previous?.session && previous.session !== event.sessionId)) { stop('protocol'); return }
      session = event.sessionId
      emit({ type: 'session', session })
    }
    if (event.type === 'final') final = event
  })
  const [code] = await closed
  clearTimeout(killTimer)
  if (cancelled) return { failure: cancelled }
  if (code !== 0 || !session || final?.sessionId !== session || final.reason?.kind !== 'completed'
    || typeof final.text !== 'string' || !final.text.trim()) return { failure: 'incomplete' }
  if (final.text.length > 16000) return { failure: 'oversize' }
  const changes = git(worktree, 'status', '--porcelain=v1', '--untracked-files=normal')
  return { result: final.text, changes: changes.slice(0, 4000), head: git(worktree, 'rev-parse', 'HEAD') }
}

input.once('line', async line => {
  let timer
  try {
    const job = JSON.parse(line)
    timer = setTimeout(() => stop('timeout'), job.route.timeoutMs)
    emit({ type: 'done', ...await execute(job) })
  } catch {
    emit({ type: 'done', failure: child ? 'execution' : 'preparation' })
  } finally {
    clearTimeout(timer)
    clearTimeout(killTimer)
    input.close()
    process.stdin.destroy()
  }
})
