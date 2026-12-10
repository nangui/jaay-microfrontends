# Organisation du harness multi-agents (Claude Code + Codex, ouvert aux autres)

*Note de conception · 10 décembre 2026 · statut : validée par Adonaï le 10 décembre 2026*

## Pourquoi

Le dépôt doit fonctionner avec Claude Code (2.1.341 installé) et Codex CLI (0.147.0 installé), et rester lisible par d'autres agents (Cursor, Copilot…). Une seule source de vérité pour les instructions, des garde-fous qui protègent quel que soit l'agent, et peu de contexte chargé.

## Ce que disent les docs officielles

| Sujet | Claude Code | Codex |
|---|---|---|
| Instructions | Lit `CLAUDE.md`. Lit `AGENTS.md` seulement s'il n'existe **aucun** `CLAUDE.md` dans le dossier ou au-dessus (v2.1.277+). Recommandé : `CLAUDE.md` contenant `@AGENTS.md` ; l'import ne charge jamais `AGENTS.md` deux fois. Ne lit pas `AGENTS.override.md` ni `.agents/` | Lit `AGENTS.override.md` sinon `AGENTS.md` dans chaque dossier, de la racine git jusqu'au dossier de lancement, concaténés ; 32 Kio max par défaut ; ne lit pas `CLAUDE.md` |
| Fichiers imbriqués | Un `CLAUDE.md` de sous-dossier se charge quand Claude lit, écrit ou modifie un fichier de ce dossier. **Dès qu'un `CLAUDE.md` existe à la racine, les `AGENTS.md` des sous-dossiers ne sont plus lus nativement** | Seulement les dossiers entre la racine et le dossier de lancement, jamais en dessous |
| Règles ciblées | `.claude/rules/*.md` avec `paths:` | Pas d'équivalent ; les « rules » de Codex sont des politiques sur les commandes (expérimental) |
| Hooks | `.claude/settings.json` ; `PreToolUse` ; entrée JSON sur stdin ; `Write` → `content`, `Edit` → `new_string`, `Bash` → `command` ; code 2 ou JSON `deny` bloque. **Un hook qui plante laisse passer**, sauf avec `"onFailure": "block"` (v2.1.295+). Actifs après acceptation de la confiance du dossier | `.codex/hooks.json` ; actifs seulement si le projet est marqué fiable, et **chaque modification du hook le désactive jusqu'à une nouvelle validation dans `/hooks`** ; modifications de fichiers via `apply_patch` (patch dans `tool_input.command`) ; un hook qui plante laisse passer ; matcher toujours en regex ; délais en secondes. La doc : « un garde-fou utile, pas une frontière de sécurité complète » |
| Skills | `.claude/skills/<nom>/SKILL.md` ; un lien symbolique par skill est documenté | `.agents/skills/<nom>/SKILL.md` ; suit les liens symboliques |
| Sous-agents | `.claude/agents/*.md` | `.codex/agents/*.toml` (`developer_instructions`) |

## Organisation retenue

```
AGENTS.md                 # source de vérité, en anglais, < 100 lignes : but, état, commandes,
                          # règles absolues, style des documents, rôles du workflow
CLAUDE.md                 # "@AGENTS.md" + seulement ce qui est propre à Claude
apps/<app>/AGENTS.md      # plus tard, une par app : règles propres à l'app
apps/<app>/CLAUDE.md      # "@AGENTS.md" (sinon Claude ne lirait pas le AGENTS.md de l'app)
tools/guards/             # logique des garde-fous, Node sans dépendance, testée (node:test)
  secrets.mjs             #   détection de secrets (motifs précis par fournisseur + exceptions)
  diff-size.mjs           #   taille d'un commit hors fichiers générés, dérogation explicite
  agent-hook.mjs          #   adaptateur unique Claude + Codex (Write, Edit, NotebookEdit, Bash, apply_patch)
  install.mjs             #   installe les hooks git (une commande après chaque clone)
.githooks/pre-commit      # secrets, sur le contenu indexé (pas le dossier de travail)
.githooks/commit-msg      # taille du commit, qui lit la dérogation dans le message
.claude/settings.json     # PreToolUse → agent-hook.mjs, chemin absolu, "onFailure": "block"
.codex/hooks.json         # PreToolUse → même script ; à valider dans /hooks après chaque changement
.claude/agents/*.md       # sous-agents Claude seulement (pas de copie Codex tant qu'on n'en a pas besoin)
.github/workflows/guards.yml  # la CI rejoue les mêmes vérifications à chaque push et PR (dès le dépôt GitHub)
```

