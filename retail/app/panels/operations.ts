/**
 * 待核实的库存调整：提交前登记，拿到回执或确认未生效后移除。登记在 sessionStorage，
 * 所以关掉对话框、刷新页面后，详情侧列仍能按原操作标识核实，而不是重新提交。
 */
export interface Receipt {
  operation: string
  productId: string
  delta: number
  before: number
  stock: number
  version: string
  ledgerId: string
  at: string
  replay?: boolean
}

export interface Pending {
  operation: string
  workspace: string
  productId: string
  delta: number
  reason: string
  at: string
}

const PENDING = 'retail.pending'
const VERIFIED = 'retail.verified'

function load<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null) ?? fallback
  } catch {
    return fallback
  }
}

export function pendingFor(workspace: string, productId: string): Pending[] {
  return Object.values(load<Record<string, Pending>>(PENDING, {})).filter((p) => p.workspace === workspace && p.productId === productId)
}

export function remember(entry: Pending): void {
  sessionStorage.setItem(PENDING, JSON.stringify({ ...load<Record<string, Pending>>(PENDING, {}), [entry.operation]: entry }))
}

export function forget(operation: string): void {
  const all = load<Record<string, Pending>>(PENDING, {})
  delete all[operation]
  sessionStorage.setItem(PENDING, JSON.stringify(all))
}

/** 核实过的操作：流水里标注「已核实」。 */
export function markVerified(operation: string): void {
  sessionStorage.setItem(VERIFIED, JSON.stringify([...new Set([...load<string[]>(VERIFIED, []), operation])]))
}

export function isVerified(operation: string): boolean {
  return load<string[]>(VERIFIED, []).includes(operation)
}
