# Labo : micro-frontends mobiles et web : un SaaS, trois technos mobiles, 21 jours (phase 1)

*Document de conception · 10 décembre 2026 · statut : validé par Adonaï le 10 décembre 2026*

## 1. Intention et pourquoi

Adonaï propose sur son portfolio une offre « MVP SaaS en ligne en 21 jours » (cadrage J1–J7 validé avant tout code, développement J8–J21, démo chaque semaine, mise en production à J21, code/comptes/docs au nom du client). Cette offre est aujourd'hui **uniquement web** (Next, Nuxt, Angular, NestJS, Laravel).

Ce projet est une **expérience technique publique** qui sert trois buts :
1. **Explorer les micro-frontends mobiles** : un même petit SaaS construit dans **trois technos mobiles, chacune de façon autonome** (on ne combine pas les technos dans une même app), plus un back-office web lui-même en micro-frontends, en suivant le cadre des 21 jours de l'offre.
2. **Servir de preuve de niveau senior** pour des postes full-stack orientés IA, du type de l'offre repérée par Adonaï, qui demande notamment :
   - un projet personnel **en ligne, utilisable par n'importe qui, idéalement un SaaS avec paiements qui fonctionnent** ;
   - une expérience **des « harnesses » d'agents IA** (instructions de projet, outils et MCP, skills, hooks, sous-agents, evals), **montrable** ;
   - l'usage quotidien d'agents de code (Claude Code…), avec plusieurs tâches en parallèle et une relecture attentive ;
   - Python et TypeScript, LLM (outils, orchestration, sorties structurées, RAG, evals), couverts surtout en phase 2.
3. **Répondre par la preuve aux questions d'entretien frontend courantes**, en React **et** en Vue/Nuxt (voir § 8).

Publication : une **série d'articles** dans la section « Le labo » du blog du portfolio, relayée par des posts LinkedIn courts renvoyant vers les articles. Public : **technique mais tous profils** (ingénieurs, CTO, recruteurs, fondateurs).

## 2. Objectifs, non-objectifs, anti-objectifs

