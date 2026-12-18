import type { AdjustmentReceipt, LedgerEntry, Product, ProductStatus } from '../shared/contract.ts'

/** 存储里的可变副本：事务在副本上修改，接口传输时仍按只读的契约类型返回。 */
export type Stored<T> = { -readonly [K in keyof T]: T[K] }

/**
 * 演示数据的形状与初始内容。接口服务、初始化脚本与重置脚本共用这一份定义。
 * 华东与华南各有一套商品、流水与回执，编号可以相同但互不相干。
 */
export interface WorkspaceData {
  products: Stored<Product>[]
  ledger: Stored<LedgerEntry>[]
  /** 操作标识 → 回执。 */
  operations: Record<string, Stored<AdjustmentReceipt>>
  /** 流水编号计数器。 */
  seq: number
  /** 兼容没有计数器的早期数据，首次创建时从现有编号恢复。 */
  lastProductNumber?: number
}

export interface DemoDatabase {
  format: 1
  /** 这份数据由哪次初始化或重置写入。 */
  seededAt: string
  workspaces: Record<string, WorkspaceData>
}

const CREATED = '2026-12-01T08:00:00.000Z'
const UPDATED = '2026-12-18T01:42:00.000Z'

function product(id: string, name: string, category: string | null, price: number, stock: number, status: ProductStatus, version: number): Product {
  return { id, name, category, price, stock, status, version, createdAt: CREATED, updatedAt: UPDATED, stockUpdatedAt: null }
}

/**
 * 初始数据。断言 K08 依赖这些数值：
 * - 华东 P-1001 库存 12、版本 7，启用；门槛 15 时只有它低于门槛，门槛 10 时没有商品低于门槛；
 * - 华东 P-1003 已停用、P-1007 是草稿，库存都低于门槛，但只有启用的商品才计数；
 * - 华南同编号 P-1001 库存 60、版本 3。
 */
const EAST: Product[] = [
  product('P-1001', '有机燕麦片 500g', '谷物早餐', 4990, 12, 'active', 7),
  product('P-1002', '冷萃咖啡液 12 支装', '饮品', 8910, 86, 'active', 3),
  product('P-1003', '北海道风味牛乳吐司', '烘焙', 2700, 0, 'inactive', 2),
  product('P-1004', '无糖气泡水 柠檬味 330ml×24', '饮品', 7230, 240, 'active', 1),
  product('P-1005', '手冲挂耳咖啡 10 片', '饮品', 4030, 31, 'active', 5),
  product('P-1006', '每日坚果 25g×30', '零食', 12950, 64, 'active', 1),
  product('P-1007', '有机鸡蛋 30 枚', '生鲜', 4640, 9, 'draft', 1),
  product('P-1008', '低脂希腊酸奶 100g×6', '乳品', 3360, 150, 'active', 2),
]

const SOUTH: Product[] = [
  product('P-1001', '有机燕麦片 500g', '谷物早餐', 5190, 60, 'active', 3),
  product('P-1002', '冷萃咖啡液 12 支装', '饮品', 9050, 18, 'active', 2),
  product('P-1003', '手冲挂耳咖啡 10 片', '饮品', 4290, 44, 'active', 1),
]

export function createSeed(now: Date = new Date()): DemoDatabase {
  const scope = (products: Product[]): WorkspaceData => ({ products, ledger: [], operations: {}, seq: 0 })
  return {
    format: 1,
    seededAt: now.toISOString(),
    workspaces: { east: scope(structuredClone(EAST)), south: scope(structuredClone(SOUTH)) },
  }
}
