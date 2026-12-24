// 页面共用的选项。type 是标签颜色，取值同 Element Plus 的 el-tag
// 搜索用的选项，前面多一个「全部」
exports.withAll = (list) => [{ label: '全部', value: 'all' }, ...list]

// 商品分类
exports.CATEGORY = ['衣物清洁', '厨房清洁', '家居清洁', '个人护理', '生活用纸', '一次性用品'].map((value) => ({ label: value, value }))
// 商品状态
exports.PRODUCT_STATUS = [
  { label: '销售中', value: 'on', type: 'success' },
  { label: '已下架', value: 'off', type: 'info' },
]
// 库存状态
exports.STOCK_STATUS = [
  { label: '充足', value: 'normal', type: 'success' },
  { label: '不足 7 天', value: 'short', type: 'danger' },
  { label: '无货', value: 'empty', type: 'info' },
]
// 订单状态
exports.ORDER_STATUS = [
  { label: '待付款', value: 'unpaid', type: 'info' },
  { label: '待发货', value: 'paid', type: 'warning' },
  { label: '已发货', value: 'shipped', type: 'primary' },
  { label: '已完成', value: 'done', type: 'success' },
  { label: '已关闭', value: 'closed', type: 'info' },
]
// 会员等级
exports.CLIENT_LEVEL = [
  { label: '普通会员', value: 'normal', type: 'info' },
  { label: '银卡会员', value: 'silver', type: 'primary' },
  { label: '金卡会员', value: 'gold', type: 'warning' },
]
// 优惠券类型
exports.COUPON_TYPE = [{ label: '满减', value: 'amount' }, { label: '折扣', value: 'discount' }]
// 活动状态
exports.PERIOD_STATUS = [
  { label: '未开始', value: 'waiting', type: 'warning' },
  { label: '进行中', value: 'running', type: 'success' },
  { label: '已结束', value: 'ended', type: 'info' },
]
// 资质状态
exports.LICENSE_STATUS = [
  { label: '有效', value: 'valid', type: 'success' },
  { label: '即将到期', value: 'expiring', type: 'warning' },
  { label: '已过期', value: 'expired', type: 'danger' },
]
