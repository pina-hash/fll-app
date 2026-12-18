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

## Same day: the toolkit is laid out for an iPad, with room for the team's program

Mr. Pina: "can you space the custom blocks more efficiently. its currently kinda painful to look through the document", "kids are using ipads", "and of course with space to make the custom block program itself".

- `layout()` in `src/lib/codegen/layout.ts` puts program stacks (a hat and what hangs under it) top-left, and the My Block definitions in shelf rows to the right of a `PROGRAM_W` (1400) open area, in definition order. Consecutive small stacks share a row (START RUN beside TURN TO, SQUARE ON WALL beside FOLLOW LINE, the two RUN MOTOR blocks together).
- Row gap 320 to 120 and height margin 1.2 to 1.1. Estimated canvas height went from about 13,200 to about 8,100 units. V11 (no overlaps) still passes on both generated projects.
- The toolkit file now opens on a starter program top-left: `when program starts` then `START RUN 1 AT 40`. It is added in `generateProjects`, not `buildToolkit`, so the self test does not get a second hat.
- A fourth-grade how-to PDF went to the coaches outside the repo (project folder `fll-toolkit/`).

NOT verified: the layout and the how-to's app steps on a real iPad in the SPIKE App. The heights are the width and height model's estimates, not a render.

## Same day: the default robot is the teams' BOB 1

Mr. Pina: "movement motors are D+C for that library. update accordingly", then his card pick "Arms E+F, sensors A+B". `DEFAULT_CONFIG` is now drive D (left) and C (right), pair `DC`, attachments E and F, colour sensors A (left) and B (right), a 55.2 mm wheel (17.35 cm per turn) and a 105 mm track; the wheel and track come from an earlier chat about BOB 1 and were not re-measured. `tests/codegen-ports.test.ts` now pins its rule tests to a fixed `STANDARD` fixture instead of reading the default, so the rules it proves did not move with the robot.
