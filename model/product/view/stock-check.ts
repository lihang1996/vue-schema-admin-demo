import { defineView } from '@lh199.123/vue-schema-admin'

/**
 * 库存巡检（technical-design §14.1）：给仓库主管用的视图。
 * 只看编号、名称、库存与状态，只有「调整库存」一个动作；默认条件「启用且低库存」由服务端按视图加上。
 */
export default defineView({
  id: 'stock-check',
  label: '库存巡检',
  columns: ['id', 'name', { id: 'stock', width: 140 }, 'status'],
  filters: ['name'],
  actions: ['adjust-stock'],
})
