import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  body: { type: 'object', required: ['user', 'password'], properties: { user: { type: 'string', minLength: 1, maxLength: 40 }, password: { type: 'string', minLength: 1, maxLength: 200 } } },
})
