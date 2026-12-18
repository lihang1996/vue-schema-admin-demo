import { defineView } from '@lh199.123/vue-schema-admin'

/** 库存巡检：默认条件「启用且库存低于门槛」由服务端按 view=stock-check 落实，门槛在详情侧列里可见。 */
export default defineView({
  id: 'stock-check',
  label: '库存巡检',
  columns: ['id', 'name', { id: 'stock', width: 140 }],
  filters: ['name'],
  actions: ['adjust'],
  order: 10,
})
