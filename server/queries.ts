import { HttpError } from '@lh199.123/vue-schema-admin/server'
import { VIEW, type ProductStatus } from '../shared/contract.ts'
import { SORTABLE_FIELDS, type SortRule } from '../app/service/product.ts'

/**
 * 把接口查询参数整理成类型化的输入。规则已按 JSON Schema 校验过类型，
 * 这里只做收窄与业务校验（排序字段是否允许），不放过未知值。
 */
export function text(query: Readonly<Record<string, unknown>>, key: string): string | null {
  const value = query[key]
  return typeof value === 'string' && value !== '' ? value : null
}

export function integer(query: Readonly<Record<string, unknown>>, key: string): number | null {
  const value = query[key]
  return typeof value === 'number' && Number.isInteger(value) ? value : null
}

function isStatus(value: string): value is ProductStatus {
  return value === 'draft' || value === 'active' || value === 'inactive'
}

/** `stock.asc,id.desc` → [{ field: 'stock', dir: 'asc' }, …]；不在白名单里的字段直接拒绝。 */
export function parseSort(query: Readonly<Record<string, unknown>>): readonly SortRule[] {
  const raw = text(query, 'sort')
  if (raw === null) return []
  return raw.split(',').map((part) => {
    const [field, dir, extra] = part.split('.')
    if (!field || (dir !== 'asc' && dir !== 'desc') || extra !== undefined || !SORTABLE_FIELDS.includes(field)) {
      throw new HttpError(400, 'DEMO_E_BAD_SORT', `不支持的排序：${part}`, { fields: [{ path: 'query.sort', message: '不支持的排序字段' }] })
    }
    return { field, dir }
  })
}

/** 状态条件：`status=active,draft` → ['active', 'draft']。 */
export function parseStatuses(query: Readonly<Record<string, unknown>>): readonly ProductStatus[] {
  const raw = text(query, 'status')
  const values = raw === null ? [] : raw.split(',')
  if (!values.every(isStatus)) throw new HttpError(400, 'DEMO_E_BAD_STATUS', '不支持的商品状态')
  return values
}

export function parseView(query: Readonly<Record<string, unknown>>): string {
  return text(query, 'view') ?? VIEW.maintenance
}
