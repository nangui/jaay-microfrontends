<script setup lang="ts">
definePageMeta({ layout: 'espace', middleware: 'signed-in' });
useHead({ title: 'Espace commerce · Jaay' });
</script>

<template>
  <h1 class="page-title">Mon commerce</h1>
  <RemoteModule remote="modules" exposed="./ModulesPage" label="L’espace commerce" />
</template>
