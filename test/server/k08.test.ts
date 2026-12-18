/**
 * K08：Demo 真实 HTTP 并发扣减、重放、断网、重启、切区（technical-design §14.1、开发计划「库存验收记录要求」）。
 * 每个用例都启动一个真实的 node serve.ts 进程，用一份刚重置的临时数据，通过 HTTP 驱动；
 * 重启回读与断网核实的用例在过程中不重置数据。断言同时比对接口返回、磁盘上的数据文件、流水与回执。
 */
import { afterEach, describe, expect, it } from 'vitest'
import { at, call, createTempData, login, readData, startDemo, type CallResult, type Demo } from '../helpers/demo.ts'

const active: Demo[] = []
const tempData: { remove(): Promise<void> }[] = []
afterEach(async () => {
  for (const demo of active.splice(0)) await demo.dispose()
  for (const data of tempData.splice(0)) await data.remove()
})

/** 新进程 + 刚重置的数据。 */
async function fresh(faults?: string): Promise<Demo> {
  const demo = await startDemo(faults === undefined ? {} : { faults })
  active.push(demo)
  return demo
}

const ADJUST = (id: string): string => `/api/v1/products/${id}/adjustments`
const PRODUCT = (id: string): string => `/api/v1/products/${id}`
const OPERATION = (operation: string): string => `/api/v1/operations/${operation}`

/** 磁盘数据文件里某个工作区的一条商品。 */
function stored(data: unknown, workspace: string, id: string): unknown {
  const list = at(data, `workspaces.${workspace}.products`)
  return Array.isArray(list) ? list.find((item) => at(item, 'id') === id) : undefined
}

function ledger(data: unknown, workspace: string): unknown[] {
  const list = at(data, `workspaces.${workspace}.ledger`)
  return Array.isArray(list) ? list : []
}

