// 订单管理页
const { withAll, ORDER_STATUS } = require('./enums')

module.exports = {
  api: '/api/proj/order',
  schema: {
    type: 'object',
    properties: {
      order_id: {
        type: 'string',
        label: '订单编号',
        tableOption: { width: 190 },
        searchOption: { comType: 'input' },
      },
      status: {
        type: 'string',
        label: '订单状态',
        tableOption: { width: 96, comType: 'tag', enumList: ORDER_STATUS },
        searchOption: { comType: 'select', enumList: withAll(ORDER_STATUS), default: 'all' },
      },
      create_time: {
        type: 'string',
        label: '下单时间',
        tableOption: { width: 150 },
        searchOption: { comType: 'dateRange' },
      },
      product_name: {
        type: 'string',
        label: '商品',
        tableOption: { 'min-width': 260, 'show-overflow-tooltip': true },
        searchOption: { comType: 'input' },
      },
      quantity: { type: 'number', label: '件数', tableOption: { width: 70, align: 'right' } },
      pay_amount: { type: 'number', label: '实付金额', tableOption: { width: 110, align: 'right', comType: 'amount' } },
      nickname: {
        type: 'string',
        label: '买家',
        tableOption: { width: 100 },
        searchOption: { comType: 'input' },
      },
      region: { type: 'string', label: '收货地区', tableOption: { width: 150, 'show-overflow-tooltip': true } },
    },
  },
  tableConfig: {
    rowButtons: [
      { label: '详情', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'orderDetail' } },
      // 只有待发货的订单才显示
      { label: '发货', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'orderShip' }, visibleWhen: { field: 'status', value: 'paid' } },
    ],
  },
  // 订单详情和发货不是普通表单，由业务自己写组件
  componentConfig: { orderDetail: {}, orderShip: {} },
}
