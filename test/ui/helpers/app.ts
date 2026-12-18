import { setImmediate as flushPromises } from 'node:timers/promises'
import type { AdminApp } from '@lh199.123/vue-schema-admin/pages'
import { createDemoApp } from '../../../app/create-app.ts'
import { call, login, startDemo, type Demo } from '../../helpers/demo.ts'
import { nodeFetch } from '../../helpers/node-fetch.ts'

/**
 * 界面集成测试的辅助：启动真实的接口服务，用演示账号登录，把后台实例（与 app/main.ts 同一份接线）挂到页面上。
 * 页面里的请求走真实网络（nodeFetch），相对路径按接口服务的地址补全，模拟页面与接口同源。
 */

export interface SentRequest {
  readonly method: string
  /** 相对接口服务的路径与查询串。 */
  readonly url: string
  /** 完整地址，拦截后照常发出时用它。 */
  readonly target: string
  readonly operation: string | null
}

/** 拦截某个请求：返回 Response 表示由拦截方应答；抛错表示请求失败；返回 null 表示照常发出。 */
export type Intercept = (request: SentRequest, init: RequestInit) => Promise<Response | null> | Response | null;

export interface Mounted {
  readonly demo: Demo
  readonly app: AdminApp
  /** 页面发出的每一个请求，按发出顺序。 */
  readonly sent: SentRequest[]
  dispose(): Promise<void>
}

export interface MountOptions {
  readonly path: string
  readonly as?: 'supervisor' | 'operator'
  readonly faults?: string
  readonly intercept?: Intercept
}

export async function mountApp(options: MountOptions): Promise<Mounted> {
  const demo = await startDemo(options.faults === undefined ? {} : { faults: options.faults })
  const token = await login(demo, options.as ?? 'supervisor')
  const session = await call(demo, 'GET', '/api/v1/session', { token, workspace: 'east' })
  if (session.status !== 200) throw new Error(`登录后读不到会话：${session.text}`)

  // 每个用例从干净的状态开始；登录页写入的内容：令牌与当前工作区。
  sessionStorage.clear()
  sessionStorage.setItem('vsa-demo.token', token)
  sessionStorage.setItem('vsa-demo.workspace', 'east')
  document.body.innerHTML = '<div id="app"></div>'
  window.history.replaceState({}, '', options.path)

  const original = globalThis.fetch
  const sent: SentRequest[] = []
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const target = url.startsWith('/') ? `${demo.url}${url}` : url
    const settings = init ?? {}
    const headers = new Headers(settings.headers)
    const record: SentRequest = { method: settings.method ?? 'GET', url: target.slice(demo.url.length), target, operation: headers.get('x-operation-id') }
    sent.push(record)
    const taken = await options.intercept?.(record, settings)
    return taken ?? nodeFetch(target, settings)
  }

  const app = createDemoApp().mount('#app')
  await app.router?.isReady()
  await until(() => document.querySelector('.vsa-app') !== null)
  return {
    demo,
    app,
    sent,
    async dispose() {
      app.dispose()
      globalThis.fetch = original
      await demo.dispose()
    },
  }
}

/** 等待界面与网络稳定下来。 */
export async function settle(ms = 40): Promise<void> {
  for (let i = 0; i < 4; i += 1) await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, ms))
}

/** 轮询直到条件成立；超时即失败，防止空页面上的负向断言误通过。 */
export async function until(condition: () => boolean, ms = 6000): Promise<void> {
  const started = Date.now()
  while (!condition()) {
    if (Date.now() - started > ms) throw new Error('等待界面超时 ' + condition.toString())
    await settle(30)
  }
}

export const button = (label: string, root: ParentNode = document): HTMLButtonElement | undefined =>
  [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)

export const dialog = (): Element | null => document.querySelector('.vsa-overlay [role="dialog"]')

/** 元素里的文字：连续的空白（含框架在数字与单位之间用的不换行空格）压成一个空格。 */
export const text = (root: ParentNode | null = document.body): string => (root?.textContent ?? '').replace(/[\p{Z}\p{Cf}]+/gu, ' ').trim()

export function fill(input: HTMLInputElement | null, value: string): void {
  if (!input) throw new Error('找不到要填写的输入框')
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

/** 进入某个商品的详情页，等记录与侧列读完。已在详情页时不再导航（重复导航会把打开的对话框关掉）。 */
export async function gotoDetail(mounted: Mounted, productId = 'P-1001'): Promise<void> {
  // 路由地址不带部署前缀：页面在 /admin/ 下，路由是 /products/:id。
  const path = `/products/${productId}`
  if (mounted.app.router?.currentRoute.value.path !== path) await mounted.app.router?.push(path)
  await until(() => document.querySelector('.vsa-detail__actions button') !== null && document.querySelector('.ledger') !== null)
}

/** 打开某个商品的调整库存对话框：在详情页点「调整库存」，等最新记录读完。 */
export async function openAdjust(mounted: Mounted, productId = 'P-1001'): Promise<void> {
  await gotoDetail(mounted, productId)
  const trigger = document.querySelector<HTMLButtonElement>('.vsa-detail__actions button')
  if (!trigger || trigger.textContent?.trim() !== '调整库存') throw new Error('详情页上没有「调整库存」按钮')
  trigger.click()
  await until(() => dialog()?.querySelector('input[type="number"]') != null && text(dialog()).includes('版本'))
}

export function fillAdjust(quantity: string, reason: string, direction: 'decrease' | 'increase' = 'decrease'): void {
  const root = dialog()
  if (!root) throw new Error('调整库存对话框没有打开')
  const radio = [...root.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find((r) => r.value === direction)
  if (!radio) throw new Error('找不到方向选项')
  radio.checked = true
  radio.dispatchEvent(new Event('change', { bubbles: true }))
  fill(root.querySelector<HTMLInputElement>('input[type="number"]'), quantity)
  fill(root.querySelector<HTMLInputElement>('input[type="text"]'), reason)
}

export const posts = (mounted: Mounted, urlPart: string): SentRequest[] => mounted.sent.filter((r) => r.method === 'POST' && r.url.includes(urlPart))
