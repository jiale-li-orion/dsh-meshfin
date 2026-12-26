/** Create a disposable example repository and register one keyless, fixed-reply target in a dedicated home. */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const home = resolve(process.env.DSH_HOME)
const settings = join(home, 'state/meshfin-inbox/web')
const config = join(settings, 'workers.json')
const repo = join(home, 'sample-repo')
const patch = join(settings, 'mock.yml')
const mock = fileURLToPath(new URL('../../../packages/experimental/llm-mock/lib/index.js', import.meta.url))
if (!existsSync(mock)) throw new Error('Build the checkout before starting the inbox demo')
if (!existsSync(config)) {
  mkdirSync(settings, { recursive: true, mode: 0o700 })
  if (!existsSync(repo)) {
    execFileSync('git', ['init', '-q', repo])
    writeFileSync(join(repo, 'README.md'), '# Meshfin demo\n')
    execFileSync('git', ['-C', repo, 'add', 'README.md'])
    execFileSync('git', ['-C', repo, '-c', 'user.name=Meshfin', '-c', 'user.email=demo@example.invalid', 'commit', '-qm', 'Demo'])
  }
  writeFileSync(patch, JSON.stringify([{ insert: [{
    id: 'demo-model', name: mock,
    config: { reply: 'Meshfin demo · 模拟模型已生成固定回复。未修改代码。' },
  }] }]), { mode: 0o600 })
  const review = join(settings, 'review.yml')
  writeFileSync(review, JSON.stringify([{ insert: [{
    id: 'demo-review', name: mock,
    config: { reply: JSON.stringify({ verdict: 'pass', evidence: '模拟复核 · 仅验证独立会话与结果回填，不代表真实代码通过验收。' }) },
  }] }]), { mode: 0o600 })
  writeFileSync(config, JSON.stringify([{
    id: 'Demo', project: 'Demo', repository: repo, workRoot: join(home, 'workers'), provider: 'mock', model: 'mock', patch,
    reviewer: { provider: 'mock', model: 'mock', patch: review },
  }], null, 2), { mode: 0o600, flag: 'wx' })
}
console.log('Meshfin demo · 设置 → 任务收件箱 → 新建任务 → 项目填写 Demo → 派给 Worker')
