<!-- 搜索控件：勾选框 -->
<template>
  <el-checkbox v-model="checked">{{ schema.option.text }}</el-checkbox>
</template>

<script setup>
import { ref, watch, onMounted } from 'vue'

const props = defineProps({ schemaKey: String, schema: Object })
const emit = defineEmits(['loaded', 'change'])
const checked = ref(false)

// 勾上传 1，没勾就不传
const getValue = () => (checked.value ? { [props.schemaKey]: '1' } : {})
// 恢复默认
const reset = () => { checked.value = props.schema.option.default === '1' }

// 值变了告诉搜索栏
watch(checked, (value) => emit('change', { key: props.schemaKey, value: value ? '1' : '' }))
// 准备好了，告诉搜索栏
onMounted(() => {
  reset()
  emit('loaded')
})

defineExpose({ getValue, reset })
</script>
