// A sign-in field: its label above, then a clay pill. At rest a hollow in `chip`; focused, a 2px
// `ink` border on `card`; refused (401), a 2px `danger` border until the next edit.
import { useState, type Ref } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { color, fontSize, radius, shadow, space } from '../theme/tokens';
import { family } from '../ui/fonts';

interface Props extends TextInputProps {
  label: string;
  invalid: boolean;
  inputRef?: Ref<TextInputInstance>;
}

export function PillField({ label, invalid, inputRef, onFocus, onBlur, ...input }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label} importantForAccessibility="no" accessibilityElementsHidden>{label}</Text>
      <View
        testID={`field ${label}`}
        style={[styles.pill, focused || invalid ? styles.thick : styles.thin, focused ? styles.focused : styles.rest, invalid && styles.invalid]}
      >
        <TextInput
          ref={inputRef}
          style={styles.input}
          accessibilityLabel={label}
          placeholderTextColor={color.muted}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          {...input}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.s2 },
  label: { paddingLeft: space.s5, fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tSm, color: color.muted },
  pill: { height: space.s7, borderRadius: radius.rPill, justifyContent: 'center' },
  // The text stays in place: a thicker border takes its width from the padding.
  thin: { borderWidth: 1, borderColor: color.muted, paddingHorizontal: space.s5 },
  thick: { borderWidth: 2, paddingHorizontal: space.s5 - 1 },
  rest: { backgroundColor: color.chip, ...shadow.shadowInset },
  focused: { backgroundColor: color.card, borderColor: color.ink },
  invalid: { borderColor: color.danger },
  input: { height: '100%', paddingVertical: 0, paddingHorizontal: 0, fontFamily: family.body, fontSize: fontSize.tLg, color: color.ink },
});
