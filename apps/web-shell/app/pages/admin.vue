<script setup lang="ts">
definePageMeta({ layout: 'espace', middleware: 'signed-in' });
useHead({ title: 'Back-office · Jaay' });
</script>

<template>
  <h1 class="page-title">Commerces</h1>
  <RemoteModule remote="admin" exposed="./AdminPage" label="Le back-office" />
</template>
