<script setup lang="ts">
import type { FunctionalComponent } from 'vue';
import { icon } from '@jaay/web-kit/icons.js';

/** Shown to the demo account: it can look at everything and change nothing (the API agrees). */
const Icon: FunctionalComponent<{ name: string }> = (p) => icon(p.name);
</script>

<template>
  <p class="ja-banner"><Icon name="lock" /><span role="status">Compte démo : lecture seule. Les interrupteurs sont désactivés.</span></p>
</template>
