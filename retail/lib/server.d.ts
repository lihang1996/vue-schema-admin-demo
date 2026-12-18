import type InventoryService from '../app/service/inventory.ts'
import type ProductService from '../app/service/product.ts'
import type SessionService from '../app/service/session.ts'

declare module '@lh199.123/vue-schema-admin/server' {
  interface ServiceMap {
    product: ProductService
    inventory: InventoryService
    session: SessionService
  }
}
