import { defineComponent, h, type PropType } from 'vue';
import { formatFcfa } from '@jaay/web-kit/format.js';
import type { AdminShop } from './types.js';

const SHORT: Record<string, string> = { till: 'Caisse', catalog: 'Catalogue', credit: 'Crédit' };

/** Every shop with its modules and 7-day sales; a shop name opens its panel. */
export default defineComponent({
  name: 'ShopsTable',
  props: {
    shops: { type: Array as PropType<AdminShop[]>, required: true },
    selected: { type: String as PropType<string | null>, default: null },
  },
  emits: { select: (_id: string) => true },
  setup(props, { emit }) {
    return () =>
      h('div', { class: 'card' }, h('table', { 'aria-label': 'Commerces' }, [
        h('thead', h('tr', [h('th', { scope: 'col' }, 'Commerce'), h('th', { scope: 'col' }, 'Modules'), h('th', { scope: 'col' }, 'Ventes 7 j (FCFA)')])),
        h('tbody', props.shops.map((s) =>
          h('tr', { key: s.id, 'aria-selected': String(s.id === props.selected) }, [
            h('th', { scope: 'row' }, h('button', { type: 'button', class: 'ja-shop', 'aria-pressed': String(s.id === props.selected), onClick: () => emit('select', s.id) }, s.name)),
            h('td', s.modules.map((m) => h('span', {
              key: m.key, class: 'ja-pill', 'data-active': String(m.active), title: m.active ? 'actif' : 'inactif',
            }, [SHORT[m.key] ?? m.key, m.active ? null : h('span', { class: 'sr-only' }, ' (inactif)')]))),
            h('td', { class: 'num' }, formatFcfa(s.sales7d)),
          ]))),
      ]));
  },
});
