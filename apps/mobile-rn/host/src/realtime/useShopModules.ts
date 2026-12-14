// The shop's modules, live: first by HTTP, then every state the API pushes over /ws. Back in the
// foreground, it reloads and the connection reconnects at once if it was waiting to.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { HomeService, ShopModule } from '../home/home-service';
import type { Monitor } from '../monitoring';
import type { Clock, RealtimeClient } from './realtime-client';

export type Key = ShopModule['key'];

export type ShopModulesState =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'ready'; all: ShopModule[]; modules: ShopModule[] };

/** The latest module that became active while the home was shown. */
export interface Arrival {
  module: ShopModule;
  /** When the API sent it; null when the HTTP reload found it. */
  emittedAt: string | null;
}

export interface ShopModulesDeps {
  home: Pick<HomeService, 'modules'>;
  realtime: Pick<RealtimeClient, 'start' | 'stop' | 'resume' | 'subscribe'>;
  monitor: Pick<Monitor, 'activationToScreen'>;
  clock: Pick<Clock, 'now'>;
}

export function useShopModules({ home, realtime, monitor, clock }: ShopModulesDeps) {
  const [state, setState] = useState<ShopModulesState>({ status: 'loading' });
  /** Bumped by every state shown: the home loads its numbers again. */
  const [revision, setRevision] = useState(0);
  const [fresh, setFresh] = useState<Key[]>([]);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const shown = useRef<ShopModule[] | null>(null);
  // Every state written bumps it: an HTTP answer that started before a newer state is dropped.
  const written = useRef(0);

  const show = useCallback((all: ShopModule[], emittedAt: string | null) => {
    written.current++;
    const modules = all.filter((m) => m.active);
    const before = shown.current;
    shown.current = modules;
    const arrived = before ? modules.filter((m) => !before.some((b) => b.key === m.key)) : [];
    setState({ status: 'ready', all, modules });
    setRevision((n) => n + 1);
    setFresh((keys) => [...keys, ...arrived.map((m) => m.key)].filter((key) => modules.some((m) => m.key === key)));
    if (arrived.length) setArrival({ module: arrived[arrived.length - 1]!, emittedAt });
  }, []);

  const load = useCallback(async () => {
    const started = written.current;
    const listed = await home.modules();
    if (started !== written.current) return;
    if (listed.ok) return show(listed.data, null);
    // Shown modules stay on screen; only a first load without an answer is a dead end.
    if (!shown.current) setState({ status: 'unreachable' });
  }, [home, show]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    return load();
  }, [load]);

  useEffect(() => {
    const unsubscribe = realtime.subscribe((message) => show(message.modules, message.emittedAt));
    realtime.start();
    void load();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      realtime.resume();
      void load();
    });
    return () => {
      subscription.remove();
      unsubscribe();
      realtime.stop();
    };
  }, [realtime, load, show]);

  // Plan decision 8: shown minus emittedAt, measured once the arriving module is committed.
  useEffect(() => {
    if (arrival?.emittedAt) monitor.activationToScreen(clock.now() - Date.parse(arrival.emittedAt));
  }, [arrival, monitor, clock]);

  /** The user opened the module: it is no longer new. */
  const seen = useCallback((key: Key) => setFresh((keys) => keys.filter((k) => k !== key)), []);

  return { state, revision, fresh, arrival, seen, reload: load, retry };
}

export type ShopModules = ReturnType<typeof useShopModules>;
