// 业务自己的弹层组件，在模型的 tableConfig 里用 eventOption.comName 打开
import orderDetail from './order-detail/order-detail.vue'
import orderShip from './order-ship/order-ship.vue'

export default {
  orderDetail: { component: orderDetail },
  orderShip: { component: orderShip },
}
