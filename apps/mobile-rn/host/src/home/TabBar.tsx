// Plan decision 5: Accueil, then each active module in the shop's order, no « Plus ». The active tab
// is ink on a chip pill, the others muted. Every tab is a 44 pt target at least.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, fontSize, glass, radius, shadow, size, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { Icon, type IconName } from '../ui/Icon';
import type { ShopModule } from './home-service';

export type Tab = 'home' | ShopModule['key'];

export const TAB_LABEL: Record<ShopModule['key'], string> = { till: 'Caisse', catalog: 'Catalogue', credit: 'Crédit' };

interface Props {
  modules: ShopModule[];
  current: Tab;
  onSelect(tab: Tab): void;
}

export function TabBar({ modules, current, onSelect }: Props) {
  const insets = useSafeAreaInsets();
  const tabs: Array<{ key: Tab; label: string; icon: IconName }> = [
    { key: 'home', label: 'Accueil', icon: 'home' },
    ...modules.map((m) => ({ key: m.key, label: TAB_LABEL[m.key], icon: m.key })),
  ];
  return (
    <View style={[styles.bar, { bottom: Math.max(insets.bottom, space.s4) }]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const on = tab.key === current;
        const tint = on ? color.ink : color.muted;
        return (
          <Pressable
            key={tab.key}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: on }}
            onPress={() => onSelect(tab.key)}
          >
            <View style={[styles.pill, on && styles.pillOn]}><Icon name={tab.icon} color={tint} /></View>
            <Text style={[styles.label, { color: tint }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const TAB_BAR_SPACE = space.s7 + space.s4 + space.s4 + space.s5;

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: space.s4, right: space.s4, height: space.s7 + space.s4, borderRadius: radius.rPill,
    flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center',
    backgroundColor: glass.background, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.7)', ...shadow.shadow2,
  },
  tab: { minWidth: size.target, minHeight: size.target, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pill: { paddingVertical: space.s1, paddingHorizontal: space.s3, borderRadius: radius.rPill },
  pillOn: { backgroundColor: color.chip },
  label: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tXs },
});
