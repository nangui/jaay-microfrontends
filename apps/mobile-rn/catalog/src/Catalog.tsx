// Catalogue & stock: the products, their stock and alerts. The manager adjusts the stock one unit at
// a time; the cashier reads. Laid out like the till's rows of the mockups (« mobile-till »).
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { CatalogService, Product } from './catalog-service';
import { Amount, color, control, count, family, fontSize, radius, radiusDerived, Shimmer, size, space, text } from './theme';

type State =
  | { status: 'loading' }
  | { status: 'unreachable' }
  | { status: 'ready'; products: Product[]; canAdjust: boolean };

/** A change that failed: kept on screen with « Réessayer », or dropped when the API refused it. */
type Failure = { id: string; delta: number; network: boolean };

const needsRestock = (p: Product) => p.stock <= p.alertAt;

export function Catalog({ service }: { service: CatalogService }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const [products, canAdjust] = await Promise.all([service.products(), service.canAdjust()]);
    if (!products.ok) return setState({ status: 'unreachable' });
    // Unknown role: read-only. The API refuses a cashier's change anyway.
    setState({ status: 'ready', products: products.data, canAdjust: canAdjust.ok && canAdjust.data });
  }, [service]);

  useEffect(() => void load(), [load]);

  async function adjust(id: string, delta: number) {
    setBusy(id);
    const result = await service.adjust(id, delta);
    setBusy(null);
    if (result.ok) {
      setFailure(null);
      setState((s) => (s.status === 'ready' ? { ...s, products: s.products.map((p) => (p.id === id ? result.data : p)) } : s));
      return;
    }
    setFailure({ id, delta, network: result.error === 'network' });
    // Refused (stock changed meanwhile, role changed): show what the API has now.
    if (result.error !== 'network') void load();
  }

  if (state.status === 'loading') {
    // Skeleton rows, like the host's home: the list's shape before its content.
    return (
      <View style={styles.content} accessibilityLabel="Chargement des produits">
        <Shimmer testID="catalog-loading" style={styles.loading}>
          {[0, 1, 2].map((i) => <View key={i} style={styles.skeleton} />)}
        </Shimmer>
      </View>
    );
  }
  if (state.status === 'unreachable') {
    return (
      <View style={styles.full}>
        <Text style={styles.emptyTitle}>Impossible de joindre Jaay</Text>
        <Text style={[text.body, styles.center, { color: color.muted }]}>Vérifiez votre connexion, puis réessayez.</Text>
        <Pressable style={({ pressed }) => [control.primary, pressed && control.pressed]} accessibilityRole="button" onPress={() => void load()}>
          <Text style={control.primaryText}>Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  const alerts = state.products.filter(needsRestock).length;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View>
        <Text style={text.eyebrow}>{count(state.products.length, { none: 'Aucun produit', one: 'produit', many: 'produits' })}</Text>
        <Text style={text.title} accessibilityRole="header">Catalogue & stock</Text>
      </View>
      <Text style={[styles.pill, alerts > 0 && styles.pillWarn]}>{count(alerts, { none: 'À jour', one: 'alerte', many: 'alertes' })}</Text>
      {!state.canAdjust && <Text style={text.eyebrow}>Lecture seule : seul le gérant modifie le stock.</Text>}
      {failure && (
        <View testID="adjust-failure" style={styles.toast} accessibilityRole="alert">
          <Text style={[text.body, styles.toastText]}>{failure.network ? 'Stock non modifié : pas de connexion.' : 'Stock non modifié.'}</Text>
          {failure.network && (
            <Pressable style={({ pressed }) => [styles.retry, pressed && control.pressed]} accessibilityRole="button" onPress={() => void adjust(failure.id, failure.delta)}>
              <Text style={text.strong}>Réessayer</Text>
            </Pressable>
          )}
        </View>
      )}
      {state.products.map((p) => (
        <View key={p.id} testID={`product ${p.name}`} style={styles.item}>
          <View style={styles.itemText}>
            <Text style={text.strong}>{p.name}</Text>
            <Text style={[text.num, styles.price]}><Amount value={p.priceFcfa} /><Text style={styles.currency}> FCFA</Text></Text>
            {needsRestock(p) && <Text style={styles.low}>Stock bas</Text>}
          </View>
          <View style={styles.qty}>
            {state.canAdjust && <Step label={`Stock de ${p.name} : retirer 1`} sign="−" disabled={p.stock === 0 || busy === p.id} onPress={() => void adjust(p.id, -1)} />}
            <Text style={[text.num, styles.stock, needsRestock(p) && { color: color.warn }]}>{String(p.stock)}</Text>
            {state.canAdjust && <Step label={`Stock de ${p.name} : ajouter 1`} sign="+" disabled={busy === p.id} onPress={() => void adjust(p.id, 1)} />}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function Step({ label, sign, disabled, onPress }: { label: string; sign: string; disabled: boolean; onPress(): void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.step, disabled && styles.stepOff, pressed && control.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={styles.stepSign}>{sign}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.s4, gap: space.s3, paddingBottom: space.s7 * 2 },
  full: { flex: 1, padding: space.s4, gap: space.s3, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  emptyTitle: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.tLg, color: color.ink },
  // « À jour » is neutral: only alerts take a colour.
  pill: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: radius.rPill, paddingHorizontal: space.s3, paddingVertical: space.s1, backgroundColor: color.chip, color: color.muted, fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tSm },
  pillWarn: { backgroundColor: color.warnSoft, color: color.warn },
  // Nested radii: a capsule around a 44 pt control, s3 inside (capsule-row).
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.s3, borderRadius: radiusDerived.capsuleRow, padding: space.s3, backgroundColor: color.dangerSoft },
  toastText: { flex: 1, color: color.danger },
  retry: { minHeight: size.target, justifyContent: 'center', paddingHorizontal: space.s3, borderRadius: radius.rPill, backgroundColor: color.card },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.s3, padding: space.s3, borderRadius: radiusDerived.capsuleRow, backgroundColor: color.card },
  itemText: { flex: 1, gap: 2 },
  price: { fontSize: fontSize.tSm, color: color.muted },
  currency: { fontFamily: family.body, fontWeight: '400', fontSize: fontSize.tXs },
  loading: { gap: space.s3 },
  skeleton: { height: size.target + 2 * space.s3, borderRadius: radiusDerived.capsuleRow, backgroundColor: color.rule },
  low: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tXs, color: color.warn },
  qty: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  stock: { minWidth: space.s6, textAlign: 'center', fontSize: fontSize.tLg, color: color.ink },
  step: { width: size.target, height: size.target, borderRadius: radius.rPill, alignItems: 'center', justifyContent: 'center', backgroundColor: color.chip },
  stepOff: { opacity: 0.4 },
  stepSign: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tLg, color: color.ink },
});
