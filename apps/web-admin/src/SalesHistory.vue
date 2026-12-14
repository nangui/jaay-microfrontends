<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue';
import { FcfaAmount } from '@jaay/web-kit/FcfaAmount.js';
import { formatFcfa } from '@jaay/web-kit/format.js';
import { useAdminService } from './services/inject.js';
import type { Sale } from './types.js';

const ROW = 44;
const VIEW = 560;
const OVERSCAN = 10;
const LIMIT = 200;
/** Fetch the next page when the window gets this close to the last loaded row. */
const AHEAD = 40;

const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Dakar' });

/**
 * Every sale, newest first (120,000 in the demo): pages of 200 by nextCursor, and only the rows in
 * view (about 33) are in the DOM.
 */
const service = useAdminService();
const items = shallowRef<Sale[]>([]);
const next = ref<string | null | undefined>(undefined); // undefined: first page not loaded yet
const loading = ref(false);
const error = ref('');
const top = ref(0);

async function more() {
  if (loading.value || next.value === null) return;
  loading.value = true;
  error.value = '';
  const result = await service.sales(next.value ?? null, LIMIT);
  loading.value = false;
  if (!result.ok) return void (error.value = 'Les ventes n’ont pas pu être chargées.');
  items.value = [...items.value, ...result.data.items];
  next.value = result.data.nextCursor;
}

const range = computed(() => {
  const first = Math.max(0, Math.floor(top.value / ROW) - OVERSCAN);
  const last = Math.min(items.value.length, Math.ceil((top.value + VIEW) / ROW) + OVERSCAN);
  return { first, last };
});
const shown = computed(() => items.value.slice(range.value.first, range.value.last));

function onScroll(e: Event) {
  top.value = (e.target as HTMLElement).scrollTop;
  if (range.value.last >= items.value.length - AHEAD) void more();
}

onMounted(more);
</script>

<template>
  <section class="card ja-panel" aria-labelledby="ja-sales">
    <header class="ja-head">
      <h2 id="ja-sales">Historique des ventes</h2>
      <span class="ja-note">{{ `${formatFcfa(items.length)} chargées${next === null ? ', tout est là' : ', la suite au défilement'}` }}</span>
    </header>
    <div class="ja-sale ja-cols" aria-hidden="true"><span class="ja-when">Date</span><span>Commerce</span><span>Montant</span></div>
    <div class="ja-scroller" tabindex="0" @scroll="onScroll">
      <ul class="ja-rows" aria-label="Historique des ventes" :style="{ height: `${items.length * ROW}px` }">
        <li
          v-for="(s, i) in shown" :key="s.id" class="ja-sale" :style="{ top: `${(range.first + i) * ROW}px` }"
          :aria-posinset="range.first + i + 1" :aria-setsize="next === null ? items.length : -1"
        >
          <span class="ja-when eyebrow">{{ when.format(new Date(s.createdAt)) }}</span>
          <span>{{ s.shopName }}</span>
          <span class="ja-amount"><FcfaAmount :value="s.totalFcfa" /><small> FCFA</small></span>
        </li>
      </ul>
    </div>
    <p v-if="loading" class="eyebrow" aria-live="polite">Chargement des ventes…</p>
    <p v-if="error" class="form-error" role="alert">{{ error }} <button type="button" class="link" @click="more">Réessayer</button></p>
  </section>
</template>
