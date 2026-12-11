import { computed, defineComponent, h, nextTick, onMounted, ref, shallowRef, type PropType } from 'vue';
import { ReadOnlyBanner } from './read-only-banner.js';
import SalesHistory from './sales-history.js';
import ShopPanel from './shop-panel.js';
import ShopsTable from './shops-table.js';
import { ensureStyles } from './styles.js';
import type { AdminShop, Api, Session } from './types.js';
import UsersList from './users-list.js';

type Tab = 'shops' | 'sales' | 'users';
const TABS: [Tab, string][] = [['shops', 'Commerces'], ['sales', 'Ventes'], ['users', 'Utilisateurs']];

/** The back-office: shops and their modules, sales history, users. The demo account reads only. */
export default defineComponent({
  name: 'AdminPage',
  props: {
    api: { type: Object as PropType<Api>, required: true },
    session: { type: Object as PropType<Session | null>, default: null },
  },
  setup(props) {
    ensureStyles();
    const readOnly = computed(() => props.session?.user.role !== 'super_admin');
    const tab = ref<Tab>('shops');
    const shops = shallowRef<AdminShop[] | null>(null);
    const selected = ref<string | null>(null);
    const error = ref('');

    async function loadShops() {
      error.value = '';
      const { data } = await props.api.GET('/admin/shops').catch(() => ({ data: undefined }));
      if (!data) return void (error.value = 'Les commerces n’ont pas pu être chargés.');
      shops.value = data.shops;
      selected.value ??= data.shops[0]?.id ?? null;
    }
    onMounted(loadShops);

    function changed(shopId: string, key: string, active: boolean) {
      shops.value = shops.value!.map((s) =>
        s.id === shopId ? { ...s, modules: s.modules.map((m) => (m.key === key ? { ...m, active } : m)) } : s);
    }

    function onTabKey(e: KeyboardEvent) {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      tab.value = TABS[(TABS.findIndex(([t]) => t === tab.value) + step + TABS.length) % TABS.length][0];
      void nextTick(() => document.getElementById(`ja-tab-${tab.value}`)?.focus());
    }

    function shopsPanel() {
      if (error.value) {
        return h('div', { class: 'card', role: 'alert' }, [h('p', error.value), h('button', { type: 'button', class: 'btn primary inline', onClick: loadShops }, 'Réessayer')]);
      }
      if (!shops.value) return h('p', { class: 'eyebrow' }, 'Chargement des commerces…');
      const shop = shops.value.find((s) => s.id === selected.value);
      return h('div', { class: 'ja-grid' }, [
        h(ShopsTable, { shops: shops.value, selected: selected.value, onSelect: (id: string) => (selected.value = id) }),
        shop ? h(ShopPanel, { api: props.api, shop, readOnly: readOnly.value, onChanged: changed }) : null,
      ]);
    }

    return () =>
      h('div', { class: 'ja' }, [
        readOnly.value ? h(ReadOnlyBanner) : null,
        h('div', { class: 'ja-tabs', role: 'tablist', 'aria-label': 'Back-office', onKeydown: onTabKey }, TABS.map(([t, label]) =>
          h('button', {
            id: `ja-tab-${t}`, type: 'button', role: 'tab', 'aria-selected': String(tab.value === t), 'aria-controls': 'ja-panel',
            tabindex: tab.value === t ? 0 : -1, onClick: () => (tab.value = t),
          }, label))),
        h('div', { id: 'ja-panel', role: 'tabpanel', 'aria-labelledby': `ja-tab-${tab.value}` }, [
          tab.value === 'shops' ? shopsPanel() : null,
          tab.value === 'sales' ? h(SalesHistory, { api: props.api }) : null,
          tab.value === 'users' ? h(UsersList, { api: props.api }) : null,
        ]),
      ]);
  },
});
