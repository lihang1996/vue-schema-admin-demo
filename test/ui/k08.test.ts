// @vitest-environment happy-dom
/**
 * K08 在界面上的表现（ui-design §8 第 6、8 条）。挂载的是与 app/main.ts 同一份接线的后台实例，
 * 请求发往真实的接口服务进程；断言同时看界面文字、页面发出的请求和服务端的数据文件。
 */
import { readFile } from 'node:fs/promises'
import { afterEach, describe, expect, it } from 'vitest'
import { at, call, login } from '../helpers/demo.ts'
import { nodeFetch } from '../helpers/node-fetch.ts'
import { button, dialog, fillAdjust, gotoDetail, mountApp, openAdjust, posts, settle, text, until, type Intercept, type Mounted } from './helpers/app.ts'

const active: Mounted[] = []
afterEach(async () => {
  for (const mounted of active.splice(0)) await mounted.dispose()
})

async function mount(options: Parameters<typeof mountApp>[0]): Promise<Mounted> {
  const mounted = await mountApp(options)
  active.push(mounted)
  return mounted
}

async function data(mounted: Mounted): Promise<unknown> {
  return JSON.parse(await readFile(mounted.demo.dataFile, 'utf8')) as unknown
}

async function stored(mounted: Mounted, id: string, workspace = 'east'): Promise<unknown> {
  const list = at(await data(mounted), `workspaces.${workspace}.products`)
  return Array.isArray(list) ? list.find((item) => at(item, 'id') === id) : undefined
}

async function ledgerCount(mounted: Mounted, workspace = 'east'): Promise<number> {
  const list = at(await data(mounted), `workspaces.${workspace}.ledger`)
  return Array.isArray(list) ? list.length : -1
}

/** 对话框里看得到的按钮：关闭按钮只有图标、表单里还有一个为回车提交准备的视觉隐藏按钮，都不算。 */
const dialogButtons = (): string[] =>
  [...(dialog()?.querySelectorAll('button') ?? [])]
    .filter((b) => !b.classList.contains('vsa-visually-hidden'))
    .map((b) => (b.textContent ?? '').replace(/\p{Z}+/gu, ' ').trim())
    .filter((label) => label !== '')

describe('调整库存面板', () => {
  it('预览后确认：12 → 9、版本 7 → 8，只提交一次，详情与流水同步', async () => {
    const m = await mount({ path: '/admin/products/P-1001' })
    await openAdjust(m)
    expect(text(dialog())).toContain('版本 7')

    fillAdjust('3', '临期促销')
    await settle()
    expect(text(dialog())).toContain('12 → 9')
    // 确认前服务端没有变化。
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(12)

    button('确认减少 3 件', dialog() ?? document)?.click()
    await until(() => dialog() === null)
    expect(text()).toContain('库存已调整为 9 件（版本 8）')
    expect(posts(m, '/adjustments')).toHaveLength(1)
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(9)
    expect(at(await stored(m, 'P-1001'), 'version')).toBe(8)
    expect(await ledgerCount(m)).toBe(1)
    await until(() => text(document.querySelector('.ledger')).includes('12 → 9'))
    expect(text()).toContain('版本 8')
  })

  it('调整后不能是负数：确认按钮不可用，也不发请求', async () => {
    const m = await mount({ path: '/admin/products/P-1001' })
    await openAdjust(m)
    fillAdjust('20', '清仓')
    await settle()
    expect(text(dialog())).toContain('库存只有 12 件，不能减少 20 件')
    expect(button('确认减少 20 件', dialog() ?? document)?.disabled).toBe(true)
    expect(posts(m, '/adjustments')).toHaveLength(0)
  })

  it('被明确拒绝（422）：显示服务端给的原因，不进入结果未确认，修改后可以重试', async () => {
    const reject: Intercept = (request, init) =>
      request.method === 'POST' && request.url.includes('/adjustments')
        ? new Response(JSON.stringify({ code: 'DEMO_E_STOCK_NEGATIVE', message: '库存不足：当前 12 件，不能减少 3 件', requestId: 'req_test' }), { status: 422, headers: { 'content-type': 'application/json' } })
        : null
    const m = await mount({ path: '/admin/products/P-1001', intercept: reject })
    await openAdjust(m)
    fillAdjust('3', '临期促销')
    await settle()
    button('确认减少 3 件', dialog() ?? document)?.click()
    await until(() => dialog()?.querySelector('.vsa-notice--danger') != null)
    expect(text(dialog())).toContain('库存不足：当前 12 件，不能减少 3 件')
    expect(text(dialog())).not.toContain('结果尚未确认')
    expect(button('确认减少 3 件', dialog() ?? document)?.disabled).toBe(false)
    expect(JSON.parse(sessionStorage.getItem('vsa-demo.pending:["u-supervisor","east"]') ?? '[]')).toEqual([])
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(12)
  })
})

