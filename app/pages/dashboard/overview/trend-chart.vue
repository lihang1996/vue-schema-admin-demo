<!-- 近 30 天成交额柱状图 -->
<template>
  <div ref="el" class="trend-chart" role="img" :aria-label="summary"></div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { init, use } from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { money } from '../order-status.js'

// 只引入用到的图表功能，减小体积
use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps({ data: { type: Array, required: true } })
const el = ref(null)
// 给读屏软件念的说明
const summary = computed(() => {
  const best = _.maxBy(props.data, 'amount')
  return `近 30 天每日成交额柱状图，最高 ${best.date}，${money(best.amount)}`
})

let chart = null
let observer = null
onMounted(() => {
  const style = getComputedStyle(document.documentElement)
  // 取主题颜色，深色浅色都适用
  const color = (name) => style.getPropertyValue(name).trim()

  chart = init(el.value)
  chart.setOption({
    grid: { left: 48, right: 4, top: 12, bottom: 24 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(120, 132, 150, 0.12)' } },
      backgroundColor: color('--app-bg-elevated'),
      borderColor: color('--app-border-strong'),
      textStyle: { color: color('--el-text-color-primary'), fontSize: 13 },
      formatter: ([{ dataIndex }]) => {
        const { date, amount, count } = props.data[dataIndex]
        return `${date}<br>成交额 <b>${money(amount)}</b><br>支付订单 <b>${count}</b>`
      },
    },
    xAxis: {
      type: 'category',
      data: props.data.map((item) => item.date.slice(5)),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: color('--app-border-strong') } },
      axisLabel: { color: color('--app-text-muted'), interval: 4 },
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      splitLine: { lineStyle: { color: color('--app-border') } },
      axisLabel: { color: color('--app-text-muted'), formatter: (value) => value.toLocaleString('zh-CN') },
    },
    series: [{
      type: 'bar',
      data: props.data.map((item) => item.amount),
      barMaxWidth: 18,
      itemStyle: { color: color('--el-color-primary'), borderRadius: [4, 4, 0, 0] },
    }],
  })
  // 宽度变了，图表跟着变
  observer = new ResizeObserver(() => chart.resize())
  observer.observe(el.value)
})
// 离开页面时清理
onBeforeUnmount(() => {
  observer?.disconnect()
  chart?.dispose()
})
</script>

<style lang="less" scoped>
.trend-chart {
  height: 240px;
}
</style>
