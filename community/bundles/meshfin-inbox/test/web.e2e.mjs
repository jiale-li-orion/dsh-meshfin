/** Real profile, authenticated browser and local owner. Requires the built CLI and Web assets. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createHmac } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir, hostname } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const { chromium } = createRequire(join(root, 'apps/web/package.json'))('playwright')
const launcher = join(root, 'community/inbox.sh')

async function visit(env, firstBoot, work, args = []) {
  const host = spawn('bash', [launcher, '--demo', ...args, '--port', '0', '--no-open'],
    { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
  const closed = once(host, 'exit')
  const address = Promise.withResolvers()
  let output = ''
  for (const pipe of [host.stdout, host.stderr]) pipe.on('data', chunk => {
    output = (output + chunk).slice(-8192)
    const url = output.match(/dsh web: (http:\/\/127\.0\.0\.1:\d+\/\S+)/)?.[1]
    if (url) address.resolve(url)
  })
  const timer = setTimeout(() => address.reject(new Error('Web startup timed out')), 30000)
  try {
    const url = await Promise.race([address.promise, closed.then(() => { throw new Error('Host closed before startup') })])
    console.log(hostname(), 'meshfin-inbox-web', host.pid, new Date().toISOString(), new URL(url).port, 'TERM on exit')
    const anonymous = await fetch(new URL('/api/meshfin/inbox', url), {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-meshfin-inbox': '1' }, body: '{"action":"list"}',
    })
    assert.equal(anonymous.status, 401)
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1280, height: 850 } })
      const errors = []
      page.on('pageerror', error => errors.push(error.message))
      page.setDefaultTimeout(12000)
      await page.goto(url)
      const click = name => page.getByRole('button', { name, exact: true }).click()
      if (firstBoot) await click('继续')
      await page.getByText('Meshfin', { exact: true }).first().waitFor()
      assert.doesNotMatch(await page.locator('body').innerText(), /-[0-9a-f]{7,40}(?:-dirty)?\b/)
      await click('账号菜单')
      await page.getByRole('menuitem', { name: '设置', exact: true }).click()
      await page.getByText('任务收件箱', { exact: true }).first().click()
      await page.locator('.mf-inbox').waitFor()
      await work(page, click, url)
      assert.deepEqual(errors, [])
    } finally { await browser.close() }
  } finally {
    clearTimeout(timer)
    if (host.exitCode === null) host.kill('SIGTERM')
    const force = setTimeout(() => host.kill('SIGKILL'), 8000)
    try { await closed } finally { clearTimeout(force) }
  }
}

test('manual review across a Host restart and a separate Worker draft with a keyless model', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'meshfin-inbox-web-'))
  const env = { ...process.env, MESHFIN_DEMO_HOME: join(dir, 'profile'), TMPDIR: dir }
  const shot = async (page, name) => {
    if (process.env.MESHFIN_PREVIEW) {
      await delay(4200)
      await page.screenshot({ path: join(process.env.MESHFIN_PREVIEW, name + '.png') })
    }
  }
  try {
    await visit(env, true, async (page, click) => {
      await click('新建任务')
      await page.getByLabel('项目', { exact: true }).fill('Meshfin')
      await page.getByLabel('任务标题').fill('验证长会话压缩后能否回查工具结果')
      await page.getByLabel('目标与验收条件').fill('从第 3 条工具记录跳转至第 5 条回复，核实原文与记录顺序。')
      await click('创建任务')
      for (const instruction of ['保留原始时间顺序。', '检查工具返回值。']) {
        await click('补充要求')
        await page.locator('.mf-inbox textarea').fill(instruction)
        await click('补充要求')
      }
      await click('领取任务')
      await click('提交结果草稿')
      await page.locator('.mf-inbox textarea').fill('已核对 5 条原始记录，工具输出与记录顺序一致。')
      await click('提交结果草稿')
      await page.getByRole('button', { name: '验收完成' }).waitFor()
      await shot(page, 'detail')
    })
    await visit(env, false, async (page, click) => {
      const item = page.locator('.mf-inbox .ticket')
      await item.waitFor()
      assert.match(await item.innerText(), /待验收/)
      await page.getByRole('searchbox', { name: '搜索项目或标题' }).fill('Other')
      await page.getByText('暂无任务', { exact: true }).waitFor()
      await page.getByRole('searchbox', { name: '搜索项目或标题' }).fill('')
      await item.click()
      const brief = page.locator('.mf-inbox .brief')
      await brief.getByText('任务记忆 · 2 条补充').waitFor()
      assert.doesNotMatch(await page.locator('.mf-inbox').innerText(), /保留原始时间顺序/)
      await brief.locator('summary').first().click()
      assert.match(await brief.innerText(), /保留原始时间顺序。[\s\S]*检查工具返回值。/)
      await brief.locator('summary').first().click()
      await click('验收完成')
      await page.locator('.mf-inbox .completed').waitFor()
      await page.locator('.mf-inbox .history summary').click()
      await page.locator('.mf-inbox .history article').first().waitFor()
      const snapshot = await page.locator('.mf-inbox .history article').evaluateAll(rows => rows.map(row => ({
        action: row.querySelector('small').textContent.split(' · ')[0], text: row.querySelector('p')?.textContent ?? null,
      })))
      assert.deepEqual(snapshot, JSON.parse(readFileSync(new URL('inbox.expected.json', import.meta.url))))
      await click('返回列表')
      await item.waitFor()
      await click('新建任务')
      await page.getByLabel('项目', { exact: true }).fill('Demo')
      await page.getByLabel('任务标题').fill('检查同一条请求在重启后是否重复执行')
      await page.getByLabel('目标与验收条件').fill('确认只保留一个工单。')
      await click('创建任务')
      await click('返回列表')
      await page.locator('.mf-inbox .pending').waitFor()
      await shot(page, 'list')
      await page.setViewportSize({ width: 390, height: 820 })
      await page.locator('.mf-inbox').waitFor()
      assert.equal(await page.locator('.mf-inbox').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
      await shot(page, 'narrow')
      await page.locator('.mf-inbox .ticket').first().click()
      await page.locator('.mf-inbox .brief summary').click()
      await click('固定约束')
      await page.getByLabel('记录每轮都要遵守的约束').fill('不得修改主工作树')
      await click('固定约束')
      await page.locator('.mf-inbox .brief').getByText('不得修改主工作树').waitFor()
      await page.locator('.mf-inbox .brief summary').click()
      await click('派给 Worker')
      await page.locator('.mf-inbox select').selectOption('Demo')
      await shot(page, 'select')
      await click('确认执行')
      await page.getByText(/模拟模型已生成固定回复/).waitFor({ timeout: 30000 })
      await page.getByRole('button', { name: '验收完成' }).waitFor()
      const history = page.locator('.mf-inbox .history')
      await history.locator('summary').first().click()
      await history.locator('article').first().waitFor()
      assert.doesNotMatch(await page.locator('.mf-inbox').textContent(), /session-|[a-f0-9]{40}|[a-f0-9]{8}-[a-f0-9]{4}-/)
      await history.locator('summary').first().click()
      assert.equal(await page.locator('.mf-inbox').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
      await page.locator('.mf-inbox .verification').getByText('复核通过', { exact: true }).waitFor()
      await page.locator('.mf-inbox .verification').scrollIntoViewIfNeeded()
      await shot(page, 'worker-narrow')
      await page.setViewportSize({ width: 1280, height: 940 })
      await shot(page, 'worker')

      const patch = join(env.MESHFIN_DEMO_HOME, 'state/meshfin-inbox/web/mock.yml')
      const mock = JSON.parse(readFileSync(patch, 'utf8'))
      mock[0].insert[0].config.reply = 'NEEDS_DECISION: 需要保留重复请求的原始记录吗？'
      writeFileSync(patch, JSON.stringify(mock))
      await click('补充要求')
      await page.locator('.mf-inbox textarea').fill('补充重复请求的处理规则。')
      await click('补充要求')
      await page.getByRole('button', { name: '继续执行' }).waitFor()
      assert.equal(await page.locator('.mf-inbox .verification').count(), 0)
      await click('继续执行')
      await page.getByRole('checkbox', { name: /新开会话/ }).check()
      await click('确认执行')
      await click('返回列表')
      const decision = page.locator('.mf-inbox .ticket').filter({ hasText: '需要保留重复请求的原始记录吗？' })
      await decision.waitFor({ timeout: 30000 })
      assert.equal(await page.locator('.mf-inbox .ticket').count(), 2)
      await click('新建任务')
      await page.getByLabel('项目', { exact: true }).fill('Meshfin')
      await page.getByLabel('任务标题').fill('核对训练机与本地的构建结果')
      await page.getByLabel('目标与验收条件').fill('检查两端构建和测试。')
      await click('创建任务')
      await click('领取任务')
      await click('提交结果草稿')
      await page.locator('.mf-inbox textarea').fill('两端构建均已通过，收件箱测试结果一致。')
      await click('提交结果草稿')
      await page.getByRole('button', { name: '验收完成' }).waitFor()
      await click('返回列表')
      await decision.waitFor()
      const list = page.locator('.mf-inbox .ticket')
      assert.equal(await list.count(), 3)
      assert.match(await list.first().innerText(), /需要保留重复请求/)
      await shot(page, 'attention')
      await page.setViewportSize({ width: 390, height: 820 })
      await click('等我处理 2')
      const queue = await list.evaluateAll(items => items.map(item => ({
        title: item.querySelector('b').textContent, preview: item.querySelector('.preview').textContent,
        stage: item.querySelector('.badge').textContent,
      })))
      assert.deepEqual(queue, JSON.parse(readFileSync(new URL('attention.expected.json', import.meta.url))))
      const search = page.locator('.mf-inbox input[type=search]')
      await search.fill('原始记录')
      assert.equal(await list.count(), 1)
      await search.fill('')
      await search.blur()
      const filterLines = await page.locator('.mf-inbox .filters button').evaluateAll(buttons =>
        new Set(buttons.map(button => button.offsetTop)).size)
      assert.equal(filterLines, 1)
      assert.equal(await page.locator('.mf-inbox').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
      await shot(page, 'attention-mobile')
      await decision.click()
      await page.locator('.mf-inbox .focus').getByText('需要保留重复请求的原始记录吗？', { exact: true }).waitFor()
      assert.doesNotMatch(await page.locator('.mf-inbox').innerText(), /NEEDS_DECISION|验收完成|复核通过/)
      await shot(page, 'decision')
      await click('记录决策')
      await page.locator('.mf-inbox textarea').fill('保留原始记录，只创建一个工单。')
      await click('记录决策')
      await page.getByRole('button', { name: '继续执行' }).waitFor()
      await page.locator('.mf-inbox .brief summary').click()
      await page.locator('.mf-inbox .brief').getByText('保留原始记录，只创建一个工单。').waitFor()
      await click('返回列表')
      await list.filter({ hasText: '核对训练机与本地的构建结果' }).click()
      await click('验收完成')
      await page.locator('.mf-inbox .completed').waitFor()
      await click('返回列表')
      await page.getByText('暂时没有需要你处理的任务', { exact: true }).waitFor()
      await click('全部 3')
      assert.equal(await list.count(), 3)

    })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('a real IM waterfall and signed GitHub webhook produce owner-reviewable tasks without starting workers', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'meshfin-inbox-sources-'))
  const home = join(dir, 'profile')
  const env = { ...process.env, MESHFIN_DEMO_HOME: home, TMPDIR: dir }
  const state = join(home, 'state/meshfin-inbox/web')
  const secret = crypto.randomUUID()
  try {
    mkdirSync(state, { recursive: true })
    writeFileSync(join(state, 'github-123456.secret'), secret, { mode: 0o600 })
    writeFileSync(join(state, 'sources.json'), readFileSync(new URL('../sources.example.json', import.meta.url)))
    const feed = join(dir, 'feed.mjs')
    writeFileSync(feed, `
      export const name = 'inbox-test-feed'
      export const inject = ['im', 'webServer']
      export function apply(ctx) {
        let sent = false
        ctx.on('webserver/request', async (_request, _response, next) => {
          if (!sent) {
            sent = true
            for (const [bot, chat, user, text] of [
              ['lark:cli_example', 'oc_example', 'ou_example', '核对长会话压缩后的证据索引'],
              ['qq:123456', 'group_example', 'member_example', '检查训练任务的恢复记录'],
            ]) {
              await ctx.waterfall('im/message', { message: {
                chat: { bot, key: bot + '|' + chat }, key: bot + '|msg1', sender: { id: user, self: false },
                via: 'platform', addressed: true, command: { name: 'ticket', rawInput: ' ' + text },
              } }, async () => ({ kind: 'ignored' }))
            }
          }
          await next()
        })
      }
    `)
    const patch = join(dir, 'feed.yml')
    writeFileSync(patch, JSON.stringify([{ insert: [{ id: 'inbox-test-feed', name: feed }] }]))
    await visit(env, true, async (page, click, url) => {
      const webhook = new URL('/meshfin/hooks/github/123456', url)
      const sender = { id: 987654, type: 'User' }
      const body = JSON.stringify({
        repository: { id: 123456, full_name: 'example/project' }, action: 'opened', sender,
        issue: { number: 42, id: 100, title: '/ticket 修复移动端任务卡片换行', body: '验证 390 像素宽度。', user: sender },
      })
      const send = signature => fetch(webhook, { method: 'POST', body, headers: {
        'content-type': 'application/json', 'x-github-event': 'issues', 'x-hub-signature-256': 'sha256=' + signature,
      } })
      const signature = createHmac('sha256', secret).update(body).digest('hex')
      assert.equal((await send('0'.repeat(64))).status, 401)
      assert.equal((await send(signature)).status, 200)
      assert.equal((await send(signature)).status, 200)
      await click('刷新')
      const items = page.locator('.mf-inbox .ticket')
      await items.nth(2).waitFor()
      assert.equal(await items.count(), 3)
      for (const source of ['GitHub','飞书','QQ']) assert.equal(await items.filter({ hasText: source }).count(), 1)
      assert.equal(await items.locator('.pending').count(), 3)
      if (process.env.MESHFIN_PREVIEW) {
        await delay(4200)
        await page.screenshot({ path: join(process.env.MESHFIN_PREVIEW, 'sources.png') })
      }
      await items.filter({ hasText: 'GitHub' }).click()
      await page.getByText(/example\/project/).waitFor()
      await page.locator('.mf-inbox .history summary').click()
      await page.locator('.mf-inbox .history article').first().waitFor()
      assert.doesNotMatch(await page.locator('.mf-inbox').textContent(), /987654|123456|#42|消息 ID/)
      assert.equal(await page.locator('.mf-inbox .execution').count(), 0)
      await page.setViewportSize({ width: 390, height: 820 })
      assert.equal(await page.locator('.mf-inbox').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
      if (process.env.MESHFIN_PREVIEW) await page.screenshot({ path: join(process.env.MESHFIN_PREVIEW, 'trace.png') })
    }, ['--im', '--patch', patch])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
