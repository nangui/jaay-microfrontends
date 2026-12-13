// Sign-in, direction « A · Bulles d'argile » (mockup « mobile-login »): the card, then the link to
// the web, where a shop is created (never here).
import { useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View, type TextInputInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { config } from '../config';
import { color, fontSize, radius, shadow, size, space } from '../theme/tokens';
import { family } from '../ui/fonts';
import { Icon } from '../ui/Icon';
import { useReducedMotion } from '../ui/reduced-motion';
import type { AuthService } from './auth-service';
import { PillField } from './PillField';
import type { Session } from './session-store';
import { SignInButton } from './SignInButton';

const WRONG = 'Téléphone, e-mail ou mot de passe incorrect.';
const UNREACHABLE = 'Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.';
// The web's text (apps/web-shell/app/pages/connexion.vue): a 429 is a wait, not a mistake.
const HELD_BACK = 'Trop de tentatives de connexion. Par sécurité, la connexion est suspendue un moment, même avec le bon mot de passe. Réessayez un peu plus tard.';
/** Room around the link, up to the 44 pt target. */
const LINK_SLOP = { top: space.s3, bottom: space.s3, left: space.s2, right: space.s2 };

interface Message {
  kind: 'error' | 'wait';
  text: string;
}

interface Props {
  auth: AuthService;
  onSignedIn(session: Session): void;
}

export function SignInScreen({ auth, onSignedIn }: Props) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<Message | null>(null);
  const [refused, setRefused] = useState(false);
  const [sending, setSending] = useState(false);
  const passwordField = useRef<TextInputInstance>(null);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();

  // Editing either field after a 401 takes the red off both; the message stays until the next try.
  const edit = (set: (value: string) => void) => (value: string) => { set(value); setRefused(false); };

  async function submit() {
    if (sending) return;
    setMessage(null);
    setRefused(false);
    setSending(true);
    const result = await auth.signIn({ login: login.trim(), password });
    setSending(false);
    if (result.ok) return onSignedIn(result.data);
    let next: Message;
    if (result.error === 'too_many_attempts') next = { kind: 'wait', text: HELD_BACK };
    else if (result.error === 'network') next = { kind: 'error', text: UNREACHABLE };
    else {
      next = { kind: 'error', text: WRONG };
      setPassword('');
      setRefused(true);
      passwordField.current?.focus();
    }
    setMessage(next);
    // iOS has no live regions: say it aloud, after the focus moved. Android reads the live region.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(next.text);
  }

  return (
    <View style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop: insets.top + space.s4, paddingBottom: insets.bottom + space.s6 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.title}>
            <Text style={styles.welcome}>Bienvenue sur</Text>
            <Text style={styles.name} accessibilityRole="header">Jaay</Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.tagline} accessibilityRole="header">La caisse et le carnet de votre boutique.</Text>
            <PillField
              label="Téléphone ou e-mail"
              invalid={refused}
              value={login}
              onChangeText={edit(setLogin)}
              placeholder="77 123 45 67"
              autoComplete="username"
              keyboardType="email-address"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordField.current?.focus()}
            />
            <PillField
              label="Mot de passe"
              inputRef={passwordField}
              invalid={refused}
              value={password}
              onChangeText={edit(setPassword)}
              secureTextEntry
              autoComplete="current-password"
              returnKeyType="go"
              onSubmitEditing={submit}
            />
            {message ? <Notice message={message} /> : null}
            <SignInButton sending={sending} reduced={reduced} onPress={submit} />
          </View>
          <View style={styles.footer}>
            <Text style={styles.muted}>Pas encore de commerce ?</Text>
            <Pressable accessibilityRole="link" hitSlop={LINK_SLOP} onPress={() => void Linking.openURL(config.webUrl).catch(() => undefined)}>
              <Text style={styles.link}>Créez-le sur le web.</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** 401 and no answer: an alert, read at once. 429: a wait, read politely. */
function Notice({ message }: { message: Message }) {
  const wait = message.kind === 'wait';
  const tone = wait ? color.warn : color.danger;
  return (
    <View
      accessible
      accessibilityRole={wait ? undefined : 'alert'}
      role={wait ? 'status' : undefined}
      accessibilityLiveRegion={wait ? 'polite' : 'assertive'}
      style={[styles.notice, { backgroundColor: wait ? color.warnSoft : color.dangerSoft }]}
    >
      <Icon name={wait ? 'clock' : 'alert'} color={tone} size={fontSize.tLg} />
      <Text style={[styles.noticeText, { color: tone }]}>{message.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.paper },
  content: { flexGrow: 1, justifyContent: 'center' },
  title: { marginHorizontal: space.s5, marginBottom: space.s4 },
  welcome: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tSm, color: color.muted },
  name: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.t3xl, lineHeight: fontSize.t3xl, color: color.ink },
  card: {
    marginHorizontal: space.s4, padding: space.s5, gap: space.s4,
    borderRadius: radius.rLg, backgroundColor: color.card, ...shadow.shadow2,
  },
  tagline: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.tXl, lineHeight: fontSize.tXl * 1.2, color: color.ink },
  notice: { flexDirection: 'row', gap: space.s2, paddingVertical: space.s2, paddingHorizontal: space.s3, borderRadius: radius.rMd },
  noticeText: { flex: 1, fontFamily: family.body, fontSize: fontSize.tSm, lineHeight: fontSize.tLg },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: space.s1, marginTop: space.s5, minHeight: size.target },
  muted: { fontFamily: family.body, fontSize: fontSize.tMd, color: color.muted },
  link: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tMd, color: color.accent, textDecorationLine: 'underline' },
});
