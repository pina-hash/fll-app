---
title: "The Volunteer Guide's old address forwards without a sign-in"
date: 2026-12-02
branches: ["claude/project-thread-op36cq"]
migrations: []
subsystems: ["volunteer-guide", "auth"]
---

The old address `/app/library/volunteer` forwarded to the public `/volunteer`
from its own `+page.server.ts`, but it sits under `/app`, so the route guard in
`src/hooks.server.ts` sent a signed-out volunteer to `/login` before that load
ever ran. The forward now lives in the hook, ahead of the sign-in check, and the
old page file is removed so there is one rule for the old address, not two.

Measured: `npm run test:pure` 17 files, 350 tests passed. `svelte-check` shows 5
errors and 1 warning both with and without this change; the errors are the
missing `PUBLIC_SUPABASE_*` values in a container with no `.env`.

Not verified: the live redirect on fll-app-tawny.vercel.app (the container
cannot reach it), and the full `npm test`, which needs the local Supabase stack.