describe('版本冲突', () => {
  it('显示最新库存与版本，保留已填内容；按最新库存重新预览，期间不重复提交', async () => {
    const m = await mount({ path: '/admin/products/P-1001' })
    await openAdjust(m)
    fillAdjust('1', '盘点差异')
    await settle()
    expect(text(dialog())).toContain('12 → 11')

    // 另一个会话用同一个版本 7 先完成了一次调整。
    const token = await login(m.demo, 'supervisor')
    const other = await call(m.demo, 'POST', '/api/v1/products/P-1001/adjustments', { token, workspace: 'east', operation: 'op_ui_other_session', body: { version: 7, direction: 'decrease', quantity: 2, reason: '线上订单占用' } })
    expect(other.status).toBe(201)

    button('确认减少 1 件', dialog() ?? document)?.click()
    await until(() => dialog()?.querySelector('.vsa-notice--warning') != null)
    expect(text(dialog())).toContain('版本 8、库存 10')
    expect(text(dialog())).toContain('你填写的「减少 1 件」已保留')
    expect(dialog()?.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('1')
    expect(dialog()?.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe('盘点差异')
    expect(dialogButtons()).toEqual(['取消', '按最新库存重新预览'])
    expect(await ledgerCount(m)).toBe(1)

    button('按最新库存重新预览', dialog() ?? document)?.click()
    await until(() => text(dialog()).includes('10 → 9'))
    expect(text(dialog())).toContain('版本 8')
    expect(dialog()?.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe('盘点差异')

    button('取消', dialog() ?? document)?.click()
    await until(() => dialog() === null)
    expect(posts(m, '/adjustments')).toHaveLength(1)
    expect(await ledgerCount(m)).toBe(1)
  })
})

describe('结果未确认', () => {
  it('连接被切断：标记结果尚未确认且不重放，按原操作标识核实成功，流水标注已核实', async () => {
    const m = await mount({ path: '/admin/products/P-1001', faults: 'drop-response:1' })
    await openAdjust(m)
    fillAdjust('3', '断网测试')
    await settle()
    button('确认减少 3 件', dialog() ?? document)?.click()
    await until(() => text(dialog()).includes('结果尚未确认'))

    const operation = posts(m, '/adjustments')[0]?.operation ?? ''
    expect(operation).toMatch(/^op_/)
    expect(text(dialog())).toContain(operation)
    expect(dialogButtons()).toEqual(['稍后处理', '重新核实'])
    expect(JSON.parse(sessionStorage.getItem('vsa-demo.pending:["u-supervisor","east"]') ?? '[]')).toMatchObject([{ operation, workspace: 'east', productId: 'P-1001' }])
    // 服务端其实已经落库。
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(9)

    button('重新核实', dialog() ?? document)?.click()
    await until(() => dialog() === null)
    expect(text()).toContain('已核实：库存 12 → 9 件（版本 8）')
    expect(posts(m, '/adjustments')).toHaveLength(1)
    expect(m.sent.filter((r) => r.url.includes(`/operations/${operation}`))).toHaveLength(1)
    await until(() => text(document.querySelector('.ledger')).includes('已核实'))
    expect(sessionStorage.getItem('vsa-demo.pending:["u-supervisor","east"]')).toBe('[]')
    expect(await ledgerCount(m)).toBe(1)
  })

  it('选择稍后处理：提醒留在详情侧列，从侧列重新核实', async () => {
    const m = await mount({ path: '/admin/products/P-1001', faults: 'drop-response:1' })
    await openAdjust(m)
    fillAdjust('2', '断网测试')
    await settle()
    button('确认减少 2 件', dialog() ?? document)?.click()
    await until(() => text(dialog()).includes('结果尚未确认'))
    const operation = posts(m, '/adjustments')[0]?.operation ?? ''

    button('稍后处理', dialog() ?? document)?.click()
    await until(() => dialog() === null)
    const aside = document.querySelector('.ledger')
    expect(text(aside)).toContain('结果未确认')
    expect(text(aside)).toContain(operation)

    button('重新核实', aside ?? document)?.click()
    await until(() => text().includes('已核实：库存 12 → 10 件（版本 8）'))
    expect(text(document.querySelector('.ledger'))).not.toContain('结果未确认')
    await until(() => text(document.querySelector('.ledger')).includes('已核实'))
    expect(posts(m, '/adjustments')).toHaveLength(1)
    expect(await ledgerCount(m)).toBe(1)
  })

  it('网关返回 502（上游断开被代理转成错误状态）：同样按结果未确认处理', async () => {
    const gateway: Intercept = async (request, init) => {
      if (request.method !== 'POST' || !request.url.includes('/adjustments')) return null
      // 请求照常到达服务端并落库，只是页面拿到的是网关的错误响应。
      await (await nodeFetch(request.target, init)).text()
      return new Response(JSON.stringify({ code: 'VSA_E_INTERNAL', message: '服务暂时不可用，请稍后重试', requestId: 'req_gateway' }), { status: 502, headers: { 'content-type': 'application/json' } })
    }
    const m = await mount({ path: '/admin/products/P-1001', intercept: gateway })
    await openAdjust(m)
    fillAdjust('3', '临期促销')
    await settle()
    button('确认减少 3 件', dialog() ?? document)?.click()
    await until(() => text(dialog()).includes('结果尚未确认'))
    expect(dialogButtons()).toEqual(['稍后处理', '重新核实'])
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(9)

    button('重新核实', dialog() ?? document)?.click()
    await until(() => dialog() === null)
    expect(text()).toContain('已核实：库存 12 → 9 件（版本 8）')
    expect(posts(m, '/adjustments')).toHaveLength(1)
  })

  it('请求根本没有到达服务端：核实确认没有记录后，才允许用同一个操作标识重新提交', async () => {
    let dropped = 0
    const lose: Intercept = (request) => {
      if (request.method === 'POST' && request.url.includes('/adjustments') && dropped === 0) {
        dropped += 1
        throw new TypeError('fetch failed')
      }
      return null
    }
    const m = await mount({ path: '/admin/products/P-1001', intercept: lose })
    await openAdjust(m)
    fillAdjust('3', '临期促销')
    await settle()
    button('确认减少 3 件', dialog() ?? document)?.click()
    await until(() => text(dialog()).includes('结果尚未确认'))
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(12)
    expect(dialogButtons()).toEqual(['稍后处理', '重新核实'])

    button('重新核实', dialog() ?? document)?.click()
    await until(() => text(dialog()).includes('服务端没有这次操作的记录'))
    expect(dialogButtons()).toEqual(['稍后处理', '重新核实', '用同一操作标识重新提交'])

    button('用同一操作标识重新提交', dialog() ?? document)?.click()
    await until(() => dialog() === null)
    expect(text()).toContain('库存已调整为 9 件（版本 8）')
    const sent = posts(m, '/adjustments').map((r) => r.operation)
    expect(sent).toHaveLength(2)
    expect(sent[1]).toBe(sent[0])
    expect(await ledgerCount(m)).toBe(1)
    expect(at(await stored(m, 'P-1001'), 'stock')).toBe(9)
  })
})

describe('权限与工作区', () => {
  it('运营：没有调整库存入口，编辑时库存只读、售价可改', async () => {
    const m = await mount({ path: '/admin/products/P-1001', as: 'operator' })
    await gotoDetail(m)
    expect(button('调整库存')).toBeUndefined()
    document.querySelector<HTMLButtonElement>('.vsa-detail__actions .vsa-btn--primary')?.click()
    await until(() => dialog()?.querySelector('input') != null && text(dialog()).includes('售价'))
    const fields = [...(dialog()?.querySelectorAll('.vsa-field') ?? [])].map((f) => ({ label: text(f.querySelector('.vsa-field__label') ?? f), lock: f.querySelector('.vsa-field__lock')?.textContent ?? '' }))
    expect(fields.find((f) => f.label.startsWith('售价'))?.lock).toBe('')
    expect(fields.find((f) => f.label.startsWith('库存'))?.lock).toContain('只读')
    expect(document.querySelector('select')).toBeNull()
  })

  it('主管：编辑时售价只读并写明所需能力，没有新建与删除入口', async () => {
    const m = await mount({ path: '/admin/products', as: 'supervisor' })
    await until(() => text().includes('有机燕麦片 500g') && button('调整库存') !== undefined)
    expect(button('新建商品')).toBeUndefined()
    expect([...document.querySelectorAll('.vsa-row-action')].some((b) => b.textContent?.trim() === '删除')).toBe(false)

    await gotoDetail(m)
    document.querySelector<HTMLButtonElement>('.vsa-detail__actions .vsa-btn--primary')?.click()
    await until(() => dialog()?.querySelector('input') != null && text(dialog()).includes('售价'))
    const price = [...(dialog()?.querySelectorAll('.vsa-field') ?? [])].find((f) => text(f.querySelector('.vsa-field__label') ?? f).startsWith('售价'))
    expect(price?.querySelector('.vsa-field__lock')?.textContent).toContain('product.price.write')
    expect(price?.querySelector('input')).toBeNull()
  })

  it('切换工作区：同编号是另一条记录，动作随该工作区的能力变化', async () => {
    const m = await mount({ path: '/admin/products/P-1001' })
    await gotoDetail(m)
    expect(text()).toContain('版本 7')
    expect(text(document.querySelector('.vsa-detail__stats'))).toContain('12')

    const select = document.querySelector<HTMLSelectElement>('select')
    if (!select) throw new Error('没有工作区切换入口')
    select.value = 'south'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await until(() => text().includes('版本 3'))
    expect(text(document.querySelector('.vsa-detail__stats'))).toContain('60')
    expect(button('调整库存')).toBeDefined()
    expect(button('编辑')).toBeUndefined()
    expect(text(document.querySelector('.ledger'))).toContain('0 个')
  })
})

it('小数和超限数量不能截断后提交', async () => {
  const m = await mount({ path: '/admin/products/P-1001' })
  await openAdjust(m)
  for (const value of ['3.5', '100001']) {
    fillAdjust(value, '盘点')
    await settle()
    expect(text(dialog())).toContain('请填写 1 至 100000 的整数')
    expect(button('确认调整', dialog() ?? document)?.disabled).toBe(true)
  }
  expect(posts(m, '/adjustments')).toHaveLength(0)
})

it('成功响应缺失回执时保留待核实操作，换号或切区不展示', async () => {
  const { operationHistory } = await import('../../app/lib/pending.ts')
  const m = await mount({ path: '/admin/products/P-1001', intercept: request =>
    request.url.includes('/adjustments') ? Response.json({}) : null })
  await openAdjust(m)
  fillAdjust('3', '盘点')
  await settle()
  button('确认减少 3 件', dialog() ?? document)?.click()
  await until(() => text(dialog()).includes('结果尚未确认'))
  expect(operationHistory('u-supervisor', 'east').pendingFor('east', 'P-1001')).toHaveLength(1)
  expect(operationHistory('u-operator', 'east').pendingFor('east', 'P-1001')).toHaveLength(0)
  expect(operationHistory('u-supervisor', 'south').pendingFor('south', 'P-1001')).toHaveLength(0)
})

it('调整库存的数量与原因声明必填，错误提示只在校验失败时关联', async () => {
  const m = await mount({ path: '/admin/products/P-1001' })
  await openAdjust(m)
  const quantity = dialog()?.querySelector<HTMLInputElement>('input[type="number"]')
  const reason = dialog()?.querySelector<HTMLInputElement>('input[type="text"]')
  if (!quantity || !reason) throw new Error('缺少库存输入框')
  for (const input of [quantity, reason]) {
    expect(input.getAttribute('aria-required')).toBe('true')
    expect(input.hasAttribute('aria-describedby')).toBe(false)
  }
  fillAdjust('3.5', '')
  await settle()
  const description = (el: HTMLInputElement) => document.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent
  expect(description(quantity)).toContain('整数')
  fillAdjust('3', '')
  await settle()
  expect(quantity.hasAttribute('aria-describedby')).toBe(false)
  button('确认减少 3 件', dialog() ?? document)?.click()
  await settle()
  expect(description(reason)).toContain('请填写调整原因')
  fillAdjust('3', '盘点')
  await settle()
  expect(reason.hasAttribute('aria-describedby')).toBe(false)
  expect(posts(m, '/adjustments')).toHaveLength(0)
})
