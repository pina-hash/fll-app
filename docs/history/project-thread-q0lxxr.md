---
title: "The toolkit's distance blocks take inches"
date: 2026-12-18
branches: ["claude/project-thread-q0lxxr"]
migrations: []
subsystems: ["code-generator"]
---

Mr. Pina, 2026-12-18: "Can you change the FLL too to inches". DRIVE, DRIVE TO LINE and FOLLOW LINE now read `%s IN` and take inches; `degreesPerInch` in `src/lib/codegen/toolkit.ts` is the one place millimetres (the robot description) meet inches (the block argument). The self test's tape-measure drive is 12 in (was 300 mm).

Measured: `npm run test:pure` 24 files, 382 tests pass; `svelte-check` 0 errors, 0 warnings. The generated toolkit validates with 0 findings and its multiplier is 51.9755 degrees per inch for 56 mm wheels (25.4 x 360 / (pi x 56)).

NOT verified: the full `npm test` (no Docker stack in this container), and opening the file in the SPIKE App on a hub.

Deferred: the generator form's own distance check still shows millimetres first.