function operations(data: unknown, workspace: string): Record<string, unknown> {
  const value = at(data, `workspaces.${workspace}.operations`)
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

const DECREASE_3 = { version: 7, direction: 'decrease', quantity: 3, reason: '临期促销' } as const

describe('K08 · 正常与阈值', () => {
  it('华东 P-1001 库存 12、版本 7，减少 3 后为 9、版本 8，写入一条流水与一份回执', async () => {
    const demo = await fresh()
    const token = await login(demo, 'supervisor')
    const east = { token, workspace: 'east' }

    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ status: 200, body: { stock: 12, version: 7 } })

    // 门槛 15 为 1、门槛 10 为 0；后一组从全部商品（main 视图）发起。
    expect(await call(demo, 'GET', '/api/v1/stock-alerts?threshold=15', east)).toMatchObject({ status: 200, body: { count: 1, ids: ['P-1001'] } })
    expect(await call(demo, 'GET', '/api/v1/stock-alerts?threshold=10&view=main', east)).toMatchObject({ status: 200, body: { count: 0, ids: [] } })

    const operation = 'op_k08_normal_0001'
    const adjusted = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })
    expect(adjusted.status).toBe(201)
    expect(adjusted.body).toMatchObject({ operation, productId: 'P-1001', request: DECREASE_3, result: { before: 12, after: 9, version: 8 } })

    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ status: 200, body: { stock: 9, version: 8 } })
    expect(at((await call(demo, 'GET', `${PRODUCT('P-1001')}/ledger`, east)).body, 'rows')).toMatchObject([{ operation, direction: 'decrease', quantity: 3, before: 12, after: 9, version: 8, reason: '临期促销' }])
    expect(await call(demo, 'GET', OPERATION(operation), east)).toMatchObject({ status: 200, body: { result: { before: 12, after: 9, version: 8 } } })

    // 调整之后：门槛 15 与门槛 10 都只剩它。
    expect(await call(demo, 'GET', '/api/v1/stock-alerts?threshold=15', east)).toMatchObject({ body: { count: 1, ids: ['P-1001'] } })
    expect(await call(demo, 'GET', '/api/v1/stock-alerts?threshold=10', east)).toMatchObject({ body: { count: 1, ids: ['P-1001'] } })

    const data = await readData(demo)
    expect(stored(data, 'east', 'P-1001')).toMatchObject({ stock: 9, version: 8 })
    expect(ledger(data, 'east')).toHaveLength(1)
    expect(Object.keys(operations(data, 'east'))).toEqual([operation])
  })

  it('只有启用的商品才计数：停用的 P-1003 与草稿 P-1007 库存更低，但不计入', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const low = (await call(demo, 'GET', '/api/v1/products?pageSize=100&view=main', east)).body
    expect(at(low, 'total')).toBe(8)
    const alerts = await call(demo, 'GET', '/api/v1/stock-alerts?threshold=15', east)
    expect(alerts.body).toMatchObject({ count: 1, ids: ['P-1001'] })
    // 从库存巡检视图发起结果相同：计数条件与来源视图无关。
    expect((await call(demo, 'GET', '/api/v1/stock-alerts?threshold=15&view=stock-check', east)).body).toMatchObject({ count: 1 })
  })

  it('库存巡检视图的默认条件由服务端加上，并与用户筛选取交集', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const patrol = await call(demo, 'GET', '/api/v1/products?view=stock-check', east)
    expect(patrol.status).toBe(200)
    expect(at(patrol.body, 'total')).toBe(1)
    expect(at(patrol.body, 'rows.0.id')).toBe('P-1001')
    const narrow = await call(demo, 'GET', '/api/v1/products?view=stock-check&maxStock=5', east)
    expect(at(narrow.body, 'total')).toBe(0)
    expect(at((await call(demo, 'GET', '/api/v1/products?view=main', east)).body, 'total')).toBe(8)
  })

  it('库存不足时拒绝，库存、流水与回执都不变', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const operation = 'op_k08_negative_0001'
    const rejected = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: { version: 7, direction: 'decrease', quantity: 20, reason: '清仓' } })
    expect(rejected.status).toBe(422)
    expect(rejected.body).toMatchObject({ code: 'DEMO_E_STOCK_NEGATIVE' })
    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ body: { stock: 12, version: 7 } })
    const data = await readData(demo)
    expect(ledger(data, 'east')).toHaveLength(0)
    expect(operations(data, 'east')).toEqual({})
  })

  it('参数不合法在进入业务之前就被拒绝：缺原因、数量为 0、缺操作标识、非法页长、未知排序字段', async () => {
    const demo = await fresh()
    const base = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const missingReason = await call(demo, 'POST', ADJUST('P-1001'), { ...base, operation: 'op_k08_schema_0001', body: { version: 7, direction: 'decrease', quantity: 3 } })
    expect(missingReason.status).toBe(400)
    expect(at(missingReason.body, 'fields')).toMatchObject([{ path: 'reason', message: '必填' }])
    expect((await call(demo, 'POST', ADJUST('P-1001'), { ...base, operation: 'op_k08_schema_0002', body: { ...DECREASE_3, quantity: 0 } })).status).toBe(400)
    // 框架的请求客户端总会带 x-operation-id；这里故意不带。
    const noOperation = await call(demo, 'POST', ADJUST('P-1001'), { ...base, body: DECREASE_3 })
    expect(noOperation.status).toBe(400)
    expect(at(noOperation.body, 'fields')).toMatchObject([{ path: 'headers.x-operation-id', message: '必填' }])
    expect((await call(demo, 'GET', '/api/v1/products?pageSize=200', base)).status).toBe(400)
    expect(await call(demo, 'GET', '/api/v1/products?sort=cost.asc', base)).toMatchObject({ status: 400, body: { code: 'DEMO_E_BAD_SORT' } })
    expect(at((await call(demo, 'GET', PRODUCT('P-1001'), base)).body, 'stock')).toBe(12)
  })
})

