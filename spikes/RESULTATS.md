# Résultats des spikes

Code jetable : il sert à valider une techno avant de s'en servir dans le produit.

## Spike 1 : Native Federation sur Nuxt SPA

**Critère.** L'hôte Nuxt (`ssr: false`) charge à l'exécution un composant Vue exposé par un remote servi depuis une autre origine, et Vue n'est chargé qu'une fois.

**Résultat : réussi, en local et sur Vercel**, sans repli vers `@module-federation/vite`.

- L'hôte (`localhost:4200`) charge le composant `CreditTile` du remote (`localhost:4201`). Le composant s'affiche et réagit aux clics.
- Vue n'est téléchargé qu'une fois, depuis l'hôte (`/federation/vue.<hash>.js`). Le remote réutilise la copie de l'hôte.
- Vérifié avec Playwright, en mode visible, dans Chromium, Firefox et WebKit : `node spikes/nuxt-native-federation/check.mjs`, une fois les deux serveurs lancés.

**Sur Vercel (10/12)** : même résultat dans les trois navigateurs avec deux déploiements statiques, sur deux projets différents (`jaay-nf-spike-host` et `jaay-nf-spike-remote`, donc deux origines). Le remote sert ses fichiers avec `Access-Control-Allow-Origin` via `vercel.json`.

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
- **Protection des prévisualisations Vercel** : par défaut, les URL de prévisualisation demandent une connexion Vercel (redirection 302). Le remote devient alors inaccessible pour l'hôte. Pour le spike, Adonaï a désactivé « Vercel Authentication » sur les deux projets. Il faudra choisir une règle pour le produit (tâche 11).
- **Premier déploiement en production** : le premier `vercel deploy` d'un nouveau projet part en production, pas en prévisualisation. Les deux projets du spike ont donc aussi une adresse publique en `.vercel.app`.
- **Une erreur 404** apparaît parfois dans Chromium, local comme sur Vercel, sans doute `favicon.ico`. Elle ne se reproduit pas quand on journalise les réponses de la page.

## Spike 2 : Nest `platform-node` et temps réel sur Vercel

**Critère.** Une API Nest 12.3+ sur `@nestjs/platform-node`, déployée sur Vercel, répond à `GET /health`, et un client reçoit un message poussé par le serveur en WebSocket depuis l'URL déployée.

**Résultat : réussi en WebSocket**, mais pas avec les gateways WebSocket de Nest. Le repli en Server-Sent Events fonctionne aussi.

- Sur Vercel, `GET /health` répond. Le client WebSocket reçoit le message d'accueil, puis un message « module activé » que le serveur envoie de lui-même. Un message déclenché par une autre requête (`POST /activate`) arrive aussi. Trois essais, même résultat.
- SSE (`@Sse()`) : les messages arrivent en flux sur Vercel.
- Vérification : `node spikes/nest-platform-node/check.mjs <url>` (local : `pnpm build && pnpm start`, puis sans argument).

### Versions

Nest 12.6.3 (`@nestjs/core`, `@nestjs/common`, `@nestjs/platform-node`), `ws` 8.23.2, TypeScript 5.9.3, Node 24.

### Comment ça marche

1. **Entrée Vercel** : `api/server.ts` démarre Nest sans `listen()` (`app.init()`) et exporte son serveur HTTP (`export default app.getHttpServer()`), comme le demande la doc Vercel sur les WebSockets. Une règle de `vercel.json` envoie toutes les adresses vers ce fichier.
2. **WebSocket** : un service Nest (`RealtimeService`) attache un serveur `ws` au serveur HTTP de Nest avec `{ server, path: '/ws' }`. Le reste de l'API pousse des messages par ce service.
3. **En local** : `src/main.ts` démarre la même application avec `app.listen()`.

### Pièges

