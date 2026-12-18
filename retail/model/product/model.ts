import { defineResource } from '@lh199.123/vue-schema-admin'

/**
 * 商品：商品维护（默认视图）给运营用，库存巡检（view/stock-check.ts）给仓库主管用，二者共用一个 provider。
 * 库存不在表单里：只能通过「调整库存」改变，并留下流水。
 */
export default defineResource({
  id: 'product',
  label: '商品',
  identity: 'id',
  provider: 'product',
  menu: { path: '/products', icon: 'box', order: 10, ability: 'product.view' },
  aside: 'stock-ledger',
  fields: [
    { id: 'id', kind: 'id', label: '编号', list: { width: 110 } },
    { id: 'name', kind: 'text', label: '商品名称', list: { width: 240 }, filter: { op: 'contains' }, form: { required: true, span: 24 }, rules: { maxLength: 60 } },
    { id: 'category', kind: 'text', label: '分类', emptyText: '未分类', list: { width: 110 }, rules: { maxLength: 20 } },
    { id: 'price', kind: 'money', label: '售价', currency: 'CNY', scale: 2, ability: { write: 'product.price' }, list: { width: 120, sortable: true }, filter: { op: 'between' }, form: { required: true }, rules: { min: 0 } },
    { id: 'stock', kind: 'integer', label: '可用库存', list: { width: 110, sortable: true }, form: false },
    {
      id: 'status',
      kind: 'enum',
      label: '状态',
      default: 'draft',
      list: { width: 100 },
      filter: { op: 'in' },
      form: false,
      options: [
        { value: 'active', label: '启用', tone: 'success' },
        { value: 'inactive', label: '已停用' },
        { value: 'draft', label: '草稿', tone: 'warning' },
      ],
    },
    { id: 'updatedAt', kind: 'datetime', label: '更新于', list: { width: 160, align: 'right', sortable: true }, form: false },
  ],
  actions: [
    // 写出保留动作 create 才能给「新建」配能力；不写时只要 provider 有 create 就显示。
    { id: 'create', label: '新建商品', scope: 'page', ability: 'product.create' },
    { id: 'adjust', label: '调整库存', scope: 'row', ability: 'product.adjustStock', panel: 'stock-adjust' },
    { id: 'activate', label: '启用', scope: 'row', ability: 'product.edit' },
    { id: 'deactivate', label: '停用', scope: 'row', ability: 'product.edit', confirm: '停用后门店不再售卖这个商品，可以随时重新启用。' },
    { id: 'remove', label: '删除草稿', scope: 'row', ability: 'product.remove', danger: true, confirm: '只能删除草稿商品，删除后不能恢复。' },
  ],
})
