import { h } from 'vue';
import { icon } from '@jaay/web-kit/icons.js';

/** Shown to the demo account: it can look at everything and change nothing (the API agrees). */
export const ReadOnlyBanner = () =>
  h('p', { class: 'ja-banner' }, [icon('lock'), h('span', { role: 'status' }, 'Compte démo : lecture seule. Les interrupteurs sont désactivés.')]);