Règles de gestion :
1. **Une règle importante va dans `AGENTS.md` racine.** Codex ne charge les sous-dossiers que s'il est lancé dedans.
2. **Chaque `AGENTS.md` de dossier a un `CLAUDE.md` voisin qui l'importe.** C'est la seule façon fiable pour Claude, et elle se déclenche aussi à l'écriture.
3. **Trois niveaux de protection, du plus rapide au plus sûr :**
   - hooks d'agent : retour immédiat à l'agent, mais contournables (un `sed` ou un heredoc en Bash échappe en partie au contrôle des écritures) ;
   - hooks git : bloquent le commit pour tout le monde, mais contournables (`--no-verify`, clone non installé) ;
   - **côté GitHub, impossible à contourner** : la CI `guards.yml`, la protection anti-secrets au push (gratuite pour les dépôts publics, à confirmer), et une règle qui interdit de pousser directement sur `main`.
4. **Limite de 400 lignes par commit**, sans compter les fichiers verrouillés, le code généré (client OpenAPI, `*.g.dart`, dossiers natifs créés par `flutter create`, etc., liste versionnée dans `tools/guards/`) ni les fichiers binaires. **Dérogation explicite** avec une ligne `Large-Commit-Reason: …` dans le message du commit, par exemple pour la création initiale d'une app ; la CI l'accepte et la dérogation reste visible dans l'historique.
5. **Secrets** : vérification sur ce qui est réellement indexé ; motifs précis (Polar, Sentry, GitHub, AWS, clés privées, chaîne Postgres avec mot de passe) plutôt qu'une mesure d'entropie ; exception explicite `guard:allow-secret` pour les tests et `.env.example` ; gitleaks en plus dans la CI.
6. **Un garde-fou qui ne comprend pas ce qu'il reçoit bloque** (patch Codex au format inconnu) ; un outil inconnu passe, avec une trace.
7. **Skills** (aucun pour l'instant) : fichiers réels dans `.claude/skills/<nom>/`, et un lien symbolique par skill dans `.agents/skills/` pour Codex ; frontmatter limité à `name` et `description`.

## Ce que la relecture adversariale a changé

| Constat | Correction |
|---|---|
| Avec un `CLAUDE.md` racine, Claude ignore tous les `AGENTS.md` de sous-dossiers | Un `CLAUDE.md` voisin dans chaque dossier ; pas de `docs/AGENTS.md` (ses règles vont à la racine) |
| Les hooks d'agent laissent passer quand ils plantent ; les hooks Codex sont inactifs tant que le projet n'est pas validé | `onFailure: block` côté Claude ; chemins absolus ; présentés comme retour rapide, pas comme protection |
| Le hook git se contourne facilement | CI, protection anti-secrets au push et protection de `main` dès la création du dépôt GitHub ; script d'installation au lieu d'une consigne manuelle |
| La limite de 400 lignes bloquerait les fichiers verrouillés et le code généré | Exclusions versionnées + dérogation explicite dans le message |
| Détection de secrets sur le dossier de travail, faux positifs (hash `sha512-` des fichiers verrouillés, fixtures de test) | Contenu indexé, motifs précis, exception explicite |
| Lien symbolique sur tout `.claude/skills` non documenté | Un lien par skill, dans l'autre sens |
| Sous-agents dupliqués Claude/Codex : dérive garantie | Claude seulement pour l'instant |

## Ce qu'Adonaï devra faire (une fois chacun)

- Dans Codex : marquer le projet comme fiable, puis valider le hook dans `/hooks` (à refaire si le hook change).
- Sur GitHub (tâche 11) : activer la protection anti-secrets au push et la règle de protection de `main`.

## Points non vérifiés (à confirmer pendant les tâches)

- Format exact du patch `apply_patch` dans l'entrée du hook Codex (seuls ses marqueurs `*** Begin Patch`, `*** Add File:`… sont confirmés).
- `MultiEdit` existe-t-il encore dans Claude Code 2.1.341 ?
- Le bac à sable de Codex laisse-t-il écrire dans `.git` (commits) sans approbation ?
- Protection anti-secrets au push gratuite pour un dépôt public personnel.