- **Les gateways WebSocket de Nest ne fonctionnent pas sur Vercel.** Avec `@nestjs/platform-ws` (`WsAdapter`), Vercel transmet la demande de connexion comme un simple `GET`, et Nest répond 404. Sur le même serveur, un `ws` attaché avec `{ server }` fonctionne. Le `WsAdapter` gère les connexions lui-même (`noServer`), et Vercel ne lui transmet rien. Contrôles faits : l'exemple de la doc Vercel seul, puis derrière une règle de réécriture, puis attaché au serveur de Nest ; les trois fonctionnent.
- **Le démarrage « zéro config » de Nest sur Vercel** (`src/main.ts` avec `app.listen()`) sert le HTTP et le SSE, mais pas le WebSocket. Il faut l'entrée `api/server.ts`.
- **Plusieurs instances** : la doc Vercel prévient qu'une connexion reste sur une instance, et qu'une autre requête ou une reconnexion peut arriver sur une autre instance. Dans nos essais, tout est arrivé sur la même instance (peu de trafic), mais rien ne le garantit. Pour la démo phare, l'activation doit passer par un relais partagé entre instances (par exemple Postgres `LISTEN/NOTIFY` sur Neon, ou Redis). À décider dans le plan des fondations.
- **Durée** : une connexion WebSocket ou SSE se ferme à la durée maximale d'une fonction, 300 s sur Hobby. Les apps doivent se reconnecter (la doc Vercel donne un exemple).
- **Bibliothèques Nest qui supposent Express ou Fastify** : le module de test crée une app Express si on ne lui passe pas `new NodeAdapter()` ; le pilote GraphQL `@nestjs/mercurius` exige Fastify ; les contraintes de routes (`@RouteConstraints`) aussi. La doc Nest ne donne pas de liste complète.
- **Déploiement** : avec `"framework": null`, Vercel exige un dossier de sortie statique non vide (`vercel.json` en crée un). Le CLI a eu plusieurs erreurs réseau (« fetch failed ») ; il suffisait de relancer.

## Spike 3 : Re.Pack 5 et Module Federation 2

**Critère.** Une app hôte React Native charge un écran exposé par un remote servi en HTTP, sur le simulateur iOS et sur l'émulateur Android.

**Résultat : réussi sur les deux plateformes**, avec React Native 0.88.2 (pas 0.89).

- L'hôte (`host/`, serveur de dev sur le port 8081) affiche l'écran `CreditScreen` du remote (`remote/`, port 9001, JavaScript seul, sans code natif). Le remote compile sa version iOS ou Android à la demande et publie `/<plateforme>/mf-manifest.json`.
- iOS : simulateur iPhone 16 Pro (Xcode 26.6). Android : émulateur `Medium_Phone` (Android 17). Sur Android, le bouton du remote réagit aux appuis (compteur vérifié avec `uiautomator`).
- Lancer : `pnpm install --ignore-workspace` dans `host/` et `remote/` ; `npx react-native start --port 9001` dans `remote/` ; `npx react-native start` dans `host/` ; puis `pod install` et `npx react-native run-ios`, ou `npx react-native run-android` (JDK 17). Sur Android, `adb reverse tcp:9001 tcp:9001` pour le port du remote.

### Versions

React Native 0.88.2, React 19.3.0, Re.Pack 5.5.0 (Rspack 1.7), `@module-federation/enhanced` 2.9.7, `@react-native-community/cli` 21.1.2.

### Comment ça marche

1. L'hôte et le remote utilisent `Repack.plugins.ModuleFederationPluginV2`. Le remote expose `./CreditScreen` ; l'hôte le déclare avec `credit@http://localhost:9001/<plateforme>/mf-manifest.json`.
2. `react` et `react-native` sont partagés en singleton, chargés d'avance (`eager`) dans l'hôte, avec la version exacte de l'hôte.
3. L'hôte charge l'écran avec `React.lazy(() => import('credit/CreditScreen'))`, dans un `Suspense` et une limite d'erreur (le remote peut être injoignable).

### Pièges

- **Re.Pack 5.5.0 ne compile pas sur iOS avec React Native 0.89** : son code natif (`ScriptManager.mm`) utilise `RCTBridge.jsCallInvoker`, absent en 0.89 avec la nouvelle architecture. Le spike est passé en 0.88.2, la version utilisée par l'exemple officiel de Callstack (super-app-showcase, 0.88.1). À surveiller avant de choisir la version du produit.
- **React Native 0.87 et plus** : Re.Pack exige `@react-native/js-polyfills` (ou `@react-native/metro-config`) dans chaque projet, à la version de React Native. Le remote l'ajoute.
- **Synchronisation des types de Module Federation** : en dev, elle ouvre un WebSocket avant que React Native soit prêt (« undefined cannot be used as a constructor »). Désactivée avec `dts: false` dans l'hôte et le remote.
- **SDK Android 37** : React Native 0.88 compile avec `compileSdkVersion = 37` et build-tools 37.0.0. Gradle n'a pas réussi à les télécharger seul. Il a fallu des `cmdline-tools` récents et `-Djava.net.preferIPv4Stack=true` pour `sdkmanager`.
- **Android 17** demande l'accès aux appareils du réseau local au premier lancement. Sans cet accès, l'app ne joint pas les serveurs de dev.
- **JDK** : la compilation Android utilise le JDK 17. Le Java par défaut de la machine (25) n'est pas celui recommandé par React Native.
- **Durées** : première compilation iOS environ 10 min, Android environ 11 min.
- `repack-init` a choisi pnpm (détecté dans le dépôt) ; `node-linker=hoisted` dans `.npmrc` évite les soucis de liens symboliques avec React Native.
