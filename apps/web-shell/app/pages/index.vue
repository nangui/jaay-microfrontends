<script setup lang="ts">
import { useAuthService } from '~/services/inject';

const auth = useAuthService();
const { signIn, home } = useSession();

const form = reactive({ shopName: '', login: '', password: '' });
const error = ref('');
// A 429 is a wait, not a mistake: a notice, never an error on the fields.
const notice = ref('');
const taken = ref(false);
const sending = ref(false);

const modules = [
  { key: 'till', name: 'Caisse', text: 'Ventes, panier, total du jour.', amount: null },
  { key: 'catalog', name: 'Catalogue & stock', text: 'Produits, quantités, alertes.', amount: null },
  { key: 'credit', name: 'Crédit client', text: 'Le carnet des dettes, relié à la caisse.', amount: 5000 },
] as const;

async function submit() {
  error.value = '';
  notice.value = '';
  taken.value = false;
  sending.value = true;
  const result = await auth.signUp({ ...form });
  sending.value = false;
  if (result.ok) {
    signIn(result.data);
    return navigateTo(home(result.data));
  }
  if (result.error === 'login_taken') taken.value = true;
  else if (result.error === 'too_many_attempts') notice.value = 'Trop d’inscriptions depuis ce réseau. Réessayez un peu plus tard, ou passez sur un autre réseau (Wi-Fi ou données mobiles).';
  else if (result.error === 'network') error.value = 'Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.';
  else error.value = 'Vérifiez les champs : un nom de commerce, un téléphone ou un e-mail valide, et un mot de passe d’au moins 8 caractères.';
}
</script>

<template>
  <div>
    <header class="topbar glass">
      <NuxtLink to="/" class="display">Jaay</NuxtLink>
      <nav aria-label="Navigation principale">
        <a href="#modules">Modules</a>
        <NuxtLink to="/connexion">Se connecter</NuxtLink>
      </nav>
    </header>

    <main class="public">
      <section class="hero-web" aria-labelledby="promise">
        <div>
          <h1 id="promise">La caisse et le carnet de votre boutique, sur votre téléphone.</h1>
          <p class="lead">Créez votre commerce en deux minutes. Ajoutez les modules dont vous avez besoin, quand vous en avez besoin.</p>
          <a href="#signup" class="btn primary inline hero-cta">Créer mon commerce</a>
          <p class="eyebrow">Déjà un commerce ? <NuxtLink to="/connexion" class="link">Se connecter</NuxtLink></p>
        </div>

        <form id="signup" class="card glass form" aria-labelledby="signup-title" @submit.prevent="submit">
          <h2 id="signup-title" class="form-title">Créer mon commerce</h2>
          <label>Nom du commerce
            <input v-model="form.shopName" class="field" name="shopName" required minlength="2" maxlength="80" autocomplete="organization" placeholder="Boutique Ndiaye">
          </label>
          <label>Téléphone ou e-mail
            <input v-model="form.login" class="field" name="login" required minlength="3" maxlength="120" autocomplete="username" placeholder="77 123 45 67" :aria-invalid="taken">
          </label>
          <label>Mot de passe
            <input v-model="form.password" class="field" name="password" type="password" required minlength="8" maxlength="200" autocomplete="new-password" aria-describedby="password-hint">
            <span id="password-hint" class="hint">8 caractères au moins.</span>
          </label>
          <p v-if="taken" class="form-error" role="alert">
            Ce téléphone ou cet e-mail a déjà un compte. <NuxtLink to="/connexion" class="link">Se connecter</NuxtLink>
          </p>
          <p v-else-if="error" class="form-error" role="alert">{{ error }}</p>
          <div class="form-status" role="status">
            <p v-if="notice" class="form-notice"><AppIcon name="clock" />{{ notice }}</p>
          </div>
          <button class="btn primary" type="submit" :disabled="sending">{{ sending ? 'Création…' : 'Créer mon commerce' }}</button>
        </form>
      </section>

      <section id="modules" class="catalog" aria-label="Modules">
        <article v-for="m in modules" :key="m.key" class="card plan" :class="{ featured: m.key === 'credit' }">
          <span class="ico" :class="{ on: m.key === 'credit' }"><AppIcon :name="m.key" /></span>
          <h3>{{ m.name }}</h3>
          <p>{{ m.text }}</p>
          <p class="price"><template v-if="m.amount"><span class="num"><template v-for="(g, i) in fcfaGroups(m.amount)" :key="i"><span v-if="i" class="sep">&nbsp;</span>{{ g }}</template></span> <small>FCFA / mois</small></template><template v-else>Inclus</template></p>
        </article>
      </section>
    </main>
  </div>
</template>

<style scoped>
.public { max-width: 1180px; margin: 0 auto; padding: var(--s7) var(--s5); display: grid; gap: var(--s7); }
.hero-web { display: grid; grid-template-columns: 1.2fr 1fr; gap: var(--s6); align-items: center; }
.hero-web h1 { font-size: var(--t-3xl); line-height: 1.05; }
.lead { color: var(--muted); font-size: var(--t-lg); margin: var(--s4) 0 var(--s5); max-width: 46ch; }
.hero-cta { display: none; margin-bottom: var(--s3); }
.form { scroll-margin-top: 96px; padding: var(--s6) var(--s5); border-radius: var(--r-lg); }
.form-title { font-size: var(--t-xl); }
.catalog { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s4); }
.plan { display: grid; grid-template-columns: auto 1fr; column-gap: var(--s3); row-gap: var(--s2); align-items: center; align-content: start; padding: var(--s4) var(--s5); }
.plan > :not(.ico) { grid-column: 1 / -1; }
.plan > h3 { grid-column: 2; font-size: var(--t-lg); }
.plan p { font-size: var(--t-sm); color: var(--muted); }
.plan .price { color: var(--ink); font-size: var(--t-lg); font-weight: 600; }
.plan .price small { font-size: var(--t-xs); color: var(--muted); font-weight: 400; }
.plan.featured { box-shadow: var(--shadow-glow); background: linear-gradient(160deg, var(--card), var(--accent-wash)); }
@media (max-width: 900px) { .hero-web, .catalog { grid-template-columns: 1fr; } .hero-cta { display: inline-flex; } .hero-web h1 { font-size: var(--t-2xl); } }
</style>
