<script setup lang="ts">
import { provide } from 'vue';
import AdminView from './AdminView.vue';
import { createAdminService } from './services/admin.js';
import { adminServiceKey } from './services/inject.js';
import { ensureStyles } from './styles.js';
import type { Api, Session } from './types.js';

/** The remote's exposed root: builds the service from the host's client and provides it. No state, no call. */
const props = withDefaults(defineProps<{ api: Api; session?: Session | null }>(), { session: null });

ensureStyles();
provide(adminServiceKey, createAdminService(props.api));
</script>

<template>
  <AdminView :session="session" />
</template>
