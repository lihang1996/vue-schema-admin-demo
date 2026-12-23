#!/usr/bin/env node
/**
 * T7.5 浏览器交互性能基线（只记录，不设阈值）：在零售后台的生产预览上，用本机 Chrome 的无头模式测量
 *   - 列表首次绘制：从打开页面到第一行记录出现
 *   - 筛选查询：从点击「查询」到列表总数更新
 *   - 打开编辑抽屉：从点击行内「编辑」到抽屉里第一个输入框获得焦点
 * 各 20 次，记录 P50 / P95。环境是无头浏览器与本机接口，数值只用于以后的增量对比。
 *
 *   node docs/t7.5-final/perf.mjs --out docs/t7.5-final/perf.json
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const option = (name, fallback) => {
  const index = argv.indexOf(name)
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback
}
const demo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = path.resolve(option('--out', path.join(demo, 'docs', 't7.5-final', 'perf.json')))
const tools = path.resolve(option('--tools', path.join(os.tmpdir(), 'vsa-access-tools')))
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const { chromium } = createRequire(path.join(tools, 'package.json'))('playwright-core')
const PORTS = { api: 7052, web: 4176 }
const WEB = `http://localhost:${String(PORTS.web)}/admin/`
const RUNS = 20
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const quantiles = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b)
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
  return { runs: sorted.length, p50: Math.round(at(0.5)), p95: Math.round(at(0.95)), min: Math.round(sorted[0] ?? 0), max: Math.round(sorted.at(-1) ?? 0) }
}

const procs = []
async function start(name, command, args, env, ready) {
  const child = spawn(command, args, { cwd: demo, detached: true, env: { ...process.env, CI: 'true', FORCE_COLOR: '0', NO_COLOR: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  procs.push(child)
  const started = Date.now()
  while (!ready.test(output) && Date.now() - started < 60_000) await sleep(100)
  if (!ready.test(output)) throw new Error(`${name} 没有启动：\n${output.slice(-400)}`)
}
const scratch = mkdtempSync(path.join(os.tmpdir(), 'vsa-perf-'))
const dataFile = path.join(scratch, 'demo.json')
try {
  await new Promise((resolve) => {
    const child = spawn('node', ['--env-file-if-exists=.env', 'scripts/data.ts', 'init'], { cwd: demo, env: { ...process.env, VSA_DATA_FILE: dataFile }, stdio: 'ignore' })
    child.on('exit', resolve)
  })
  await start('接口服务', 'npm', ['run', 'server'], { VSA_DATA_FILE: dataFile, VSA_PORT: String(PORTS.api) }, /接口服务已启动/)
  await start('生产预览', 'npm', ['run', 'preview', '--', '--api', `http://127.0.0.1:${String(PORTS.api)}`, '--port', String(PORTS.web)], {}, /Local:/)
  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', colorScheme: 'light' })
  // 登录一次拿到令牌，注入每个新标签页的 sessionStorage（它按标签页隔离，不能靠预热页面共享）
  const login = await fetch(`http://127.0.0.1:${String(PORTS.api)}/api/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'operator', password: 'demo' }) })
  const auth = await login.json()
  await context.addInitScript(({ token, workspace }) => {
    sessionStorage.setItem('vsa-demo.token', token)
    sessionStorage.setItem('vsa-demo.workspace', workspace)
  }, { token: String(auth.token), workspace: String(auth.session.workspace) })
  // 预热：让静态资源进入浏览器缓存
  const warm = await context.newPage()
  await warm.goto(`${WEB}products`)
  await warm.locator('tbody tr').first().waitFor()
  await warm.close()

  const firstPaint = []
  const query = []
  const drawer = []
  for (let i = 0; i < RUNS; i++) {
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    // 列表首次绘制
    const t0 = performance.now()
    await page.goto(`${WEB}products`)
    await page.locator('tbody tr').first().waitFor()
    firstPaint.push(performance.now() - t0)
    // 筛选查询：条件交替，确保总数每次都变化
    const keyword = i % 2 === 0 ? '咖啡' : '燕麦'
    await page.locator('.vsa-list__toggle').click()
    const input = page.getByRole('search', { name: '筛选条件' }).getByLabel('商品名称')
    await input.fill(keyword)
    const before = await page.locator('.vsa-list__count').innerText()
    const t1 = performance.now()
    await page.getByRole('button', { name: '查询' }).click()
    await page.waitForFunction((prev) => document.querySelector('.vsa-list__count')?.textContent?.trim() !== prev && !document.querySelector('.vsa-table[aria-busy="true"]'), before)
    query.push(performance.now() - t1)
    // 打开编辑抽屉
    const trigger = page.locator('tbody tr').first().getByRole('button', { name: /^编辑 / })
    const t2 = performance.now()
    await trigger.click()
    await page.getByRole('dialog').locator('input:not([readonly]):not([disabled])').first().evaluate((el) => el === document.activeElement)
    drawer.push(performance.now() - t2)
    await page.close()
  }
  const result = { browser: browser.version(), headless: true, viewport: '1440 × 960', backend: '本机接口服务（JSON 文件，8 条记录）', 首次绘制到第一行_ms: quantiles(firstPaint), 筛选查询到列表更新_ms: quantiles(query), 打开编辑抽屉到获得焦点_ms: quantiles(drawer) }
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`)
  console.log(JSON.stringify(result, null, 2))
  await browser.close()
} finally {
  for (const proc of procs.reverse()) {
    try {
      process.kill(-proc.pid, 'SIGTERM')
    } catch {
      // 已退出
    }
  }
  await sleep(400)
  rmSync(scratch, { recursive: true, force: true })
}
