// Exposed to the host as ./CatalogScreen (rspack.config.mjs). A root only wires (ADR 0011): it builds
// the service on the client the host hands over, already signed in, and holds no state.
import { useMemo } from 'react';
import { Catalog } from './Catalog';
import { createCatalogService, type ApiClient } from './catalog-service';

export function CatalogScreen({ api }: { api: ApiClient }) {
  const service = useMemo(() => createCatalogService(api), [api]);
  return <Catalog service={service} />;
}

export default CatalogScreen;
