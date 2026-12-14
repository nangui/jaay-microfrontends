// The composition root: every client and service is created here, once, and passed down as props
// (ADR 0011, injection by hand). Screens never see the API client.
import { loadRemote } from '@module-federation/enhanced/runtime';
import { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createApiClient } from './api/client';
import { config } from './config';
import { createHomeService } from './home/home-service';
import { sentryMonitor, type Monitor } from './monitoring';
import { createRealtimeClient, systemClock, type SocketLike } from './realtime/realtime-client';
import type { RemoteScreen, Remotes } from './home/RemoteModule';
import { ShopShell } from './home/ShopShell';
import { createAuthService } from './session/auth-service';
import { keychainStorage } from './session/keychain-storage';
import { createSessionStore, type SecureStorage, type Session, type SessionStore } from './session/session-store';
import { SignInScreen } from './session/SignInScreen';
import { color } from './theme/tokens';

interface Deps {
  apiUrl: string;
  storage: SecureStorage;
  fetch?: (request: Request) => Promise<Response>;
  createSocket?: (url: string) => SocketLike;
  monitor?: Monitor;
}

const nativeSocket = (url: string) => new WebSocket(url) as unknown as SocketLike;

export function createServices({ apiUrl, storage, fetch, createSocket = nativeSocket, monitor = sentryMonitor }: Deps) {
  // The client asks the store for the token and the renewal; the store renews through the client.
  let session: SessionStore | undefined;
  const api = createApiClient({
    baseUrl: apiUrl,
    fetch,
    getToken: () => session?.current()?.token ?? null,
    renew: () => session?.renew() ?? Promise.resolve(false),
    onUnauthorized: () => void session?.signOut(),
  });
  const auth = createAuthService(api);
  session = createSessionStore({ storage, refresh: auth.refresh });
  // The socket renews through the same store as the requests: one refresh for both (plan task 11).
  const realtime = createRealtimeClient({ url: `${apiUrl.replace(/^http/, 'ws')}/ws`, createSocket, session, clock: systemClock, monitor });
  // The remotes get the signed-in client; each is fetched once its tab opens (rspack.config.mjs).
  // Asked from the federation runtime on each call: a federated import() keeps its first failure,
  // so « Réessayer » would never fetch again (seen on the simulator, plan task 12).
  const remotes: Remotes = { api, load: { catalog: () => loadRemote<{ default: RemoteScreen }>('catalog/CatalogScreen') } };
  return { session, auth, home: createHomeService(api), realtime, monitor, clock: systemClock, remotes };
}

export type Services = ReturnType<typeof createServices>;

export function Root({ services }: { services: Services }) {
  type State = { restoring: true } | { restoring: false; session: Session | null; entrance: boolean };
  const [state, setState] = useState<State>({ restoring: true });

  useEffect(() => {
    // The sign-in bubbles pop in only when the launch opens on sign-in, never after a sign-out.
    const settle = (session: Session | null) =>
      setState((before) => ({ restoring: false, session, entrance: before.restoring && !session }));
    const stop = services.session.subscribe(settle);
    void services.session.restore().then((session) => setState((before) => (before.restoring ? { restoring: false, session, entrance: !session } : before)));
    return stop;
  }, [services]);

  if (state.restoring) return <View style={styles.screen} />;
  const { session } = state;
  if (!session) {
    // A keychain that refuses the write still signs in for this launch.
    return <SignInScreen auth={services.auth} entrance={state.entrance} onSignedIn={(value) => void services.session.signIn(value).catch(() => undefined)} />;
  }

  function signOut(refreshToken: string) {
    // Revokes the sign-in on the API; leaving does not wait for it.
    void services.auth.logout(refreshToken);
    void services.session.signOut();
  }

  return (
    <ShopShell
      home={services.home}
      realtime={services.realtime}
      monitor={services.monitor}
      clock={services.clock}
      remotes={services.remotes}
      shopName={session.user.shopName ?? ''}
      login={session.user.login}
      onSignOut={() => signOut(session.refreshToken)}
    />
  );
}

export default function App() {
  const [services] = useState(() => createServices({ apiUrl: config.apiUrl, storage: keychainStorage() }));
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" />
      <Root services={services} />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
});
