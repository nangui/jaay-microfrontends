import { computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue';
import AppPreview from '@jaay/web-kit/app-preview.js';
import BillingPanel from './billing-panel.js';
import { formatFcfa, formatSeconds } from '@jaay/web-kit/format.js';
import ModuleList from './module-list.js';
import OfferCard, { type PurchaseState } from './offer-card.js';
import { applyOrder, fullOrder, moved } from './order.js';
import { ensureStyles } from './styles.js';
import TeamPanel from './team-panel.js';
import type { Api, ModuleKey, Navigate, Realtime, Session, ShopModule } from './types.js';

type Tab = 'modules' | 'team' | 'billing';
const TABS: [Tab, string][] = [['modules', 'Modules'], ['team', 'Équipe'], ['billing', 'Facturation']];
/** After this long on « activation… » the page says it may take longer; Polar's webhook can lag. */
const SLOW_MS = 60_000;

/** Reads, then removes, the ?checkout=pending|failed&module=key that Polar sends the buyer back with. */
function checkoutReturn(): { key: ModuleKey; state: 'pending' | 'failed' } | null {
  const url = new URL(window.location.href);
  const state = url.searchParams.get('checkout');
  const key = url.searchParams.get('module');
  if ((state !== 'pending' && state !== 'failed') || !key) return null;
  url.searchParams.delete('checkout');
  url.searchParams.delete('module');
  // Keep the router's history state: only the address changes.
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return { key: key as ModuleKey, state };
}

/** The shop space: KPIs, app order with live preview, modules to buy, team and billing. */
export default defineComponent({
  name: 'ModulesPage',
  props: {
    api: { type: Object as PropType<Api>, required: true },
    realtime: { type: Object as PropType<Realtime>, required: true },
    session: { type: Object as PropType<Session | null>, default: null },
    navigate: { type: Function as PropType<Navigate>, default: (url: string) => window.location.assign(url) },
  },
  setup(props) {
    ensureStyles();
    const canEdit = computed(() => props.session?.user.role === 'manager');
    const tab = ref<Tab>('modules');
    const modules = ref<ShopModule[] | null>(null);
    const stats = ref<{ sales7d: number; connectedPhones: number } | null>(null);
    const status = ref('');
    const error = ref('');
    const loadFailed = ref(false);
    const fresh = ref<ModuleKey | null>(null);
    const purchase = ref<{ key: ModuleKey; state: PurchaseState } | null>(checkoutReturn());
    let sentAt: number | null = null; // when the last reorder left, to time the real-time echo
    let messages = 0; // real-time messages seen; an older HTTP answer must not undo a newer one
    let sent = 0; // reorders sent; only the answer to the latest one may change the screen
    let saved: { seq: number; modules: ShopModule[] } | null = null; // the latest order the server confirmed
    let slowTimer: ReturnType<typeof setTimeout> | undefined;

    const active = computed(() => modules.value?.filter((m) => m.active) ?? []);
    const forSale = computed(() => (canEdit.value ? modules.value?.filter((m) => !m.active && m.priceFcfa) ?? [] : []));

    function activated(list: ShopModule[]) {
      const p = purchase.value;
      if (!p || p.state === 'failed' || !list.some((m) => m.key === p.key && m.active)) return false;
      clearTimeout(slowTimer);
      purchase.value = null;
      fresh.value = p.key;
      const name = list.find((m) => m.key === p.key)!.name;
      status.value = `${name} est actif. Sa tuile arrive en dernière position sur les téléphones ; vous pouvez la déplacer.`;
      return true;
    }

    async function refreshStats() {
      const { data } = await props.api.GET('/shops/me/stats').catch(() => ({ data: undefined }));
      if (data) stats.value = data;
    }

    async function load() {
      loadFailed.value = false;
      const seen = messages;
      const { data } = await props.api.GET('/shops/me/modules').catch(() => ({ data: undefined }));
      if (!data) return void (loadFailed.value = true);
      saved ??= { seq: 0, modules: data.modules };
      if (messages === seen) modules.value = data.modules;
      // The return link is only a hint: it must name a module that is sold.
      if (purchase.value && !data.modules.some((m) => m.key === purchase.value!.key && m.priceFcfa)) purchase.value = null;
      if (!activated(data.modules) && purchase.value?.state === 'pending') {
        slowTimer = setTimeout(() => purchase.value?.state === 'pending' && (purchase.value.state = 'slow'), SLOW_MS);
      }
    }

    watch(() => props.realtime.last.value, (msg) => {
      if (!msg || msg.shopId !== props.session?.user.shopId) return;
      messages++;
      modules.value = msg.modules;
      saved = { seq: sent, modules: msg.modules };
      void refreshStats();
      if (activated(msg.modules) || sentAt === null) return;
      const took = formatSeconds(performance.now() - sentAt);
      sentAt = null;
      const phones = stats.value?.connectedPhones ?? 0;
      status.value = phones === 0
        ? `Ordre enregistré en ${took}. Les téléphones le recevront à l’ouverture de l’app.`
        : `Nouvel ordre diffusé en ${took} ${phones === 1 ? 'au téléphone connecté' : `aux ${phones} téléphones connectés`}.`;
    });

    async function reorder(activeKeys: ModuleKey[], focus?: { key: ModuleKey; delta: -1 | 1 }) {
      const before = modules.value!;
      const keys = fullOrder(before, activeKeys);
      modules.value = applyOrder(before, keys);
      error.value = status.value = '';
      if (focus) {
        await nextTick();
        const same = document.querySelector<HTMLButtonElement>(`[data-move="${focus.key}:${focus.delta}"]`);
        (same && !same.disabled ? same : document.querySelector<HTMLButtonElement>(`[data-move="${focus.key}:${-focus.delta}"]`))?.focus();
      }
      sentAt = performance.now();
      const seen = messages;
      const seq = ++sent;
      const { data } = await props.api.PUT('/shops/me/modules/order', { body: { keys } }).catch(() => ({ data: undefined }));
      if (data) {
        if (seq >= (saved?.seq ?? 0)) saved = { seq, modules: data.modules };
        if (messages === seen && seq === sent) modules.value = data.modules;
        return;
      }
      // A newer reorder carries the whole order: this failure no longer matters.
      if (seq !== sent) return;
      sentAt = null;
      if (messages === seen) modules.value = saved?.modules ?? before;
      error.value = 'L’ordre n’a pas été enregistré. Vérifiez votre connexion et réessayez.';
    }

    function move(key: ModuleKey, delta: -1 | 1) {
      const keys = modules.value && moved(modules.value, key, delta);
      if (keys) void reorder(keys, { key, delta });
    }

    async function buy(key: ModuleKey) {
      purchase.value = { key, state: 'starting' };
      const { data, response } = await props.api
        .POST('/shops/me/modules/{key}/checkout', { params: { path: { key } } })
        .catch(() => ({ data: undefined, response: undefined }));
      if (data) return props.navigate(data.url);
      if (response?.status === 409) {
        purchase.value = null;
        return load();
      }
      purchase.value = { key, state: 'error' };
    }

    function onTabKey(e: KeyboardEvent) {
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      const i = (TABS.findIndex(([t]) => t === tab.value) + step + TABS.length) % TABS.length;
      tab.value = TABS[i][0];
      void nextTick(() => document.getElementById(`jm-tab-${tab.value}`)?.focus());
    }

    onMounted(() => void Promise.all([load(), refreshStats()]));
    onBeforeUnmount(() => clearTimeout(slowTimer));

    const kpi = (label: string, value: unknown) => h('div', { class: 'card jm-kpi' }, [h('small', label), h('div', { class: 'num' }, value as string)]);

    function modulesPanel() {
      if (loadFailed.value) {
        return h('div', { class: 'card', role: 'alert' }, [
          h('p', 'Les modules n’ont pas pu être chargés.'),
          h('button', { type: 'button', class: 'btn primary inline', onClick: load }, 'Réessayer'),
        ]);
      }
      if (!modules.value) return h('p', { class: 'eyebrow' }, 'Chargement des modules…');
      return h('div', { class: 'jm-studio' }, [
        h('div', { class: 'jm-stack' }, [
          h('div', { class: 'jm-kpis' }, [
            kpi('Ventes 7 j', stats.value ? [formatFcfa(stats.value.sales7d), h('small', 'FCFA')] : '…'),
            kpi('Téléphones connectés', stats.value ? String(stats.value.connectedPhones) : '…'),
            kpi('Modules actifs', String(active.value.length)),
          ]),
          h('h2', ['Ordre dans l’app', h('span', { class: 'jm-note' }, canEdit.value ? 'Glissez une ligne, ou utilisez les flèches.' : 'Seul le compte gérant peut changer l’ordre.')]),
          h(ModuleList, { modules: active.value, canEdit: canEdit.value, fresh: fresh.value, onMove: move, onReorder: (keys: ModuleKey[]) => void reorder(keys) }),
          // The live region for moves and activations, right under what changed.
          h('p', { class: 'jm-status', role: 'status' }, status.value),
          error.value ? h('p', { class: 'form-error', role: 'alert' }, error.value) : null,
          forSale.value.length
            ? h('div', { class: 'jm-stack' }, [
                h('h2', 'Modules à ajouter'),
                h('div', { class: 'jm-offers' }, forSale.value.map((m) => h(OfferCard, {
                  key: m.key, module: m, state: purchase.value?.key === m.key ? purchase.value.state : 'idle', onBuy: () => buy(m.key),
                }))),
              ])
            : null,
        ]),
        h(AppPreview, { modules: active.value, shopName: props.session?.user.shopName ?? '', fresh: fresh.value }),
      ]);
    }

    return () =>
      h('div', { class: 'jm' }, [
        canEdit.value
          ? h('div', { class: 'jm-tabs', role: 'tablist', 'aria-label': 'Espace commerce', onKeydown: onTabKey }, TABS.map(([t, label]) =>
              h('button', {
                id: `jm-tab-${t}`, type: 'button', role: 'tab', 'aria-selected': String(tab.value === t), 'aria-controls': 'jm-panel',
                tabindex: tab.value === t ? 0 : -1, onClick: () => (tab.value = t),
              }, label)))
          : null,
        h('div', canEdit.value ? { id: 'jm-panel', role: 'tabpanel', 'aria-labelledby': `jm-tab-${tab.value}` } : {}, [
          tab.value === 'modules' ? modulesPanel() : null,
          tab.value === 'team' ? h(TeamPanel, { api: props.api }) : null,
          tab.value === 'billing' ? h(BillingPanel, { api: props.api, modules: modules.value ?? [], navigate: props.navigate, showModules: () => (tab.value = 'modules') }) : null,
        ]),
      ]);
  },
});
