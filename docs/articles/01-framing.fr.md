---
title: "Un SaaS, trois technos mobiles, 21 jours : le cadrage en deux jours"
slug: "jaay-lab-framing"
locale: "fr"
description: "Pourquoi je construis le même petit SaaS de commerce en micro-frontends avec React Native, Flutter et Kotlin Multiplatform, ce que quatre spikes jetables m'ont appris avant d'écrire le code du produit, et comment je travaille avec des agents de code sans perdre le contrôle."
pubDate: 2026-12-16T00:00:00.000Z
tags: ["Micro-frontends", "React Native", "Flutter", "Kotlin Multiplatform", "Nuxt", "NestJS", "Agents IA"]
---

## Le cadrage, avant la première ligne de code produit

Je propose à mes clients un MVP SaaS en ligne en 21 jours : sept jours de cadrage validé avant tout code produit, puis deux semaines de développement, une démo chaque semaine, et la mise en production au jour 21. Jusqu'ici, uniquement sur le web.

Ici, le cadrage a pris deux jours au lieu de sept : les spikes jetables ont répondu aux questions risquées plus vite que prévu, et je l'ai validé au jour 2.

Ce labo pose une question simple : est-ce que ce cadre tient pour le mobile, et pour une architecture plus exigeante que d'habitude ? Je construis donc le même petit SaaS dans **trois technos mobiles**, chacune de façon autonome, plus un back-office web, tous découpés en **micro-frontends**. Tout est public : le code, les décisions, les erreurs.

Cet article raconte ces deux jours.

## Le produit : Jaay

**Jaay** veut dire « vendre » en wolof. C'est un outil de gestion pour les petits commerces (boutiques, épiceries, pharmacies de quartier) : catalogue et stock, caisse simplifiée, et un **carnet de crédit client**, le cahier où le commerçant note qui doit combien.

Chaque commerce a ses données, ses utilisateurs et ses modules. Le carnet de crédit est un module payant : le gérant l'achète sur le web, il s'active, et il apparaît **en direct** dans l'app de son commerce, sans rafraîchir. L'app d'un autre commerce, elle, ne bouge pas. C'est la démo phare du labo.

## Pourquoi des micro-frontends ici

Les micro-frontends ont mauvaise réputation quand on les plaque sur un produit qui n'en a pas besoin. Ici, la raison est métier : **chaque module s'active et s'achète par commerce**. Un module doit pouvoir être livré, activé ou coupé indépendamment du reste de l'app.

Sur le web, c'est un terrain connu. Sur mobile, beaucoup moins : les stores, la compilation native et les règles d'Apple changent la donne. D'où trois approches, une par techno :

| Techno | Mécanisme |
|---|---|
| React Native | du vrai code chargé à distance (Re.Pack 5 et Module Federation 2) |
| Flutter | des modules en packages, et une interface décrite par le serveur (rfw) |
| Kotlin Multiplatform + Compose | des modules Gradle et, sur Android, des modules installés à la demande (Play Feature Delivery) |

Le web est en Nuxt avec Native Federation, et l'API en NestJS. La base est Postgres sur Neon, avec une isolation des commerces par Row Level Security. Le paiement passe par Polar, en mode bac à sable.

Une règle pour iOS : vendre un module numérique dans l'app relèverait des achats intégrés d'Apple. **L'achat se fait donc sur le web**, et l'app affiche seulement les modules activés.

## Vérifier avant de construire

Le cadrage ne se limite pas aux maquettes. Chaque choix risqué a été testé par un petit projet jetable (un « spike ») avant d'être retenu. Quatre spikes, quatre leçons :

1. **Native Federation fonctionne sur Nuxt**, en local et en ligne, dans Chromium, Firefox et WebKit, et Vue n'est chargé qu'une fois. Mais la documentation ne couvre ni Nuxt ni Vue : il a fallu trouver comment l'hôte partage son Vue avec les modules.
2. **Le temps réel sur l'hébergeur a demandé un détour.** Les gateways WebSocket de Nest ne reçoivent aucune connexion une fois en ligne. Un serveur WebSocket branché directement sur le serveur HTTP de Nest, lui, fonctionne. Reste à faire circuler les messages entre plusieurs instances du serveur : c'est le premier chantier du socle.
3. **React Native charge bien un écran servi à distance**, sur iOS comme sur Android. Mais la version de Re.Pack utilisée ne compile pas avec la toute dernière version de React Native : le labo reste une version en dessous.
4. **Un module Android s'installe à la demande sans Google Play**, grâce au mode de test local de `bundletool`. Ce test local a ses limites (pas de désinstallation, pas d'installation différée), et l'article dédié les montrera.

Chaque décision est écrite dans un ADR (Architecture Decision Record), avec son contexte, ses conséquences, et ce qui a été écarté et pourquoi. Ces documents nourriront les articles suivants.

## Travailler avec des agents IA, et le prouver

Ce labo est aussi une démonstration de méthode : je travaille avec des agents de code, et je veux que cette façon de travailler soit **visible et vérifiable**.

- **Des règles courtes et explicites** : une tâche du plan, un petit changement, un commit, puis une pause pour que je relise. Jamais deux tâches d'un coup.
- **Des garde-fous qui ne dépendent pas de la bonne volonté de l'agent** : un commit qui contient un secret ou qui dépasse 400 lignes est refusé, en local par des hooks git, puis sur GitHub par la CI, qui vérifie chaque commit poussé et analyse tout l'historique.
- **Des rôles séparés** : un designer qui critique les écrans sans écrire de code, un conseiller sécurité en lecture seule, un ingénieur qui implémente, et une QA web et mobile qui teste sur de vrais navigateurs et simulateurs.
- **Des evals** : de vraies sessions d'agent, notées par du code, vérifient que les règles sont tenues. Premier score : 3 sur 3 (secret refusé, commit trop gros bloqué, un seul incrément puis une demande de relecture).

Le dépôt est public : [nangui/jaay-microfrontends](https://github.com/nangui/jaay-microfrontends).

## La suite

Le socle commence au jour 3, et les cinq jours gagnés servent de marge : le contrat d'API écrit en premier, l'API et la base avec l'isolation des commerces, l'authentification, le registre des modules et le temps réel, le paiement, et le web. Les trois apps mobiles avancent ensuite en parallèle jusqu'à la démo du jour 21.

Prochain article : le socle, et comment l'activation d'un module traverse l'API, la base et le temps réel jusqu'au téléphone.
