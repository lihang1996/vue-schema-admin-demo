<!-- 表单控件：日期范围 -->
<template>
  <div class="form-item">
    <div class="item-label">
      <span v-if="schema.option.required" class="required">*</span>{{ schema.label }}
    </div>
    <div class="item-value">
      <el-date-picker
        v-model="value"
        type="daterange"
        value-format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        :class="{ invalid: tips }"
        @change="validate"
      />
    </div>
    <div v-if="tips" class="valid-tips">{{ tips }}</div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'

const props = defineProps({ schemaKey: String, schema: Object, model: Array })
const emit = defineEmits(['change'])
const name = ref('dateRange')
// 当前的值
const value = ref([])
// 值变了告诉表单
watch(value, (dates) => emit('change', { key: props.schemaKey, value: dates }))
// 错误提示，空就是没错
const tips = ref('')
// 编辑时填上原来的日期
watch(() => props.model, (model) => { value.value = model ?? [] }, { immediate: true })

// 检查有没有选
const validate = () => {
  tips.value = props.schema.option.required && !value.value?.length ? `请选择${props.schema.label}` : ''
  return !tips.value
}
// 取值，没选就不返回
const getValue = () => (value.value?.length ? { [props.schemaKey]: value.value } : {})

defineExpose({ name, validate, getValue })
</script>

<style lang="less" scoped>
.item-value :deep(.el-date-editor) {
  width: 100%;
  box-sizing: border-box;

  &.invalid {
    box-shadow: 0 0 0 1px var(--el-color-danger) inset;
  }
}
</style>
