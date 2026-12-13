<script setup lang="ts">
// Module icons from the mockups: 24 px strokes, Lucide style.
defineProps<{ name: 'till' | 'catalog' | 'credit' | 'modules' | 'users' | 'card' | 'clock' | 'logout' }>();
</script>

<template>
  <svg class="i" viewBox="0 0 24 24" aria-hidden="true">
    <template v-if="name === 'till'"><path d="M5 3h14v18l-2.3-1.5L14.3 21 12 19.5 9.7 21l-2.4-1.5L5 21z" /><path d="M9 8h6M9 12h6M9 16h3" /></template>
    <template v-else-if="name === 'catalog' || name === 'modules'"><path d="M21 8 12 3 3 8v8l9 5 9-5z" /><path d="m3 8 9 5 9-5M12 13v8" /></template>
    <template v-else-if="name === 'credit'"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 3v18M12.5 8h3.5M12.5 12h3.5" /></template>
    <template v-else-if="name === 'users'"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></template>
    <template v-else-if="name === 'card'"><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18M7 15h3" /></template>
    <template v-else-if="name === 'clock'"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></template>
    <template v-else><path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3M16 17l5-5-5-5M21 12H9" /></template>
  </svg>
</template>
