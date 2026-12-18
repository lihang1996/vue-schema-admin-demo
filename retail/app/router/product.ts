import { defineRoutes } from '@lh199.123/vue-schema-admin/server'

const id = { params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^P-[0-9]{4,}$' } } } }

export default defineRoutes({
  'GET /api/v1/products': { handler: 'product.list', schema: 'productList' },
  'GET /api/v1/products/:id': { handler: 'product.show', schema: id },
  'POST /api/v1/products': { handler: 'product.create', schema: 'productCreate' },
  'PATCH /api/v1/products/:id': { handler: 'product.update', schema: 'productUpdate' },
  'POST /api/v1/products/:id/status': { handler: 'product.setStatus', schema: 'productStatus' },
  'DELETE /api/v1/products/:id': { handler: 'product.remove', schema: id },
})
