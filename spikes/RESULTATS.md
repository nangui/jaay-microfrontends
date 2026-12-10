# Résultats des spikes

Code jetable : il sert à valider une techno avant de s'en servir dans le produit.

## Spike 1 : Native Federation sur Nuxt SPA

**Critère.** L'hôte Nuxt (`ssr: false`) charge à l'exécution un composant Vue exposé par un remote servi depuis une autre origine, et Vue n'est chargé qu'une fois.

**Résultat en local : réussi**, sans repli vers `@module-federation/vite`.

- L'hôte (`localhost:4200`) charge le composant `CreditTile` du remote (`localhost:4201`). Le composant s'affiche et réagit aux clics.
- Vue n'est téléchargé qu'une fois, depuis l'hôte (`/federation/vue.<hash>.js`). Le remote réutilise la copie de l'hôte.
- Vérifié avec Playwright, en mode visible, dans Chromium, Firefox et WebKit : `node spikes/nuxt-native-federation/check.mjs`, une fois les deux serveurs lancés.

**Reste à faire :** la même vérification sur deux déploiements Vercel de prévisualisation, après accord d'Adonaï.

### Versions

Nuxt 4.7.1, Vue 3.5.47, `@softarc/native-federation` 4.12.0, `@softarc/native-federation-esbuild` 4.5.0, `@softarc/native-federation-orchestrator` 4.11.0.

### Comment ça marche

1. **Remote** : construit par l'adaptateur esbuild de Native Federation. Il expose `./CreditTile` et partage `vue` (singleton, version stricte). Il est servi avec l'en-tête CORS `Access-Control-Allow-Origin`.
2. **Vue de l'hôte** : un petit build Native Federation, côté hôte, publie le Vue de l'hôte dans `public/federation/`, avec son `remoteEntry.json`.
3. **Nuxt** : `vue` est marqué externe dans le build Vite (`rollupOptions.external`). Une import map, placée avant le script d'entrée de Nuxt, fait pointer `vue` vers le fichier publié à l'étape 2.
4. **Chargement** : au montage, l'hôte appelle `initFederation({ credit: <url du remoteEntry> }, { hostRemoteEntry: '/federation/remoteEntry.json' })`, puis `loadRemoteModule('credit', './CreditTile')`. Comme la version de Vue est la même des deux côtés, le remote utilise le Vue de l'hôte.

### Pièges

- **La doc ne couvre ni Vite, ni Vue, ni Nuxt.** Le seul adaptateur officiel est esbuild. Elle ne dit pas non plus comment un hôte qui n'est pas construit par Native Federation partage ses dépendances. La solution ci-dessus (build Native Federation côté hôte, Vue externe dans Nuxt) est la nôtre.
- **Versions** : l'adaptateur esbuild 4.5.0 exige `@softarc/native-federation` ~4.12.0. La 4.13.0, plus récente, déclenche un avertissement de version.
- **Le builder exige un `tsconfig.json`**, même pour un projet en JavaScript pur.
- **Sans module exposé, le builder exige un point d'entrée** (`entryPoints`) : il s'en sert pour repérer les dépendances utilisées. L'hôte lui fournit un fichier d'une ligne, `import 'vue'`.
- **Pas de chargeur `.vue` documenté** pour l'adaptateur esbuild. Le composant du remote est écrit avec une fonction de rendu (`h`). Les fichiers `.vue` demanderont un plugin esbuild pour Vue, non testé ici.
- **Deux import maps dans la page** : Nuxt 4 ajoute déjà la sienne (`#entry`). Il faut donc des navigateurs qui acceptent plusieurs import maps. Ça fonctionne dans les trois moteurs de Playwright 1.65. Pour les navigateurs plus anciens, la doc propose `es-module-shims`.
- **La version de Vue doit être identique** dans l'hôte et les remotes (`strictVersion`). Les remotes doivent suivre les mises à jour de Vue de l'hôte.
- **Non testé** : `nuxt dev` (seul `nuxt generate` l'a été) et le rechargement à chaud du remote.
- **Une erreur 404** est apparue une fois dans Chromium, sans doute `favicon.ico`. Elle ne s'est pas reproduite.
