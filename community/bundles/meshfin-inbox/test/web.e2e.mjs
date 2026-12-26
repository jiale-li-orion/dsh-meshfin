/** Real profile, authenticated browser and local owner. Requires the built CLI and Web assets. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir, hostname } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const { chromium } = createRequire(join(root, 'apps/web/package.json'))('playwright')
const launcher = join(root, 'community/inbox.sh')

async function visit(env, firstBoot, work) {
  const host = spawn('bash', [launcher, '--demo', '--port', '0', '--no-open'],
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
      await click('账号菜单')
      await page.getByRole('menuitem', { name: '设置', exact: true }).click()
      await page.getByText('任务收件箱', { exact: true }).first().click()
      await page.locator('.mf-inbox').waitFor()
      await work(page, click)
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
      await click('验收完成')
      await page.locator('.mf-inbox .completed').waitFor()
      const snapshot = await page.locator('.mf-inbox article').evaluateAll(rows => rows.map(row => ({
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
      await click('派给 Worker')
      await page.locator('.mf-inbox select').selectOption('Demo')
      await shot(page, 'select')
      await click('确认执行')
      await page.getByText(/模拟模型已生成固定回复/).waitFor({ timeout: 30000 })
      await page.getByRole('button', { name: '验收完成' }).waitFor()
      assert.match(await page.locator('.mf-inbox .execution').innerText(), /session-/)
      assert.equal(await page.locator('.mf-inbox').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true)
      await shot(page, 'worker-narrow')
      await page.setViewportSize({ width: 1280, height: 940 })
      await shot(page, 'worker')

    })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
