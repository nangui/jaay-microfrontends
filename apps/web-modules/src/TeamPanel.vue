<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { useTeamService } from './services/inject.js';
import type { ServiceError } from '@jaay/web-kit/result.js';
import type { User } from './types.js';

const ROLE: Record<User['role'], string> = { manager: 'gérant·e', cashier: 'caissier·ère', super_admin: 'super-admin', demo: 'démo' };
const ONLY_MANAGER = 'Seul le compte gérant peut ajouter un compte caisse.';
const ERRORS: Partial<Record<ServiceError, string>> = {
  login_taken: 'Ce téléphone ou cet e-mail a déjà un compte.',
  invalid: 'Vérifiez le téléphone ou l’e-mail, et un mot de passe d’au moins 8 caractères.',
  forbidden: ONLY_MANAGER,
  read_only: ONLY_MANAGER,
  network: 'Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.',
};

/** The shop's team, and a form to add a cashier account. */
const service = useTeamService();
const users = ref<User[] | null>(null);
const form = reactive({ login: '', password: '' });
const error = ref('');
const notice = ref('');
const sending = ref(false);

onMounted(async () => {
  const result = await service.list();
  users.value = result.ok ? result.data : [];
  if (!result.ok) error.value = 'L’équipe n’a pas pu être chargée.';
});

async function submit(e: Event) {
  e.preventDefault();
  error.value = notice.value = '';
  sending.value = true;
  const result = await service.addCashier({ ...form });
  sending.value = false;
  if (!result.ok) return void (error.value = ERRORS[result.error] ?? 'Le compte n’a pas pu être créé. Réessayez.');
  users.value = [...(users.value ?? []), result.data];
  notice.value = `Compte caisse créé pour ${result.data.login}.`;
  form.login = form.password = '';
}

const valueOf = (e: Event) => (e.target as HTMLInputElement).value;
</script>

<template>
  <div class="jm-panel">
    <section class="card" aria-labelledby="jm-team">
      <h2 id="jm-team">Équipe</h2>
      <p v-if="users === null" class="eyebrow">Chargement…</p>
      <ul v-else class="jm-users">
        <li v-for="u in users" :key="u.id"><span>{{ u.login }}</span><span class="eyebrow">{{ ROLE[u.role] }}</span></li>
      </ul>
      <p v-if="users && !users.some((u) => u.role === 'cashier')" class="eyebrow">Aucun compte caisse pour l’instant. Ajoutez-en un pour chaque personne qui tient la caisse.</p>
    </section>
    <form class="card form" aria-labelledby="jm-add" @submit="submit">
      <h2 id="jm-add">Ajouter un compte caisse</h2>
      <label>Téléphone ou e-mail<input
        class="field" name="login" required autocomplete="off" :value="form.login" @input="form.login = valueOf($event)"
      ></label>
      <label>Mot de passe<input
        class="field" name="password" type="password" required minlength="8" autocomplete="new-password" :value="form.password"
        @input="form.password = valueOf($event)"
      ></label>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <p class="jm-state" aria-live="polite">{{ notice }}</p>
      <button class="btn primary inline" type="submit" :disabled="sending">Ajouter le compte caisse</button>
    </form>
  </div>
</template>
