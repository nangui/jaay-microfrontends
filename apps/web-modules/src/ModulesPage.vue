<script setup lang="ts">
import { provide } from 'vue';
import ModulesView from './ModulesView.vue';
import { createBillingService } from './services/billing.js';
import { billingServiceKey, modulesServiceKey, teamServiceKey } from './services/inject.js';
import { createModulesService } from './services/modules.js';
import { createTeamService } from './services/team.js';
import { ensureStyles } from './styles.js';
import type { Api, Navigate, Realtime, Session } from './types.js';

/**
 * The remote's exposed root: builds the services from the host's client and provides them. No state,
 * no call. The host's live connection, session and navigation go to the screen as they are.
 */
const props = defineProps<{ api: Api; realtime: Realtime; session?: Session | null; navigate?: Navigate }>();

ensureStyles();
provide(modulesServiceKey, createModulesService(props.api));
provide(teamServiceKey, createTeamService(props.api));
provide(billingServiceKey, createBillingService(props.api));
</script>

<template>
  <ModulesView :realtime="realtime" :session="session" :navigate="navigate" />
</template>
