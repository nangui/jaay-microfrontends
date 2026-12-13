// Sign-in (mockup « mobile-login »). The shop is created on the web, never here.
import { useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, fontSize, radius, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { control, hero, text } from '../ui/styles';
import type { AuthService } from './auth-service';
import type { Session } from './session-store';

const WRONG = 'Téléphone, e-mail ou mot de passe incorrect.';
const UNREACHABLE = 'Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.';
// The web's text (apps/web-shell/app/pages/connexion.vue): a 429 is a wait, not a mistake.
const HELD_BACK = 'Trop de tentatives de connexion. Par sécurité, la connexion est suspendue un moment, même avec le bon mot de passe. Réessayez un peu plus tard.';

interface Props {
  auth: AuthService;
  onSignedIn(session: Session): void;
}

export function SignInScreen({ auth, onSignedIn }: Props) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const passwordField = useRef<TextInputInstance>(null);

  async function submit() {
    if (sending) return;
    setError('');
    setNotice('');
    setSending(true);
    const result = await auth.signIn({ login: login.trim(), password });
    setSending(false);
    if (result.ok) return onSignedIn(result.data);
    let message: string;
    if (result.error === 'too_many_attempts') {
      message = HELD_BACK;
      setNotice(message);
    } else {
      message = result.error === 'network' ? UNREACHABLE : WRONG;
      setError(message);
      if (result.error !== 'network') setPassword('');
    }
    // iOS has no live regions: say it aloud. Android reads the live regions below.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[hero.card, styles.hero]}>
            <Text style={hero.label}>Bienvenue sur</Text>
            <Text style={styles.heroTitle} accessibilityRole="header">Jaay</Text>
            <Text style={hero.label}>La caisse et le carnet de votre boutique.</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label} importantForAccessibility="no" accessibilityElementsHidden>Téléphone ou e-mail</Text>
            <TextInput
              style={styles.input}
              accessibilityLabel="Téléphone ou e-mail"
              value={login}
              onChangeText={setLogin}
              placeholder="77 123 45 67"
              placeholderTextColor={color.muted}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordField.current?.focus()}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label} importantForAccessibility="no" accessibilityElementsHidden>Mot de passe</Text>
            <TextInput
              ref={passwordField}
              style={styles.input}
              accessibilityLabel="Mot de passe"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={submit}
            />
          </View>

          {error ? <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">{error}</Text> : null}
          {notice ? <Text style={styles.notice} accessibilityRole="status" accessibilityLiveRegion="polite">{notice}</Text> : null}

          <Pressable
            style={({ pressed }) => [control.primary, (pressed || sending) && control.pressed]}
            accessibilityRole="button"
            accessibilityState={{ disabled: sending, busy: sending }}
            disabled={sending}
            onPress={submit}
          >
            <Text style={control.primaryText}>Se connecter</Text>
          </Pressable>
          <Text style={text.eyebrow}>Pas encore de commerce ? Créez-le sur le web.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
  content: { flexGrow: 1, justifyContent: 'center', padding: space.s5, gap: space.s4 },
  hero: { gap: space.s1, marginBottom: space.s2 },
  heroTitle: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.t3xl, lineHeight: fontSize.t3xl * 1.05, color: color.paper, letterSpacing: -0.9 },
  field: { gap: space.s2 },
  label: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tXs, color: color.muted },
  input: { minHeight: 48, borderWidth: 1, borderColor: color.muted, borderRadius: radius.rSm, paddingHorizontal: 14, backgroundColor: color.card, fontFamily: family.body, fontSize: fontSize.tMd, color: color.ink },
  error: { ...StyleSheet.flatten(text.body), color: color.danger, backgroundColor: color.dangerSoft, borderRadius: radius.rSm, padding: space.s3 },
  notice: { ...StyleSheet.flatten(text.body), color: color.warn, backgroundColor: color.warnSoft, borderRadius: radius.rSm, padding: space.s3 },
});
