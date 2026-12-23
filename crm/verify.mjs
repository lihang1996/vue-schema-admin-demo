import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { mkdirSync, existsSync } from 'node:fs'
const dir = process.env.CRM_EVIDENCE ?? '../docs/recheck/crm'
mkdirSync(dir, { recursive: true })
assert(!existsSync('node_modules/fastify'))
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const base = server.resolvedUrls.local[0]
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  page.setDefaultTimeout(3500)
  console.log('Chrome', browser.version())
  const errors = [],
    urls = [],
    patches = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    urls.push(r.url())
    if (r.method() === 'PATCH') patches.push(r.postDataJSON())
  })
  const text = (name) => page.getByText(name, { exact: true }).first()
  const click = (name) => text(name).click()
  const shot = (name) => page.screenshot({ animations: 'disabled', path: dir + '/' + name + '.png' })
  const style = () =>
    page
      .locator('.top')
      .evaluate((el) =>
        ['color', 'backgroundColor', 'height', 'fontFamily'].map((k) => getComputedStyle(el)[k]),
      )
  try {
    await page.goto(base)
    await click('华东销售')
    await text('客户跟进').waitFor()
    const before = await style()
    await click('客户名册')
    await text('客户名册 · 43').waitFor()
    assert(!urls.some((url) => url.includes('/Embedded-')))
    await shot('directory')
    console.log('N01 standalone CRM directory: 43 rows, no pages chunk')
    await click('客户管理')
    await text('00123').waitFor()
    assert.deepEqual(await style(), before)
    await page.locator('.vsa-app').getByText('林青', { exact: true }).first().waitFor()
    await shot('customers')
    await click('申请转移')
    const draftOwner = page.locator('select[aria-label="负责人"]')
    await draftOwner.selectOption('a2')
    await text('有未保存的更改').waitFor()
    await page.goBack()
    await text('继续编辑').waitFor()
    await shot('back-guard')
    await click('继续编辑')
    await page.waitForURL('**#/customers')
    assert.equal(await draftOwner.inputValue(), 'a2')
    await text('切换账号').evaluate((el) => el.click())
    await click('继续编辑')
    assert.equal(await draftOwner.inputValue(), 'a2')
    // 弹层会遮住导航，模拟宿主菜单的路由调用。
    await text('工作台').evaluate((el) => el.click())
    await click('继续编辑')
    assert.equal(await draftOwner.inputValue(), 'a2')
    await text('工作台').evaluate((el) => el.click())
    await click('放弃更改')
    await text('客户跟进').waitFor()
    assert.equal(patches.length, 0)
    await click('客户管理')
    await text('00123').waitFor()
    console.log('host back & navigation: cancel retains owner, discard exits PASS')
    await click('筛选')
    await page.getByLabel('客户名称').first().fill('合作客户')
    await click('查询')
    await text('共 41 条').waitFor()
    await click('2')
    await text('222').waitFor()
    assert(urls.some((s) => s.includes('offset=20&limit=20&name=' + encodeURIComponent('合作客户'))))
    await click('申请转移')
    const owner = page.locator('select[aria-label="负责人"]')
    await page.locator('select[aria-label="组织"]').selectOption({ label: '销售二组' })
    assert.equal(await owner.inputValue(), '')
    await click('保存')
    await text('负责人必填').waitFor()
    assert.equal(patches.length, 0)
    await owner.selectOption('b1')
    await owner.blur()
    await text('负责人必填').waitFor({ state: 'hidden' })
    await shot('owner')
    await click('保存')
    await text('林青 → 沈遥 · 待审批').waitFor()
    assert.deepEqual(patches, [{ owner: 'b1', version: '1' }])
    await click('返回客户列表')
    await text('222').waitFor()
    await text('共 41 条').waitFor()
    console.log('offset/limit, organization validation, approval and return PASS')
    assert(
      urls.filter((s) => s.includes('offset=20&limit=20&name=' + encodeURIComponent('合作客户'))).length >= 2,
    )
    await click('工作台')
    await text('客户跟进').waitFor()
    assert.equal(await page.locator('.vsa-app').count(), 0)
    assert.deepEqual(await style(), before)
    await click('切换账号')
    await click('华东销售')
    await click('客户管理')
    await click('华东 · 云杉商贸')
    await page.locator('h1.vsa-detail__title', { hasText: '云杉商贸' }).waitFor()
    await page.locator('.vsa-detail').waitFor()
    assert(urls.some((s) => s.endsWith('/customers/00123')))
    await page.goBack()
    await click('华东 · 远帆物流')
    await page.locator('.vsa-detail').waitFor()
    assert(urls.some((s) => s.endsWith('/customers/123')))
    await page.locator('h1.vsa-detail__title', { hasText: '远帆物流' }).waitFor()
    await page.route(
      '**/crm-api/session',
      (route) =>
        route.continue({ headers: { ...route.request().headers(), authorization: 'Bearer expired' } }),
      { times: 1 },
    )
    await click('检查会话')
    await text('选择演示身份').waitFor()
    await page.evaluate(() => {
      window.leak = false
      new MutationObserver((records) => {
        for (const r of records)
          for (const n of r.addedNodes) if (n.textContent.includes('华东 ·')) window.leak = true
      }).observe(document.body, { childList: true, subtree: true })
    })
    await click('华南外包（只读）')
    await click('客户管理')
    await text('华南 · 云杉商贸').waitFor()
    assert.equal(await page.getByText('申请转移').count(), 0)
    await click('华南 · 云杉商贸')
    await page.locator('.vsa-detail').waitFor()
    await page.locator('h1.vsa-detail__title', { hasText: '华南' }).waitFor()
    assert.equal(await text('编辑').count(), 0)
    assert.equal(await page.evaluate(() => window.leak), false)
    await shot('guest')
    console.log('distinct IDs, expired session and identity isolation PASS')
    await click('客户名册')
    await text('客户名册 · 43').waitFor()
    assert.deepEqual(await style(), before)
    // 旧身份列表响应晚于新身份返回，也不能更新宿主。
    await click('切换账号')
    await click('华东销售')
    const delayed = await Promise.all([
      page.waitForRequest('**/crm-api/customers?*'),
      (async () => {
        await page.route(
          '**/crm-api/customers?*',
          async (route) => {
            const response = await route.fetch()
            await new Promise((resolve) => setTimeout(resolve, 600))
            await route.fulfill({ response }).catch(() => {})
          },
          { times: 1 },
        )
        await click('客户管理')
      })(),
    ])
    assert(delayed[0].url().includes('offset=0'))
    await click('切换账号')
    await click('华南外包（只读）')
    await click('客户管理')
    await text('华南 · 云杉商贸').waitFor()
    await page.waitForTimeout(750)
    assert.equal(await page.evaluate(() => window.leak), false)
    assert.deepEqual(errors, [])
    console.log('unmount, repeated login and delayed response PASS')
  } catch (e) {
    console.error(page.url(), (await page.locator('body').innerText()).slice(-410), errors, urls.slice(-4))
    throw e
  }
  for (const role of ['sales', 'guest']) {
    const api = base + 'crm-api/'
    const session = await (await fetch(api + 'session?role=' + role, { method: 'POST' })).json()
    const headers = { Authorization: 'Bearer ' + session.key }
    for (const path of ['customers?offset=0&limit=20', 'customers/00123', 'customers/123', 'export']) {
      const response = await fetch(api + path, { headers })
      assert.equal(response.status, 200)
      const body = await response.text()
      assert(!/138\d{8}/.test(body))
      assert(body.includes('138****'))
      assert.match(response.headers.get('cache-control'), /no-store/)
    }
    const write = (body) =>
      fetch(api + 'customers/00123', { method: 'PATCH', headers, body: JSON.stringify(body) })
    assert.equal((await write({ owner: 'unknown', version: '1' })).status, role === 'sales' ? 422 : 403)
    assert.equal((await write({ owner: 'a2', version: '1' })).status, role === 'sales' ? 200 : 403)
  }
  console.log('masked HTTP list/detail/export, direct write denial PASS')
} finally {
  await browser?.close()
  await server.close()
}
