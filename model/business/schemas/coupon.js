// 优惠券页，只有淘宝店有
const { withAll, COUPON_TYPE, PERIOD_STATUS } = require('./enums')

module.exports = {
  api: '/api/proj/coupon',
  schema: {
    type: 'object',
    properties: {
      coupon_name: {
        type: 'string',
        label: '优惠券名称',
        minLength: 2,
        maxLength: 20,
        tableOption: { 'min-width': 180 },
        searchOption: { comType: 'input' },
        createFormOption: { comType: 'input' },
        editFormOption: { comType: 'input' },
      },
      type: {
        type: 'string',
        label: '类型',
        tableOption: { width: 80, enumList: COUPON_TYPE },
        searchOption: { comType: 'select', enumList: withAll(COUPON_TYPE), default: 'all' },
        createFormOption: { comType: 'select', enumList: COUPON_TYPE, default: 'amount' },
        editFormOption: { comType: 'select', enumList: COUPON_TYPE },
      },
      // 后端拼好的文字，如「满 99 元减 15 元」
      benefit: { type: 'string', label: '优惠内容', tableOption: { 'min-width': 160 } },
      threshold: {
        type: 'number',
        label: '使用门槛',
        minimum: 0,
        maximum: 99999,
        createFormOption: { comType: 'inputNumber', precision: 2, placeholder: '订单满多少元可用' },
        editFormOption: { comType: 'inputNumber', precision: 2 },
      },
      // 选了满减才填减多少，选了折扣才填打几折
      reduce: {
        type: 'number',
        label: '减免金额',
        minimum: 0.1,
        maximum: 99999,
        createFormOption: { comType: 'inputNumber', precision: 2, placeholder: '减多少元', visibleWhen: { field: 'type', value: 'amount' } },
        editFormOption: { comType: 'inputNumber', precision: 2, visibleWhen: { field: 'type', value: 'amount' } },
      },
      discount: {
        type: 'number',
        label: '折扣',
        minimum: 0.1,
        maximum: 9.9,
        createFormOption: { comType: 'inputNumber', precision: 1, placeholder: '打几折，如 8.5', visibleWhen: { field: 'type', value: 'discount' } },
        editFormOption: { comType: 'inputNumber', precision: 1, visibleWhen: { field: 'type', value: 'discount' } },
      },
      total: {
        type: 'integer',
        label: '发放总量',
        minimum: 1,
        maximum: 1000000,
        tableOption: { width: 100, align: 'right' },
        createFormOption: { comType: 'inputNumber', precision: 0 },
        editFormOption: { comType: 'inputNumber', precision: 0 },
      },
      received: { type: 'number', label: '已领取', tableOption: { width: 90, align: 'right' } },
      used: { type: 'number', label: '已使用', tableOption: { width: 90, align: 'right' } },
      // 表单里选日期范围，用的是自己写的控件
      valid_period: {
        type: 'array',
        label: '有效期',
        createFormOption: { comType: 'dateRange' },
        editFormOption: { comType: 'dateRange' },
      },
      // 列表里分成两列显示
      start_date: { type: 'string', label: '开始日期', tableOption: { width: 112 } },
      end_date: { type: 'string', label: '结束日期', tableOption: { width: 112 } },
      status: {
        type: 'string',
        label: '状态',
        tableOption: { width: 90, comType: 'tag', enumList: PERIOD_STATUS },
        searchOption: { comType: 'select', enumList: withAll(PERIOD_STATUS), default: 'all' },
      },
    },
    required: ['coupon_name', 'type', 'threshold', 'reduce', 'discount', 'total', 'valid_period'],
  },
  tableConfig: {
    headerButtons: [
      { label: '新建优惠券', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'createForm' } },
    ],
    // 已经开始发放的券不能改也不能删
    rowButtons: [
      { label: '编辑', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'editForm' }, visibleWhen: { field: 'status', value: 'waiting' } },
      { label: '删除', type: 'danger', eventKey: 'remove', eventOption: { params: { coupon_id: 'schema::coupon_id' } }, visibleWhen: { field: 'status', value: 'waiting' } },
    ],
  },
  componentConfig: {
    createForm: { title: '新建优惠券', saveBtnText: '保存' },
    editForm: { mainKey: 'coupon_id', title: '编辑优惠券', saveBtnText: '保存' },
  },
}
