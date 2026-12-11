import { defineComponent, h, type PropType } from 'vue';
import { icon } from './icons.js';
import type { ModuleKey, ShopModule } from './types.js';

const SHORT: Record<ModuleKey, string> = { till: 'Caisse', catalog: 'Stock', credit: 'Crédit' };
const HINT: Record<ModuleKey, string> = { till: 'Ventes du jour', catalog: 'Produits et stock', credit: 'Carnet des dettes' };

/** A web drawing of the phone home screen, in the live order. Said as such: not the native app. */
export default defineComponent({
  name: 'AppPreview',
  props: {
    modules: { type: Array as PropType<ShopModule[]>, required: true },
    shopName: { type: String, default: '' },
    fresh: { type: String as PropType<ModuleKey | null>, default: null },
  },
  setup(props) {
    const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date());
    return () =>
      h('figure', { class: 'jm-preview' }, [
        h('div', { class: 'jm-phone' }, h('div', { class: 'jm-screen' }, [
          h('div', { class: 'jm-bar', 'aria-hidden': 'true' }, [h('span', '9:41'), h('span', '5G')]),
          h('div', { class: 'jm-content' }, [
            h('div', [h('p', { class: 'eyebrow' }, day.charAt(0).toUpperCase() + day.slice(1)), h('p', { class: 'display' }, props.shopName)]),
            h('ul', { class: 'jm-tiles', 'aria-label': 'Modules sur le téléphone' }, props.modules.map((m) =>
              h('li', { key: m.key, class: ['jm-tile', { new: m.key === props.fresh }] }, [
                h('span', { class: ['ico', { on: m.key === props.fresh }] }, icon(m.key)),
                h('span', [h('span', { 'data-name': '' }, m.name), h('small', HINT[m.key])]),
              ]))),
          ]),
          h('div', { class: 'jm-tabbar glass', 'aria-hidden': 'true' }, [
            h('span', [icon('home'), 'Accueil']),
            ...props.modules.slice(0, 3).map((m) => h('span', { key: m.key }, [icon(m.key), SHORT[m.key]])),
            h('span', [icon('more'), 'Plus']),
          ]),
        ])),
        h('figcaption', 'Aperçu de l’app, en direct. Reproduction web, pas l’app native.'),
      ]);
  },
});
