<!-- 订单详情抽屉 -->
<template>
  <el-drawer v-model="isShow" title="订单详情" :size="640">
    <div v-loading="loading" class="order-detail">
      <template v-if="order">
        <div class="summary">
          <span class="order-id">{{ order.order_id }}</span>
          <el-tag :type="STATUS[order.status].type" disable-transitions>{{ STATUS[order.status].label }}</el-tag>
        </div>

        <h3>商品清单</h3>
        <el-table :data="order.items">
          <el-table-column prop="product_name" label="商品" min-width="220" show-overflow-tooltip />
          <el-table-column label="单价" width="96" align="right">
            <template #default="{ row }">{{ money(row.price) }}</template>
          </el-table-column>
          <el-table-column prop="quantity" label="数量" width="64" align="right" />
          <el-table-column label="小计" width="104" align="right">
            <template #default="{ row }">{{ money(row.price * row.quantity) }}</template>
          </el-table-column>
        </el-table>
        <dl class="amount">
          <div><dt>商品总额</dt><dd>{{ money(order.total_amount) }}</dd></div>
          <div v-if="order.discount"><dt>店铺优惠</dt><dd>-{{ money(order.discount) }}</dd></div>
          <div class="pay"><dt>{{ order.pay_time ? '实付金额' : '应付金额' }}</dt><dd>{{ money(order.pay_amount) }}</dd></div>
        </dl>

        <h3>收货与物流</h3>
        <el-descriptions :column="2" border>
          <el-descriptions-item label="买家">{{ order.nickname }}</el-descriptions-item>
          <el-descriptions-item label="手机号">{{ order.phone }}</el-descriptions-item>
          <el-descriptions-item label="收货地区">{{ order.region }}</el-descriptions-item>
          <el-descriptions-item label="物流公司">{{ order.carrier || '-' }}</el-descriptions-item>
          <el-descriptions-item label="运单号" :span="2">{{ order.tracking_no || '-' }}</el-descriptions-item>
          <el-descriptions-item label="买家留言" :span="2">{{ order.remark || '-' }}</el-descriptions-item>
        </el-descriptions>

        <h3>订单进度</h3>
        <el-timeline>
          <el-timeline-item v-for="item in progress" :key="item.label" :timestamp="item.time" placement="top" type="primary">
            {{ item.label }}
          </el-timeline-item>
        </el-timeline>
      </template>
    </div>
  </el-drawer>
</template>

<script setup>
import { ref, computed } from 'vue'
import $curl from '$elpisCurl'
import { STATUS, money } from '../../../../order-status.js'

// 弹窗名字，模型里用它来打开
const name = ref('orderDetail')
const isShow = ref(false)
const loading = ref(false)
const order = ref(null)

// 订单进度，没到的步骤不显示
const progress = computed(() => [
  { label: '买家确认收货', time: order.value.done_time },
  { label: '卖家已发货', time: order.value.ship_time },
  { label: '买家已付款', time: order.value.pay_time },
  { label: '买家下单', time: order.value.create_time },
].filter((item) => item.time))

// 打开，并取这笔订单的数据
const show = async ({ order_id: orderId }) => {
  isShow.value = true
  order.value = null
  loading.value = true
  const res = await $curl({ method: 'get', url: '/api/proj/order', query: { order_id: orderId } }).catch(() => null)
  loading.value = false
  order.value = res?.data ?? null
}

defineExpose({ name, show })
</script>

<style lang="less" scoped>
.order-detail {
  min-height: 200px;

  h3 {
    margin: 24px 0 12px;
    font-size: 14px;
    font-weight: 600;
  }
}

.summary {
  display: flex;
  align-items: center;
  gap: 10px;

  .order-id {
    font-size: 16px;
    font-weight: 600;
  }
}

.amount {
  margin: 12px 0 0;
  padding-right: 12px;

  div {
    display: flex;
    justify-content: flex-end;
    line-height: 26px;
  }

  dt {
    color: var(--app-text-muted);
  }

  dd {
    width: 120px;
    margin: 0;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .pay dd {
    font-size: 16px;
    font-weight: 600;
  }
}

.el-timeline {
  padding-left: 2px;
}
</style>
