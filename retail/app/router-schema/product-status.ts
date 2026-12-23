import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^P-[0-9]{4,}$' } } },
  body: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['active', 'inactive'] } } },
})
