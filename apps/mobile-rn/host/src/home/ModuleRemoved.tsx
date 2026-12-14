// A module deactivated while its tab is open (mockup « mobile-module-removed »).
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, fontSize, radius, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { Icon } from '../ui/Icon';
import { control, text } from '../ui/styles';

export function ModuleRemoved({ name, onHome }: { name: string; onHome(): void }) {
  return (
    <View style={styles.screen}>
      <Text style={text.title} accessibilityRole="header">{name}</Text>
      <View style={styles.empty}>
        <View style={styles.ico}><Icon name="lock" color={color.ink} size={28} /></View>
        <Text style={styles.title}>Ce module n'est plus actif</Text>
        <Text style={[text.body, styles.center, { color: color.muted }]}>Il a été désactivé pour votre commerce. Vos données sont conservées.</Text>
      </View>
      <Pressable style={({ pressed }) => [control.primary, pressed && control.pressed]} accessibilityRole="button" onPress={onHome}>
        <Text style={control.primaryText}>Retour à l'accueil</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: space.s4, gap: space.s3 },
  empty: { alignItems: 'center', gap: space.s2, paddingVertical: space.s6, paddingHorizontal: space.s3 },
  ico: { width: 64, height: 64, borderRadius: radius.rLg, alignItems: 'center', justifyContent: 'center', backgroundColor: color.chip },
  title: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.tLg, color: color.ink, textAlign: 'center' },
  center: { textAlign: 'center' },
});
