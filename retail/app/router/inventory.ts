import { defineRoutes } from '@lh199.123/vue-schema-admin/server'

const id = { params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^P-[0-9]{4,}$' } } } }

export default defineRoutes({
  'POST /api/v1/products/:id/adjustments': { handler: 'inventory.adjust', schema: 'stockAdjust' },
  'GET /api/v1/products/:id/ledger': { handler: 'inventory.ledger', schema: id },
  'GET /api/v1/operations/:operation': { handler: 'inventory.receipt', schema: { params: { type: 'object', required: ['operation'], properties: { operation: { type: 'string', maxLength: 80 } } } } },
  'GET /api/v1/stats/low-stock': { handler: 'inventory.lowStock' },
  'PUT /api/v1/settings/threshold': { handler: 'inventory.setThreshold', schema: { body: { type: 'object', required: ['threshold'], properties: { threshold: { type: 'integer', minimum: 0, maximum: 100000 } } } } },
})