describe('K08 · 幂等与冲突', () => {
  it('同键同内容并发 5 次：只扣一次，只有一条流水，全部返回同一份回执', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const operation = 'op_k08_concurrent_same'
    const results = await Promise.all(Array.from({ length: 5 }, () => call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })))

    expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201])
    for (const result of results) expect(result.body).toMatchObject({ operation, result: { before: 12, after: 9, version: 8 } })
    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ body: { stock: 9, version: 8 } })
    const data = await readData(demo)
    expect(ledger(data, 'east')).toHaveLength(1)
    expect(Object.keys(operations(data, 'east'))).toEqual([operation])
  })

  it('同键同内容串行重放：返回第一次的回执，不重复扣减', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const operation = 'op_k08_serial_replay'
    const first = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })
    const replay = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })
    expect(first.status).toBe(201)
    expect(replay.status).toBe(200)
    expect(at(first.body, 'replayed')).toBe(false)
    expect(at(replay.body, 'replayed')).toBe(true)
    expect(at(replay.body, 'operation')).toBe(operation)
    expect(at(replay.body, 'result')).toEqual(at(first.body, 'result'))
    expect(at(replay.body, 'at')).toBe(at(first.body, 'at'))
    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ body: { stock: 9, version: 8 } })
    expect(ledger(await readData(demo), 'east')).toHaveLength(1)
  })

  it('同键改内容被拒，库存不变', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const operation = 'op_k08_mismatch_0001'
    expect((await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })).status).toBe(201)
    const mismatch = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: { ...DECREASE_3, quantity: 5 } })
    expect(mismatch.status).toBe(409)
    expect(mismatch.body).toMatchObject({ code: 'DEMO_E_OPERATION_MISMATCH' })
    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ body: { stock: 9, version: 8 } })
    expect(ledger(await readData(demo), 'east')).toHaveLength(1)
  })

  it('新键用旧版本 7 返回 409，并带上最新记录', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    expect((await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation: 'op_k08_first_00001', body: DECREASE_3 })).status).toBe(201)
    const stale = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation: 'op_k08_stale_00001', body: { ...DECREASE_3, quantity: 1 } })
    expect(stale.status).toBe(409)
    expect(stale.body).toMatchObject({ code: 'DEMO_E_VERSION_CONFLICT', latest: { id: 'P-1001', stock: 9, version: 8 } })
    expect(typeof at(stale.body, 'requestId')).toBe('string')
    expect(at((await call(demo, 'GET', PRODUCT('P-1001'), east)).body, 'stock')).toBe(9)
    expect(ledger(await readData(demo), 'east')).toHaveLength(1)
  })

  it('两个新键同时用版本 7：只有一方成功', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const send = (operation: string): Promise<CallResult> => call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: { ...DECREASE_3, reason: operation } })
    const results = await Promise.all([send('op_k08_race_left_01'), send('op_k08_race_right1')])
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect(at((await call(demo, 'GET', PRODUCT('P-1001'), east)).body, 'stock')).toBe(9)
    const data = await readData(demo)
    expect(ledger(data, 'east')).toHaveLength(1)
    expect(Object.keys(operations(data, 'east'))).toHaveLength(1)
  })
})

