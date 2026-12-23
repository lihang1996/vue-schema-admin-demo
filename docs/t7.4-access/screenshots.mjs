#!/usr/bin/env node
/**
 * T7.4 文档截图：启动真实的零售后台（生产预览 + 接口服务）与模拟 CRM（生产预览），用本机 Chrome 截图。
 *
 *   node docs/t7.4-access/screenshots.mjs --out <截图目录> [--retail <仓库根目录>] [--tools <playwright-core 所在目录>]
 *
 * - 接口服务使用一份临时的初始数据，不改动 data/demo.json；截图过程中不提交任何写入。
 * - 两个服务都构建后再启动，截到的是生产页面。
 * - 依赖 playwright-core：装在 --tools 指向的目录里（package.json 所在目录），不进入业务依赖。
 */
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const option = (name, fallback) => {
  const index = argv.indexOf(name)
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback
}
const retail = path.resolve(option('--retail', path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')))
const out = path.resolve(option('--out', path.join(retail, 'docs', 'images')))
const tools = path.resolve(option('--tools', path.join(os.tmpdir(), 'vsa-access-tools')))
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const { chromium } = createRequire(path.join(tools, 'package.json'))('playwright-core')
const PORTS = { api: 7001, retail: 4173, crm: 4180 }
mkdirSync(out, { recursive: true })

const procs = []
async function start(name, command, args, cwd, env, ready) {
  const child = spawn(command, args, { cwd, detached: true, env: { ...process.env, CI: 'true', FORCE_COLOR: '0', NO_COLOR: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  const started = Date.now()
  while (!ready.test(output) && Date.now() - started < 60_000) await new Promise((resolve) => setTimeout(resolve, 100))
  if (!ready.test(output)) throw new Error(`${name} 没有启动：\n${output.slice(-600)}`)
  console.log(`${name} 已启动`)
  procs.push(child)
  return output
}
const stop = async (child) => {
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch {
    // 已退出
  }
  await new Promise((resolve) => setTimeout(resolve, 500))
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function shot(page, file) {
  await sleep(350)
  await page.screenshot({ path: path.join(out, file) })
  console.log(`  ${file}`)
}

async function signInRetail(page, username) {
  await page.goto(`http://localhost:${String(PORTS.retail)}/admin/login.html?next=%2Fadmin%2Fproducts`)
  await page.fill('input[name="username"]', username)
  await page.fill('input[name="password"]', 'demo')
  await page.click('button[type="submit"]')
  await page.locator('h1.vsa-list__title').waitFor()
}

/** 等待字体与图片就绪，避免截到字体切换前的样子。 */
async function settle(page) {
  await page.evaluate(() => document.fonts.ready)
  await sleep(300)
}

const scratch = mkdtempSync(path.join(os.tmpdir(), 'vsa-shots-'))
const dataFile = path.join(scratch, 'demo.json')
try {
  // ── 构建与启动 ─────────────────────────────────────────────
  execFileSync('npm', ['run', 'build'], { cwd: retail, stdio: 'inherit' })
  execFileSync('npm', ['run', 'build'], { cwd: path.join(retail, 'crm'), stdio: 'inherit' })
  execFileSync('node', ['--env-file-if-exists=.env', 'scripts/data.ts', 'init'], { cwd: retail, env: { ...process.env, VSA_DATA_FILE: dataFile }, stdio: 'inherit' })
  await start('接口服务', 'npm', ['run', 'server'], retail, { VSA_DATA_FILE: dataFile }, /接口服务已启动/)
  await start('零售生产预览', 'npm', ['run', 'preview', '--', '--api', `http://127.0.0.1:${String(PORTS.api)}`, '--port', String(PORTS.retail)], retail, {}, /Local:/)
  await start('CRM 生产预览', 'npm', ['run', 'preview', '--', '--port', String(PORTS.crm), '--strictPort', '--host', '127.0.0.1'], path.join(retail, 'crm'), {}, /Local:/)

  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  console.log(`Chrome ${browser.version()}`)
  const errors = []
  const newPage = async (options) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', deviceScaleFactor: 2, ...options })
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    page.on('pageerror', (error) => errors.push(error.message))
    // 只记录 4xx/5xx 的地址与脚本异常；浏览器为没有图标的静态页请求 /favicon.ico 得到的 404 不算页面问题。
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
    })
    page.on('response', (response) => {
      if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) errors.push(`http ${response.status()} ${response.url()}`)
    })
    return page
  }

  try {
    // ── 主管：列表、详情、调整库存 ───────────────────────────
    const page = await newPage()
    await signInRetail(page, 'supervisor')
    await page.locator('tbody tr', { hasText: 'P-1001' }).waitFor()
    await settle(page)
    await shot(page, 'list.png')

    await page.locator('tbody tr', { hasText: 'P-1001' }).locator('.vsa-table__open').click()
    await page.getByRole('heading', { name: '有机燕麦片 500g', level: 1 }).waitFor()
    await page.locator('.vsa-detail__aside').waitFor()
    await settle(page)
    await shot(page, 'detail.png')

    await page.getByRole('button', { name: '调整库存' }).first().click()
    await page.getByRole('dialog').getByText('当前库存').waitFor()
    await page.getByRole('dialog').locator('input[type="number"]').fill('3')
    await page.getByRole('dialog').locator('input[type="text"]').fill('临期促销')
    await page.getByRole('dialog').getByText('调整后预览').waitFor()
    await settle(page)
    await shot(page, 'adjust-stock.png')
    await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })

    // ── 运营：编辑抽屉 ───────────────────────────────────────
    await page.evaluate(() => sessionStorage.clear())
    await signInRetail(page, 'operator')
    await page.locator('tbody tr', { hasText: 'P-1002' }).waitFor()
    await page.locator('tbody tr', { hasText: 'P-1002' }).getByRole('button', { name: /^编辑 / }).click()
    await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).waitFor()
    await settle(page)
    await shot(page, 'edit.png')
    await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.context().close()

    // ── 暗色：商品列表 ───────────────────────────────────────
    const dark = await newPage({ colorScheme: 'dark' })
    await signInRetail(dark, 'supervisor')
    await dark.locator('h1.vsa-list__title').waitFor()
    await dark.locator('tbody tr').first().waitFor()
    await settle(dark)
    await shot(dark, 'dark.png')
    await dark.context().close()

    // ── 手机宽度 ────────────────────────────────────────────
    const mobile = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
    await signInRetail(mobile, 'supervisor')
    await mobile.locator('ul.vsa-cards').waitFor()
    await settle(mobile)
    await shot(mobile, 'mobile.png')
    await mobile.context().close()

    // ── 模拟 CRM：宿主里嵌入的客户管理 ─────────────────────
    const crm = await newPage()
    await crm.goto(`http://127.0.0.1:${String(PORTS.crm)}/`)
    await crm.getByRole('button', { name: '华东销售' }).click()
    await crm.getByRole('heading', { name: '客户跟进' }).waitFor()
    await crm.getByRole('link', { name: '客户管理' }).click()
    await crm.locator('.vsa-app tbody tr').first().waitFor()
    await settle(crm)
    await shot(crm, 'crm.png')
    await crm.locator('.vsa-app tbody tr').first().getByRole('button', { name: /^申请转移 / }).click()
    await crm.getByRole('dialog').getByLabel('组织').waitFor()
    await settle(crm)
    await shot(crm, 'crm-owner.png')
    await crm.context().close()
  } finally {
    await browser.close()
  }
  if (errors.length > 0) {
    console.error('页面报错：\n' + errors.join('\n'))
    process.exitCode = 1
  } else console.log('页面没有报错')
  const before = JSON.parse(readFileSync(dataFile, 'utf8'))
  if (before.workspaces.east.products[0].stock !== 12 || before.workspaces.east.ledger.length !== 0) {
    console.error('截图过程中改动了数据')
    process.exitCode = 1
  } else console.log('截图过程中没有写入：数据仍是初始状态')
} finally {
  for (const child of procs.reverse()) await stop(child)
  rmSync(scratch, { recursive: true, force: true })
}
