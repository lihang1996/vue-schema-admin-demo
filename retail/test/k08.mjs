// K08 库存验收：真实 HTTP 打到真实接口服务（独立进程），对比 HTTP 响应、持久化文件、流水与回执。
// 每组独立测试前通过演示工具重置数据；「结果未知」一组在重启回读与核实过程中不重置。
// 用法：pnpm test:k08 [--report 输出文件]
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = mkdtempSync(path.join(tmpdir(), 'retail-k08-'))
const dataFile = path.join(dir, 'retail.json')
const port = String(7200 + Math.floor(Math.random() * 500))
const base = `http://127.0.0.1:${port}/api/v1`
const results = []
let server = null

// ── 进程与请求 ────────────────────────────────────────────────
async function startServer() {
  server = spawn(process.execPath, ['server.ts'], { cwd: root, env: { ...process.env, PORT: port, DATA_FILE: dataFile, RETAIL_ENV: 'local' }, stdio: ['ignore', 'pipe', 'inherit'] })
  await new Promise((resolve, reject) => {
    server.stdout.on('data', (chunk) => String(chunk).includes('接口服务已启动') && resolve())
    server.once('exit', (code) => reject(new Error(`接口服务退出（${code}）`)))
  })
}
async function stopServer() {
  const exited = new Promise((resolve) => server.once('exit', resolve))
  server.kill('SIGTERM')
  await exited
}

