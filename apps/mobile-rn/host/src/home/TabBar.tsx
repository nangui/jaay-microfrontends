// Plan decision 5: Accueil, then each active module in the shop's order, no « Plus ». The active tab
// is ink on a chip capsule around its icon and label, s1 inside the bar (a capsule in a capsule:
// radius h / 2), the others muted. Every tab is a 44 pt target at least. The bar is glass: what
// scrolls under it blurs.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, fontSize, radius, size, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { GLASS_BORDER, GlassSurface } from '../ui/GlassSurface';
import { Icon, type IconName } from '../ui/Icon';
import { PopIn } from '../ui/PopIn';
import type { ShopModule } from './home-service';

export type Tab = 'home' | ShopModule['key'];

export const TAB_LABEL: Record<ShopModule['key'], string> = { till: 'Caisse', catalog: 'Catalogue', credit: 'Crédit' };

interface Props {
  modules: ShopModule[];
  current: Tab;
  /** Tabs of modules that arrived live and were not opened yet: `pop`, then an accent-2 dot. */
  fresh?: ShopModule['key'][];
  reduced?: boolean | null;
  onSelect(tab: Tab): void;
}

export function TabBar({ modules, current, fresh = [], reduced = null, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  const tabs: Array<{ key: Tab; label: string; icon: IconName }> = [
    { key: 'home', label: 'Accueil', icon: 'home' },
    ...modules.map((m) => ({ key: m.key, label: TAB_LABEL[m.key], icon: m.key })),
  ];
  return (
    <GlassSurface style={[styles.bar, { bottom: Math.max(insets.bottom, space.s4) }]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const on = tab.key === current;
        const tint = on ? color.ink : color.muted;
        const isNew = tab.key !== 'home' && fresh.includes(tab.key);
        return (
          <PopIn key={tab.key} play={isNew} reduced={reduced} testID={`pop tab ${tab.key}`} style={styles.slot}>
          <Pressable
            // Fabric flattens a view that draws nothing; given a background on selection, Android
            // recreated it without its radius, a square chip. Never flattened, it keeps its corners.
            collapsable={false}
            style={[styles.tab, on && styles.tabOn]}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(tab.key)}
          >
            <View>
              <Icon name={tab.icon} color={tint} />
              {isNew && <View testID={`dot ${tab.key}`} style={styles.dot} />}
            </View>
            <Text style={[styles.label, { color: tint }]}>{tab.label}</Text>
          </Pressable>
          </PopIn>
        );
      })}
    </GlassSurface>
  );
}

const BAR_HEIGHT = space.s7 + space.s4;
/** The active capsule fills the bar inside its border, s1 from it. */
const TAB_HEIGHT = BAR_HEIGHT - 2 * GLASS_BORDER - 2 * space.s1;

export const TAB_BAR_SPACE = BAR_HEIGHT + space.s4 + space.s5;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: space.s4, right: space.s4, height: BAR_HEIGHT, padding: space.s1, borderRadius: radius.rPill,
    flexDirection: 'row',
  },
  slot: { flex: 1 },
  tab: { flex: 1, minWidth: size.target, minHeight: size.target, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: TAB_HEIGHT / 2 },
  tabOn: { backgroundColor: color.chip },
  dot: { position: 'absolute', top: -2, right: -6, width: 8, height: 8, borderRadius: 4, backgroundColor: color.accent2 },
  label: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tXs },
});
