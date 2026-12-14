<script setup lang="ts">
import { fcfaGroups } from './format.js';

/**
 * An amount in the mono font, its thousands separated by a no-break space drawn in the body font
 * (the host's `.sep`): in IBM Plex Mono that space is a full digit wide and the groups fall apart.
 */
defineProps<{ value: number }>();
</script>

<template>
  <span class="num"><template v-for="(g, i) in fcfaGroups(value)" :key="i"><span v-if="i" class="sep">&nbsp;</span>{{ g }}</template></span>
</template>
