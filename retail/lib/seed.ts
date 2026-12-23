import { randomBytes, scryptSync } from 'node:crypto'
import type { Data, LedgerEntry, Product, ProductStatus } from './types.ts'

/** 演示账号的统一密码，只用于本地演示；部署前请在 README 的「上线前」一节替换账号。 */
export const DEMO_PASSWORD = 'retail-demo'

export function hashPassword(password: string, salt = randomBytes(16).toString('hex')): { salt: string; passwordHash: string } {
  return { salt, passwordHash: scryptSync(password, salt, 32).toString('hex') }
}

const at = (day: number, hour: number) => new Date(Date.UTC(2026, 11, day, hour, 0, 0)).toISOString()

function product(id: string, name: string, category: string | null, price: number, stock: number, status: ProductStatus, version: number, day = 10): Product {
  return { id, name, category, price, stock, status, version, updatedAt: at(day, 2) }
}

/**
 * 初始数据。验收脚本依赖其中几条：
 * - 华东 P-1001 库存 12、版本 7、启用；门槛 15 时它是唯一的低库存启用商品，门槛 10 时一件也没有。
 * - 华东 P-1004 库存 3 但已停用、P-1005 库存 0 但是草稿：都不计入低库存。
 * - 华南 P-1001 是另一条记录：库存 60、版本 3。
 */
export function seed(): Data {
  const east: Product[] = [
    product('P-1001', '有机燕麦片 500g', '谷物早餐', 4990, 12, 'active', 7, 14),
    product('P-1002', '冷萃咖啡液 12 支装', '饮品', 8910, 86, 'active', 2),
    product('P-1003', '低温鲜牛奶 950ml', '乳品', 1890, 15, 'active', 5),
    product('P-1004', '手冲滤杯 V60', '器具', 6900, 3, 'inactive', 4),
    product('P-1005', '冻干草莓脆 30g', '零食', 1590, 0, 'draft', 1),
    product('P-1006', '全麦吐司 400g', '烘焙', 1290, 48, 'active', 3),
    product('P-1007', '海盐黄油 200g', '乳品', 3690, 22, 'active', 2),
    product('P-1008', '原味希腊酸奶 1kg', '乳品', 4290, 31, 'active', 6),
    product('P-1009', '挂耳咖啡 10 片', '饮品', 5900, 120, 'active', 2),
    product('P-1010', '坚果什锦 750g', '零食', 9900, 17, 'active', 3),
  ]
  const south: Product[] = [
    product('P-1001', '有机燕麦片 500g', '谷物早餐', 4990, 60, 'active', 3),
    product('P-1002', '冷萃咖啡液 12 支装', '饮品', 8910, 9, 'active', 2),
    product('P-1006', '全麦吐司 400g', '烘焙', 1290, 26, 'active', 1),
  ]
  const ledger: LedgerEntry[] = [
    { id: 'L-0001', workspace: 'east', productId: 'P-1001', operation: 'op_seed_1', delta: 40, before: 0, after: 40, version: 5, reason: '首批入库', user: { id: 'chen', name: '陈立' }, at: at(12, 1) },
    { id: 'L-0002', workspace: 'east', productId: 'P-1001', operation: 'op_seed_2', delta: -20, before: 40, after: 20, version: 6, reason: '门店调拨', user: { id: 'chen', name: '陈立' }, at: at(13, 6) },
    { id: 'L-0003', workspace: 'east', productId: 'P-1001', operation: 'op_seed_3', delta: -8, before: 20, after: 12, version: 7, reason: '临期报损', user: { id: 'zhou', name: '周岚' }, at: at(14, 2) },
  ]
  const user = (id: string, name: string, role: string, workspaces: Record<string, string[]>) => ({ id, name, role, workspaces, ...hashPassword(DEMO_PASSWORD) })
  const operator = ['product.view', 'product.create', 'product.edit', 'product.price', 'product.remove']
  const supervisor = ['product.view', 'product.edit', 'product.adjustStock', 'inventory.settings']
  return {
    schema: 1,
    workspaces: { east: { label: '华东', threshold: 15 }, south: { label: '华南', threshold: 15 } },
    users: {
      wang: user('wang', '王敏', '商品运营', { east: operator, south: operator }),
      chen: user('chen', '陈立', '华东仓库主管', { east: supervisor }),
      zhou: user('zhou', '周岚', '华东仓库主管', { east: supervisor }),
      lin: user('lin', '林舟', '华南仓库主管', { south: supervisor }),
    },
    sessions: {},
    products: { east: Object.fromEntries(east.map((p) => [p.id, p])), south: Object.fromEntries(south.map((p) => [p.id, p])) },
    ledger,
    operations: {},
  }
}
