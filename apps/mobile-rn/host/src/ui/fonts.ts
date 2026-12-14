// The theme's font families as each platform finds them. Android registers the families under the
// names of src/theme/tokens.ts (MainApplication.kt). iOS finds a font by the family name written
// in the file: Fraunces ships one static file per optical size, so its family is « Fraunces 9pt »,
// the size closest to the web's Fraunces.
import { Platform } from 'react-native';
import { font } from '../theme/tokens';

export const family = {
  display: Platform.OS === 'ios' ? `${font.display} 9pt` : font.display,
  body: font.body,
  num: font.num,
} as const;
