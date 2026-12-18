import { createAdminApp, type AdminApp } from '@lh199.123/vue-schema-admin/pages'
import config from '../config/config.default'
import { session } from './session'
import AdjustStockPanel from './panels/adjust-stock.vue'
import StockLedgerPanel from './panels/stock-ledger.vue'

/**
 * 创建后台实例（technical-design §2.3）：配置、模型、接口映射、会话来源与动作面板，只在这里接线一次。
 * 身份、权限与数据范围由接口服务判定；这里不做任何业务判断。样式由入口 app/main.ts 引入。
 */
export function createDemoApp(): AdminApp {
  return createAdminApp({
    config,
    models: import.meta.glob('/model/**/*.ts', { eager: true }),
    providers: import.meta.glob('/app/api/*.ts', { eager: true }),
    session,
    panels: { 'adjust-stock': AdjustStockPanel, 'stock-ledger': StockLedgerPanel },
  })
}
