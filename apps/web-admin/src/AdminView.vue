<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue';
import ReadOnlyBanner from './ReadOnlyBanner.vue';
import SalesHistory from './SalesHistory.vue';
import ShopPanel from './ShopPanel.vue';
import ShopsTable from './ShopsTable.vue';
import { useAdminService } from './services/inject.js';
import type { AdminShop, Session } from './types.js';
import UsersList from './UsersList.vue';

type Tab = 'shops' | 'sales' | 'users';
const TABS: [Tab, string][] = [['shops', 'Commerces'], ['sales', 'Ventes'], ['users', 'Utilisateurs']];

/** The back-office screen: shops and their modules, sales history, users. The demo account reads only. */
const props = withDefaults(defineProps<{ session?: Session | null }>(), { session: null });

const service = useAdminService();
const readOnly = computed(() => props.session?.user.role !== 'super_admin');
const tab = ref<Tab>('shops');
const shops = shallowRef<AdminShop[] | null>(null);
const selected = ref<string | null>(null);
const error = ref('');
const shop = computed(() => shops.value?.find((s) => s.id === selected.value));

async function loadShops() {
  error.value = '';
  const result = await service.listShops();
  if (!result.ok) return void (error.value = 'Les commerces n’ont pas pu être chargés.');
  shops.value = result.data;
  selected.value ??= result.data[0]?.id ?? null;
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
</script>

<template>
  <div class="ja">
    <ReadOnlyBanner v-if="readOnly" />
    <div class="ja-tabs" role="tablist" aria-label="Back-office" @keydown="onTabKey">
      <button
        v-for="[t, label] in TABS" :id="`ja-tab-${t}`" :key="t" type="button" role="tab" :aria-selected="tab === t ? 'true' : 'false'"
        aria-controls="ja-panel" :tabindex="tab === t ? 0 : -1" @click="tab = t"
      >{{ label }}</button>
    </div>
    <div id="ja-panel" role="tabpanel" :aria-labelledby="`ja-tab-${tab}`">
      <template v-if="tab === 'shops'">
        <div v-if="error" class="card" role="alert">
          <p>{{ error }}</p>
          <button type="button" class="btn primary inline" @click="loadShops">Réessayer</button>
        </div>
        <p v-else-if="!shops" class="eyebrow">Chargement des commerces…</p>
        <div v-else class="ja-grid">
          <ShopsTable :shops="shops" :selected="selected" @select="(id) => (selected = id)" />
          <ShopPanel v-if="shop" :shop="shop" :read-only="readOnly" @changed="changed" />
        </div>
      </template>
      <SalesHistory v-if="tab === 'sales'" />
      <UsersList v-if="tab === 'users'" />
    </div>
  </div>
</template>
