<script setup lang="ts">
import type { components } from '@jaay/contract/schema';
import AppIcon from './AppIcon.vue';
import { ensureStyles } from './preview-styles.js';

type ShopModule = components['schemas']['ShopModule'];
type ModuleKey = ShopModule['key'];

const SHORT: Record<ModuleKey, string> = { till: 'Caisse', catalog: 'Stock', credit: 'Crédit' };
const HINT: Record<ModuleKey, string> = { till: 'Ventes du jour', catalog: 'Produits et stock', credit: 'Carnet des dettes' };

/** A web drawing of the phone home screen, in the live order. Said as such: not the native app. */
withDefaults(defineProps<{ modules: ShopModule[]; shopName?: string; fresh?: ModuleKey | null; caption?: string }>(), {
  shopName: '',
  fresh: null,
  caption: 'Aperçu de l’app, en direct. Reproduction web, pas l’app native.',
});

ensureStyles();
const day = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date());
const today = day.charAt(0).toUpperCase() + day.slice(1);
</script>

<template>
  <figure class="jk-preview">
    <div class="jk-phone">
      <div class="jk-screen">
        <div class="jk-bar" aria-hidden="true"><span>9:41</span><span>5G</span></div>
        <div class="jk-content">
          <div><p class="eyebrow">{{ today }}</p><p class="display">{{ shopName }}</p></div>
          <ul class="jk-tiles" aria-label="Modules sur le téléphone">
            <li v-for="m in modules" :key="m.key" class="jk-tile" :class="{ new: m.key === fresh }">
              <span class="ico" :class="{ on: m.key === fresh }"><AppIcon :name="m.key" /></span>
              <span><span data-name>{{ m.name }}</span><small>{{ HINT[m.key] }}</small></span>
            </li>
          </ul>
        </div>
        <div class="jk-tabbar glass" aria-hidden="true">
          <span><AppIcon name="home" />Accueil</span>
          <span v-for="m in modules.slice(0, 3)" :key="m.key"><AppIcon :name="m.key" />{{ SHORT[m.key] }}</span>
          <span><AppIcon name="more" />Plus</span>
        </div>
      </div>
    </div>
    <figcaption>{{ caption }}</figcaption>
  </figure>
</template>
