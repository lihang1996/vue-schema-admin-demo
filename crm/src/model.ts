import { defineResource } from '@lh199.123/vue-schema-admin'
import { teams } from './host'
const options = teams.flatMap((team) =>
  team.people.map((person) => ({ value: person.id, label: person.name })),
)
export const customer = defineResource({
  id: 'customer',
  label: '客户',
  identity: 'customerNo',
  provider: 'customer',
  menu: { path: '/customers' },
  actions: [{ id: 'edit', label: '申请转移', scope: 'row', ability: 'customer.transfer' }],
  fields: [
    { id: 'customerNo', label: '客户编号', kind: 'id', list: { width: 124 } },
    { id: 'name', label: '客户名称', kind: 'text', filter: { op: 'contains' }, form: false },
    { id: 'phone', label: '联系电话', kind: 'text', form: false },
    {
      id: 'owner',
      label: '负责人',
      kind: 'enum',
      options,
      form: { required: true, control: 'org-person', help: '提交后等待审批，原负责人保持不变。' },
    },
    { id: 'pending', label: '待审批人', kind: 'enum', options, form: false },
  ],
})
export type Customer = {
  customerNo: string
  name: string
  phone: string
  owner: string
  pending: string
  version: number
}
