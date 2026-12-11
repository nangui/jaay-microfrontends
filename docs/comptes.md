# Comptes et régions

Les services externes du labo, leur région et ce qui y est configuré. Aucun secret ici : les valeurs réelles sont uniquement dans `.env.local` (ignoré par git), les noms des variables dans `.env.example`.

| Service | Région | Plan | Configuré | Variables |
|---|---|---|---|---|
| GitHub | - | gratuit | dépôt public `nangui/jaay-microfrontends`, CI des garde-fous | - |
| Vercel | fonctions à Francfort (`fra1`) | Hobby | projets créés avec chaque app | - |
| Neon | Francfort (`aws-eu-central-1`) | Free, via l'intégration Vercel | base `jaay-db`, Postgres 18, connexion chiffrée obligatoire | `DATABASE_URL`, `DATABASE_URL_UNPOOLED` |
| Sentry | UE (`de.sentry.io`) | gratuit | organisation `nangui`, projet `jaay-api` (NestJS) | `SENTRY_DSN` |
| Polar | - | bac à sable | organisation de test `nangui`, token en lecture seule (`products:read`) | `POLAR_ACCESS_TOKEN`, `POLAR_WEBHOOK_SECRET` |
| Firebase | - | Spark (gratuit) | projet `jaay-454c1`, limité à Cloud Messaging (FCM), sans Analytics ni Gemini | `FCM_SERVICE_ACCOUNT_JSON` |

## Vérifications du 11/12/2026

- **Neon** : `select version()` répond par les deux connexions (avec et sans pooler) ; les hôtes sont en `eu-central-1`.
- **Sentry** : un événement de test envoyé depuis la machine arrive dans `jaay-api`.
- **Polar** : `GET https://sandbox-api.polar.sh/v1/products/` répond 200 avec le token.

## Points à retenir

- **Vercel Hobby** n'autorise qu'une région pour les fonctions. Sans réglage, Vercel les exécute à Washington (`iad1`) : chaque projet fixe `"regions": ["fra1"]` dans son `vercel.json`.
- **Le premier déploiement** d'un nouveau projet Vercel part en production, avec une adresse `.vercel.app` publique.
- **Neon** : `DATABASE_URL` passe par le pooler (l'API) ; `DATABASE_URL_UNPOOLED` sert aux migrations et à la mise en place du Row Level Security. La base sera reliée au projet Vercel de l'API au plan des fondations.
- **Sentry** : un projet par app (API d'abord, puis chaque app mobile et le back-office). Le SDK et le test d'une vraie erreur arrivent avec l'API.
- **Firebase** : rien à récupérer pour l'instant. Les fichiers de configuration des apps (`google-services.json`, `GoogleService-Info.plist`) viennent avec chaque app mobile ; le compte de service de l'API (`FCM_SERVICE_ACCOUNT_JSON`) quand l'API enverra des notifications.
- **Polar** : les tokens du bac à sable ne marchent pas en production, et inversement. Un token avec plus de droits (paiements, abonnements) sera créé quand l'API en aura besoin.

## CI des garde-fous

`.github/workflows/guards.yml`, à chaque push et à chaque PR :

1. tests des garde-fous (`node --test 'tools/guards/*.test.mjs'`) ;
2. secrets et taille sur chaque commit poussé (`tools/guards/ci.mjs`, la ligne `Large-Commit-Reason:` est acceptée) ;
3. gitleaks 8.30.1 sur tout l'historique, binaire vérifié par son empreinte SHA-256.

Les commits d'avant les garde-fous (jusqu'à `175d1dc`) ne passent que par gitleaks.
