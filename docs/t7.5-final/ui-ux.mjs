#!/usr/bin/env node
/**
 * T7.5 UI/UX 验收：真实浏览器打开零售后台的生产预览，在 1440 / 768 / 390 三种宽度与明暗两种主题下截图，
 * 并做可以自动判断的检查：页面横向溢出、可交互元素缺少可访问名称、抽屉与对话框的焦点归还、键盘路径、页签方向键。
 * 读屏软件的实际朗读无法在这里执行，单独记为未验证；可访问性树快照只作为辅助证据。
 *
 *   node docs/t7.5-final/ui-ux.mjs --out docs/t7.5-final/ui [--tools <playwright-core 目录>]
 */
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const out = path.resolve(option('--out', path.join(demo, 'docs', 't7.5-final', 'ui')))
const tools = path.resolve(option('--tools', path.join(os.tmpdir(), 'vsa-access-tools')))
const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const { chromium } = createRequire(path.join(tools, 'package.json'))('playwright-core')
const PORTS = { api: 7051, web: 4175 }
const WEB = `http://localhost:${String(PORTS.web)}/admin/`
mkdirSync(out, { recursive: true })

const procs = []
async function start(name, command, args, cwd, env, ready) {
  const child = spawn(command, args, { cwd, detached: true, env: { ...process.env, CI: 'true', FORCE_COLOR: '0', NO_COLOR: '1', ...env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', (chunk) => (output += chunk))
  child.stderr.on('data', (chunk) => (output += chunk))
  procs.push(child)
  const started = Date.now()
  while (!ready.test(output) && Date.now() - started < 60_000) await new Promise((resolve) => setTimeout(resolve, 100))
  if (!ready.test(output)) throw new Error(`${name} 没有启动：\n${output.slice(-600)}`)
  console.log(`${name} 已启动`)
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

const results = { viewport: [], keyboard: [], aria: null, errors: [] }
const scratch = mkdtempSync(path.join(os.tmpdir(), 'vsa-ui-'))
const dataFile = path.join(scratch, 'demo.json')
try {
  // 生产构建 + 临时初始数据；截图过程不提交任何写入
  await new Promise((resolve) => {
    const child = spawn('npm', ['run', 'build'], { cwd: demo, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    child.stdout.on('data', (d) => (output += d))
    child.stderr.on('data', (d) => (output += d))
    child.on('exit', (code) => {
      console.log('build', code === 0 ? '完成' : `失败：${output.slice(-400)}`)
      resolve()
    })
  })
  await new Promise((resolve) => {
    const child = spawn('node', ['--env-file-if-exists=.env', 'scripts/data.ts', 'init'], { cwd: demo, env: { ...process.env, VSA_DATA_FILE: dataFile }, stdio: ['ignore', 'pipe', 'pipe'] })
    child.on('exit', resolve)
  })
  const apiProc = await start('接口服务', 'npm', ['run', 'server'], demo, { VSA_DATA_FILE: dataFile, VSA_PORT: String(PORTS.api) }, /接口服务已启动/)
  const webProc = await start('生产预览', 'npm', ['run', 'preview', '--', '--api', `http://127.0.0.1:${String(PORTS.api)}`, '--port', String(PORTS.web)], demo, {}, /Local:/)

  const browser = await chromium.launch({ executablePath: chrome, headless: true })
  console.log(`Chrome ${browser.version()}`)
  const settle = async (page) => {
    await page.evaluate(() => document.fonts.ready)
    await sleep(350)
  }
  const shot = async (page, name) => {
    await settle(page)
    await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: true })
    console.log(`  ${name}.png`)
  }
  const signIn = async (page, username, next = '/admin/products') => {
    await page.goto(`${WEB}login.html?next=${encodeURIComponent(next)}`)
    await page.fill('input[name="username"]', username)
    await page.fill('input[name="password"]', 'demo')
    await page.click('button[type="submit"]')
    await page.locator('h1.vsa-list__title, h1.vsa-detail__title').first().waitFor()
  }
  /** 可以自动判断的布局检查：文档横向溢出、越过视口右边界的可见元素、缺少可访问名称的按钮与链接。 */
  const layout = (page) =>
    page.evaluate(() => {
      const doc = document.documentElement
      const overflow = doc.scrollWidth - doc.clientWidth
      const width = window.innerWidth
      const visible = (el) => {
        const r = el.getBoundingClientRect()
        const style = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'
      }
      const clipped = (el) => {
        // 元素在某个 overflow 不是 visible 的祖先里被裁掉，不算页面溢出
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const s = getComputedStyle(p)
          if (s.overflowX !== 'visible') return true
        }
        return false
      }
      const beyond = [...document.querySelectorAll('.vsa-app *')].filter((el) => {
        if (!visible(el) || clipped(el)) return false
        return el.getBoundingClientRect().right > width + 1
      })
      const nameOf = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim()
      const unnamed = [...document.querySelectorAll('.vsa-app button, .vsa-app a, .vsa-app input, .vsa-app select, .vsa-app textarea')].filter(
        (el) => visible(el) && el.getAttribute('type') !== 'hidden' && nameOf(el) === '' && !el.getAttribute('aria-labelledby') && !(el.labels && el.labels.length > 0),
      )
      return {
        overflow,
        beyond: beyond.slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0] ?? ''}`),
        unnamed: unnamed.slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0] ?? ''}`),
      }
    })
  const record = (page, viewport, scheme, screen, extra = {}) => {
    const entry = { viewport, scheme, screen, ...extra }
    results.viewport.push(entry)
    const ok = entry.overflow <= 0 && entry.beyond.length === 0 && entry.unnamed.length === 0
    console.log(`${ok ? '通过' : '注意'}  ${viewport} ${scheme} ${screen}：横向溢出 ${String(entry.overflow)}px；越界 ${String(entry.beyond.length)}；无名称 ${String(entry.unnamed.length)}${entry.beyond.length ? `（${entry.beyond.join('、')}）` : ''}${entry.unnamed.length ? `（${entry.unnamed.join('、')}）` : ''}`)
  }

  for (const [label, viewport] of [['1440', { width: 1440, height: 960 }], ['768', { width: 768, height: 1024 }], ['390', { width: 390, height: 844 }]]) {
    for (const scheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', colorScheme: scheme, deviceScaleFactor: 1 })
      const page = await context.newPage()
      page.setDefaultTimeout(15_000)
      page.on('pageerror', (error) => results.errors.push(`${label} ${scheme} pageerror: ${error.message}`))
      page.on('console', (message) => {
        if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) results.errors.push(`${label} ${scheme} console: ${message.text()}`)
      })
      // 主管：列表、筛选栏、详情、调整库存
      await signIn(page, 'supervisor')
      await page.locator('ul.vsa-cards, tbody tr').first().waitFor()
      await shot(page, `list-${label}-${scheme}`)
      record(page, label, scheme, '商品列表', await layout(page))
      const dark = await page.locator('.vsa-app').evaluate((el) => getComputedStyle(el).getPropertyValue('--vsa-bg').trim())
      if (label === '1440') console.log(`   --vsa-bg = ${dark}`)

      await page.locator('.vsa-list__toggle').click()
      await page.getByRole('search', { name: '筛选条件' }).waitFor()
      await shot(page, `filter-${label}-${scheme}`)
      record(page, label, scheme, '筛选栏展开', await layout(page))

      await page.locator('tbody tr .vsa-table__open, li.vsa-card .vsa-card__title').first().click()
      await page.getByRole('heading', { name: '有机燕麦片 500g', level: 1 }).waitFor()
      await shot(page, `detail-${label}-${scheme}`)
      record(page, label, scheme, '商品详情', await layout(page))

      await page.getByRole('button', { name: '调整库存' }).first().click()
      await page.getByRole('dialog').getByText('当前库存').waitFor()
      await page.getByRole('dialog').locator('input[type="number"]').fill('3')
      await shot(page, `adjust-${label}-${scheme}`)
      record(page, label, scheme, '调整库存对话框', await layout(page))
      await page.getByRole('dialog').getByRole('button', { name: '取消' }).click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })

      // 运营：编辑抽屉与表单错误提示
      await page.evaluate(() => sessionStorage.clear())
      await signIn(page, 'operator', '/admin/products')
      await page.locator('li.vsa-card, tbody tr').nth(1).waitFor()
      const row = page.locator('tbody tr, li.vsa-card').filter({ hasText: 'P-1002' })
      await row.getByRole('button', { name: /^编辑 / }).click()
      await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).waitFor()
      await settle(page)
      await shot(page, `edit-${label}-${scheme}`)
      record(page, label, scheme, '编辑抽屉', await layout(page))
      if (label === '1440') {
        // 校验错误：清空必填项后保存，全部错误一起显示
        await page.getByRole('dialog').getByLabel('商品名称').fill('')
        await page.getByRole('dialog').locator('input[inputmode="decimal"]').fill('49.905')
        await page.getByRole('dialog').getByRole('button', { name: '保存', exact: true }).click()
        await page.getByText(/处需要修改/).waitFor()
        await shot(page, `edit-errors-${label}-${scheme}`)
        record(page, label, scheme, '编辑抽屉的校验错误', await layout(page))
      }
      await page.getByRole('dialog').getByRole('button', { name: '取消', exact: true }).click()
      if (await page.getByText('放弃未保存的更改？').count()) await page.getByRole('button', { name: '放弃更改' }).click()
      await page.getByRole('dialog').waitFor({ state: 'hidden' })
      await context.close()
    }
  }

  // ── 键盘与焦点（1440，浅色）────────────────────────────────
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', colorScheme: 'light' })
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    await signIn(page, 'operator')
    await page.locator('tbody tr').first().waitFor()
    const step = (name, ok, detail = '') => {
      results.keyboard.push({ name, ok, detail })
      console.log(`${ok ? '通过' : '失败'}  ${name}${detail ? `：${detail}` : ''}`)
    }
    // 页签：方向键移动并切换
    const tabs = page.getByRole('tab')
    await tabs.first().focus()
    await page.keyboard.press('ArrowRight')
    await sleep(300)
    step('页签方向键：ArrowRight 切到第二个页签并移动焦点', (await tabs.nth(1).getAttribute('aria-selected')) === 'true' && (await page.evaluate(() => document.activeElement?.getAttribute('role'))) === 'tab', `view=${new URL(page.url()).searchParams.get('view')}`)
    await page.keyboard.press('Home')
    await sleep(300)
    step('页签方向键：Home 回到第一个页签', (await tabs.first().getAttribute('aria-selected')) === 'true')
    const panelId = await tabs.first().getAttribute('aria-controls')
    step('页签通过 aria-controls 指向存在的 tabpanel', (await page.locator(`[id="${panelId ?? ''}"][role="tabpanel"]`).count()) === 1)

    // 编辑抽屉：回车打开、焦点进入、Tab 困在弹层内、Esc 关闭后焦点回到触发按钮
    const trigger = page.locator('tbody tr').first().getByRole('button', { name: /^编辑 / })
    await trigger.focus()
    await page.keyboard.press('Enter')
    await page.getByRole('dialog').waitFor()
    await sleep(300)
    const firstFocus = await page.evaluate(() => document.activeElement?.getAttribute('id') ?? document.activeElement?.tagName)
    step('回车打开编辑抽屉，焦点进入第一个可编辑项', firstFocus !== 'BODY' && firstFocus !== 'BUTTON', `焦点在 ${String(firstFocus)}`)
    let trapped = true
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab')
      if (!(await page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))))) {
        trapped = false
        break
      }
    }
    step('Tab 键在抽屉内循环，不会跑到页面后面', trapped)
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await sleep(200)
    step('Esc 关闭抽屉后焦点回到触发行内的编辑按钮', await trigger.evaluate((el) => el === document.activeElement))

    // 有未保存更改时 Esc 先确认
    await trigger.click()
    await page.getByRole('dialog').getByLabel('商品名称').waitFor()
    await page.getByRole('dialog').getByLabel('商品名称').fill('改了但没保存')
    await page.keyboard.press('Escape')
    await page.getByText('放弃未保存的更改？').waitFor()
    step('有未保存更改时 Esc 弹出确认，而不是直接关闭', true)
    await page.getByRole('button', { name: '继续编辑' }).click()
    await sleep(200)
    step('选择继续编辑后抽屉仍在，草稿保留', (await page.getByRole('dialog').getByLabel('商品名称').inputValue()) === '改了但没保存')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '放弃更改' }).click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })

    // 可访问性树快照：辅助证据，不是读屏软件的实测
    await page.locator('.vsa-app').first().ariaSnapshot().then((snapshot) => {
      results.aria = snapshot
      writeFileSync(path.join(out, 'aria-snapshot-list.yml'), `${snapshot}\n`)
      console.log('  aria-snapshot-list.yml（可访问性树快照）')
    })
    await context.close()
  }

  if (results.errors.length) {
    console.error('页面报错：\n' + results.errors.join('\n'))
    process.exitCode = 1
  } else console.log('页面没有报错')
  const before = JSON.parse(readFileSync(dataFile, 'utf8')).workspaces.east
  if (before.products[0].stock !== 12 || before.ledger.length !== 0) {
    console.error('验收过程中改动了数据')
    process.exitCode = 1
  } else console.log('验收过程中没有写入：数据仍是初始状态')
  const flagged = results.viewport.filter((entry) => entry.overflow > 0 || entry.beyond.length > 0 || entry.unnamed.length > 0)
  writeFileSync(path.join(out, 'ui-report.json'), `${JSON.stringify({ browser: browser.version(), flagged, ...results }, null, 2)}\n`)
  console.log(`\n布局检查 ${String(results.viewport.length)} 组，需要复核 ${String(flagged.length)} 组；键盘与焦点 ${String(results.keyboard.filter((k) => k.ok).length)}/${String(results.keyboard.length)} 通过`)
  await browser.close()
} finally {
  for (const proc of procs.reverse()) await stop(proc)
  rmSync(scratch, { recursive: true, force: true })
}
