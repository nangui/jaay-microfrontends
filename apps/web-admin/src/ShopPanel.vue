<script setup lang="ts">
import { ref, watch, type FunctionalComponent } from 'vue';
import AppPreview from '@jaay/web-kit/app-preview.js';
import { icon } from '@jaay/web-kit/icons.js';
import type { AdminShop, Api, ShopModule } from './types.js';

/**
 * One shop's modules with on/off switches (also the kill switch in an incident) and a read-only
 * preview of its app. The back-office has no live connection: it shows the state after its own change.
 */
const props = defineProps<{ api: Api; shop: AdminShop; readOnly: boolean }>();
const emit = defineEmits<{ changed: [shopId: string, key: string, active: boolean] }>();
const Icon: FunctionalComponent<{ name: string }> = (p) => icon(p.name);
const modules = ref<ShopModule[] | null>(null);
const saving = ref<string | null>(null);
const error = ref('');
const notice = ref('');
const fresh = ref<ShopModule['key'] | null>(null);

async function load(id: string) {
  modules.value = null;
  error.value = notice.value = '';
  fresh.value = null;
  const { data } = await props.api.GET('/admin/shops/{shopId}/modules', { params: { path: { shopId: id } } }).catch(() => ({ data: undefined }));
  if (props.shop.id !== id) return;
  if (data) modules.value = data.modules;
  else error.value = 'Les modules de ce commerce n’ont pas pu être chargés.';
}
watch(() => props.shop.id, load, { immediate: true });

async function toggle(m: ShopModule) {
  if (props.readOnly || saving.value) return;
  // The shop this change is for: the user may pick another shop before the answer comes.
  const shop = props.shop;
  saving.value = m.key;
  error.value = '';
  notice.value = 'Enregistrement…';
  const { data } = await props.api
    .PATCH('/admin/shops/{shopId}/modules/{key}', { params: { path: { shopId: shop.id, key: m.key } }, body: { active: !m.active } })
    .catch(() => ({ data: undefined }));
  saving.value = null;
  if (data) emit('changed', shop.id, m.key, data.active);
  if (props.shop.id !== shop.id) return;
  if (!data) {
    notice.value = '';
    error.value = `${m.name} n’a pas été modifié. Réessayez.`;
    return;
  }
  // The answer carries the module's new position (turned on: last, as for a purchase).
  modules.value = (modules.value ?? [])
    .map((x) => (x.key === data.key ? data : x))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.position - b.position);
  fresh.value = data.active ? data.key : null;
  notice.value = `${m.name} ${data.active ? 'activé' : 'désactivé'} pour ${shop.name}.`;
}

const source = (m: ShopModule) => (m.active ? (m.source === 'subscription' ? 'Abonnement' : m.source === 'admin' ? 'Activé par Jaay' : 'Inclus') : 'Inactif');
</script>

<template>
  <section class="card ja-panel" aria-labelledby="ja-shop-title">
    <h2 id="ja-shop-title">{{ shop.name }}</h2>
    <p v-if="modules === null && !error" class="eyebrow">Chargement…</p>
    <div v-for="m in modules ?? []" :key="m.key" class="ja-mod" :class="{ fresh: m.key === fresh }">
      <span class="ico" :class="{ on: m.active && !m.included }"><Icon :name="m.key" /></span>
      <span>{{ m.name }}<small class="eyebrow" style="display:block">{{ source(m) }}</small></span>
      <button
        type="button" class="ja-switch" role="switch" :aria-checked="m.active ? 'true' : 'false'" :aria-label="m.name"
        :disabled="readOnly || saving === m.key" :aria-busy="saving === m.key ? 'true' : 'false'" @click="toggle(m)"
      ><span class="ja-sw"></span></button>
    </div>
    <p class="ja-saved" aria-live="polite">{{ notice }}</p>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <p class="ja-note">Désactiver un module sert aussi d’interrupteur d’arrêt en cas d’incident : il disparaît des téléphones aussitôt.</p>
  </section>
  <AppPreview
    v-if="modules" :modules="modules.filter((m) => m.active)" :shop-name="shop.name" :fresh="fresh"
    caption="Aperçu en lecture seule. L’ordre est choisi par la gérante."
  />
</template>
