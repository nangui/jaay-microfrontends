# Design tokens — direction « Registre »

Tokens partagés par le web (Nuxt) et les trois apps mobiles (React Native, Flutter, KMP + Compose). Source : `maquettes.css` (variables CSS). Chaque techno les reprend à l'identique ; une valeur ponctuelle hors de cette liste est un défaut.

## Idée

Le carnet du commerçant, mis au propre : papier chaud, encre, un seul vert « carnet ». Les montants s'écrivent en chasse fixe, comme dans un registre. Fond ligné (lignes de cahier) sur mobile uniquement.

## Couleurs

| Token | Valeur | Usage |
|---|---|---|
| `paper` | `#f7f3ea` | fond des écrans |
| `card` | `#fffdf8` | cartes, champs, navigateur |
| `ink` | `#1d1b16` | texte principal, bouton principal |
| `muted` | `#625c50` | texte secondaire, libellés |
| `rule` | `#e3dccd` | bordures, séparateurs, lignes de cahier |
| `accent` | `#1f6b4f` | vert « carnet » : crédit client, activation, succès |
| `accent-soft` | `#dcebe3` | fond des éléments liés au crédit |
| `danger` | `#a8432a` | sommes dues, alertes de stock |
| `danger-soft` | `#f6e2db` | fond d'alerte, bandeau « lecture seule » |
| `on-accent` | `#ffffff` | texte sur `accent` ou `danger` |

Présentation des maquettes uniquement (pas dans les apps) : `canvas` `#ebe6db` (fond de page), `frame` `#2a2722` (contour du téléphone).

Un seul accent. Le vert est réservé à ce que le module Crédit client apporte et aux activations : c'est le fil visuel de la démo phare.

## Typographie

| Token | Police | Usage |
|---|---|---|
| `font-display` | Fraunces 500/700 | titres, nom du commerce |
| `font-body` | IBM Plex Sans 400/500/600 | texte, boutons, champs |
| `font-num` | IBM Plex Mono 500 (chiffres tabulaires) | tous les montants et quantités |

Échelle de tailles : `t-xs` 12, `t-sm` 13, `t-md` 14, `t-lg` 18, `t-xl` 22, `t-2xl` 30, `t-3xl` 44, `t-display` 56 px. Aucun texte sous 12 px ; ce qui doit se voir en vidéo (toasts, statut d'activation) en 14 px au moins.

Montants : séparateur de milliers par espace insécable, devise `FCFA` en petit et en `muted`.

## Espacements et rayons

| Token | Valeur |
|---|---|
| `s1`…`s7` | 4, 8, 12, 16, 24, 32, 48 px |
| `r-sm` / `r-md` / `r-lg` / `r-pill` | 8 / 12 / 20 / 999 px |
| `r-screen` / `r-frame` | 24 / 34 px (présentation des maquettes) |
| `target` | 44 px (cible tactile minimale) |
| `ruled` | 28 px (pas des lignes de cahier) |

## Règles

- Cibles tactiles d'au moins 44 × 44 pt, y compris autour des interrupteurs.
- Tuiles et actions sont de vrais boutons ; chaque champ a un libellé visible.
- Mêmes noms de modules partout : Caisse, Catalogue & stock, Crédit client.
- Contraste du texte d'au moins 4,5:1 sur `paper` et `card`.
- Le badge « nouveau » et le bouton « Mettre sur le carnet » utilisent `accent` : ce sont les deux signes visibles de l'activation en direct.
