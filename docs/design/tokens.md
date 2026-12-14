# Design tokens : direction « Registre 2027 »

Tokens partagés par le web (Nuxt) et les trois apps mobiles (React Native, Flutter, KMP + Compose). Source : `maquettes.css` (variables CSS). Chaque techno les reprend à l'identique ; une valeur ponctuelle hors de cette liste est un défaut.

## Idée

Le carnet du commerçant, mis au propre, dans une app de 2027 : papier chaud, encre, un seul vert « carnet », avec de la profondeur. Les montants s'écrivent en chasse fixe, comme dans un registre. Barres en verre dépoli, cartes en relief, total du jour en carte héros. Les lignes de cahier sont réservées au module Crédit client : c'est sa signature.

## Couleurs

| Token | Valeur | Usage |
|---|---|---|
| `paper` | `#f5f1e8` | fond des écrans |
| `card` | `#fffdf8` | cartes, champs |
| `chip` | `#f1ece2` | fond des icônes et des boutons de quantité |
| `ink` | `#1d1b16` | texte principal, bouton principal |
| `muted` | `#625c50` | texte secondaire, libellés |
| `rule` | `#e6dfd0` | séparateurs, lignes de cahier |
| `accent` | `#1f6b4f` | vert « carnet » : crédit client, activation, succès |
| `accent-2` | `#2f8f69` | point « en direct » (jamais derrière du texte) |
| `accent-deep` | `#173f31` | bas des dégradés verts (carte héros, bouton carnet) |
| `accent-soft` / `accent-wash` | `#dcebe3` / `#e9f2ec` | fonds liés au crédit, lueur du fond |
| `warm-wash` | `#f3e9dc` | lueur chaude du fond |
| `danger` / `danger-soft` | `#a8432a` / `#f6e2db` | sommes dues, erreurs ; bandeau « lecture seule » |
| `warn` / `warn-soft` | `#80530f` / `#f6e7c4` | attendre et réessayer (trop de tentatives) ; jamais une faute de l'utilisateur |
| `on-accent` | `#ffffff` | texte sur `accent` ou `danger` |
| `clay-green-hi` / `clay-mint-lo` | `#4fb388` / `#a9cdb9` | mobile seulement, illustration (bulles de la connexion) : reflet de la bulle verte, ombre de la bulle menthe |
| `clay-sand-hi` / `clay-sand-lo` | `#ffe8b8` / `#dcc28a` | mobile seulement, illustration : reflet et ombre de la bulle sable |

Les tokens « mobile seulement » sont dans `tokens.json` et pas dans `tokens.css` : aucun écran web ne les utilise, et chaque page web charge ce fichier.

Présentation des maquettes uniquement : `canvas` `#e8e3d8`, `frame-a` / `frame-b` (dégradé du contour du téléphone).

Un seul accent. Le vert est réservé à ce que le module Crédit client apporte et aux activations : c'est le fil visuel de la démo phare. Le texte posé sur du vert utilise un fond `accent` ou `accent-deep`, jamais `accent-2`.

## Profondeur et matières

| Token | Usage |
|---|---|
| `shadow-1` | cartes, tuiles, champs au repos |
| `shadow-2` | éléments flottants : barres, feuilles, carte héros |
| `shadow-glow` | halo vert : uniquement ce qui vient d'être activé, et le bouton « Se connecter » |
| `shadow-inset` | mobile seulement : creux des champs de la connexion au repos (ombre intérieure : `muted` en bas à droite, blanc en haut à gauche) |
| `glass` + `blur` (22 px, saturation 1,6) | barre d'onglets, barre de paiement, feuilles, barre latérale web |

Valeurs dans `tokens.json` (`shadow`, `glass`) : chaque ombre a deux couches, comme en CSS, et une élévation Android (2 pour `shadow-1`, 8 pour les deux autres). React Native ne dessine que la couche la plus large ; Flutter et Compose les deux. `shadow-inset` n'a pas d'élévation : React Native le dessine (`boxShadow`, Android 10 et plus) ; Flutter et Compose n'ont pas d'ombre intérieure, leurs fichiers le signalent sans valeur. `glass` : `card` à 62 % d'opacité, flou de 22 px.

Sur mobile, chaque techno utilise son équivalent natif du verre dépoli (matériau iOS, flou Compose, `BackdropFilter` Flutter).

## Typographie

| Token | Police | Usage |
|---|---|---|
| `font-display` | Fraunces 700 | titres, nom du commerce |
| `font-body` | IBM Plex Sans 400/600 | texte, boutons, champs |
| `font-num` | IBM Plex Mono 500 (chiffres tabulaires), seule graisse, jamais synthétisée | tous les montants et quantités |

Échelle de tailles : `t-xs` 12, `t-sm` 13, `t-md` 14, `t-lg` 18, `t-xl` 24, `t-2xl` 30, `t-3xl` 44, `t-display` 56 px. Seuls les libellés d'onglets descendent à 11 px ; ce qui doit se voir en vidéo (toasts, statut d'activation) est en 14 px au moins.

