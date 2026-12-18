/**
 * 前后端共用的契约：能力键、请求头名、视图标识与接口传输的数据形状。
 * 只放纯常量与类型，不得引入 Vue、Node 或 Fastify。
 * 模型与服务端经 Node 原生导入加载本文件，引用它时必须写 .ts 扩展名。
 */

/** 能力键。模型用它们声明菜单、字段与动作所需的权限；服务端把角色映射成这些键。 */
export const ABILITY = {
  view: 'product.view',
  create: 'product.create',
  edit: 'product.edit',
  priceWrite: 'product.price.write',
  adjustStock: 'product.adjustStock',
  remove: 'product.remove',
} as const

export type Ability = (typeof ABILITY)[keyof typeof ABILITY]

/** 工作区随每个请求显式带上；服务端据此判定身份是否属于该工作区。 */
export const WORKSPACE_HEADER = 'x-vsa-workspace'

/** 框架的请求客户端为每次写入写入的操作标识，服务端用它去重与查回执。 */
export const OPERATION_HEADER = 'x-operation-id'

/** 接口前缀：实例请求客户端的基址（config.apiBase），也是会话来源与登录页直接请求时使用的前缀。 */
export const API_BASE = '/api/'

export const WORKSPACES = [
  { id: 'east', label: '华东' },
  { id: 'south', label: '华南' },
] as const

export type WorkspaceId = (typeof WORKSPACES)[number]['id']

export function isWorkspace(value: string): value is WorkspaceId {
  return WORKSPACES.some((w) => w.id === value)
}

/** 资源的视图标识。maintenance 是框架保留给默认视图的 main。 */
export const VIEW = {
  maintenance: 'main',
  stockCheck: 'stock-check',
} as const

/** 库存巡检视图的默认条件：启用且库存低于门槛。 */
export const STOCK_CHECK = { threshold: 15 } as const

export type ProductStatus = 'draft' | 'active' | 'inactive'

/** 商品记录，也是接口传输的形状。金额是最小单位的整数（分）。 */
export interface Product {
  readonly id: string
  readonly name: string
  /** 未分类时为 null。 */
  readonly category: string | null
  readonly price: number
  readonly stock: number
  readonly status: ProductStatus
  /** 每次写入加一；写入必须带上读到的版本。 */
  readonly version: number
  readonly createdAt: string
  readonly updatedAt: string
  /** 库存最近一次调整的时间；没有调整过时为 null。 */
  readonly stockUpdatedAt: string | null
}

export type AdjustDirection = 'decrease' | 'increase'

export interface AdjustmentRequest {
  readonly version: number
  readonly direction: AdjustDirection
  readonly quantity: number
  readonly reason: string
}

export interface AdjustmentResult {
  readonly before: number
  readonly after: number
  readonly version: number
}

/** 一次库存调整的回执：按操作标识保存，结果未知时用它核实。 */
export interface AdjustmentReceipt {
  readonly operation: string
  readonly kind: 'adjustment'
  readonly productId: string
  readonly request: AdjustmentRequest
  readonly result: AdjustmentResult
  readonly by: { readonly id: string; readonly name: string }
  readonly at: string
  readonly requestId: string
}

/** 库存流水：每次成功的调整一条。 */
export interface LedgerEntry {
  readonly id: string
  readonly productId: string
  readonly operation: string
  readonly direction: AdjustDirection
  readonly quantity: number
  readonly before: number
  readonly after: number
  readonly version: number
  readonly reason: string
  readonly by: string
  readonly at: string
}

export interface StockAlerts {
  readonly workspace: string
  readonly threshold: number
  /** 当前工作区内启用且库存低于门槛的商品数。 */
  readonly count: number
  readonly ids: readonly string[]
}

export interface SessionInfoDto {
  readonly user: { readonly id: string; readonly name: string; readonly role: string }
  readonly abilities: readonly Ability[]
  readonly workspaces: readonly { readonly id: string; readonly label: string }[]
  readonly workspace: string
}
