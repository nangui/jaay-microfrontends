<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatCharge, priceLine } from '@jaay/web-kit/format.js';
import { useBillingService } from './services/inject.js';
import type { Navigate, ShopModule } from './types.js';

/**
 * Subscriptions in progress; invoices, card and cancellation are on Polar's customer portal.
 * The price line is in the body font, as the offer card's « Prélevé par Polar »: in mono its
 * spaces are a full digit wide.
 */
const props = defineProps<{ modules: ShopModule[]; navigate: Navigate; showModules: () => void }>();
const service = useBillingService();
const error = ref('');
const opening = ref(false);
// A shop that never bought has no portal: that is not an error, and retrying will not help.
const noBilling = ref(false);
const paid = computed(() => props.modules.filter((m) => m.active && m.source === 'subscription'));

async function open() {
  error.value = '';
  opening.value = true;
  const result = await service.portal();
  if (result.ok) return props.navigate(result.data);
  if (result.error === 'no_billing') noBilling.value = true;
  else if (result.error === 'network') error.value = 'Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.';
  else error.value = 'Le portail n’a pas pu s’ouvrir. Réessayez.';
  opening.value = false;
}
</script>

<template>
  <section class="card jm-panel form" aria-labelledby="jm-billing">
    <h2 id="jm-billing">Facturation</h2>
    <ul v-if="paid.length" class="jm-users">
      <li v-for="m in paid" :key="m.key">
        <span>{{ m.name }}</span>
        <span class="eyebrow">{{ m.charged ? `${priceLine(m)} · ${formatCharge(m.charged)} prélevés` : priceLine(m) }}</span>
      </li>
    </ul>
    <p v-else class="eyebrow">Aucun abonnement en cours. Caisse et Catalogue & stock sont inclus.</p>
    <p class="eyebrow">Factures, carte de paiement et résiliation se gèrent sur Polar, notre prestataire de paiement.</p>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <template v-if="noBilling">
      <p role="status">Aucune facture pour l’instant. Le portail Polar sera disponible après votre premier achat.</p>
      <button type="button" class="btn secondary inline" @click="showModules">Voir les modules</button>
    </template>
    <button v-else type="button" class="btn primary inline" :disabled="opening" @click="open">Ouvrir le portail Polar</button>
  </section>
</template>
