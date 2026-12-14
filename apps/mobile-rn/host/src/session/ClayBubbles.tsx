// The sign-in illustration, direction « A · Bulles d'argile » (mockup « mobile-login »): clay
// bubbles, the biggest carrying the title. The bubbles are decoration, hidden from accessibility;
// the title is not. They pop in once, on the first sign-in screen of a launch (`entrance`).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { color, fontSize, motion, shadow } from '../theme/tokens';
import { family } from '../ui/fonts';

/** The mockup's frame of the bubbles, in points; scaled down to fit the screen. */
const FRAME = { width: 390, height: 330 };
const STAGGER_MS = 90;

interface Bubble {
  size: number;
  left: number;
  top: number;
  /** Highlight of the gradient, from the top left: its center too, as Android ignores the focal
   * point (react-native-svg, known issues). Past its radius, the last stop. */
  focus: [string, string];
  stops: [number, string][];
}

// Biggest first: the order they pop in. White (`on-accent`) is the light on the clay. The card
// covers the frame's last s6 (32 pt): the big bubble ends there, the two smallest sit above it.
const BUBBLES: Bubble[] = [
  // Everything behind the title is at least `accent`: white text stays readable.
  { size: 250, left: -36, top: 80, focus: ['30%', '14%'], stops: [[0, color.clayGreenHi], [0.15, color.accent2], [0.3, color.accent], [1, color.accentDeep]] },
  { size: 120, left: 240, top: 40, focus: ['30%', '26%'], stops: [[0, color.onAccent], [0.35, color.card], [1, color.rule]] },
  { size: 74, left: 268, top: 196, focus: ['30%', '26%'], stops: [[0, color.accentWash], [0.4, color.accentSoft], [1, color.clayMintLo]] },
  { size: 38, left: 206, top: 256, focus: ['30%', '26%'], stops: [[0, color.claySandHi], [0.45, color.warmWash], [1, color.claySandLo]] },
  { size: 22, left: 340, top: 266, focus: ['30%', '26%'], stops: [[0, color.clayGreenHi], [1, color.accent]] },
];

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

interface Props {
  /** Pop in (first sign-in screen of a launch); otherwise the bubbles are already in place. */
  entrance: boolean;
  /** Null until the phone has said whether it wants less motion. */
  reduced: boolean | null;
  /** Keyboard open: the bubbles and the title step aside. */
  collapsed: boolean;
}

export function ClayBubbles({ entrance, reduced, collapsed }: Props) {
  const { width, height } = useWindowDimensions();
  const [area, setArea] = useState(FRAME.height);
  const progress = useRef(BUBBLES.map(() => new Animated.Value(entrance ? 0 : 1))).current;
  const started = useRef(!entrance);

  useEffect(() => {
    if (started.current || reduced === null) return;
    started.current = true;
    if (reduced) return progress.forEach((value) => value.setValue(1));
    const pop = (value: Animated.Value) =>
      Animated.timing(value, { toValue: 1, duration: motion.pop.durationMs, easing: Easing.bezier(...motion.pop.easing), useNativeDriver: true });
    Animated.stagger(STAGGER_MS, progress.map(pop)).start();
  }, [reduced, progress]);

  const scale = Math.min(1, area / FRAME.height, width / FRAME.width);
  // Short screens (an iPhone SE): a smaller title.
  const titleSize = height < 700 ? fontSize.t3xl : fontSize.tDisplay;

  return (
    <View testID="bubbles" style={[styles.area, collapsed && styles.collapsed]} onLayout={(e) => setArea(e.nativeEvent.layout.height)}>
      <View style={[styles.frame, { transform: [{ scale }] }]}>
        {BUBBLES.map((bubble, i) => (
          <Animated.View
            key={bubble.size}
            testID={`bubble ${i}`}
            {...(i === 0 ? {} : hidden)}
            style={[
              styles.bubble,
              { width: bubble.size, height: bubble.size, borderRadius: bubble.size / 2, left: bubble.left, top: bubble.top, backgroundColor: bubble.stops.at(-1)![1] },
              { opacity: progress[i].interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }), transform: [{ scale: progress[i] }] },
            ]}
          >
            <Svg width={bubble.size} height={bubble.size} {...hidden}>
              <Defs>
                <RadialGradient id={`clay-${i}`} cx={bubble.focus[0]} cy={bubble.focus[1]} fx={bubble.focus[0]} fy={bubble.focus[1]} r="50%">
                  {bubble.stops.map(([offset, stop]) => <Stop key={offset} offset={offset} stopColor={stop} />)}
                </RadialGradient>
              </Defs>
              <Circle cx={bubble.size / 2} cy={bubble.size / 2} r={bubble.size / 2} fill={`url(#clay-${i})`} />
            </Svg>
            {i === 0 ? (
              <View style={styles.title}>
                <Text style={styles.welcome}>Bienvenue sur</Text>
                <Text style={[styles.name, { fontSize: titleSize, lineHeight: titleSize }]} accessibilityRole="header">Jaay</Text>
              </View>
            ) : null}
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'flex-end' },
  // Clipped only once folded: open, the bubbles' shadows spill under the card.
  collapsed: { flex: 0, height: 0, overflow: 'hidden' },
  // Out of the flow: the area takes the room left by the card, the frame scales to fit in it.
  frame: { ...FRAME, position: 'absolute', bottom: 0, transformOrigin: 'bottom' },
  bubble: { position: 'absolute', ...shadow.shadow2 },
  // Where the mockup sets the title: 22 pt from the screen's edge, 80 pt into the big bubble.
  title: { position: 'absolute', left: 58, top: 80, width: 170, gap: 2 },
  welcome: { fontFamily: family.body, fontWeight: '600', fontSize: fontSize.tSm, color: color.card },
  name: { fontFamily: family.display, fontWeight: '700', color: color.card, letterSpacing: -1 },
});
