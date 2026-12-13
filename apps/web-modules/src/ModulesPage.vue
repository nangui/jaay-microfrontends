<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppPreview from '@jaay/web-kit/AppPreview.vue';
import BillingPanel from './BillingPanel.vue';
import { formatFcfa, formatSeconds } from '@jaay/web-kit/format.js';
import ModuleList from './ModuleList.vue';
import OfferCard, { type PurchaseState } from './OfferCard.vue';
import { applyOrder, fullOrder, moved } from './order.js';
import { ensureStyles } from './styles.js';
import TeamPanel from './TeamPanel.vue';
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
const props = withDefaults(defineProps<{ api: Api; realtime: Realtime; session?: Session | null; navigate?: Navigate }>(), {
  session: null,
  navigate: (url: string) => window.location.assign(url),
});

ensureStyles();
const canEdit = computed(() => props.session?.user.role === 'manager');
const tab = ref<Tab>('modules');
const modules = ref<ShopModule[] | null>(null);
const stats = ref<{ sales7d: number; connectedPhones: number } | null>(null);
// The live region for moves and activations, right under what changed.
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
const panelAttrs = computed(() => (canEdit.value ? { id: 'jm-panel', role: 'tabpanel', 'aria-labelledby': `jm-tab-${tab.value}` } : {}));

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
</script>

<template>
  <div class="jm">
    <div v-if="canEdit" class="jm-tabs" role="tablist" aria-label="Espace commerce" @keydown="onTabKey">
      <button
        v-for="[t, label] in TABS" :id="`jm-tab-${t}`" :key="t" type="button" role="tab" :aria-selected="tab === t ? 'true' : 'false'"
        aria-controls="jm-panel" :tabindex="tab === t ? 0 : -1" @click="tab = t"
      >{{ label }}</button>
    </div>
    <div v-bind="panelAttrs">
      <template v-if="tab === 'modules'">
        <div v-if="loadFailed" class="card" role="alert">
          <p>Les modules n’ont pas pu être chargés.</p>
          <button type="button" class="btn primary inline" @click="load">Réessayer</button>
        </div>
        <p v-else-if="!modules" class="eyebrow">Chargement des modules…</p>
        <div v-else class="jm-studio">
          <div class="jm-stack">
            <div class="jm-kpis">
              <div class="card jm-kpi">
                <small>Ventes 7 j</small>
                <div class="num"><template v-if="stats">{{ formatFcfa(stats.sales7d) }}<small>FCFA</small></template><template v-else>…</template></div>
              </div>
              <div class="card jm-kpi"><small>Téléphones connectés</small><div class="num">{{ stats ? String(stats.connectedPhones) : '…' }}</div></div>
              <div class="card jm-kpi"><small>Modules actifs</small><div class="num">{{ String(active.length) }}</div></div>
            </div>
            <h2>Ordre dans l’app<span class="jm-note">{{ canEdit ? 'Glissez une ligne, ou utilisez les flèches.' : 'Seul le compte gérant peut changer l’ordre.' }}</span></h2>
            <ModuleList :modules="active" :can-edit="canEdit" :fresh="fresh" @move="move" @reorder="(keys) => void reorder(keys)" />
            <p class="jm-status" role="status">{{ status }}</p>
            <p v-if="error" class="form-error" role="alert">{{ error }}</p>
            <div v-if="forSale.length" class="jm-stack">
              <h2>Modules à ajouter</h2>
              <div class="jm-offers">
                <OfferCard
                  v-for="m in forSale" :key="m.key" :module="m" :state="purchase?.key === m.key ? purchase.state : 'idle'"
                  @buy="buy(m.key)"
                />
              </div>
            </div>
          </div>
          <AppPreview :modules="active" :shop-name="session?.user.shopName ?? ''" :fresh="fresh" />
        </div>
      </template>
      <TeamPanel v-if="tab === 'team'" :api="api" />
      <BillingPanel v-if="tab === 'billing'" :api="api" :modules="modules ?? []" :navigate="navigate" :show-modules="() => (tab = 'modules')" />
    </div>
  </div>
</template>
