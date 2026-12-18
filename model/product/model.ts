import { defineResource } from '@lh199.123/vue-schema-admin'
import { ABILITY } from '../../shared/contract.ts'

/**
 * 零售商品（technical-design §8.1、§14.1）。
 * - 售价：主管可读不可写（需要 product.price.write）；库存：新增可设初值，编辑时只读，只能通过「调整库存」动作修改；
 * - 状态：不进表单，只能通过启用 / 停用动作改变；
 * - 动作面板 adjust-stock 与详情侧列 stock-ledger 在 createAdminApp 的 panels 里注册。
 */
export default defineResource({
  id: 'product',
  label: '商品',
  identity: 'id',
  provider: 'product',
  menu: { path: '/products', icon: 'box', ability: ABILITY.view },
  aside: 'stock-ledger',
  actions: [
    { id: 'create', label: '新建商品', scope: 'page', ability: ABILITY.create },
    { id: 'edit', label: '编辑', scope: 'row', ability: ABILITY.edit },
    { id: 'adjust-stock', label: '调整库存', scope: 'row', ability: ABILITY.adjustStock, panel: 'adjust-stock' },
    { id: 'activate', label: '启用', scope: 'row', ability: ABILITY.edit, confirm: '启用后商品开始售卖，并计入低库存巡检。' },
    { id: 'deactivate', label: '停用', scope: 'row', ability: ABILITY.edit, confirm: '停用后商品不再售卖，也不再计入低库存巡检。' },
    { id: 'remove', label: '删除', scope: 'row', ability: ABILITY.remove, danger: true, confirm: '只能删除没有库存流水的草稿，删除后不能恢复。' },
  ],
  fields: [
    { id: 'id', kind: 'id', label: '编号', list: { width: 100 } },
    {
      id: 'name',
      kind: 'text',
      label: '商品名称',
      list: { width: 240 },
      filter: { op: 'contains' },
      form: { required: true, span: 24, help: '最多 60 个字' },
      rules: { maxLength: 60 },
      ability: { write: ABILITY.edit },
    },
    { id: 'category', kind: 'text', label: '分类', emptyText: '未分类', list: { width: 110 }, form: { span: 12 }, rules: { maxLength: 40 }, ability: { write: ABILITY.edit } },
    {
      id: 'price',
      kind: 'money',
      label: '售价',
      currency: 'CNY',
      scale: 2,
      list: { width: 110, sortable: true },
      filter: { op: 'between' },
      form: { required: true, span: 12, group: '价格与库存' },
      rules: { min: 0 },
      ability: { write: ABILITY.priceWrite },
    },
    {
      id: 'stock',
      kind: 'integer',
      label: '库存',
      default: 0,
      list: { width: 100, sortable: true },
      filter: { op: 'between' },
      form: { create: 'editable', edit: 'readonly', span: 12, group: '价格与库存', help: '新增时填初始库存；之后只能通过「调整库存」动作修改。' },
      rules: { min: 0 },
    },
    {
      id: 'status',
      kind: 'enum',
      label: '状态',
      list: { width: 96 },
      filter: { op: 'in' },
      form: false,
      options: [
        { value: 'draft', label: '草稿' },
        { value: 'active', label: '启用', tone: 'success' },
        { value: 'inactive', label: '已停用' },
      ],
    },
    { id: 'updatedAt', kind: 'datetime', label: '更新于', list: { width: 160, align: 'right', sortable: true }, form: false },
    { id: 'stockUpdatedAt', kind: 'datetime', label: '库存更新于', list: false, form: false },
  ],
})
