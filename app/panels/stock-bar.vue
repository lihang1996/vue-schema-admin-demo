<script setup lang="ts">
import { computed } from 'vue'
import { STOCK_CHECK } from '../../shared/contract.ts'

/**
 * 库存条（ui-design §7）：6 像素高；低于门槛用警示色，缺货时不画填充；门槛位置画一条刻度。
 * 数值与状态同时用文字说明，不只靠颜色。
 */
const props = withDefaults(defineProps<{ value: number; threshold?: number }>(), { threshold: STOCK_CHECK.threshold })

/** 刻度画在正中间：满量程取门槛的两倍与当前值中的较大者。 */
const scale = computed(() => Math.max(props.threshold * 2, props.value))
const fill = computed(() => `${Math.min(100, (props.value / scale.value) * 100)}%`)
const tick = computed(() => `${(props.threshold / scale.value) * 100}%`)
const low = computed(() => props.value > 0 && props.value < props.threshold)
const label = computed(() => `库存 ${String(props.value)} 件，门槛 ${String(props.threshold)}：${props.value === 0 ? '缺货' : low.value ? '低于门槛' : '充足'}`)
</script>

<template>
  <div class="stock-bar" role="img" :aria-label="label">
    <span class="stock-bar__track">
      <span class="stock-bar__fill" :class="{ 'is-low': low }" :style="{ width: fill }" />
      <span class="stock-bar__tick" :style="{ left: tick }" />
    </span>
  </div>
</template>

<style scoped>
.stock-bar {
  display: block;
  width: 100%;
}

.stock-bar__track {
  position: relative;
  display: block;
  height: 6px;
  border-radius: 3px;
  background: var(--vsa-sunken);
}

.stock-bar__fill {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  border-radius: 3px;
  background: var(--vsa-success);
  transition: width 180ms ease-out;
}

.stock-bar__fill.is-low {
  background: var(--vsa-warning-bar);
}

.stock-bar__tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: var(--vsa-text-2);
}

@media (prefers-reduced-motion: reduce) {
  .stock-bar__fill {
    transition: none;
  }
}
</style>
