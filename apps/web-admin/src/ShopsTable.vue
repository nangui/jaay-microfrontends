<script setup lang="ts">
import { formatFcfa } from '@jaay/web-kit/format.js';
import type { AdminShop } from './types.js';

const SHORT: Record<string, string> = { till: 'Caisse', catalog: 'Catalogue', credit: 'Crédit' };

/** Every shop with its modules and 7-day sales; a shop name opens its panel. */
withDefaults(defineProps<{ shops: AdminShop[]; selected?: string | null }>(), { selected: null });
const emit = defineEmits<{ select: [id: string] }>();
</script>

<template>
  <div class="card">
    <table aria-label="Commerces">
      <thead><tr><th scope="col">Commerce</th><th scope="col">Modules</th><th scope="col">Ventes 7 j (FCFA)</th></tr></thead>
      <tbody>
        <tr v-for="s in shops" :key="s.id" :aria-selected="s.id === selected ? 'true' : 'false'">
          <th scope="row">
            <button type="button" class="ja-shop" :aria-pressed="s.id === selected ? 'true' : 'false'" @click="emit('select', s.id)">{{ s.name }}</button>
          </th>
          <td>
            <span
              v-for="m in s.modules" :key="m.key" class="ja-pill" :data-active="String(m.active)" :title="m.active ? 'actif' : 'inactif'"
            >{{ SHORT[m.key] ?? m.key }}<span v-if="!m.active" class="sr-only"> (inactif)</span></span>
          </td>
          <td class="num">{{ formatFcfa(s.sales7d) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
