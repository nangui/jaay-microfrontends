// The home's data: the shop's live modules (useShopModules), then the numbers of the tiles, each
// call on its own, loaded again whenever a module state is shown (start, live change, foreground,
// pull to refresh). Tiles and tabs are keyed by module key, so an arriving module animates alone.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Result } from '../api/result';
import type { ShopModules } from '../realtime/useShopModules';
import type { HomeService, ShopModule, TillDay } from './home-service';

export type HomeState =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'ready'; modules: ShopModule[]; till?: Result<TillDay>; alerts?: Result<number> };

type Numbers = { till?: Result<TillDay>; alerts?: Result<number> };

export function useHome(home: HomeService, shop: ShopModules) {
  const [numbers, setNumbers] = useState<Numbers | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Only the latest load may write: an older answer arriving late is dropped.
  const latest = useRef(0);
  const modules = shop.state.status === 'ready' ? shop.state.modules : null;

  useEffect(() => {
    if (!modules) return;
    const run = ++latest.current;
    const has = (key: ShopModule['key']) => modules.some((m) => m.key === key);
    void Promise.all([has('till') ? home.tillToday() : undefined, has('catalog') ? home.catalogAlerts() : undefined])
      .then(([till, alerts]) => run === latest.current && setNumbers({ till, alerts }));
    // The revision changes with every state shown; the list itself goes with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, shop.revision]);

  const { reload } = shop;
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);

  let state: HomeState;
  if (shop.state.status !== 'ready') state = shop.state;
  // The tiles wait for their first numbers (one screen, not two steps); later ones replace them.
  else if (!numbers) state = { status: 'loading' };
  else state = { status: 'ready', modules: shop.state.modules, ...numbers };

  return { state, refreshing, refresh, retry: shop.retry };
}
