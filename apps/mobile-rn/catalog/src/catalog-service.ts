// What the catalog reads and writes through the API. No React here: the screen gets this as a prop
// (ADR 0011). The client is the host's, already signed in: this remote holds no token.
// The contract types and `call` come from the host's sources, bundled into this remote.
import type { Client } from 'openapi-fetch';
import { call, type Result } from '../../host/src/api/result';
import type { components, paths } from '../../host/src/api/schema';

export type ApiClient = Client<paths>;
export type Product = components['schemas']['Product'];

export interface CatalogService {
  /** The shop's products, sorted by name; `module_inactive` when the catalog is off. */
  products(): Promise<Result<Product[]>>;
  /** Whether the signed-in user may change the stock: the manager only, as the API decides. */
  canAdjust(): Promise<Result<boolean>>;
  /** Adds `delta` to the stock (negative removes): the API adds it, so a sale at the same time is kept. */
  adjust(id: string, delta: number): Promise<Result<Product>>;
}

export function createCatalogService(api: ApiClient): CatalogService {
  return {
    products: () => call(() => api.GET('/catalog/products'), (body) => body.products),
    canAdjust: () => call(() => api.GET('/me'), (user) => user.role === 'manager'),
    adjust: (id, delta) =>
      call(() => api.PATCH('/catalog/products/{productId}', { params: { path: { productId: id } }, body: { stockDelta: delta } })),
  };
}
