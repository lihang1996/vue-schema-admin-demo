// 客户管理页
const { withAll, CLIENT_LEVEL } = require('./enums')

module.exports = {
  api: '/api/proj/client',
  schema: {
    type: 'object',
    properties: {
      client_id: { type: 'string', label: '客户编号', tableOption: { width: 120 }, editFormOption: { comType: 'input', disabled: true }, detailPanelOption: {} },
      nickname: {
        type: 'string',
        label: '客户昵称',
        tableOption: { 'min-width': 120 },
        searchOption: { comType: 'input' },
        editFormOption: { comType: 'input', disabled: true },
        detailPanelOption: {},
      },
      phone: { type: 'string', label: '手机号', tableOption: { width: 130 }, detailPanelOption: {} },
      region: { type: 'string', label: '常用地区', tableOption: { 'min-width': 150 }, detailPanelOption: {} },
      level: {
        type: 'string',
        label: '会员等级',
        tableOption: { width: 110, comType: 'tag', enumList: CLIENT_LEVEL },
        searchOption: { comType: 'select', enumList: withAll(CLIENT_LEVEL), default: 'all' },
        editFormOption: { comType: 'select', enumList: CLIENT_LEVEL },
        detailPanelOption: { comType: 'tag', enumList: CLIENT_LEVEL },
      },
      order_count: { type: 'number', label: '订单数', tableOption: { width: 90, align: 'right' }, detailPanelOption: {} },
      total_amount: { type: 'number', label: '累计消费', tableOption: { width: 120, align: 'right', comType: 'amount' }, detailPanelOption: { comType: 'amount' } },
      last_order_time: { type: 'string', label: '最近下单', tableOption: { width: 160 }, searchOption: { comType: 'dateRange' }, detailPanelOption: {} },
      remark: {
        type: 'string',
        label: '客服备注',
        maxLength: 100,
        tableOption: { 'min-width': 140, 'show-overflow-tooltip': true },
        editFormOption: { comType: 'input', type: 'textarea', rows: 3, 'show-word-limit': true },
        detailPanelOption: {},
      },
    },
  },
  tableConfig: {
    // 只能看和改，不能新增和删除
    rowButtons: [
      { label: '详情', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'detailPanel' } },
      { label: '编辑', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'editForm' } },
    ],
  },
  componentConfig: {
    editForm: { mainKey: 'client_id', title: '编辑客户', saveBtnText: '保存' },
    detailPanel: { mainKey: 'client_id', title: '客户详情' },
  },
}
