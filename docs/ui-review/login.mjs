// 在零售仓库执行 npm run build 后运行。只读取本地构建的登录页，不提交登录。
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const { chromium } = createRequire(new URL('../../crm/package.json', import.meta.url))('playwright-core')
const dir = process.argv[2] ?? 'docs/ui-review/login'
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})
try {
  for (const width of [320, 390, 768, 900, 901, 1120, 1121, 1440]) {
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, colorScheme })
      await page.goto(pathToFileURL(join(process.cwd(), 'dist/login.html')).href)
      await page.getByLabel('账号', { exact: true }).focus()
      const metrics = await page.evaluate(async () => {
        await document.fonts.ready
        const logo = document.querySelector('.brand__mark').getBoundingClientRect()
        const intersects = [...document.querySelectorAll('.brand__name, .brand__lead, .brand__card')].some((el) => {
          const r = el.getBoundingClientRect()
          return r.width && r.right > logo.left && r.left < logo.right && r.top < logo.bottom && r.bottom > logo.top
        })
        const heights = [...document.querySelectorAll('.field input, button.submit')].map((el) => el.getBoundingClientRect().height)
        return { scrollWidth: document.documentElement.scrollWidth, intersects, heights }
      })
      await page.screenshot({ fullPage: true, path: join(dir, 'login-' + width + '-' + colorScheme + '.png') })
      console.log(width, colorScheme, metrics)
      assert.equal(metrics.intersects, false)
      assert.equal(metrics.scrollWidth, width)
      assert.deepEqual(metrics.heights, width < 768 ? [44, 44, 44] : [42, 42, 40])
      await page.close()
    }
  }
} finally {
  await browser.close()
}
