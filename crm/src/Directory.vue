<script setup lang="ts">
// N01：仅从根入口编译字段，使用 CRM 原有表格。
import { compileModel } from '@lh199.123/vue-schema-admin'
import { onBeforeUnmount, ref } from 'vue'
import { customer, type Customer } from './model'
import { account, request, member } from './host'
const plan = compileModel([{ file: 'model/customer/model.ts', value: customer }], ['customer'])
if (!plan.ok) throw Error(JSON.stringify(plan.diagnostics))
const columns = plan.model.resources[0]!.scenes.list
const rows = ref<Customer[]>([])
const error = ref(false)
const abort = new AbortController()
const user = account.value!
request<Customer[]>(user, 'export', { signal: abort.signal })
  .then((data) => {
    if (abort.signal.aborted || account.value !== user) return
    rows.value = data
  })
  .catch(() => {
    error.value = true
  })
onBeforeUnmount(() => abort.abort())
function display(row: Customer, id: string) {
  const value = String(row[id as keyof Customer] ?? '')
  return member(value) ?? (value || '—')
}
</script>
<template>
  <section class="directory">
    <h2>客户名册 · {{ rows.length }}</h2>
    <p v-if="error">名册加载失败</p>
    <table>
      <thead>
        <tr>
          <th v-for="c in columns" :key="c.id">{{ c.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.customerNo">
          <td v-for="c in columns" :key="c.id">{{ display(row, c.id) }}</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
