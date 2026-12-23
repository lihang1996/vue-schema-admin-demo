/** 在 CRM 已安装的 tgz 上构建独立的 50 行 × 12 业务列样本，执行 node perf.mjs。 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const root = mkdtempSync(join(import.meta.dirname, '.perf-'))
const config = { root, configFile: false, logLevel: 'error' }
let browser, server
try {
  writeFileSync(join(root, 'index.html'), '<!doctype html><meta charset="utf-8"><div id="app"></div><script type="module" src="/main.js"></script>')
  writeFileSync(join(root, 'main.js'), `
    import { defineResource } from '@lh199.123/vue-schema-admin'
    import { createAdminApp } from '@lh199.123/vue-schema-admin/pages'
    import '@lh199.123/vue-schema-admin/style.css'
    const fields = [{id: 'id', kind: 'id', label: '编号'}, ...Array.from({length: 11}, (_, i) => ({
      id: 'f' + i, kind: 'text', label: '字段' + i, ...(i === 0 ? {filter: {op: 'contains'}} : {})
    }))]
    const rows = Array.from({length: 50}, (_, i) => Object.fromEntries(fields.map(f => [f.id, f.id + i])))
    const model = defineResource({
      id: 'bench', label: '性能样本', identity: 'id', provider: 'bench', menu: {path: '/bench'}, fields,
      actions: [{id:'archive', scope:'batch', label:'归档', ability:'archive'}]
    })
    window.calls = {list: 0}
    const provider = {
      async list() { window.calls.list++; return {rows, total: rows.length} },
      async getOne(id) { return {record: rows.find(r => r.id === id), version: '1'} },
      async update() {}, actions: {async archive() {}}
    }
    createAdminApp({
      config: {title: '性能测试', pageSize: 50},
      models: {'/model/bench/model.ts': {default: model}},
      providers: {'/app/api/bench.ts': {default: provider}},
      session: {async load() {return {user: {id:'u', name:'样本'}, abilities:['archive']}}}
    }).mount(document.querySelector('#app'))
  `)
  await build(config)
  server = await preview({ ...config, preview: { port: 0, host: '127.0.0.1' } })
  browser = await chromium.launch({channel: 'chrome'})
  const page = await browser.newPage({viewport: {width: 1920, height: 1080}})
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message) })
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('tbody tr').nth(49).waitFor({state: 'attached'})
  assert.equal(await page.locator('tbody tr').count(), 50)
  assert.equal(await page.locator('tbody tr').first().locator('td').count(), 14) // 选择与操作另算
  assert.equal(await page.evaluate(() => window.calls.list), 1)
  const samples = {filter: [], select: [], form: []}
  // 在页面时钟上记录 DOM 点击到目标状态就绪后两帧，预热 3 轮。
  async function measure(key, trigger, ready, warm) {
    await trigger.evaluate(el => { window.started = performance.now(); el.click() })
    await ready.waitFor()
    const ms = await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - window.started)))))
    if (!warm) samples[key].push(Math.round(ms))
  }
  const filter = page.locator('.vsa-list__toggle')
  const row = page.locator('tbody input[type=checkbox]').first()
  const edit = page.locator('tbody button[aria-label^="编辑"]').first()
  const dialog = page.getByRole('dialog')
  for (let i = -3; i < 20; i++) {
    await measure('filter', filter, page.locator('[id^="vsa-filters-"] input').first(), i < 0)
    await filter.click()
    await measure('select', row, page.locator('.vsa-batch'), i < 0)
    await row.uncheck()
    await measure('form', edit, dialog.locator('input:focus'), i < 0)
    await dialog.getByRole('button', {name:'取消', exact:true}).click()
    await dialog.waitFor({state: 'hidden'})
  }
  assert.deepEqual(errors, [])
  const stats = Object.fromEntries(Object.entries(samples).map(([k, values]) => {
    const sorted = [...values].sort((a,b) => a-b)
    return [k, {p50: sorted[9], p95: sorted[18], samples: values}]
  }))
  const report = {chrome:browser.version(), cpu:cpus()[0].model, rows:50, columns:12, listCalls:1,
    mode:'production, local provider, 1920×1080, ms, nearest rank', stats}
  writeFileSync(join(import.meta.dirname, '../docs/recheck/perf.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(report)
} finally {
  await browser?.close()
  await server?.close()
  rmSync(root, {recursive:true, force:true})
}
