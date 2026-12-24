// 商品管理页
const { withAll, CATEGORY, PRODUCT_STATUS, STOCK_STATUS } = require('./enums')

module.exports = {
  api: '/api/proj/product',
  schema: {
    type: 'object',
    properties: {
      product_id: {
        type: 'string',
        label: '商品 ID',
        tableOption: { width: 110 },
        editFormOption: { comType: 'input', disabled: true },
        detailPanelOption: {},
      },
      product_name: {
        type: 'string',
        label: '商品标题',
        minLength: 2,
        maxLength: 60,
        tableOption: { 'min-width': 260, 'show-overflow-tooltip': true },
        searchOption: { comType: 'input' },
        createFormOption: { comType: 'input' },
        editFormOption: { comType: 'input' },
        detailPanelOption: {},
      },
      category: {
        type: 'string',
        label: '商品分类',
        tableOption: { width: 110 },
        searchOption: { comType: 'select', enumList: withAll(CATEGORY), default: 'all' },
        createFormOption: { comType: 'select', enumList: CATEGORY },
        editFormOption: { comType: 'select', enumList: CATEGORY },
        detailPanelOption: {},
      },
      price: {
        type: 'number',
        label: '售价',
        minimum: 0.01,
        maximum: 99999,
        tableOption: { width: 100, align: 'right', comType: 'amount' },
        createFormOption: { comType: 'inputNumber', precision: 2 },
        editFormOption: { comType: 'inputNumber', precision: 2 },
        detailPanelOption: { comType: 'amount' },
      },
      stock: {
        type: 'integer',
        label: '可售库存',
        minimum: 0,
        maximum: 999999,
        tableOption: { width: 100, align: 'right' },
        createFormOption: { comType: 'inputNumber', precision: 0 },
        editFormOption: { comType: 'inputNumber', precision: 0 },
        detailPanelOption: {},
      },
      sales: {
        type: 'number',
        label: '近 30 天销量',
        tableOption: { width: 120, align: 'right' },
        detailPanelOption: {},
      },
      // 后端按库存和销量算出来的，只展示
      stock_status: {
        type: 'string',
        label: '库存状态',
        tableOption: { width: 106, comType: 'tag', enumList: STOCK_STATUS },
        detailPanelOption: { comType: 'tag', enumList: STOCK_STATUS },
      },
      // 只用来搜索，不是商品的字段
      only_short: {
        type: 'string',
        label: '库存预警',
        searchOption: { comType: 'checkbox', text: '只看不足 7 天的商品' },
      },
      status: {
        type: 'string',
        label: '商品状态',
        tableOption: { width: 96, comType: 'tag', enumList: PRODUCT_STATUS },
        searchOption: { comType: 'select', enumList: withAll(PRODUCT_STATUS), default: 'all' },
        createFormOption: { comType: 'select', enumList: PRODUCT_STATUS, default: 'on' },
        editFormOption: { comType: 'select', enumList: PRODUCT_STATUS },
        detailPanelOption: { comType: 'tag', enumList: PRODUCT_STATUS },
      },
      update_time: {
        type: 'string',
        label: '更新时间',
        tableOption: { width: 150 },
        detailPanelOption: {},
      },
    },
    required: ['product_name', 'category', 'price', 'stock'],
  },
  tableConfig: {
    // 表格右上角的按钮
    headerButtons: [
      { label: '新增商品', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'createForm' } },
    ],
    // 每行的按钮
    rowButtons: [
      { label: '详情', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'detailPanel' } },
      { label: '编辑', type: 'primary', eventKey: 'showComponent', eventOption: { comName: 'editForm' } },
      { label: '删除', type: 'danger', eventKey: 'remove', eventOption: { params: { product_id: 'schema::product_id' } } },
    ],
  },
  // 按钮打开的抽屉
  componentConfig: {
    createForm: { title: '新增商品', saveBtnText: '保存' },
    editForm: { mainKey: 'product_id', title: '编辑商品', saveBtnText: '保存' },
    detailPanel: { mainKey: 'product_id', title: '商品详情' },
  },
}
