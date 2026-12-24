<!-- 经营概览 -->
<template>
  <div v-loading="loading" class="overview">
    <template v-if="data">
      <!-- 昨日数据 -->
      <section class="metrics">
        <div v-for="item in metrics" :key="item.label" class="panel metric">
          <div class="label">{{ item.label }}</div>
          <div class="value">{{ item.value }}</div>
          <div class="compare">较前一日 {{ item.change }}</div>
        </div>
      </section>

      <!-- 走势和待办 -->
      <section class="row">
        <div class="panel">
          <header>
            <h2>近 30 天成交额</h2>
            <span class="hint">合计 {{ money(total) }}</span>
          </header>
          <trend-chart :data="data.trend" />
        </div>
        <div class="panel">
          <header><h2>待处理</h2></header>
          <ul class="todo">
            <li v-for="item in todo" :key="item.label">
              <button type="button" @click="open(item.key, item.query)">
                <span>{{ item.label }}</span>
                <span class="count" :class="{ active: item.count > 0 }">{{ item.count }}</span>
                <el-icon><ArrowRight /></el-icon>
              </button>
            </li>
          </ul>
        </div>
      </section>

      <!-- 最新订单和销售排行 -->
      <section class="row">
        <div class="panel">
          <header>
            <h2>最新订单</h2>
            <el-button link type="primary" @click="open('order')">全部订单</el-button>
          </header>
          <el-table :data="data.recent">
            <el-table-column prop="create_time" label="下单时间" width="146" />
            <el-table-column prop="product_name" label="商品" min-width="220" show-overflow-tooltip />
            <el-table-column label="实付金额" width="110" align="right">
              <template #default="{ row }">{{ money(row.pay_amount) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="96">
              <template #default="{ row }">
                <el-tag :type="STATUS[row.status].type" disable-transitions>{{ STATUS[row.status].label }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
        </div>
        <div class="panel">
          <header>
            <h2>商品销售排行</h2>
            <span class="hint">近 30 天</span>
          </header>
          <ol class="rank">
            <li v-for="item in data.rank" :key="item.product_id">
              <span class="name" :title="item.product_name">{{ item.product_name }}</span>
              <span class="sales">{{ item.sales }} 件</span>
              <span class="amount">{{ money(item.amount) }}</span>
            </li>
          </ol>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight } from '@element-plus/icons-vue'
import $curl from '$elpisCurl'
import TrendChart from './trend-chart.vue'
import { STATUS, money } from '../order-status.js'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const data = ref(null)

onMounted(async () => {
  loading.value = true
  const res = await $curl({ method: 'get', url: '/api/proj/overview', errorMessage: '经营数据加载失败' }).catch(() => null)
  loading.value = false
  data.value = res?.data ?? null
})

// 比前一天涨跌多少
const change = (value, last) => {
  if (!last) return '-'
  const rate = ((value - last) / last) * 100
  return `${rate > 0 ? '+' : ''}${rate.toFixed(1)}%`
}
// 客单价：成交额 ÷ 订单数
const average = ({ amount, count }) => (count ? amount / count : 0)
// 顶部四个数字
const metrics = computed(() => {
  const { yesterday, before } = data.value
  return [
    { label: '昨日成交额', value: money(yesterday.amount), change: change(yesterday.amount, before.amount) },
    { label: '昨日支付订单', value: yesterday.count, change: change(yesterday.count, before.count) },
    { label: '昨日支付买家', value: yesterday.buyers, change: change(yesterday.buyers, before.buyers) },
    { label: '昨日客单价', value: money(average(yesterday)), change: change(average(yesterday), average(before)) },
  ]
})
// 30 天合计
const total = computed(() => _.sumBy(data.value.trend, 'amount'))
// 待办，点了跳到筛好的列表
const todo = computed(() => [
  { label: '待发货订单', count: data.value.todo.paid, key: 'order', query: { status: 'paid' } },
  { label: '待付款订单', count: data.value.todo.unpaid, key: 'order', query: { status: 'unpaid' } },
  { label: '库存不足 7 天的商品', count: data.value.todo.short, key: 'product', query: { only_short: '1' } },
])

// 带上查询条件打开列表页，框架会把同名参数填进搜索栏
const open = (key, query = {}) => {
  router.push({ path: '/view/dashboard/schema', query: { proj_key: route.query.proj_key, key, ...query } })
}
</script>

<style lang="less" scoped>
.overview {
  display: grid;
  gap: 12px;
  min-height: 100%;
  padding: var(--app-page-padding);
  box-sizing: border-box;
  align-content: start;
}

.panel {
  min-width: 0;
  padding: 16px;
  background: var(--app-bg-surface);
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius);

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 12px;
  }

  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }

  .hint {
    font-size: 13px;
    color: var(--app-text-muted);
  }
}

.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;

  .label,
  .compare {
    font-size: 13px;
    color: var(--app-text-muted);
  }

  .value {
    margin: 6px 0 4px;
    font-size: 26px;
    font-weight: 600;
    line-height: 34px;
  }
}

.row {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(0, 4fr);
  gap: 12px;
}

.todo,
.rank {
  margin: 0;
  padding: 0;
  list-style: none;
}

.todo button {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 14px 8px;
  border: 0;
  border-bottom: 1px solid var(--el-border-color-extra-light);
  background: none;
  font: inherit;
  color: var(--el-text-color-regular);
  cursor: pointer;

  &:hover {
    background: var(--app-bg-hover);
  }

  .count {
    margin-left: auto;
    font-size: 18px;
    font-weight: 600;
    color: var(--app-text-muted);

    &.active {
      color: var(--app-accent);
    }
  }

  .el-icon {
    color: var(--el-text-color-placeholder);
  }
}

.rank {
  counter-reset: rank;

  li {
    display: flex;
    align-items: center;
    gap: 12px;
    height: 41px;
    counter-increment: rank;
    font-variant-numeric: tabular-nums;

    &::before {
      content: counter(rank);
      flex-shrink: 0;
      width: 16px;
      text-align: center;
      font-size: 13px;
      color: var(--app-text-muted);
    }
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--el-text-color-regular);
  }

  .sales {
    font-size: 13px;
    color: var(--app-text-muted);
  }

  .amount {
    min-width: 84px;
    text-align: right;
  }
}
</style>
