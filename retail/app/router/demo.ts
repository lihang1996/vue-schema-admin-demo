import { defineRoutes } from '@lh199.123/vue-schema-admin/server'

export default defineRoutes({
  'POST /api/v1/_demo/reset': { handler: 'demo.reset', schema: { body: { type: 'object', properties: {} } } },
  'POST /api/v1/_demo/faults': { handler: 'demo.faults', schema: { body: { type: 'object', required: ['dropNextAdjustment'], properties: { dropNextAdjustment: { type: 'boolean' } } } } },
})
