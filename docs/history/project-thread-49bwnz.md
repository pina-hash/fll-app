---
title: "Feature guard: nothing leaves a screen without Mr. Pina's say (code only, no migration)"
date: 2026-12-07
branches: [main]
migrations: []
subsystems: ["Testing"]
---

Mr. Pina, 2026-12-07, after a GREENLINE feature on ideabosco.com disappeared in a rewrite: "May I ask what other features have been removed without me saying so, without anyone saying so? And the important part. Why?" This repository's three commits since 2026-11-09 removed nothing a person could see.

`tools/feature-guard.mjs` (the same file in idea-app, frc-app, idea-armory and idea-unstuck; only `feature-guard.json` differs) lists every button, link, option, label and page in the files a change touched, as they stood at the base commit, and fails when one exists nowhere in the tree now, unless `docs/feature-removals/` records his words or the control that replaces it. `tests/feature-guard.test.ts` is in the pure project and proves both directions in throwaway repositories.

Measured: 303 features inventoried; the tree of 2026-11-09 to now passes; `npm run test:pure` 24 files, 382 tests pass. Not verified: the stack-backed half of `npm test` was not run (no Docker in this session; nothing it covers changed).
