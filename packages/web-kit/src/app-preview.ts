import { defineComponent, h, type PropType } from 'vue';
import { icon } from './icons.js';
import type { components } from '@jaay/contract/schema';

type ShopModule = components['schemas']['ShopModule'];
type ModuleKey = ShopModule['key'];

const CSS = `
.jk-preview { margin: 0; display: grid; gap: var(--s2); justify-items: center; }
.jk-preview figcaption { font-size: var(--t-sm); color: var(--muted); max-width: 250px; text-align: center; }
.jk-phone { width: 250px; height: 520px; border-radius: 40px; padding: var(--s2); background: linear-gradient(145deg, #3a362f, #191713); box-shadow: 0 30px 60px -20px rgb(29 27 22 / .45); }
.jk-screen { position: relative; height: 100%; border-radius: 32px; overflow: hidden;
  background: radial-gradient(120% 60% at 100% 0%, var(--accent-wash) 0%, transparent 60%), radial-gradient(90% 50% at 0% 100%, var(--warm-wash) 0%, transparent 60%), var(--paper); }
.jk-bar { display: flex; justify-content: space-between; padding: var(--s3) var(--s5) 0; font-size: var(--t-xs); font-weight: 600; }
.jk-content { padding: var(--s4) var(--s3); display: grid; gap: var(--s3); }
.jk-content .display { font-size: var(--t-xl); line-height: 1.05; }
.jk-tiles { list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: var(--s2); }
.jk-tile { background: var(--card); border-radius: var(--r-md); padding: var(--s3); min-height: 84px; box-shadow: var(--shadow-1); display: flex; flex-direction: column; justify-content: space-between; gap: var(--s2); font-weight: 600; font-size: var(--t-sm); }
.jk-tile small { display: block; font-weight: 400; font-size: var(--t-xs); color: var(--muted); }
.jk-tile.new { background: linear-gradient(160deg, var(--card), var(--accent-soft)); box-shadow: var(--shadow-glow); animation: jk-pop .9s var(--ease-pop) both; }
.jk-tabbar { position: absolute; left: var(--s3); right: var(--s3); bottom: var(--s3); height: 56px; border-radius: 28px; display: flex; justify-content: space-around; align-items: center; }
.jk-tabbar span { display: grid; justify-items: center; gap: 2px; font-size: 11px; font-weight: 600; color: var(--muted); }
.jk-tabbar span:first-child { color: var(--accent); }
@keyframes jk-pop { 0% { transform: scale(.85); opacity: 0; } 60% { opacity: 1; } 100% { transform: scale(1); } }
`;

function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('jaay-kit-preview')) return;
  const style = document.createElement('style');
  style.id = 'jaay-kit-preview';
  style.textContent = CSS;
  document.head.append(style);
}

const SHORT: Record<ModuleKey, string> = { till: 'Caisse', catalog: 'Stock', credit: 'Crédit' };
const HINT: Record<ModuleKey, string> = { till: 'Ventes du jour', catalog: 'Produits et stock', credit: 'Carnet des dettes' };

/** A web drawing of the phone home screen, in the live order. Said as such: not the native app. */
export default defineComponent({
  name: 'AppPreview',
  props: {
    modules: { type: Array as PropType<ShopModule[]>, required: true },
    shopName: { type: String, default: '' },
    fresh: { type: String as PropType<ModuleKey | null>, default: null },
    caption: { type: String, default: 'Aperçu de l’app, en direct. Reproduction web, pas l’app native.' },
  },
  setup(props) {
    ensureStyles();
    const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date());
    return () =>
      h('figure', { class: 'jk-preview' }, [
        h('div', { class: 'jk-phone' }, h('div', { class: 'jk-screen' }, [
          h('div', { class: 'jk-bar', 'aria-hidden': 'true' }, [h('span', '9:41'), h('span', '5G')]),
          h('div', { class: 'jk-content' }, [
            h('div', [h('p', { class: 'eyebrow' }, day.charAt(0).toUpperCase() + day.slice(1)), h('p', { class: 'display' }, props.shopName)]),
            h('ul', { class: 'jk-tiles', 'aria-label': 'Modules sur le téléphone' }, props.modules.map((m) =>
              h('li', { key: m.key, class: ['jk-tile', { new: m.key === props.fresh }] }, [
                h('span', { class: ['ico', { on: m.key === props.fresh }] }, icon(m.key)),
                h('span', [h('span', { 'data-name': '' }, m.name), h('small', HINT[m.key])]),
              ]))),
          ]),
          h('div', { class: 'jk-tabbar glass', 'aria-hidden': 'true' }, [
            h('span', [icon('home'), 'Accueil']),
            ...props.modules.slice(0, 3).map((m) => h('span', { key: m.key }, [icon(m.key), SHORT[m.key]])),
            h('span', [icon('more'), 'Plus']),
          ]),
        ])),
        h('figcaption', props.caption),
      ]);
  },
});
