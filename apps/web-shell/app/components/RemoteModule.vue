<script setup lang="ts">
import type { Component } from 'vue';
import { initFederation, type NativeFederationResult } from '@softarc/native-federation-orchestrator';
import { hostAwareImportMap } from '~/utils/host-import-map';

// One federation runtime for the page; the host's Vue is shared with every remote (ADR 0002).
let federation: Promise<NativeFederationResult> | undefined;

const props = defineProps<{ remote: 'modules' | 'admin'; exposed: string; label: string }>();

const config = useRuntimeConfig().public;
const view = shallowRef<Component | null>(null);
// Shared with the layout: a live badge next to a module that failed to load would mislead.
const failed = useState('remote-failed', () => false);

async function load() {
  failed.value = false;
  try {
    federation ??= initFederation(
      { modules: config.remoteModules, admin: config.remoteAdmin },
      {
        hostRemoteEntry: '/federation/remoteEntry.json',
        // The host's import map already declares Vue: the orchestrator's map must not again.
        setImportMapFn: hostAwareImportMap(document),
      }
    );
    const nf = await federation;
    view.value = (await nf.loadRemoteModule<{ default: Component }>(props.remote, props.exposed)).default;
  } catch (err) {
    federation = undefined;
    failed.value = true;
    console.error(err);
  }
}

onMounted(load);
</script>

<template>
  <component :is="view" v-if="view" :api="useApi()" :realtime="useRealtime()" :session="useSession().session.value" />
  <div v-else-if="failed" class="card failed" role="alert">
    <h2>{{ label }} ne s’est pas chargé.</h2>
    <p class="eyebrow">Vos données sont intactes. Vérifiez votre connexion, puis réessayez.</p>
    <button class="btn primary inline" type="button" @click="load">Réessayer</button>
  </div>
  <p v-else class="eyebrow" aria-live="polite">Chargement de {{ label.toLowerCase() }}…</p>
</template>

<style scoped>
.failed { display: grid; gap: var(--s2); justify-items: start; padding: var(--s5); }
.failed h2 { font-size: var(--t-lg); }
.failed .btn { margin-top: var(--s2); }
</style>
