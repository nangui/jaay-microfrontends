// « Compte »: who is signed in, and « Se déconnecter ». A bottom sheet, as in the mockups.
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, glass, radius, radiusDerived, shadow, space } from '../theme/tokens';
import { control, text } from '../ui/styles';

interface Props {
  visible: boolean;
  login: string;
  onClose(): void;
  onSignOut(): void;
}

export function AccountSheet({ visible, login, onClose, onSignOut }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Screen readers close with their escape gesture (iOS) or the back button (Android). */}
      <Pressable style={styles.scrim} accessible={false} importantForAccessibility="no" onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.s4) }]} accessibilityViewIsModal onAccessibilityEscape={onClose}>
        <View style={styles.handle} />
        <Text style={text.eyebrow}>Compte</Text>
        <Text style={text.strong}>{login}</Text>
        <Pressable
          style={({ pressed }) => [control.primary, pressed && control.pressed]}
          accessibilityRole="button"
          onPress={onSignOut}
        >
          <Text style={control.primaryText}>Se déconnecter</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

// Around its 48 capsule button, s4 inside: outer(s7 / 2, s4).
const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(29, 27, 22, 0.18)' },
  sheet: {
    position: 'absolute', left: space.s2, right: space.s2, bottom: space.s2, borderRadius: radiusDerived.sheet, padding: space.s4, gap: space.s3,
    backgroundColor: color.card, borderWidth: 1, borderColor: glass.background, ...shadow.shadow2,
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: radius.rPill, backgroundColor: color.rule },
});
