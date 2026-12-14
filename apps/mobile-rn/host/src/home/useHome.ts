// The home's data, through the injected HomeService: the shop's active modules, then the numbers
// of the tiles, each call on its own. Loads again on pull to refresh and back in the foreground.
// Task 11 seam: the module list becomes live (HTTP, then the WebSocket) behind this same shape;
// tiles and tabs are keyed by module key, so an arriving module can animate on its own.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Result } from '../api/result';
import type { HomeService, ShopModule, TillDay } from './home-service';

export type HomeState =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'ready'; modules: ShopModule[]; till?: Result<TillDay>; alerts?: Result<number> };

export function useHome(home: HomeService) {
  const [state, setState] = useState<HomeState>({ status: 'loading' });
  const [refreshing, setRefreshing] = useState(false);
  // Only the latest load may write: an older answer arriving late is dropped.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const run = ++latest.current;
    const listed = await home.modules();
    if (run !== latest.current) return;
    if (!listed.ok) {
      // Shown data stays on screen; only a first load without an answer is a dead end.
      setState((now) => (now.status === 'ready' ? now : { status: 'unreachable' }));
      return;
    }
    const modules = listed.data.filter((m) => m.active);
    const has = (key: ShopModule['key']) => modules.some((m) => m.key === key);
    // The tiles wait for their numbers (one screen, not two steps); each number fails on its own.
    const [till, alerts] = await Promise.all([
      has('till') ? home.tillToday() : undefined,
      has('catalog') ? home.catalogAlerts() : undefined,
    ]);
    if (run !== latest.current) return;
    setState({ status: 'ready', modules, till, alerts });
  }, [home]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    return load();
  }, [load]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useEffect(() => {
    void load();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void load();
    });
    return () => subscription.remove();
  }, [load]);

  return { state, refreshing, refresh, retry };
}
