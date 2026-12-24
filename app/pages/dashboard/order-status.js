// 自定义页面里展示订单用的状态文字与金额格式，列表页的在 model/business/schemas/enums.js
export const STATUS = {
  unpaid: { label: '待付款', type: 'info' },
  paid: { label: '待发货', type: 'warning' },
  shipped: { label: '已发货', type: 'primary' },
  done: { label: '已完成', type: 'success' },
  closed: { label: '已关闭', type: 'info' },
}

export const money = (value) => `¥${Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