describe('K08 · 权限与隔离', () => {
  it('未登录 401；登录后缺少工作区请求头 400', async () => {
    const demo = await fresh()
    expect((await call(demo, 'GET', '/api/v1/products')).status).toBe(401)
    const token = await login(demo, 'supervisor')
    expect((await call(demo, 'GET', '/api/v1/products', { token })).status).toBe(400)
    expect((await call(demo, 'POST', ADJUST('P-1001'), { token, operation: 'op_k08_no_ws_00001', body: DECREASE_3 })).status).toBe(400)
  })

  it('主管无改价权：改售价被拒并定位到字段，改名称可以', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const price = await call(demo, 'PATCH', PRODUCT('P-1001'), { ...east, body: { version: 7, price: 3990 } })
    expect(price.status).toBe(403)
    expect(price.body).toMatchObject({ code: 'DEMO_E_FORBIDDEN', fields: [{ path: 'price' }] })
    expect(at(price.body, 'message')).toContain('product.price.write')

    const name = await call(demo, 'PATCH', PRODUCT('P-1001'), { ...east, body: { version: 7, name: '有机燕麦片 500g（新装）' } })
    expect(name.status).toBe(200)
    expect(name.body).toMatchObject({ name: '有机燕麦片 500g（新装）', price: 4990, version: 8 })
  })

  it('运营无直接扣库存权限：调整库存 403，通过局部更新提交库存 400', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'operator'), workspace: 'east' }
    const adjust = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation: 'op_k08_operator_0001', body: DECREASE_3 })
    expect(adjust.status).toBe(403)
    expect(at(adjust.body, 'message')).toContain('product.adjustStock')

    const stock = await call(demo, 'PATCH', PRODUCT('P-1001'), { ...east, body: { version: 7, stock: 0 } })
    expect(stock.status).toBe(400)
    expect(at(stock.body, 'fields')).toMatchObject([{ path: 'stock' }])

    // 运营可以改售价（主管不能的那一项）。
    expect(await call(demo, 'PATCH', PRODUCT('P-1001'), { ...east, body: { version: 7, price: 4590 } })).toMatchObject({ status: 200, body: { price: 4590, version: 8, stock: 12 } })
    expect(ledger(await readData(demo), 'east')).toHaveLength(0)
  })

  it('跨区读取、写入、核实分别鉴权：运营不属于华南，三种请求都被拒绝', async () => {
    const demo = await fresh()
    const operator = await login(demo, 'operator')
    const south = { token: operator, workspace: 'south' }
    expect((await call(demo, 'GET', PRODUCT('P-1001'), south)).status).toBe(403)
    expect((await call(demo, 'POST', ADJUST('P-1001'), { ...south, operation: 'op_k08_cross_000001', body: { ...DECREASE_3, version: 3 } })).status).toBe(403)
    expect((await call(demo, 'GET', OPERATION('op_k08_cross_000001'), south)).status).toBe(403)
    // 切换工作区的接口同样由服务端确认资格（请求在华东发出，目标是不属于它的华南）。
    expect((await call(demo, 'POST', '/api/v1/session/workspace', { token: operator, workspace: 'east', body: { workspace: 'south' } })).status).toBe(403)

    // 华南同编号仍是 60、版本 3，也没有流水。
    const supervisor = await login(demo, 'supervisor')
    expect(await call(demo, 'GET', PRODUCT('P-1001'), { token: supervisor, workspace: 'south' })).toMatchObject({ body: { stock: 60, version: 3 } })
    expect(ledger(await readData(demo), 'south')).toHaveLength(0)
  })

  it('同编号在两个工作区互不相干：华南的调整不影响华东，回执也只在所属工作区可查', async () => {
    const demo = await fresh()
    const supervisor = await login(demo, 'supervisor')
    const south = { token: supervisor, workspace: 'south' }
    const operation = 'op_k08_south_000001'
    expect((await call(demo, 'POST', ADJUST('P-1001'), { ...south, operation, body: { ...DECREASE_3, version: 3, quantity: 5 } })).status).toBe(201)
    expect(await call(demo, 'GET', PRODUCT('P-1001'), south)).toMatchObject({ body: { stock: 55, version: 4 } })
    expect(await call(demo, 'GET', PRODUCT('P-1001'), { token: supervisor, workspace: 'east' })).toMatchObject({ body: { stock: 12, version: 7 } })
    // 主管属于两个工作区，但华南的回执在华东查不到。
    expect((await call(demo, 'GET', OPERATION(operation), { token: supervisor, workspace: 'east' })).status).toBe(404)
    expect((await call(demo, 'GET', OPERATION(operation), south)).status).toBe(200)
  })

  it('主管在华南不能改名称：同一角色在不同工作区的能力不同', async () => {
    const demo = await fresh()
    const session = await call(demo, 'GET', '/api/v1/session', { token: await login(demo, 'supervisor'), workspace: 'south' })
    expect(at(session.body, 'abilities')).toEqual(['product.view', 'product.adjustStock'])
    const rename = await call(demo, 'PATCH', PRODUCT('P-1001'), { token: await login(demo, 'supervisor'), workspace: 'south', body: { version: 3, name: '华南燕麦片' } })
    expect(rename.status).toBe(403)
  })
})