**Objectifs (phase 1)**
- Un SaaS multi-commerces **en ligne et utilisable par n'importe qui** : inscription ouverte, création d'un commerce, back-office web et trois apps mobiles.
- **Paiement qui fonctionne** (bac à sable Polar) : un commerce **achète** le module « Crédit client » → le module s'active.
- La **démo phare** fonctionne dans les trois apps : le module « Crédit client » est activé (par achat ou par l'admin) pour le commerce A → l'app du commerce A l'affiche **en direct** (sans rafraîchir) ; l'app du commerce B ne change pas.
- Un comparatif honnête des trois approches micro-frontend mobiles (ce qui est réellement possible, limites des stores, complexité, mesures).
- Un **workflow multi-agents visible et évalué** (§ 9), qui fait partie des livrables publics.
- Design **propre et professionnel**, cohérent entre web et mobile, adapté aux captures et vidéos.

**Non-objectifs (phase 1)**
- Pas de mélange de technos dans une même app.
- Pas de passage à l'échelle : volumes de test, peu d'utilisateurs.
- Pas de publication sur l'App Store / Play Store : TestFlight pour iOS, APK direct ou release GitHub pour Android. Pas de compte Google Play pour l'instant (l'ancien a été bloqué ; Adonaï n'en recrée pas tout de suite).
- Pas de paiement réel au départ : bac à sable Polar. Le passage en réel (sans entreprise, avec vérification d'identité) reste possible plus tard sans reconstruire.
- Pas de mode hors ligne pour la caisse.
- Pas de data engineering ni d'IA dans le produit : c'est la phase 2 (§ 11).

**Anti-objectifs** (échec même si « ça marche »)
- Une démo qui ressemble à une maquette : le produit doit être réel, en ligne et utilisable.
- Du micro-frontend plaqué sans justification : chaque module découpé doit avoir une raison métier d'être indépendant (activation et achat par commerce).
- De la sur-ingénierie pour cocher des cases (« 12 couches du system design ») : chaque brique doit servir ; celles qu'on écarte sont justifiées par écrit.
- Une démo publique qui ne répond pas (mise en veille longue) quand un lecteur arrive depuis LinkedIn.
- Un design générique ou bricolé.

## 3. Le produit

**Gestion de petit commerce (stock et caisse), multi-commerces.** Chaque commerce (boutique, épicerie, pharmacie de quartier) est un client isolé (*tenant*) avec ses données, ses utilisateurs et **ses modules activés**.

Rôles : super-admin (plateforme), gérant (commerce), caissier (commerce).

Modules (micro-frontends) :
| Module | Périmètre commun aux 3 technos mobiles | Remarque |
|---|---|---|
| Connexion | ✅ | socle |
| Catalogue & stock | ✅ | produits, quantités |
| Caisse simplifiée | ✅ | panier, vente, total du jour |
| **Crédit client (« carnet »)** | ✅ | **module payant, activable à distance, démo phare** |
| Alertes de réapprovisionnement, rapports de ventes, scan code-barres | ❌ React Native seulement, s'il reste du temps | modules secondaires |

Web (Nuxt) :
- **Espace public** : inscription, création du commerce, catalogue des modules, **achat d'un module via Polar** (bac à sable).
- **Espace commerce (gérant)**, une fois connecté : ses modules (activer, acheter), son équipe et sa facturation. Catalogue, caisse et crédit restent sur mobile. *(Décision d'Adonaï, 10/12, après revue du designer.)*
- **Back-office super-admin** : commerces, **activation/désactivation des modules par commerce**, utilisateurs et rôles, statistiques simples, historique des ventes (liste volumineuse virtualisée). Un **compte démo en lecture seule** pour les visiteurs.
- **Aperçu de l'app, à côté de la liste des modules** (espace commerce et back-office) : un téléphone montre l'accueil et la barre d'onglets du commerce tels qu'ils s'affichent dans l'app. Un module activé y apparaît en direct, avec la même animation que sur les téléphones. L'aperçu est une reproduction web construite à partir des mêmes données que les apps (modules actifs et ordre), pas l'app native ; l'interface le dit.
- **Ordre des modules** : le gérant range ses modules par **glisser-déposer**, avec des boutons « monter » et « descendre » pour le clavier. L'ordre est un réglage du commerce, enregistré par l'API et poussé en direct aux téléphones, comme l'activation. Le super-admin voit l'aperçu mais ne change pas l'ordre. *(Décision d'Adonaï, 10/12.)*

Nom du produit : **Jaay** (« vendre » en wolof), choisi par Adonaï le 10/12. Le produit ne vise pas que le Sénégal.

## 4. Pile technique (décidée)

| Couche | Choix | Rôle / mécanisme micro-frontend |
|---|---|---|
| Mobile 1 | **React Native** + Re.Pack 5 + Module Federation 2 | Vrai chargement de code à distance (bundles JS servis par CDN) |
| Mobile 2 | **Flutter** | Modules (packages) + **rfw** (UI décrite par le serveur) |
| Mobile 3 | **KMP + Compose Multiplatform** (remplace le « natif pur ») | Modules Gradle par fonctionnalité ; **Play Feature Delivery démontré sans Google Play** via `bundletool --local-testing` + `FakeSplitInstallManager` ; activation par flags sur iOS |
| Web | **Nuxt en SPA** (`ssr: false`) + **Native Federation** | Repli si Native Federation bloque sur Nuxt : `@module-federation/vite` (exemple Nuxt 4 existant) |
| Backend | **NestJS avec `@nestjs/platform-node`** (12.3+, sans Express ni Fastify) | Registre des modules, activation par commerce, webhooks Polar, temps réel |
| Contrat | **OpenAPI écrit en premier**, consommé par le web et les 3 apps | |
| Base de données | **Neon** (offre gratuite), PostgreSQL | Multi-commerces par `tenant_id` + **Row Level Security** ; branches Neon par environnement |
| Paiement | **Polar, bac à sable** (`sandbox.polar.sh`) | Achat du module → webhook → activation. Stripe exclu : pas ouvert aux entreprises basées au Sénégal |
| Hébergement | **Vercel Hobby** (sans carte bancaire, Nest sans configuration, WebSockets, démarrage rapide), Render acceptable mais mise en veille 30–50 s | Nuxt, API Nest et bundles statiques des modules RN |
| Temps réel | WebSocket via `ws` branché sur le serveur HTTP de Nest (les gateways Nest ne reçoivent pas les connexions sur Vercel, spike du 10/12) ; relais commun aux instances à choisir dans le plan des fondations ; **repli : Server-Sent Events** | Pousse l'activation d'un module vers les apps |
| Distribution | iOS : **TestFlight** (compte Apple Developer existant) ; Android : APK / release GitHub | |
| Observabilité | Sentry + OpenTelemetry | Monitoring et logs web et mobile |
| Conteneurs | Docker pour le développement local et l'API | |
| Notifications | FCM (Firebase limité à ça) | |

Contraintes connues à respecter :
- **Apple (règles 2.5.2 / 4.7)** : activer un module déjà présent ne pose pas de problème ; télécharger du nouveau code interprété (RN) est toléré tant que la fonction principale ne change pas et qu'il n'y a pas d'interface type « boutique d'apps ». Les modules restent du « commerce ». **Attention** : vendre un module numérique dans une app iOS relève des achats intégrés d'Apple ; l'achat se fait donc **sur le web**, l'app ne fait qu'afficher les modules activés.
- **`platform-node`** : routage sensible à la casse ; certaines bibliothèques Nest supposent Express, vérifier chaque dépendance.
- **Neon + hébergeur** : régions proches. **Démarrages à froid** : réveil avant chaque démo enregistrée.
- Pas de carte bancaire requise sur la pile choisie (Vercel Hobby, Neon, Sentry, Polar bac à sable, FCM).

**Couches du « system design » volontairement écartées en phase 1** (justifiées dans un article) : API gateway et répartition de charge (fournis par la plateforme), NoSQL (données relationnelles), Kubernetes (démesuré à cette échelle). Messagerie/flux d'événements, recherche et cache : phase 2.

## 5. Approches de déroulé considérées

- **A. Une techno après l'autre, chacune complète** : un post par techno, mais 4–5 jours chacune et le moindre dérapage décale les suivantes.
- **B. Socle d'abord, puis les trois technos en parallèle, module par module** : comparaison directe, socle solide ; rien de « fini » avant la fin.
- **C. Une techno de référence complète, les deux autres réduites au cœur de la démo** : le plus réaliste ; comparaison moins symétrique.

**Choix : B + C.** Socle d'abord ; puis les trois technos avancent en parallèle sur le périmètre commun ; les modules secondaires ne sont faits qu'en React Native s'il reste du temps.

## 6. Calendrier (cadre de l'offre)

- **J1–J7, Cadrage** : périmètre, maquettes et design system (J3–J4), choix techniques confirmés par des **mini-tests jetables** à J5 (Native Federation sur Nuxt, `platform-node` + WebSocket sur Vercel, Re.Pack 5, `bundletool --local-testing`), comptes à créer à J6 (Vercel, Neon, Polar bac à sable, Sentry, Firebase/FCM), mise en place du harness d'agents, validation à J7. Aucun code produit avant J7.
- **J8–J11, Socle** : contrat OpenAPI, Nest + Neon + RLS, auth, registre des modules + temps réel, webhooks Polar, web Nuxt (espace public + back-office), déploiement automatique, design system partagé, instrumentation des mesures.
- **J12–J20, Mobile en parallèle** : modules du périmètre commun dans les trois technos ; démo n° 1 à J14 ; J18 tests, J19 mesures, J20 corrections (rien de nouveau n'entre).
- **J21 : Démo n° 2 et mise en ligne**, enregistrement de la vidéo de la démo phare.

Date de départ : **J1 = 10 décembre 2026** (décision d'Adonaï). En jours calendaires, J7 tombe le 16 décembre, J14 le 23 décembre et J21 le 30 décembre 2026.

## 7. Contenu éditorial

Série principale dans « Le labo » du portfolio, chaque article avec démo concrète :
1. Le cadrage (produit, pile, pourquoi), à J7
2. Le socle : Nest `platform-node`, Neon + RLS, contrat OpenAPI
3. Le web : Nuxt + Native Federation ; paiement par module avec Polar
4. React Native : Re.Pack + Module Federation 2
5. Flutter : rfw (composants différés expliqués, non construits)
6. KMP + Compose : Gradle, Play Feature Delivery sans Google Play (Zipline/Redwood expliqués, non construits)
7. Mon harness d'agents IA : orchestrateur, sous-agents, hooks, evals, relecture
8. Bilan : comparatif des trois technos, couches écartées et pourquoi, et ce qu'Adonaï recommanderait pour un client

Série courte « Question d'entretien → réponse avec preuve » (§ 8). Chaque article est relayé par un post LinkedIn court (vidéo/capture + lien).

## 8. Questions d'entretien frontend couvertes

Couvertes en phase 1, parce qu'elles tombent naturellement dans le produit (React Native et/ou Nuxt) :
| # | Question | Réponse dans le labo |
|---|---|---|
| 1 | Liste de plus de 100 000 éléments | Historique des ventes du back-office, liste virtualisée (données générées) |
| 4 | Mise à jour de dépendance qui casse un composant | Dépendances partagées entre micro-frontends : versions, Renovate, tests de contrat |
| 6 | Migrer du code ancien vers un framework moderne | Micro-frontends et remplacement progressif (motif « strangler ») |
| 8 | Bugs d'affichage selon les navigateurs | Matrice Playwright (Chromium, Firefox, WebKit) dans la QA web |
| 9 | Fonction critique qui tombe en pic de trafic | Registre de modules utilisé comme interrupteur d'arrêt |
| 11 | Monitoring et logs frontend | Sentry + OpenTelemetry |
| 13 | Tests A/B sans gêner les utilisateurs | Activation par commerce |
| 15 | Mises à jour en temps réel efficaces | La démo phare (WebSocket / SSE) |

Les autres (2, 3, 5, 7, 10, 12, 14) passent en phase 2.

## 9. Façon de travailler avec les agents IA (livrable public)

**Workflow multi-agents**, inspiré du schéma repéré par Adonaï :
```
Orchestrateur (planifie, délègue)
 ├─ Designer        → challenge l'UX
 ├─ Conseiller sécu → évalue les risques
 └─ Ingénieur       → implémente, en petits incréments
        ↓
 Artifact : prototype HTML + contexte
        ↓
 PR brouillon avec passation
        ↓
 QA mobile : simulateurs iOS et Android sur le Mac
 QA web    : Playwright multi-navigateurs
        ↓
 Résultats publiés dans la même PR
        ↓
 Relecture d'Adonaï → validation et merge
```
- Sous-agents définis dans `.claude/agents/` (designer, conseiller sécurité, ingénieur, QA mobile, QA web), en réutilisant les personas d'Addy Osmani (`security-auditor`, `test-engineer`, `code-reviewer`, `web-performance-auditor`) quand ils conviennent.
- **Evals du harness** : vérifier que les agents respectent les règles du projet (petits incréments, contrat OpenAPI, pas de secrets, tests présents).
- **Processus piloté par superpowers** : conception (ce document), plan (`writing-plans`), exécution par sous-agents, vérification avant de déclarer « terminé ».
- **Expertise technique par les skills d'Addy Osmani** : `api-and-interface-design`, `source-driven-development` (vérifier contre la doc officielle), `frontend-ui-engineering`, `observability-and-instrumentation`, `documentation-and-adrs` (chaque choix devient un ADR qui nourrit les articles), `shipping-and-launch`. Un seul skill responsable par phase : TDD, planification et revue restent à superpowers.
- **Architecture** : `ddd-strategic-design`, `ddd-context-mapping`, `architecture`, `monorepo-architect`, `c4-context` / `c4-container`, `architect-review` (J11 et J20). Skills communautaires : à lire en entier avant de s'y fier.
- **Petits incréments** : une tâche du plan = un petit changement relisible + un commit, puis **pause pour relecture par Adonaï** avant la suite. Jamais plusieurs tâches d'un coup.
- **Instructions de l'agent économes** : `CLAUDE.md` racine court (< 50 lignes) ; un `CLAUDE.md` par app ; règles transverses dans `.claude/rules/` avec `paths:` ; procédures longues en skills ; règles absolues en hooks ; pas d'`AGENTS.md` séparé sauf besoin d'autres agents (alors `CLAUDE.md` = `@AGENTS.md`). Contrôle avec `/context all` et `/doctor prompt-audit`.

## 10. Décisions prises par Claude (à vérifier par Adonaï)

- **Ordre de coupe si le temps manque** : React Native est la techno de référence ; priorité ensuite à Flutter, puis KMP. On coupe d'abord les modules secondaires, puis KMP sur iOS.
- **Profondeur Flutter et KMP** : on construit rfw et Play Feature Delivery (en test local) ; les composants différés de Flutter et Zipline/Redwood sont expliqués dans les articles, pas construits.
- **Achat sur le web uniquement** (règles d'Apple sur les achats intégrés) ; les apps affichent les modules activés.
- **Crédit client** : module autonome (carnet des dettes et remboursements par client) **qui, une fois actif, ajoute « Mettre sur le carnet » au paiement de la caisse** : un point d'extension où un module ajoute un élément dans un autre. *(Revu par Adonaï le 10/12 après la revue du designer ; s'applique aux trois technos.)*
- **Web Nuxt** : modules distants par domaine, espace public et achat, commerces et utilisateurs, registre des modules, statistiques.
- **Mesures (J19)** : taille des apps et des bundles, temps de démarrage, délai activation → affichage, temps de build, volume de configuration propre au micro-frontend. Instrumentées dès le socle.
- **Code** : dépôt public, licence MIT, tous les comptes au nom d'Adonaï.

## 11. Phase 2 du labo (hors périmètre de ce document)

Un second cycle de 21 jours, à cadrer séparément :
- **Data engineering avancé dans le produit** : capture des changements de la base, stockage analytique séparé, transformations versionnées et testées, prévisions de rupture, score de risque du crédit client, détection d'anomalies, impact des modules, qualité et traçabilité visibles dans le back-office. Données : Online Retail II (CC BY 4.0) transformées par un générateur (plusieurs commerces, FCFA, crédits clients).
- **Assistant IA pour le gérant en Python** (LangGraph ou un SDK d'agents) : outils, orchestration, sorties structurées, RAG, evals.
- Couches messagerie/flux d'événements, recherche, cache ; questions d'entretien 2, 3, 5, 7, 10, 12, 14.
- AWS Amplify (relancé fin 2026, gratuit sans carte) à évaluer.

## 12. Laissé au constructeur

- Structure du ou des dépôts (monorepo ou non), outillage de build, CI.
- Bibliothèques secondaires (ORM, navigation, gestion d'état), tant qu'elles sont compatibles avec `platform-node`.
- Format exact du registre des modules, des webhooks et du message temps réel.
- Détails du design system (palette, typographie), à proposer aux maquettes J3–J4 et valider avec Adonaï.
