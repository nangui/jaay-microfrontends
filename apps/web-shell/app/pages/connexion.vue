<script setup lang="ts">
import { useAuthService } from '~/services/inject';

const auth = useAuthService();
const route = useRoute();
const { signIn, home } = useSession();

const form = reactive({ login: '', password: '' });
const error = ref('');
// A 429 is a wait, not a mistake: a notice, never an error on the fields.
const notice = ref('');
const sending = ref(false);

async function submit() {
  error.value = '';
  notice.value = '';
  sending.value = true;
  const result = await auth.signIn({ ...form });
  sending.value = false;
  if (!result.ok) {
    if (result.error === 'too_many_attempts') notice.value = 'Trop de tentatives de connexion. Par sécurité, la connexion est suspendue un moment, même avec le bon mot de passe. Réessayez un peu plus tard.';
    else if (result.error === 'network') error.value = 'Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.';
    else error.value = 'Téléphone, e-mail ou mot de passe incorrect.';
    return;
  }
  signIn(result.data);
  const next = typeof route.query.next === 'string' && route.query.next.startsWith(home(result.data)) ? route.query.next : home(result.data);
  return navigateTo(next);
}
</script>

<template>
  <main class="signin">
    <form class="card glass form" aria-labelledby="signin-title" @submit.prevent="submit">
      <div class="intro">
        <p class="eyebrow">Bienvenue sur</p>
        <h1 id="signin-title">Jaay</h1>
        <p class="eyebrow">La caisse et le carnet de votre boutique.</p>
      </div>
      <label>Téléphone ou e-mail
        <input v-model="form.login" class="field" name="login" required autocomplete="username" placeholder="77 123 45 67" :aria-invalid="Boolean(error)">
      </label>
      <label>Mot de passe
        <input v-model="form.password" class="field" name="password" type="password" required autocomplete="current-password" :aria-invalid="Boolean(error)">
      </label>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <div class="form-status" role="status">
        <p v-if="notice" class="form-notice"><AppIcon name="clock" />{{ notice }}</p>
      </div>
      <button class="btn primary" type="submit" :disabled="sending">{{ sending ? 'Connexion…' : 'Se connecter' }}</button>
      <p class="eyebrow">Pas encore de commerce ? <NuxtLink to="/" class="link">Créez-le</NuxtLink></p>
    </form>
  </main>
</template>

<style scoped>
.signin { min-height: 100vh; display: grid; place-items: center; padding: var(--s5); }
.form { width: min(400px, 100%); padding: var(--s6) var(--s5); border-radius: var(--r-lg); gap: var(--s4); }
.intro { display: grid; gap: var(--s1); }
h1 { font-size: var(--t-3xl); line-height: 1; }
</style>