describe('K08 · 结果未知与重启', () => {
  it('提交落库后丢弃响应：客户端得到网络错误，服务端已有 9 / 8 与回执；过程中不重置数据', async () => {
    const demo = await fresh('drop-response:1')
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const operation = 'op_k08_dropped_0001'

    // 故障只在落库之后生效：被拒绝的请求（版本 6）照常收到 409，次数不消耗。
    expect((await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation: 'op_k08_rejected_001', body: { ...DECREASE_3, version: 6 } })).status).toBe(409)

    await expect(call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })).rejects.toThrow()

    // 客户端没有收到回复：按原操作标识查回执，确认 9、版本 8。
    const receipt = await call(demo, 'GET', OPERATION(operation), east)
    expect(receipt.status).toBe(200)
    expect(receipt.body).toMatchObject({ operation, productId: 'P-1001', result: { before: 12, after: 9, version: 8 } })
    expect(await call(demo, 'GET', PRODUCT('P-1001'), east)).toMatchObject({ body: { stock: 9, version: 8 } })
    const data = await readData(demo)
    expect(stored(data, 'east', 'P-1001')).toMatchObject({ stock: 9, version: 8 })
    expect(ledger(data, 'east')).toHaveLength(1)
    expect(Object.keys(operations(data, 'east'))).toEqual([operation])

    // 确认之前不允许换一个新的操作标识重放；用原标识重放是安全的，不会再次扣减。
    const replay = await call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })
    expect(replay.status).toBe(200)
    expect(at(replay.body, 'result.after')).toBe(9)
    expect(ledger(await readData(demo), 'east')).toHaveLength(1)
  })

  it('重启后库存、版本、计数、流水与回执一致；过程中没有重置数据', async () => {
    const data = await createTempData()
    tempData.push(data)
    const first = await startDemo({ dataFile: data.dataFile, faults: 'drop-response:1' })
    active.push(first)
    const east = { token: await login(first, 'supervisor'), workspace: 'east' }
    const operation = 'op_k08_restart_00001'
    await expect(call(first, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })).rejects.toThrow()

    // 断网后核实到的结果。
    const before = {
      product: (await call(first, 'GET', PRODUCT('P-1001'), east)).body,
      receipt: (await call(first, 'GET', OPERATION(operation), east)).body,
      ledger: (await call(first, 'GET', `${PRODUCT('P-1001')}/ledger`, east)).body,
      alerts: (await call(first, 'GET', '/api/v1/stock-alerts?threshold=15', east)).body,
    }
    expect(before.product).toMatchObject({ stock: 9, version: 8 })
    expect(before.alerts).toMatchObject({ threshold: 15, count: 1 })
    expect(stored(await readData(first), 'east', 'P-1001')).toMatchObject({ stock: 9, version: 8 })
    const seededAt = at(await readData(first), 'seededAt')

    await first.dispose()
    active.splice(active.indexOf(first), 1)

    // 重启：同一份数据文件，不再注入故障；数据没有被重置（seededAt 不变）。
    const second = await startDemo({ dataFile: data.dataFile })
    active.push(second)
    expect(at(await readData(second), 'seededAt')).toBe(seededAt)
    const after = {
      product: (await call(second, 'GET', PRODUCT('P-1001'), east)).body,
      receipt: (await call(second, 'GET', OPERATION(operation), east)).body,
      ledger: (await call(second, 'GET', `${PRODUCT('P-1001')}/ledger`, east)).body,
      alerts: (await call(second, 'GET', '/api/v1/stock-alerts?threshold=15', east)).body,
    }
    expect(after).toEqual(before)

    // 重启后幂等记录仍在：原标识重放不重复扣减，新标识用旧版本 7 被拒。
    const replay = await call(second, 'POST', ADJUST('P-1001'), { ...east, operation, body: DECREASE_3 })
    expect(replay.status).toBe(200)
    for (const key of ['operation', 'productId', 'request', 'result', 'by', 'at', 'requestId']) expect(at(replay.body, key)).toEqual(at(before.receipt, key))
    expect((await call(second, 'POST', ADJUST('P-1001'), { ...east, operation: 'op_k08_after_restart', body: DECREASE_3 })).status).toBe(409)
    expect(ledger(await readData(second), 'east')).toHaveLength(1)
    expect(at((await call(second, 'GET', PRODUCT('P-1001'), east)).body, 'stock')).toBe(9)
  })
})

