// Text and control styles shared by the screens, from the tokens (src/theme/tokens.ts).
import { StyleSheet } from 'react-native';
import { color, fontSize, radius, shadow, space, size } from '../theme/tokens';
import { family } from './fonts';

export const text = StyleSheet.create({
  body: { fontFamily: family.body, fontWeight: '400', fontSize: fontSize.tMd, color: color.ink },
  strong: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tMd, color: color.ink },
  eyebrow: { fontFamily: family.body, fontWeight: '400', fontSize: fontSize.tSm, color: color.muted },
  title: { fontFamily: family.display, fontWeight: '700', fontSize: fontSize.t2xl, lineHeight: fontSize.t2xl * 1.1, letterSpacing: -0.6, color: color.ink },
  num: { fontFamily: family.num, fontWeight: '500', fontVariant: ['tabular-nums'] },
});

export const control = StyleSheet.create({
  primary: { minHeight: space.s7, borderRadius: radius.rPill, paddingHorizontal: space.s5, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tMd, color: color.paper },
  pressed: { opacity: 0.7 },
  target: { minWidth: size.target, minHeight: size.target },
});

/** The green card of the mockups (`.hero`): sign-in greeting, the day's sales. */
export const hero = StyleSheet.create({
  card: {
    borderRadius: radius.rLg, padding: space.s4, paddingLeft: 18, overflow: 'hidden', backgroundColor: color.accentDeep,
    backgroundImage: `radial-gradient(circle farthest-corner at 100% 0%, ${color.accent} 0%, ${color.accentDeep} 100%)`,
    ...shadow.shadow2,
  },
  label: { fontFamily: family.body, fontWeight: '400', fontSize: fontSize.tXs, color: color.paper },
});