Montants : séparateur de milliers par espace insécable, devise `FCFA` en petit.

## Icônes

Traits de 24 px, épaisseur 1,8, bouts arrondis, dans le style Lucide. Une icône par module : reçu (Caisse), boîte (Catalogue & stock), carnet (Crédit client).

## Espacements et rayons

| Token | Valeur |
|---|---|
| `s1`…`s7` | 4, 8, 12, 16, 24, 32, 48 px |
| `r-sm` / `r-md` / `r-lg` / `r-pill` | 12 / 18 / 26 / 999 px |
| `r-screen` / `r-frame` | 40 / 48 px (présentation des maquettes ; `r-screen` = `inner(r-frame, s2)`) |
| `target` | 44 px (cible tactile minimale) |
| `ruled` | 28 px (pas des lignes de cahier) |

## Rayons imbriqués

Un élément arrondi posé dans un conteneur arrondi suit la même règle partout (web, maquettes, trois apps). R est le rayon du conteneur moins l'épaisseur de sa bordure ; g est l'écart entre le bord de l'enfant et le bord intérieur du conteneur. L'enfant **partage** un coin quand ses deux écarts à ce coin, horizontal et vertical, sont inférieurs à R.

1. Coin partagé : r = R − g (le plus petit écart ; des écarts égaux de préférence), plancher 4 px. Si R − g < 4, pas de coin de 4 px : on élargit g jusqu'à R au moins (cas 2), ou on dérive le conteneur, R = r + g.
2. Coin non partagé (un des écarts ≥ R) : l'enfant garde son token (`r-sm` pour les pastilles et les contrôles de 36 à 44 px, `r-pill` pour les capsules). Un enfant rempli ou mis en avant n'est jamais carré.
3. Capsule dans une capsule, même écart tout autour : r = h / 2.
4. Un enfant de taille fixe (contrôle de 44, bouton capsule, pastille d'icône de 36) garde sa forme : c'est le conteneur qui se dérive. Un bandeau de mise en avant suit son conteneur.

Deux fonctions : `inner(rayon, écart)` = max(rayon − écart, 4) et `outer(rayon, écart)` = rayon + écart. En CSS, la formule s'écrit sur place, par exemple `max(calc(var(--r-md) - var(--s2)), 4px)` ; React Native exporte `inner` et `outer` de `tokens.ts`, Flutter `TokenRadiusDerived.inner` (`math.max(r - g, 4.0)`), Compose `Tokens.RadiusDerived.inner` (`maxOf(r - g, 4.dp)`).

Pas de nouveau rayon de base. Les rayons dérivés sont dans `tokens.json` (`radiusDerived`) sous forme de formules ; `pnpm tokens:mobile` les calcule pour les trois apps. Ils ne sont pas dans `tokens.css`.

| Rayon | Formule | Valeur | Où |
|---|---|---|---|
| `screen` | `inner(48, s2)` | 40 px | écran du téléphone dans son cadre `r-frame` (maquettes, aperçu web) |
| `capsule-row` | `outer(target / 2, s3)` | 34 px | ligne qui porte des boutons ronds de 44 (catalogue, panier), message d'erreur avec « Réessayer » |
| `sheet` | `outer(s7 / 2, s4)` | 40 px | feuille du bas autour d'un bouton capsule de 48 |
| `tile-ico` | `inner(r-lg, s4)` | 10 px | pastille d'icône dans une tuile `r-lg` |
| `band` | `outer(r-sm, s2)` | 20 px | bandeau de mise en avant autour d'une pastille `r-sm` |

## Mouvement

| Animation | Où | Réglage |
|---|---|---|
| `pop` | arrivée de la tuile, de l'onglet du module et du bouton « Mettre sur le carnet » | 0,9 s, ressort `ease-pop` = `cubic-bezier(0.2, 1.4, 0.4, 1)` |
| `slide` | toasts, qui restent 4 s à l'écran | 0,6 s |
| `pulse` | point « en direct » ; pastille du bouton « Se connecter » pendant l'envoi (un battement de 1,6 s / 3, tant que ça charge) | 3 battements de 1,6 s puis arrêt |
| `shimmer` | squelettes de chargement | 1,4 s, en boucle tant que ça charge |

Toutes les animations s'arrêtent si le téléphone demande de réduire les animations.

## Règles

- Cibles tactiles d'au moins 44 × 44 pt, y compris autour des interrupteurs.
- Tuiles et actions sont de vrais boutons ; chaque champ a un libellé visible.
- Mêmes noms de modules partout : Caisse, Catalogue & stock, Crédit client.
- Contraste du texte d'au moins 4,5:1, y compris sur les dégradés verts et le verre.
- Le halo vert et l'animation `pop` ne servent qu'aux signes visibles de l'activation en direct : la tuile Crédit client, le bouton « Mettre sur le carnet » et la ligne du module côté web. L'onglet du module qui arrive utilise aussi `pop`, sans halo, comme les bulles de l'écran de connexion à l'ouverture de l'app.
