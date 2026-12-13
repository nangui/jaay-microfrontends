<script setup lang="ts">
import { ICONS } from './icons.js';

/** A stroke icon by name; an unknown name draws « more ». */
defineProps<{ name: string }>();
</script>

<template>
  <svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path v-for="d in ICONS[name] ?? ICONS.more" :key="d" :d="d" /></svg>
</template>
