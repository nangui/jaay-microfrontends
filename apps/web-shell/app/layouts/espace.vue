<script setup lang="ts">
import { useAuthService } from '~/services/inject';

const { session, signOut } = useSession();
const realtime = useRealtime();
const auth = useAuthService();
const remoteFailed = useState('remote-failed', () => false);
const user = computed(() => session.value?.user);
const isShop = computed(() => Boolean(user.value?.shopId));

const ROLE: Record<string, string> = { manager: 'gérant·e', cashier: 'caissier·ère', super_admin: 'super-admin', demo: 'compte démo' };

onMounted(() => isShop.value && realtime.start());
onBeforeUnmount(() => realtime.stop());

function leave() {
  realtime.stop();
  // Revokes the refresh token on the API; leaving does not wait for it.
  const refreshToken = session.value?.refreshToken;
  if (refreshToken) void auth.logout(refreshToken);
  signOut();
  return navigateTo('/connexion');
}
</script>

<template>
  <div class="app">
    <nav class="sidebar glass" :aria-label="isShop ? 'Espace commerce' : 'Back-office'">
      <p class="brand">Jaay</p>
      <NuxtLink v-if="isShop" to="/espace" class="nav" active-class="on"><AppIcon name="modules" />Mon commerce</NuxtLink>
      <NuxtLink v-else to="/admin" class="nav" active-class="on"><AppIcon name="modules" />Back-office</NuxtLink>
      <button class="nav logout" type="button" aria-label="Se déconnecter" @click="leave"><AppIcon name="logout" /><span class="logout-text">Se déconnecter</span></button>
    </nav>
    <div class="main">
      <p class="eyebrow">
        <template v-if="user?.shopName">{{ user.shopName }} · </template>{{ user?.login }}, {{ ROLE[user?.role ?? ''] }}
        <span v-if="isShop && !remoteFailed" class="live" :class="{ on: realtime.connected.value }">{{ realtime.connected.value ? 'En direct' : 'Connexion…' }}</span>
      </p>
      <slot />
    </div>
  </div>
</template>

<style scoped>
.app { display: grid; grid-template-columns: 240px 1fr; min-height: 100vh; }
.sidebar { margin: var(--s3); border-radius: var(--r-md); padding: var(--s4) var(--s3); display: grid; align-content: start; gap: var(--s1); position: sticky; top: var(--s3); height: calc(100vh - 2 * var(--s3)); }
.brand { font-family: var(--font-display); font-size: var(--t-xl); font-weight: 700; padding: 0 var(--s3) var(--s4); }
.nav { padding: 0 var(--s3); border-radius: var(--r-sm); font-size: var(--t-md); color: var(--muted); display: flex; gap: var(--s3); align-items: center; min-height: var(--target); text-decoration: none; text-align: left; white-space: nowrap; }
.nav.on { background: var(--card); color: var(--ink); font-weight: 600; box-shadow: var(--shadow-1); }
.nav:hover { color: var(--ink); }
.logout { margin-top: var(--s5); }
.main { padding: var(--s5) var(--s5) var(--s5) var(--s2); display: grid; gap: var(--s4); align-content: start; }
.live { display: inline-flex; align-items: center; gap: 6px; margin-left: var(--s3); font-weight: 600; }
.live::before { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--muted); }
.live.on::before { background: var(--accent-2); }
@media (max-width: 900px) { .app { grid-template-columns: 1fr; align-content: start; } .main { padding: var(--s2) var(--s4) var(--s5); } .sidebar { position: static; height: auto; grid-auto-flow: column; justify-content: start; align-items: center; } .brand { padding: 0 var(--s3); } .logout { margin: 0 0 0 auto; } .logout-text { display: none; } }
</style>
