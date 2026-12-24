<!-- 发货弹窗 -->
<template>
  <el-dialog v-model="isShow" title="订单发货" width="480" :close-on-click-modal="false">
    <el-form ref="formRef" :model="form" :rules="rules" label-width="84px" @submit.prevent="submit">
      <el-form-item label="订单编号">{{ order.order_id }}</el-form-item>
      <el-form-item label="收货信息">{{ order.nickname }}，{{ order.region }}</el-form-item>
      <el-form-item label="物流公司" prop="carrier">
        <el-select v-model="form.carrier" placeholder="请选择物流公司">
          <el-option v-for="item in CARRIERS" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="运单号" prop="tracking_no">
        <el-input v-model.trim="form.tracking_no" placeholder="请输入或扫描运单号" maxlength="20" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="isShow = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">确认发货</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, nextTick } from 'vue'
import { ElMessage } from 'element-plus'
import $curl from '$elpisCurl'

// 快递公司
const CARRIERS = ['顺丰速运', '中通快递', '圆通速递', '韵达快递', '京东物流']

const emit = defineEmits(['command'])
// 弹窗名字，模型里用它来打开
const name = ref('orderShip')
const isShow = ref(false)
const saving = ref(false)
const order = ref({})
const formRef = ref(null)
const form = reactive({ carrier: '', tracking_no: '' })
// 填写要求
const rules = {
  carrier: [{ required: true, message: '请选择物流公司', trigger: 'change' }],
  tracking_no: [
    { required: true, message: '请输入运单号', trigger: 'blur' },
    { pattern: /^[A-Za-z0-9]{8,20}$/, message: '运单号为 8～20 位字母或数字', trigger: 'blur' },
  ],
}

// 打开，清空上次填的
const show = async (rowData) => {
  order.value = rowData
  Object.assign(form, { carrier: '', tracking_no: '' })
  isShow.value = true
  await nextTick()
  formRef.value?.clearValidate()
}

// 确认发货
const submit = async () => {
  // 发货成功后弹窗还有一段关闭动画，这时再点不能重复提交
  if (!isShow.value || saving.value) return
  saving.value = true
  if (!(await formRef.value.validate().catch(() => false))) {
    saving.value = false
    return
  }
  const res = await $curl({
    method: 'put',
    url: '/api/proj/order/ship',
    data: { order_id: order.value.order_id, ...form },
    errorMessage: '发货失败，请稍后重试',
  }).catch(() => null)
  saving.value = false
  if (!res) return
  isShow.value = false
  ElMessage.success('发货成功')
  emit('command', { event: 'loadTableData' })
}

defineExpose({ name, show })
</script>
