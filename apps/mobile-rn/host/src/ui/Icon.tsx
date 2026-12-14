// The mockups' line icons (docs/design/maquettes.html), 24×24, stroke 1.8.
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'home' | 'till' | 'catalog' | 'credit' | 'offline' | 'alert' | 'clock' | 'lock';

const PATHS: Record<IconName, string[]> = {
  home: ['M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  till: ['M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21z', 'M9 8h6M9 12h6M9 16h3'],
  catalog: ['M21 8 12 3 3 8v8l9 5 9-5z', 'm3 8 9 5 9-5M12 13v8'],
  credit: ['M9 3v18M12.5 8h3.5M12.5 12h3.5'],
  // In a circle: an error (alert) and a wait (clock, as on the web's 429 notice).
  alert: ['M12 8v4M12 16h.01'],
  clock: ['M12 6v6l4 2'],
  lock: ['M8 11V7a4 4 0 0 1 8 0v4'],
  offline: ['M2 8.8a15 15 0 0 1 4.2-2.7M10.7 5.1A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 5.2-2.7M16.8 11.4A10 10 0 0 1 19 12.9M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18'],
};

export function Icon({ name, color, size = 20 }: { name: IconName; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {name === 'credit' && <Rect x={5} y={3} width={14} height={18} rx={2} />}
      {name === 'lock' && <Rect x={4} y={11} width={16} height={10} rx={2} />}
      {(name === 'alert' || name === 'clock') && <Circle cx={12} cy={12} r={10} />}
      {PATHS[name].map((d) => <Path key={d} d={d} />)}
    </Svg>
  );
}
