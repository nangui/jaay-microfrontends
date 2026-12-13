<script setup lang="ts">
import { computed, type FunctionalComponent } from 'vue';
import { DESCRIPTION, formatCharge, formatFcfa } from '@jaay/web-kit/format.js';
import { icon } from '@jaay/web-kit/icons.js';
import type { ShopModule } from './types.js';

export type PurchaseState = 'idle' | 'starting' | 'pending' | 'slow' | 'failed' | 'error';

/**
 * A module to buy, in three steps: to buy → « Paiement reçu, activation… » after Polar → active
 * (the row then leaves this list for the app order). Shows the FCFA price and what Polar charges.
 */
const props = withDefaults(defineProps<{ module: ShopModule; state?: PurchaseState }>(), { state: 'idle' });
const emit = defineEmits<{ buy: [] }>();
const waiting = computed(() => props.state === 'pending' || props.state === 'slow');
const Icon: FunctionalComponent<{ name: string }> = (p) => icon(p.name);
</script>

<template>
  <section class="card jm-offer" :aria-label="module.name">
    <header><span class="ico"><Icon :name="module.key" /></span><h3>{{ module.name }}</h3></header>
    <p class="eyebrow">{{ DESCRIPTION[module.key] }}</p>
    <p v-if="module.priceFcfa" class="jm-price"><span class="num">{{ formatFcfa(module.priceFcfa) }}</span> <small style="display:inline">FCFA / mois</small></p>
    <small v-if="module.charged">Prélevé par Polar : {{ formatCharge(module.charged) }} / mois.</small>
    <p v-if="waiting" class="jm-pending"><span class="jm-dot"></span>Paiement reçu, activation…</p>
    <small v-if="state === 'slow'">L’activation prend plus de temps que prévu. Elle se fera dès que Polar confirme le paiement ; vous pouvez quitter cette page.</small>
    <p v-if="state === 'failed'" class="form-error" role="alert">Paiement non abouti, rien n’a été débité.</p>
    <p v-if="state === 'error'" class="form-error" role="alert">Le paiement n’a pas pu démarrer. Réessayez dans un instant.</p>
    <button
      v-if="!waiting" type="button" class="btn primary inline" :aria-label="`Acheter ${module.name}`"
      :disabled="state === 'starting'" @click="emit('buy')"
    >{{ state === 'starting' ? 'Ouverture de Polar…' : 'Acheter' }}</button>
  </section>
</template>