describe('商品管理接口', () => {
  it('新建的商品是草稿、版本 1；名称重复 409；没有新建能力的主管被拒', async () => {
    const demo = await fresh()
    const operator = { token: await login(demo, 'operator'), workspace: 'east' }
    const created = await call(demo, 'POST', '/api/v1/products', { ...operator, operation: 'op_k08_create_00001', body: { name: '大麦茶 10 包', category: '饮品', price: 3000, stock: 20 } })
    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ id: 'P-1009', record: { name: '大麦茶 10 包', status: 'draft', version: 1, stock: 20, price: 3000 } })
    expect(await call(demo, 'POST', '/api/v1/products', { ...operator, body: { name: '大麦茶 10 包', price: 3100 } })).toMatchObject({ status: 409, body: { code: 'DEMO_E_NAME_CONFLICT' } })
    expect((await call(demo, 'POST', '/api/v1/products', { token: await login(demo, 'supervisor'), workspace: 'east', body: { name: '另一款', price: 1000 } })).status).toBe(403)
    // 新建时不能指定状态与编号。
    expect((await call(demo, 'POST', '/api/v1/products', { ...operator, body: { name: '带状态', price: 1000, status: 'active' } })).status).toBe(400)
  })

  it('局部更新带版本：版本过期 409 并带最新记录；只提交改过的字段', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'operator'), workspace: 'east' }
    const first = await call(demo, 'PATCH', PRODUCT('P-1004'), { ...east, body: { version: 1, name: '无糖气泡水 柠檬味' } })
    expect(first.body).toMatchObject({ name: '无糖气泡水 柠檬味', price: 7230, stock: 240, version: 2 })
    const stale = await call(demo, 'PATCH', PRODUCT('P-1004'), { ...east, body: { version: 1, price: 7000 } })
    expect(stale.status).toBe(409)
    expect(stale.body).toMatchObject({ code: 'DEMO_E_VERSION_CONFLICT', latest: { version: 2, price: 7230 } })
    expect((await call(demo, 'PATCH', PRODUCT('P-1004'), { ...east, body: { version: 2 } })).status).toBe(400)
    expect((await call(demo, 'PATCH', PRODUCT('P-1004'), { ...east, body: { version: 2, cost: 100 } })).status).toBe(400)
    // 清空分类用 null。
    expect(await call(demo, 'PATCH', PRODUCT('P-1006'), { ...east, body: { version: 1, category: null } })).toMatchObject({ body: { category: null, version: 2 } })
  })

  it('启停与删除：状态只能通过启停改变，只有草稿能删除', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'operator'), workspace: 'east' }
    const draft = 'P-1007'
    expect((await call(demo, 'DELETE', `${PRODUCT(draft)}?version=1`, east)).status).toBe(204)
    expect((await call(demo, 'GET', PRODUCT(draft), east)).status).toBe(404)

    expect(await call(demo, 'POST', `${PRODUCT('P-1003')}/status`, { ...east, operation: 'op_k08_status_0001', body: { status: 'active' } })).toMatchObject({ status: 200, body: { status: 'active', version: 3 } })
    expect(await call(demo, 'POST', `${PRODUCT('P-1003')}/status`, { ...east, operation: 'op_k08_status_0002', body: { status: 'active' } })).toMatchObject({ status: 422, body: { code: 'DEMO_E_SAME_STATUS' } })
    expect(await call(demo, 'DELETE', `${PRODUCT('P-1003')}?version=3`, east)).toMatchObject({ status: 409, body: { code: 'DEMO_E_NOT_DRAFT' } })
    expect((await call(demo, 'PATCH', PRODUCT('P-1003'), { ...east, body: { version: 3, status: 'inactive' } })).status).toBe(400)
    // 启用后它进入低库存计数；停用后又不计。
    expect((await call(demo, 'GET', '/api/v1/stock-alerts?threshold=15', east)).body).toMatchObject({ count: 2 })
    expect(await call(demo, 'POST', `${PRODUCT('P-1003')}/status`, { ...east, operation: 'op_k08_status_0003', body: { status: 'inactive' } })).toMatchObject({ body: { status: 'inactive' } })
    expect((await call(demo, 'GET', '/api/v1/stock-alerts?threshold=15', east)).body).toMatchObject({ count: 1 })
    expect(ledger(await readData(demo), 'east')).toHaveLength(0)
  })

  it('列表：排序白名单、分页，以及名称、状态、价格与库存区间筛选', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const ids = async (query: string): Promise<unknown[]> => {
      const rows = at((await call(demo, 'GET', `/api/v1/products?${query}`, east)).body, 'rows')
      return Array.isArray(rows) ? rows.map((row) => at(row, 'id')) : []
    }
    expect(await ids('sort=stock.desc&pageSize=3')).toEqual(['P-1004', 'P-1008', 'P-1002'])
    expect(await ids('sort=price.asc&pageSize=2&page=2')).toEqual(['P-1005', 'P-1007'])
    expect(await ids('name=咖啡')).toEqual(['P-1002', 'P-1005'])
    expect(await ids('status=draft')).toEqual(['P-1007'])
    expect(await ids('minPrice=8000')).toEqual(['P-1002', 'P-1006'])
    expect(await ids('minStock=0&maxStock=12')).toEqual(['P-1001', 'P-1003', 'P-1007'])
    expect(at((await call(demo, 'GET', '/api/v1/products?page=2&pageSize=20', east)).body, 'total')).toBe(8)
    expect(at((await call(demo, 'GET', '/api/v1/products?page=2&pageSize=20', east)).body, 'rows')).toEqual([])
  })
})

