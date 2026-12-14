// A module's screen loaded from its Module Federation remote (ADR 0004), only once its tab opens.
// The host hands over its signed-in API client; an unreachable remote never breaks the host.
import { Component, lazy, Suspense, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ApiClient } from '../api/client';
import { color, radius, space } from '../theme/tokens';
import { Icon } from '../ui/Icon';
import { Shimmer } from '../ui/Shimmer';
import { control, text } from '../ui/styles';
import type { ShopModule } from './home-service';

/** What a remote exposes: its screen as the default export. */
export type RemoteScreen = ComponentType<{ api: ApiClient }>;
/** Module Federation's `loadRemote` gives null, and a federated import can give a module without its
 *  export, when the remote is unreachable: both count as failures. */
export type RemoteLoader = () => Promise<{ default?: RemoteScreen } | null>;
/** The client for the remotes, and how to load each module that has one. */
export interface Remotes {
  api: ApiClient;
  load: Partial<Record<ShopModule['key'], RemoteLoader>>;
}

export function RemoteModule({ name, load, api }: { name: string; load: RemoteLoader; api: ApiClient }) {
  // A new attempt makes a new lazy component: React keeps a failed one failed.
  const [attempt, setAttempt] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const Screen = useMemo(() => lazy(() => screenOf(load)), [load, attempt]);
  return (
    <Boundary key={attempt} fallback={<Unreachable name={name} onRetry={() => setAttempt((n) => n + 1)} />}>
      <Suspense fallback={<Loading name={name} />}>
        <Screen api={api} />
      </Suspense>
    </Boundary>
  );
}

/** The remote's screen, or a rejection the boundary shows: never a module React cannot render. */
async function screenOf(load: RemoteLoader): Promise<{ default: RemoteScreen }> {
  const module = await load();
  if (!module?.default) throw new Error('The remote gave no screen');
  return { default: module.default };
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Mockup « mobile-module-loading »: the module's title, blocks that breathe, the caption. */
function Loading({ name }: { name: string }) {
  return (
    <View style={styles.screen} testID="module-loading">
      <Text style={text.title} accessibilityRole="header">{name}</Text>
      <Shimmer style={[styles.block, styles.hero]}><View /></Shimmer>
      <Shimmer style={[styles.block, styles.tall]}><View /></Shimmer>
      <Shimmer style={styles.block}><View /></Shimmer>
      <Text style={text.eyebrow}>Chargement du module…</Text>
    </View>
  );
}

/** The remote could not be fetched or run: same words as the home's unreachable state. */
function Unreachable({ name, onRetry }: { name: string; onRetry(): void }) {
  return (
    <View style={styles.screen}>
      <Text style={text.title} accessibilityRole="header">{name}</Text>
      <View style={styles.empty}>
        <Icon name="offline" color={color.muted} size={40} />
        <Text style={text.strong}>Impossible de joindre Jaay</Text>
        <Text style={[text.body, styles.center, { color: color.muted }]}>Vérifiez votre connexion, puis réessayez.</Text>
      </View>
      <Pressable style={({ pressed }) => [control.primary, pressed && control.pressed]} accessibilityRole="button" onPress={onRetry}>
        <Text style={control.primaryText}>Réessayer</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: space.s4, gap: space.s3 },
  empty: { alignItems: 'center', gap: space.s2, paddingVertical: space.s6, paddingHorizontal: space.s3 },
  center: { textAlign: 'center' },
  block: { height: space.s7, borderRadius: radius.rMd, backgroundColor: color.chip },
  hero: { height: 120 },
  tall: { height: 160 },
});