async function call(method, url, { token, workspace, body, operation, signal } = {}) {
  const headers = { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(workspace ? { 'x-workspace': workspace } : {}), ...(operation ? { 'x-operation-id': operation } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }
  const response = await fetch(`${base}${url}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
const login = async (user) => (await call('POST', '/session', { body: { user, password: 'retail-demo' } })).body.token
const reset = () => call('POST', '/_demo/reset', { body: {} })
const disk = () => JSON.parse(readFileSync(dataFile, 'utf8'))
const ledgerOf = (op) => disk().ledger.filter((e) => e.operation === op)
const adjust = (token, op, delta, version, extra = {}) => call('POST', '/products/P-1001/adjustments', { token, operation: op, body: { delta, reason: extra.reason ?? '盘点差异', version }, ...extra })

// ── 断言与记录 ────────────────────────────────────────────────
async function group(name, fn) {
  const checks = []
  const expect = (label, actual, expected) => {
    const ok = JSON.stringify(actual) === JSON.stringify(expected)
    checks.push({ label, ok, actual, expected })
  }
  try {
    await fn(expect)
  } catch (error) {
    checks.push({ label: '执行', ok: false, actual: String(error?.stack ?? error), expected: '无异常' })
  }
  const ok = checks.every((c) => c.ok)
  results.push({ group: name, ok, checks })
  console.log(`${ok ? '✓' : '✗'} ${name}（${checks.filter((c) => c.ok).length}/${checks.length}）`)
  for (const c of checks.filter((c) => !c.ok)) console.log(`    ✗ ${c.label}\n      实际 ${JSON.stringify(c.actual)}\n      期望 ${JSON.stringify(c.expected)}`)
}

const product = (r) => r.body && { stock: r.body.record?.stock, version: r.body.version }
const receiptView = (r) => r && { stock: r.stock, version: r.version, delta: r.delta, before: r.before }

try {
  await startServer()

  await group('正常与阈值：华东 P-1001 12/7 减 3 → 9/8；门槛 15 计 1、门槛 10 计 0', async (expect) => {
    await reset()
    const chen = await login('chen')
    expect('调整前 HTTP', product(await call('GET', '/products/P-1001', { token: chen })), { stock: 12, version: '7' })
    expect('调整前低库存计数（门槛 15）', (await call('GET', '/stats/low-stock', { token: chen })).body, { threshold: 15, count: 1 })
    expect('巡检视图只含启用且低于门槛的商品', (await call('GET', '/products?view=stock-check', { token: chen })).body.rows.map((r) => r.id), ['P-1001'])
    const done = await adjust(chen, 'op_k08_normal_1', -3, '7')
    expect('响应', [done.status, receiptView(done.body)], [201, { stock: 9, version: '8', delta: -3, before: 12 }])
    expect('调整后 HTTP', product(await call('GET', '/products/P-1001', { token: chen })), { stock: 9, version: '8' })
    const saved = disk().products.east['P-1001']
    expect('持久化记录', { stock: saved.stock, version: saved.version }, { stock: 9, version: 8 })
    expect('流水', ledgerOf('op_k08_normal_1').map((e) => [e.delta, e.before, e.after, e.version]), [[-3, 12, 9, 8]])
    expect('回执', receiptView((await call('GET', '/operations/op_k08_normal_1', { token: chen })).body), { stock: 9, version: '8', delta: -3, before: 12 })
    expect('调整后低库存计数（门槛 15）', (await call('GET', '/stats/low-stock', { token: chen })).body.count, 1)

    await reset()
    expect('重置后从全部商品发起：门槛改为 10', (await call('PUT', '/settings/threshold', { token: chen, body: { threshold: 10 } })).body, { threshold: 10, count: 0 })
    expect('门槛 10 时巡检视图为空', (await call('GET', '/products?view=stock-check', { token: chen })).body.total, 0)
    expect('门槛持久化', disk().workspaces.east.threshold, 10)
  })

  await group('幂等与冲突：同键重放只有一条流水；同键改内容被拒；旧版本 409；两个新键争同一版本只有一方成功', async (expect) => {
    await reset()
    const chen = await login('chen')
    const zhou = await login('zhou')
    const burst = await Promise.all(Array.from({ length: 5 }, () => adjust(chen, 'op_k08_same', -3, '7')))
    expect('并发 5 次同键同内容：全部成功', burst.map((r) => r.status).sort(), [200, 200, 200, 200, 201])
    expect('并发回执一致', [...new Set(burst.map((r) => JSON.stringify(receiptView(r.body))))].length, 1)
    const serial = [await adjust(chen, 'op_k08_same', -3, '7'), await adjust(chen, 'op_k08_same', -3, '7')]
    expect('串行重放返回同一回执', serial.map((r) => [r.status, r.body.replay, r.body.ledgerId]), [[200, true, burst[0].body.ledgerId], [200, true, burst[0].body.ledgerId]])
    expect('只有一条流水', ledgerOf('op_k08_same').length, 1)
    expect('库存只扣一次', disk().products.east['P-1001'].stock, 9)
    const changed = await adjust(chen, 'op_k08_same', -2, '7')
    expect('同键改内容被拒', [changed.status, changed.body.code], [422, 'RETAIL_OPERATION_REUSED'])
    const stale = await adjust(zhou, 'op_k08_stale', -1, '7')
    expect('另一用户新键持旧版本 7：409 并带回最新', [stale.status, stale.body.latest], [409, { stock: 9, version: '8' }])
    expect('409 不写流水', ledgerOf('op_k08_stale').length, 0)

    await reset()
    const race = await Promise.all([adjust(chen, 'op_k08_race_a', -3, '7'), adjust(zhou, 'op_k08_race_b', -2, '7')])
    expect('两个新键同时用版本 7：一个 201、一个 409', race.map((r) => r.status).sort(), [201, 409])
    const winner = race.find((r) => r.status === 201).body
    expect('只有胜方的流水', [ledgerOf('op_k08_race_a').length + ledgerOf('op_k08_race_b').length, ledgerOf(winner.operation).length], [1, 1])
    expect('库存与版本对应胜方', { stock: disk().products.east['P-1001'].stock, version: disk().products.east['P-1001'].version }, { stock: 12 + winner.delta, version: 8 })
  })

  await group('权限与隔离：主管无改价权、运营无扣库存权；跨区读取、写入、核实分别鉴权；华南同编号不受影响', async (expect) => {
    await reset()
    const chen = await login('chen')
    const wang = await login('wang')
    const lin = await login('lin')
    const price = await call('PATCH', '/products/P-1001', { token: chen, operation: 'op_k08_price', body: { version: '7', patch: { price: 5990 } } })
    expect('主管改价被拒', [price.status, price.body.code], [403, 'RETAIL_PRICE_FORBIDDEN'])
    const direct = await adjust(wang, 'op_k08_wang', -3, '7')
    expect('运营直接扣库存被拒', [direct.status, direct.body.code], [403, 'RETAIL_FORBIDDEN'])
    expect('运营改价可以', (await call('PATCH', '/products/P-1002', { token: wang, operation: 'op_k08_price2', body: { version: '2', patch: { price: 8990 } } })).status, 200)
    await adjust(chen, 'op_k08_east', -3, '7')
    expect('华东主管跨区读取被拒', (await call('GET', '/products/P-1001', { token: chen, workspace: 'south' })).status, 403)
    expect('华东主管跨区写入被拒', (await adjust(chen, 'op_k08_cross', -3, '3', { workspace: 'south' })).status, 403)
    expect('华东主管跨区核实被拒', (await call('GET', '/operations/op_k08_east', { token: chen, workspace: 'south' })).status, 403)
    expect('华南主管查不到华东的回执', (await call('GET', '/operations/op_k08_east', { token: lin })).status, 404)
    expect('华南 P-1001 HTTP', product(await call('GET', '/products/P-1001', { token: lin })), { stock: 60, version: '3' })
    const south = disk().products.south['P-1001']
    expect('华南 P-1001 持久化', { stock: south.stock, version: south.version }, { stock: 60, version: 3 })
    expect('拒绝的请求没有留下流水', ['op_k08_wang', 'op_k08_cross'].map((op) => ledgerOf(op).length), [0, 0])
  })

  await group('结果未知：落库后丢弃响应；不重放；按操作标识查回执；重启后库存、版本、计数与回执一致', async (expect) => {
    await reset()
    const chen = await login('chen')
    await call('POST', '/_demo/faults', { body: { dropNextAdjustment: true } })
    const controller = new AbortController()
    setTimeout(() => controller.abort(), 1500)
    const lost = await adjust(chen, 'op_k08_unknown', -3, '7', { signal: controller.signal }).then(() => 'answered', (e) => e.name)
    expect('客户端没有收到答复', lost, 'AbortError')
    // 从这里到本组结束不再重置。
    expect('已落库', { stock: disk().products.east['P-1001'].stock, version: disk().products.east['P-1001'].version }, { stock: 9, version: 8 })
    expect('按原标识查回执', receiptView((await call('GET', '/operations/op_k08_unknown', { token: chen })).body), { stock: 9, version: '8', delta: -3, before: 12 })
    expect('没有重放：只有一条流水', ledgerOf('op_k08_unknown').length, 1)
    expect('从未到达的操作查不到', (await call('GET', '/operations/op_k08_never_sent', { token: chen })).status, 404)
    const before = { product: product(await call('GET', '/products/P-1001', { token: chen })), low: (await call('GET', '/stats/low-stock', { token: chen })).body, receipt: (await call('GET', '/operations/op_k08_unknown', { token: chen })).body }

    await stopServer()
    await startServer()
    const after = { product: product(await call('GET', '/products/P-1001', { token: chen })), low: (await call('GET', '/stats/low-stock', { token: chen })).body, receipt: (await call('GET', '/operations/op_k08_unknown', { token: chen })).body }
    expect('重启后库存与版本', after.product, { stock: 9, version: '8' })
    expect('重启前后一致（库存、版本、计数、回执）', after, before)
    expect('登录状态在重启后仍有效', (await call('GET', '/session', { token: chen })).status, 200)
    const replay = await adjust(chen, 'op_k08_unknown', -3, '7')
    expect('确认后若业务代码仍用原标识提交，也只返回原回执', [replay.status, replay.body.replay, ledgerOf('op_k08_unknown').length], [200, true, 1])
  })
} finally {
  if (server) await stopServer().catch(() => undefined)
  rmSync(dir, { recursive: true, force: true })
}

const failed = results.filter((r) => !r.ok).length
const report = { case: 'K08', at: new Date().toISOString(), node: process.version, groups: results, passed: results.length - failed, failed }
const at = process.argv.indexOf('--report')
if (at > 0 && process.argv[at + 1]) writeFileSync(process.argv[at + 1], `${JSON.stringify(report, null, 1)}\n`)
console.log(`\nK08：${String(results.length - failed)}/${String(results.length)} 组通过`)
process.exitCode = failed === 0 ? 0 : 1
