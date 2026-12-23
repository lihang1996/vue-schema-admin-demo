// 单独运行 npm run test:ui。在生产预览中检查真实渲染，使用本地模拟账号，不保存转移申请。
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const dir = process.env.CRM_UI_EVIDENCE ?? '../docs/ui-review/controls'
mkdirSync(dir, { recursive: true })

function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+/g).slice(0, 3).map((part) => {
    const n = Number(part) / 255
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

async function checkControl(control, width) {
  const style = await control.evaluate((el) => {
    const cs = getComputedStyle(el)
    const box = el.getBoundingClientRect()
    return {
      height: box.height, left: box.left, right: box.right, radius: cs.borderRadius,
      appearance: cs.appearance, padding: cs.paddingRight, position: cs.backgroundPosition,
      arrow: cs.backgroundImage, text: cs.color, surface: cs.backgroundColor,
    }
  })
  assert(style.left >= 0 && style.right <= width)
  assert.equal(style.appearance, 'none')
  assert.equal(style.height, width < 768 ? 44 : 42)
  assert.equal(style.radius, '10px')
  assert.equal(style.padding, '36px')
  assert.match(style.position, /12px/)
  assert.match(style.arrow, /svg/)
  const [low, high] = [luminance(style.text), luminance(style.surface)].sort((a, b) => a - b)
  const ratio = (high + 0.05) / (low + 0.05)
  assert(ratio >= 4.5, '下拉框文字与背景对比度不足')
  return ratio.toFixed(2)
}

async function checkPage(browser, base, width, colorScheme) {
  const page = await browser.newPage({
    viewport: { width, height: width === 1440 ? 960 : 844 }, colorScheme, reducedMotion: 'reduce',
  })
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const text = (label) => page.getByText(label, { exact: true }).first()
  const shot = (name, el = page) => el.screenshot({
    animations: 'disabled', path: join(dir, name + '-' + width + '-' + colorScheme + '.png'),
  })
  await page.goto(base)
  await text('华东销售').click()
  await text('客户管理').click()
  await text('00123').waitFor()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert(await page.locator('.top button').evaluateAll((buttons) =>
    buttons.every((el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)))
  await shot('01-list')
  await text('申请转移').click()
  const group = page.getByRole('combobox', { name: '组织', exact: true })
  const member = page.getByRole('combobox', { name: '负责人', exact: true })
  await group.focus()
  await page.keyboard.press('Tab')
  assert(await member.evaluate((el) => el === document.activeElement && getComputedStyle(el).boxShadow !== 'none'))
  const ratio = await checkControl(member, width)
  await checkControl(group, width)
  await shot('02-select')
  await shot('03-field', page.locator('.vsa-field').filter({ has: member }))
  await group.selectOption({ label: '销售二组' })
  assert.equal(await member.inputValue(), '')
  await text('保存').click()
  await text('负责人必填').waitFor()
  assert.equal(await member.getAttribute('aria-required'), 'true')
  assert.equal(await member.getAttribute('aria-invalid'), 'true')
  assert(await member.evaluate((el) => {
    const message = el.closest('.vsa-field').querySelector('.vsa-field__error')
    return el === document.activeElement && getComputedStyle(el).borderColor === getComputedStyle(message).color &&
      el.getAttribute('aria-describedby').split(' ').includes(message.id)
  }))
  await shot('04-error')
  await member.selectOption({ label: '沈遥' })
  await text('负责人必填').waitFor({ state: 'hidden' })
  await page.emulateMedia({ forcedColors: 'active' })
  assert(await member.evaluate((el) => {
    const cs = getComputedStyle(el)
    return cs.appearance === 'auto' && cs.backgroundImage === 'none'
  }))
  assert.deepEqual(errors, [])
  await page.close()
  console.log(width, colorScheme, '文字对比度', ratio, 'PASS')
}

const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  })
  console.log('Chrome', browser.version())
  for (const width of [1440, 768, 390, 320]) {
    for (const scheme of ['light', 'dark']) await checkPage(browser, server.resolvedUrls.local[0], width, scheme)
  }
} finally {
  await browser?.close()
  await server.close()
}
