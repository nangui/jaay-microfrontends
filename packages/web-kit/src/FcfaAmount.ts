import { h, type FunctionalComponent } from 'vue';
import { fcfaGroups } from './format.js';

/**
 * An amount in the mono font, its thousands separated by a no-break space drawn in the body font
 * (the host's `.sep`): in IBM Plex Mono that space is a full digit wide and the groups fall apart.
 * A render function, lighter in each remote than a single-file component. Without a props option it
 * gets its attributes as props, and only class, style and listeners fall through (Vue 3 docs).
 */
export const FcfaAmount: FunctionalComponent<{ value: number }> = ({ value }) =>
  h('span', { class: 'num' }, fcfaGroups(value).flatMap((g, i) => (i ? [h('span', { class: 'sep' }, '\u00a0'), g] : [g])));
