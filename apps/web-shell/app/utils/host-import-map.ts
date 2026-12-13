import { replaceInDOM, type ImportMapConfig } from '@softarc/native-federation-orchestrator/options';

type SetImportMap = ImportMapConfig['setImportMapFn'];

type ImportMap = Parameters<SetImportMap>[0];
type Rules = Record<string, string>;

/**
 * The orchestrator's import map without the rules the host's own map already declares (the
 * shared Vue). A browser keeps the first rule for a resolved specifier and warns about the
 * second, even when both point at the same file. A rule that points elsewhere is kept: the
 * browser drops it too, and its warning is the signal of a second Vue.
 */
export function withoutHostRules(map: ImportMap, hostImports: Rules, baseUrl: string): ImportMap {
  const host = new Map(Object.entries(hostImports).map(([specifier, url]) => [specifier, new URL(url, baseUrl).href]));
  const keep = (rules: Rules) =>
    Object.fromEntries(Object.entries(rules).filter(([specifier, url]) => host.get(specifier) !== new URL(url, baseUrl).href));
  const scopes = Object.entries(map.scopes ?? {})
    .map(([scope, rules]) => [scope, keep(rules)] as const)
    .filter(([, rules]) => Object.keys(rules).length > 0);
  return { ...map, imports: keep(map.imports), scopes: Object.fromEntries(scopes) };
}

/**
 * The orchestrator's `setImportMapFn` for this host. The default one (`replaceInDOM`) removes
 * every import map tag before adding its own, the host's included; this one keeps the host's
 * tag, the first in the head (nuxt.config.ts), and replaces only the orchestrator's.
 */
export function hostAwareImportMap(doc: Document): SetImportMap {
  const append = replaceInDOM('importmap');
  return (map, opts) => {
    const [hostTag, ...ours] = doc.head.querySelectorAll('script[type="importmap"]');
    if (opts?.override) ours.forEach((tag) => tag.remove());
    const hostImports = hostTag ? (JSON.parse(hostTag.textContent || '{}').imports ?? {}) : {};
    return append(withoutHostRules(map, hostImports, doc.baseURI), { ...opts, override: false });
  };
}
