import { h } from 'vue';

// 24 px strokes, same drawings as the host and the mockups.
const PATHS: Record<string, string[]> = {
  till: ['M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21z', 'M9 8h6M9 12h6M9 16h3'],
  catalog: ['M21 8 12 3 3 8v8l9 5 9-5z', 'm3 8 9 5 9-5M12 13v8'],
  credit: ['M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M9 3v18M12.5 8h3.5M12.5 12h3.5'],
  grip: ['M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'],
  up: ['m6 15 6-6 6 6'],
  down: ['m6 9 6 6 6-6'],
  check: ['m5 12 5 5 9-10'],
  home: ['M3 11 12 4l9 7', 'M5 10v10h14V10'],
  more: ['M5 12h.01M12 12h.01M19 12h.01'],
  lock: ['M6 11h12v10H6z', 'M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11'],
};

export const icon = (name: keyof typeof PATHS | string) =>
  h('svg', { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, (PATHS[name] ?? PATHS.more).map((d) => h('path', { d })));
