import { ref } from 'vue'
import type { AdjustmentRequest } from '../../shared/contract.ts'

/**
 * 结果未知的操作记在 sessionStorage：关掉对话框之后，详情页侧列还能找到它并重新核实。
 * 带标签页作用域，不进地址栏；每条都带工作区，切换工作区后互不可见。
 */
export interface PendingOperation {
  readonly operation: string
  readonly workspace: string
  readonly productId: string
  readonly request: AdjustmentRequest
  readonly at: string
}



/** 存储每变一次就加一。侧列监听它，对话框里选「稍后处理」后提醒能立刻出现。 */
export const pendingVersion = ref(0)

function touch(): void {
  pendingVersion.value += 1
}

function isDirection(value: unknown): value is AdjustmentRequest['direction'] {
  return value === 'decrease' || value === 'increase'
}

function read(key: string): unknown {
  const text = sessionStorage.getItem(key)
  if (text === null) return []
  try {
    return JSON.parse(text) as unknown
  } catch {
    return []
  }
}

function write(key: string, value: unknown): void {
  sessionStorage.setItem(key, JSON.stringify(value))
}

function pendingOf(value: unknown): PendingOperation[] {
  if (!Array.isArray(value)) return []
  const out: PendingOperation[] = []
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue
    const { operation, workspace, productId, request, at } = item as Record<string, unknown>
    if (typeof operation !== 'string' || typeof workspace !== 'string' || typeof productId !== 'string' || typeof at !== 'string') continue
    if (typeof request !== 'object' || request === null) continue
    const { version, direction, quantity, reason } = request as Record<string, unknown>
    if (typeof version !== 'number' || !isDirection(direction) || typeof quantity !== 'number' || typeof reason !== 'string') continue
    out.push({ operation, workspace, productId, request: { version, direction, quantity, reason }, at })
  }
  return out
}

export function operationHistory(userId: string, workspaceId: string) {
  const scope = JSON.stringify([userId, workspaceId])
  const pendingKey = 'vsa-demo.pending:' + scope
  const verifiedKey = 'vsa-demo.verified:' + scope
  /** 某个工作区里某个商品尚未确认的操作。 */
  function pendingFor(workspace: string | null, productId: string | null): PendingOperation[] {
    return pendingOf(read(pendingKey)).filter((p) => p.workspace === workspace && p.productId === productId)
  }

  /** 记下一笔结果未知的操作；同一标识只记一次。 */
  function rememberPending(entry: PendingOperation): void {
    const rest = pendingOf(read(pendingKey)).filter((p) => p.operation !== entry.operation)
    write(pendingKey, [...rest, entry])
    touch()
  }

  function forgetPending(operation: string): void {
    write(pendingKey, pendingOf(read(pendingKey)).filter((p) => p.operation !== operation))
    touch()
  }

  /** 核实成功的操作标识，流水里据此标出「已核实」。只保留最近 50 个。 */
  function verifiedOperations(): ReadonlySet<string> {
    const value = read(verifiedKey)
    return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [])
  }

  function markVerified(operation: string): void {
    write(verifiedKey, [...verifiedOperations(), operation].slice(-50))
    touch()
  }
  return { pendingFor, rememberPending, forgetPending, verifiedOperations, markVerified }
}
