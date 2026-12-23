/** 零售 Demo 的持久化结构。浏览器与服务端共用这些类型，但浏览器只拿到 PublicProduct 等公开形状。 */

export type ProductStatus = 'active' | 'inactive' | 'draft'

export interface Product {
  id: string
  name: string
  category: string | null
  /** 售价，单位为分。 */
  price: number
  stock: number
  status: ProductStatus
  version: number
  updatedAt: string
}

export interface LedgerEntry {
  id: string
  workspace: string
  productId: string
  operation: string
  delta: number
  before: number
  after: number
  /** 调整后的版本。 */
  version: number
  reason: string
  user: { id: string; name: string }
  at: string
}

/** 一次库存调整的回执：同一操作标识重放时原样返回。 */
export interface Receipt {
  operation: string
  workspace: string
  productId: string
  delta: number
  before: number
  stock: number
  version: string
  ledgerId: string
  at: string
}

export interface OperationRecord {
  /** 工作区、商品、数量、原因、版本与操作人的摘要；同键不同内容时拒绝。 */
  fingerprint: string
  receipt: Receipt
}

export interface User {
  id: string
  name: string
  role: string
  salt: string
  passwordHash: string
  /** 工作区 → 该工作区下的能力键。 */
  workspaces: Record<string, string[]>
}

export interface Workspace {
  label: string
  /** 低库存门槛：启用且库存低于它的商品计入低库存。 */
  threshold: number
}

export interface Data {
  schema: 1
  workspaces: Record<string, Workspace>
  users: Record<string, User>
  sessions: Record<string, { user: string; createdAt: string }>
  products: Record<string, Record<string, Product>>
  ledger: LedgerEntry[]
  operations: Record<string, OperationRecord>
}
