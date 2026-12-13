// Text and control styles shared by the screens, from the tokens (src/theme/tokens.ts).
import { StyleSheet } from 'react-native';
import { color, font, fontSize, radius, shadow, space, size } from '../theme/tokens';

export const text = StyleSheet.create({
  body: { fontFamily: font.body, fontWeight: '400', fontSize: fontSize.tMd, color: color.ink },
  strong: { fontFamily: font.body, fontWeight: '600', fontSize: fontSize.tMd, color: color.ink },
  eyebrow: { fontFamily: font.body, fontWeight: '400', fontSize: fontSize.tSm, color: color.muted },
  title: { fontFamily: font.display, fontWeight: '700', fontSize: fontSize.t2xl, lineHeight: fontSize.t2xl * 1.1, letterSpacing: -0.6, color: color.ink },
  num: { fontFamily: font.num, fontWeight: '500', fontVariant: ['tabular-nums'] },
});

export const control = StyleSheet.create({
  primary: { minHeight: space.s7, borderRadius: radius.rPill, paddingHorizontal: space.s5, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: font.body, fontWeight: '600', fontSize: fontSize.tMd, color: color.paper },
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
  label: { fontFamily: font.body, fontWeight: '400', fontSize: fontSize.tXs, color: color.paper },
});
