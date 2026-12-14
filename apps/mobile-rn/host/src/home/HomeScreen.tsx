// The shop's home (mockups « mobile-home-* »): date, shop, the day's sales, a tile per active module.
// No price anywhere: modules are bought on the web only (plan, global constraints).
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Result } from '../api/result';
import { color, fontSize, inner, radius, radiusDerived, shadow, size, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { Amount, Gap } from '../ui/Amount';
import { count, frenchDay } from '../ui/format';
import { Icon } from '../ui/Icon';
import { PopIn } from '../ui/PopIn';
import { Shimmer } from '../ui/Shimmer';
import { control, hero, text } from '../ui/styles';
import type { ShopModule, TillDay } from './home-service';
import type { HomeState } from './useHome';

const UNAVAILABLE = 'Indisponible';
/** Height of the « Hier » chip and the « nouveau » badge. */
const CHIP = space.s4 + space.s1;

interface Props {
  state: HomeState;
  refreshing: boolean;
  shopName: string;
  bottomSpace: number;
  /** Modules that arrived live and were not opened yet: green halo, « nouveau », `pop`. */
  fresh: ShopModule['key'][];
  reduced: boolean | null;
  onRefresh(): void;
  onRetry(): void;
  onOpen(key: ShopModule['key']): void;
  onAccount(): void;
}

export function HomeScreen({ state, refreshing, shopName, bottomSpace, fresh, reduced, onRefresh, onRetry, onOpen, onAccount }: Props) {
  if (state.status === 'unreachable') {
    return (
      <View style={styles.full}>
        <Icon name="offline" color={color.muted} size={40} />
        <Text style={styles.emptyTitle}>Impossible de joindre Jaay</Text>
        <Text style={[text.body, styles.center, { color: color.muted }]}>Vérifiez votre connexion, puis réessayez.</Text>
        <Pressable style={({ pressed }) => [control.primary, styles.retry, pressed && control.pressed]} accessibilityRole="button" onPress={onRetry}>
          <Text style={control.primaryText}>Réessayer</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <ScrollView
      testID="home"
      contentContainerStyle={[styles.content, { paddingBottom: bottomSpace }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={color.accent} colors={[color.accent]} />}
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={text.eyebrow}>{frenchDay(new Date())}</Text>
          <Text style={text.title} accessibilityRole="header">{shopName}</Text>
        </View>
        <Pressable style={({ pressed }) => [styles.account, pressed && control.pressed]} accessibilityRole="button" onPress={onAccount}>
          <Text style={text.strong}>Compte</Text>
        </Pressable>
      </View>
      {state.status === 'loading' ? <Loading /> : <Ready modules={state.modules} till={state.till} alerts={state.alerts} fresh={fresh} reduced={reduced} onOpen={onOpen} />}
    </ScrollView>
  );
}

interface ReadyProps extends Pick<Props, 'fresh' | 'reduced' | 'onOpen'> {
  modules: ShopModule[];
  till?: Result<TillDay>;
  alerts?: Result<number>;
}

function Ready({ modules, till, alerts, fresh, reduced, onOpen }: ReadyProps) {
  if (modules.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Aucun module actif</Text>
        <Text style={[text.body, styles.center, { color: color.muted }]}>Les modules de votre commerce se choisissent sur le web.</Text>
      </View>
    );
  }
  const subtitle: Record<ShopModule['key'], string> = {
    till: !till ? '' : till.ok ? count(till.data.count, { none: 'Aucune vente', one: 'vente', many: 'ventes' }) : UNAVAILABLE,
    catalog: !alerts ? '' : alerts.ok ? count(alerts.data, { none: 'À jour', one: 'alerte', many: 'alertes' }) : UNAVAILABLE,
    credit: 'Carnet des dettes',
  };
  return (
    <>
      {modules.some((m) => m.key === 'till') && <DaySales till={till} />}
      <View style={styles.tiles}>
        {modules.map((m) => {
          const isNew = fresh.includes(m.key);
          const label = [m.name, isNew && 'nouveau', subtitle[m.key]].filter(Boolean).join(', ');
          // A removed module's tile simply goes: no animation (plan task 11).
          return (
            <PopIn key={m.key} play={isNew} reduced={reduced} testID={`pop tile ${m.key}`} style={styles.slot}>
              <Pressable
                testID={`tile ${m.key}`}
                style={({ pressed }) => [styles.tile, isNew && styles.tileNew, pressed && control.pressed]}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => onOpen(m.key)}
              >
                {isNew && <Text style={styles.badge}>nouveau</Text>}
                <View testID={`tile ${m.key} icon`} style={[styles.ico, isNew && styles.icoOn]}><Icon name={m.key} color={isNew ? color.onAccent : color.ink} /></View>
                <View>
                  <Text style={text.strong}>{m.name}</Text>
                  <Text style={styles.tileSub}>{subtitle[m.key]}</Text>
                </View>
              </Pressable>
            </PopIn>
          );
        })}
      </View>
    </>
  );
}

function DaySales({ till }: { till?: Result<TillDay> }) {
  return (
    <View style={hero.card}>
      <Text style={hero.label}>Ventes du jour</Text>
      {!till ? <Text style={styles.total}> </Text>
        : till.ok ? <Text style={styles.total}><Amount value={till.data.totalFcfa} /><Text style={styles.currency}><Gap />FCFA</Text></Text>
        : <Text style={styles.total}>{UNAVAILABLE}</Text>}
      {till?.ok && till.data.yesterdayTotalFcfa > 0 && (
        <Text style={styles.chip}>Hier<Gap />:<Gap /><Amount value={till.data.yesterdayTotalFcfa} /><Gap />FCFA</Text>
      )}
    </View>
  );
}

/** The mockups' shimmer while the first answer comes. */
function Loading() {
  return (
    <Shimmer testID="home-loading" style={styles.loading}>
      <View style={[styles.skeleton, styles.skeletonHero]} />
      <View style={styles.tiles}>
        <View style={[styles.skeleton, styles.skeletonTile]} />
        <View style={[styles.skeleton, styles.skeletonTile]} />
      </View>
    </Shimmer>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.s4, gap: space.s3 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: space.s3 },
  headerText: { flexShrink: 1, gap: 2 },
  account: { minHeight: size.target, paddingHorizontal: space.s4, borderRadius: radius.rPill, backgroundColor: color.chip, justifyContent: 'center' },
  total: { fontFamily: family.num, fontWeight: '500', fontSize: fontSize.t2xl, color: color.paper, letterSpacing: -0.9, fontVariant: ['tabular-nums'] },
  currency: { fontFamily: family.num, fontWeight: '500', fontSize: fontSize.tMd, letterSpacing: 0 },
  // An amount, in mono like the mockup. In the hero's corner (gaps 16 < 26): inner(r-lg, s4), 20 tall.
  chip: {
    alignSelf: 'flex-start', marginTop: space.s2, lineHeight: CHIP, paddingHorizontal: space.s2, borderRadius: inner(radius.rLg, space.s4), overflow: 'hidden',
    backgroundColor: color.accentDeep, color: color.paper, fontFamily: family.num, fontWeight: '500', fontSize: fontSize.tXs,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s3 },
  slot: { flexBasis: '47%', flexGrow: 1 },
  tile: {
    flexGrow: 1, minHeight: 2 * space.s7, padding: space.s4, gap: space.s2, justifyContent: 'space-between',
    backgroundColor: color.card, borderRadius: radius.rLg, borderWidth: 1, borderColor: 'rgba(29, 27, 22, 0.04)', ...shadow.shadow1,
  },
  // The mockups' `.tile.new`: card to accent-soft, `shadow-glow`.
  tileNew: { backgroundImage: `linear-gradient(160deg, ${color.card}, ${color.accentSoft})`, ...shadow.shadowGlow },
  // s2 from the tile's corner: inner(r-lg, s2), 20 tall.
  badge: {
    position: 'absolute', top: space.s2, right: space.s2, lineHeight: CHIP, paddingHorizontal: space.s2, borderRadius: inner(radius.rLg, space.s2), overflow: 'hidden',
    backgroundColor: color.accent, color: color.onAccent, fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tXs,
  },
  icoOn: { backgroundColor: color.accent },
  tileSub: { fontFamily: family.body, fontWeight: '400', fontSize: fontSize.tXs, color: color.muted },
  ico: { width: 36, height: 36, borderRadius: radiusDerived.tileIco, alignItems: 'center', justifyContent: 'center', backgroundColor: color.chip },
  empty: { alignItems: 'center', gap: space.s2, paddingVertical: space.s6, paddingHorizontal: space.s3 },
  full: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.s3, padding: space.s5 },
  emptyTitle: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.tLg, color: color.ink, textAlign: 'center' },
  center: { textAlign: 'center' },
  retry: { alignSelf: 'stretch', marginTop: space.s3 },
  loading: { gap: space.s3 },
  skeleton: { backgroundColor: color.rule, borderRadius: radius.rMd },
  skeletonHero: { height: 110, borderRadius: radius.rLg },
  skeletonTile: { flexBasis: '47%', flexGrow: 1, height: 2 * space.s7, borderRadius: radius.rLg },
});
