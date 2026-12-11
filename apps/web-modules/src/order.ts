import type { ModuleKey, ShopModule } from './types.js';

/** Active keys in app order, with `key` moved by `delta`; null when it cannot move. */
export function moved(modules: ShopModule[], key: ModuleKey, delta: -1 | 1): ModuleKey[] | null {
  const keys = modules.filter((m) => m.active).map((m) => m.key);
  const from = keys.indexOf(key);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= keys.length) return null;
  [keys[from], keys[to]] = [keys[to], keys[from]];
  return keys;
}

/** The API wants every module, active first: `active` in the new order, then the others. */
export function fullOrder(modules: ShopModule[], active: ModuleKey[]): ModuleKey[] {
  return [...active, ...modules.filter((m) => !m.active).map((m) => m.key)];
}

export function applyOrder(modules: ShopModule[], keys: ModuleKey[]): ShopModule[] {
  const byKey = new Map(modules.map((m) => [m.key, m]));
  return keys.map((k, i) => ({ ...byKey.get(k)!, position: i + 1 }));
}
