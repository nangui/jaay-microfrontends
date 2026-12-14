// The host's design tokens and formats, bundled into this remote: same look, no shared runtime code.
import { Platform, StyleSheet } from 'react-native';
import { color, font, fontSize, radius, radiusDerived, space, size } from '../../host/src/theme/tokens';

export { color, fontSize, radius, radiusDerived, space, size };
export { count } from '../../host/src/ui/format';
export { Amount } from '../../host/src/ui/Amount';
export { Shimmer } from '../../host/src/ui/Shimmer';

/** As the host's src/ui/fonts.ts: on iOS, Fraunces is found under its optical size's family. */
export const family = {
  display: Platform.OS === 'ios' ? `${font.display} 9pt` : font.display,
  body: font.body,
  num: font.num,
} as const;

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
});
