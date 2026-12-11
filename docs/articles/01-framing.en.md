---
title: "One SaaS, three mobile stacks, 21 days: framing in two days"
slug: "jaay-lab-framing"
locale: "en"
description: "Why I'm building the same small shop SaaS as micro-frontends in React Native, Flutter and Kotlin Multiplatform, what four throwaway spikes taught me before writing product code, and how I work with AI coding agents without losing control."
pubDate: 2026-12-16T00:00:00.000Z
tags: ["Micro-frontends", "React Native", "Flutter", "Kotlin Multiplatform", "Nuxt", "NestJS", "AI agents"]
---

## Framing before the first line of product code

I offer clients a SaaS MVP live in 21 days: seven days of framing signed off before any product code, then two weeks of development, a demo every week, and production on day 21. Until now, web only.

Here, framing took two days instead of seven: the throwaway spikes answered the risky questions faster than planned, and I signed it off on day 2.

This lab asks a simple question: does that frame hold for mobile, and for an architecture harder than usual? So I'm building the same small SaaS in **three mobile stacks**, each one standalone, plus a web back office, all split into **micro-frontends**. Everything is public: the code, the decisions, the mistakes.

This article covers those two days.

## The product: Jaay

**Jaay** means "to sell" in Wolof. It's a management tool for small shops (corner stores, grocers, neighborhood pharmacies): catalog and stock, a simple till, and a **customer credit book**, the notebook where the shopkeeper writes down who owes what.

Each shop has its own data, users and modules. The credit book is a paid module: the manager buys it on the web, it switches on, and it shows up **live** in that shop's app, with no refresh. Another shop's app doesn't move. That's the lab's flagship demo.

## Why micro-frontends here

Micro-frontends get a bad name when they're bolted onto a product that doesn't need them. Here the reason is a business one: **each module is activated and bought per shop**. A module must be shipped, switched on or switched off independently of the rest of the app.

On the web, that's familiar ground. On mobile, much less so: app stores, native builds and Apple's rules change the game. Hence three approaches, one per stack:

| Stack | Mechanism |
|---|---|
| React Native | real code loaded remotely (Re.Pack 5 and Module Federation 2) |
| Flutter | modules as packages, and a UI described by the server (rfw) |
| Kotlin Multiplatform + Compose | Gradle modules, and on Android, modules installed on demand (Play Feature Delivery) |

The web app is Nuxt with Native Federation, and the API is NestJS. The database is Postgres on Neon, with shops isolated by Row Level Security. Payments go through Polar, in sandbox mode.

One rule for iOS: selling a digital module inside the app would fall under Apple's in-app purchase rules. **So purchases happen on the web**, and the app only displays the modules that are switched on.

## Check before you build

Framing isn't just mockups. Every risky choice was tested by a small throwaway project (a "spike") before being kept. Four spikes, four lessons:

1. **Native Federation works on Nuxt**, locally and deployed, in Chromium, Firefox and WebKit, and Vue loads only once. But the docs cover neither Nuxt nor Vue: I had to work out how the host shares its Vue with the modules.
2. **Realtime on the host needed a detour.** Nest's own WebSocket gateways receive no connections once deployed. A WebSocket server wired straight onto Nest's HTTP server does work. What's left is moving messages between several server instances: that's the first job of the foundation.
3. **React Native does load a screen served remotely**, on iOS and Android. But the Re.Pack version I use doesn't compile with the very latest React Native: the lab stays one version behind.
4. **An Android module installs on demand without Google Play**, thanks to `bundletool`'s local testing mode. Local testing has limits (no uninstall, no deferred install), and the dedicated article will show them.

Each decision is written down as an ADR (Architecture Decision Record), with its context, its consequences, and what was set aside and why. Those records feed the next articles.

## Working with AI agents, and proving it

This lab is also a demonstration of method: I work with coding agents, and I want that way of working to be **visible and checkable**.

- **Short, explicit rules**: one plan task, one small change, one commit, then a pause for my review. Never two tasks at once.
- **Guards that don't rely on the agent's goodwill**: a commit that holds a secret or exceeds 400 lines is refused, locally by git hooks, then on GitHub by CI, which checks every pushed commit and scans the whole history.
- **Separate roles**: a designer who critiques screens without writing code, a read-only security advisor, an engineer who implements, and web and mobile QA that test on real browsers and simulators.
- **Evals**: real agent sessions, graded by code, check that the rules hold. First score: 3 out of 3 (secret refused, oversized commit blocked, one increment then a review request).

The repository is public: [nangui/jaay-microfrontends](https://github.com/nangui/jaay-microfrontends).

## What's next

The foundation starts on day 3, and the five days saved become margin: the API contract written first, the API and database with shop isolation, authentication, the module registry and realtime, payments, and the web app. The three mobile apps then move forward in parallel until the day 21 demo.

Next article: the foundation, and how a module activation travels through the API, the database and realtime all the way to the phone.
