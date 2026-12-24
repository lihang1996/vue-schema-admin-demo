// 限时购页，只有淘宝店有，只能查看
const { withAll, PERIOD_STATUS } = require('./enums')

module.exports = {
  api: '/api/proj/flash_sale',
  schema: {
    type: 'object',
    properties: {
      flash_id: { type: 'string', label: '活动编号', tableOption: { width: 110 } },
      product_name: { type: 'string', label: '商品标题', tableOption: { 'min-width': 240, 'show-overflow-tooltip': true }, searchOption: { comType: 'input' } },
      price: { type: 'number', label: '日常价', tableOption: { width: 100, align: 'right', comType: 'amount' } },
      flash_price: { type: 'number', label: '活动价', tableOption: { width: 100, align: 'right', comType: 'amount' } },
      limit: { type: 'number', label: '活动库存', tableOption: { width: 100, align: 'right' } },
      sold: { type: 'number', label: '已售', tableOption: { width: 90, align: 'right' } },
      start_date: { type: 'string', label: '开始日期', tableOption: { width: 120 } },
      end_date: { type: 'string', label: '结束日期', tableOption: { width: 120 } },
      status: {
        type: 'string',
        label: '活动状态',
        tableOption: { width: 100, comType: 'tag', enumList: PERIOD_STATUS },
        searchOption: { comType: 'select', enumList: withAll(PERIOD_STATUS), default: 'all' },
      },
    },
  },
}
