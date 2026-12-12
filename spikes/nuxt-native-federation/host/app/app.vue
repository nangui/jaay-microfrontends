<script setup lang="ts">
import { shallowRef, onMounted, type Component } from 'vue';
import { initFederation } from '@softarc/native-federation-orchestrator';

const config = useRuntimeConfig();
const CreditTile = shallowRef<Component | null>(null);
const error = ref('');

onMounted(async () => {
  try {
    const nf = await initFederation(
      { credit: config.public.creditRemote },
      { hostRemoteEntry: '/federation/remoteEntry.json' },
    );
    const mod = await nf.loadRemoteModule<{ default: Component }>('credit', './CreditTile');
    CreditTile.value = mod.default;
  } catch (e) {
    error.value = String(e);
  }
});
</script>

<template>
  <main>
    <h1>Hôte Nuxt</h1>
    <component :is="CreditTile" v-if="CreditTile" shop="Boutique Ndiaye" />
    <p v-else-if="error" data-test="error">{{ error }}</p>
    <p v-else>Chargement du module…</p>
  </main>
</template>