describe('K08 · 审查回归', () => {
  it('拒绝空白原因和非法状态，原型同名操作标识只匹配真实回执', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'supervisor'), workspace: 'east' }
    const operation = '__proto__'
    expect((await call(demo, 'GET', OPERATION(operation), east)).status).toBe(404)
    expect((await call(demo, 'GET', '/api/v1/products?status=invalid', east)).status).toBe(400)
    const adjust = (reason: string) => call(demo, 'POST', ADJUST('P-1001'), { ...east, operation, body: { ...DECREASE_3, reason } })
    expect((await adjust('  ')).status).toBe(400)
    expect((await adjust('盘点')).status).toBe(201)
    expect((await adjust('盘点')).status).toBe(200)
    expect((await call(demo, 'GET', OPERATION(operation), east)).body).toMatchObject({ operation, result: { after: 9 } })
    expect(Object.keys(operations(await readData(demo), 'east'))).toEqual([operation])
  })

  it('删除后不复用商品编号，已有流水的草稿不能删除，拒绝超出精度的库存', async () => {
    const demo = await fresh()
    const east = { token: await login(demo, 'operator'), workspace: 'east' }
    const create = (stock: number) => call(demo, 'POST', '/api/v1/products', { ...east, body: { name: '新草稿', price: 1, stock } })
    expect((await create(Number.MAX_SAFE_INTEGER + 1)).status).toBe(400)
    expect((await create(12)).body).toMatchObject({ id: 'P-1009' })
    expect((await call(demo, 'DELETE', PRODUCT('P-1009') + '?version=1', east)).status).toBe(204)
    expect((await create(12)).body).toMatchObject({ id: 'P-1010' })
    const token = await login(demo, 'supervisor')
    expect((await call(demo, 'POST', ADJUST('P-1010'), { token, workspace: 'east', operation: 'op_draft_test', body: { ...DECREASE_3, version: 1 } })).status).toBe(201)
    expect((await call(demo, 'DELETE', PRODUCT('P-1010') + '?version=2', east)).status).toBe(409)
  })
})
