import { RequestError, type RequestFn, type RequestOptions } from '@lh199.123/vue-schema-admin/pages'
import { WORKSPACE_HEADER, type AdjustmentReceipt, type AdjustDirection, type LedgerEntry, type Product, type ProductStatus, type StockAlerts } from '../../shared/contract.ts'

/**
 * 接口返回的 JSON 在这里逐项校验后再交给页面：形状不对按「协议异常」处理，不当作空数据。
 * 只在前端使用；放在 app/api/ 之外，避免被框架当成数据提供器收集。
 */

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStatus(value: unknown): value is ProductStatus {
  return value === 'draft' || value === 'active' || value === 'inactive'
}

function isDirection(value: unknown): value is AdjustDirection {
  return value === 'decrease' || value === 'increase'
}

/** 工作区随每个请求显式带上，服务端据此判定身份是否属于该工作区。 */
export function workspaceHeaders(workspace: string | null): Record<string, string> {
  return workspace === null ? {} : { [WORKSPACE_HEADER]: workspace }
}

/**
 * 发请求并校验返回。服务端在统一错误体里带了面向用户的 message 时，用它替换框架的默认文案；
 * 分类、状态码、字段与 detail 原样保留，框架仍按分类处理（例如 409 仍是版本冲突）。
 */
export async function call<T>(client: RequestFn, options: RequestOptions, parse: (body: unknown) => T | null): Promise<T> {
  let body: unknown
  try {
    body = await client<unknown>(options)
  } catch (error) {
    if (!(error instanceof RequestError)) throw error
    const message = isRecord(error.detail) && typeof error.detail['message'] === 'string' ? error.detail['message'] : null
    if (message === null || message === '') throw error
    throw new RequestError({
      kind: error.kind,
      status: error.status,
      requestId: error.requestId,
      operation: error.operation,
      retryable: error.retryable,
      retryAfterMs: error.retryAfterMs,
      fields: error.fields,
      detail: error.detail,
      message,
    })
  }
  const parsed = parse(body)
  if (parsed === null) throw new RequestError({ kind: 'protocol', requestId: '', operation: options.operation ?? null })
  return parsed
}

export function productOf(value: unknown): Product | null {
  if (!isRecord(value)) return null
  const { id, name, category, price, stock, status, version, createdAt, updatedAt, stockUpdatedAt } = value
  if (typeof id !== 'string' || typeof name !== 'string' || !(category === null || typeof category === 'string')) return null
  if (typeof price !== 'number' || typeof stock !== 'number' || typeof version !== 'number' || !isStatus(status)) return null
  if (typeof createdAt !== 'string' || typeof updatedAt !== 'string' || !(stockUpdatedAt === null || typeof stockUpdatedAt === 'string')) return null
  return { id, name, category, price, stock, status, version, createdAt, updatedAt, stockUpdatedAt }
}

/** 新建接口的返回：只有编号。 */
export function createdOf(value: unknown): { id: string } | null {
  return isRecord(value) && typeof value['id'] === 'string' ? { id: value['id'] } : null
}

export function listOf(value: unknown): { rows: Product[]; total: number } | null {
  if (!isRecord(value) || !Array.isArray(value['rows']) || typeof value['total'] !== 'number') return null
  const rows: Product[] = []
  for (const item of value['rows']) {
    const product = productOf(item)
    if (!product) return null
    rows.push(product)
  }
  return { rows, total: value['total'] }
}

/** 调整接口与查回执接口返回的回执。 */
export function receiptOf(value: unknown): AdjustmentReceipt | null {
  if (!isRecord(value)) return null
  const { operation, productId, request, result, by, at, requestId } = value
  if (typeof operation !== 'string' || typeof productId !== 'string' || !isRecord(request) || !isRecord(result)) return null
  if (typeof request['version'] !== 'number' || !isDirection(request['direction']) || typeof request['quantity'] !== 'number' || typeof request['reason'] !== 'string') return null
  if (typeof result['before'] !== 'number' || typeof result['after'] !== 'number' || typeof result['version'] !== 'number') return null
  if (!isRecord(by) || typeof by['id'] !== 'string' || typeof by['name'] !== 'string' || typeof at !== 'string' || typeof requestId !== 'string') return null
  return {
    operation,
    kind: 'adjustment',
    productId,
    request: { version: request['version'], direction: request['direction'], quantity: request['quantity'], reason: request['reason'] },
    result: { before: result['before'], after: result['after'], version: result['version'] },
    by: { id: by['id'], name: by['name'] },
    at,
    requestId,
  }
}

export function ledgerOf(value: unknown): LedgerEntry[] | null {
  if (!isRecord(value) || !Array.isArray(value['rows'])) return null
  const rows: LedgerEntry[] = []
  for (const item of value['rows']) {
    const entry = ledgerEntryOf(item)
    if (!entry) return null
    rows.push(entry)
  }
  return rows
}

function ledgerEntryOf(value: unknown): LedgerEntry | null {
  if (!isRecord(value)) return null
  const { id, productId, operation, direction, quantity, before, after, version, reason, by, at } = value
  if (typeof id !== 'string' || typeof productId !== 'string' || typeof operation !== 'string' || !isDirection(direction)) return null
  if (typeof quantity !== 'number' || typeof before !== 'number' || typeof after !== 'number' || typeof version !== 'number') return null
  if (typeof reason !== 'string' || typeof by !== 'string' || typeof at !== 'string') return null
  return { id, productId, operation, direction, quantity, before, after, version, reason, by, at }
}

export function alertsOf(value: unknown): StockAlerts | null {
  if (!isRecord(value) || typeof value['workspace'] !== 'string' || typeof value['threshold'] !== 'number' || typeof value['count'] !== 'number') return null
  if (!Array.isArray(value['ids']) || !value['ids'].every((id) => typeof id === 'string')) return null
  return { workspace: value['workspace'], threshold: value['threshold'], count: value['count'], ids: value['ids'] }
}
