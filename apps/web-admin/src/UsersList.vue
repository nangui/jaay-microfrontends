<script setup lang="ts">
import { onMounted, ref, shallowRef } from 'vue';
import type { Api, User } from './types.js';

const ROLE: Record<User['role'], string> = { manager: 'gérant·e', cashier: 'caissier·ère', super_admin: 'super-admin', demo: 'démo' };

/** Every user, 100 at a time by nextCursor. */
const props = defineProps<{ api: Api }>();
const users = shallowRef<User[]>([]);
const next = ref<string | null | undefined>(undefined);
const loading = ref(false);
const error = ref('');

async function more() {
  loading.value = true;
  error.value = '';
  const query = next.value ? { cursor: next.value } : {};
  const { data } = await props.api.GET('/admin/users', { params: { query } }).catch(() => ({ data: undefined }));
  loading.value = false;
  if (!data) return void (error.value = 'Les utilisateurs n’ont pas pu être chargés.');
  users.value = [...users.value, ...data.items];
  next.value = data.nextCursor;
}
onMounted(more);
</script>

<template>
  <section class="card ja-panel" aria-labelledby="ja-users">
    <h2 id="ja-users">Utilisateurs</h2>
    <p v-if="next === undefined && loading" class="eyebrow">Chargement…</p>
    <p v-if="next !== undefined && !users.length" class="eyebrow">Aucun utilisateur.</p>
    <ul class="ja-users">
      <li v-for="u in users" :key="u.id">
        <span>{{ u.login }}</span><span class="eyebrow">{{ u.shopName ?? 'Plateforme' }}</span><span class="eyebrow">{{ ROLE[u.role] }}</span>
      </li>
    </ul>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <button v-if="next" type="button" class="btn primary inline" :disabled="loading" @click="more">Charger plus</button>
  </section>
</template>
