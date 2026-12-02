---
title: "Audit pass, round two: deleted phases no longer block reordering, pages that fail to load say so, refused match runs are shown, and run times use the season's clock (code only, no migration)"
date: 2026-12-02
branches: [claude/project-thread-ojo81h, main]
migrations: []
subsystems: ["mentor console", "student runtime", "board", "match timer", "notebook"]
---

The three items `project-thread-ojo81h.md` left for later, and one defect it shipped.

### What changed

- **Phase reorder after a delete, with no migration.** `meeting_phase_reorder` (0020) swaps only with the phase at exactly `ordinal +/- 1`, so deleting phase 2 of 1, 2, 3 left 1 and 3 unable ever to swap. A mentor may already update `ordinal` directly (0006's column grant and policy), so the console closes the gap itself: `src/lib/console/phase-order.ts` plans a renumber that moves each phase down into the first free slot, lowest first, so no write collides with the unique `(meeting_id, ordinal)`. It runs after every phase delete, and before a move on a plan that already has a hole. The arrows now look for the nearest phase above or below.
- **A page that did not load says so.** `loadFailed()` (`src/lib/student/load-problem.ts`) and `LoadNotice.svelte`: the student home, team tab, match timer, notebook (student and mentor), the table board and the mentor's team drill-in each used to turn a failed read into `?? []`, so a dropped connection looked like an empty team, and a blank notebook invited a child to write it again. The notice is plain words, a "Try again" button through `safeInvalidateAll`, and nothing from the database.
- **Refused match runs.** `MatchTimer` takes `failed` and `onDismissFailure`; the student match page passes the queue's refusals and drops a refused run from its optimistic list, where it used to stay for good. The match-timer harness has an "A refused run" switch.
- **Run times in the season's zone.** `MatchTimer`'s run list used the device's (on the server, UTC) clock, the same defect the parent page had. It now uses `formatShortDate` and `formatTime`.
- **`tests/no-dashes.test.ts` failed on main.** The file was written with the dash codepoints literal, which the round-one run did not see because the file was not yet tracked. They are escaped now, and the test caught its own file, which is the proof it bites.

### Measured

- `svelte-check`: 0 errors, 0 warnings.
- `entity-operations`: a new case reproduces the defect (after a middle delete, moving the lower phase up answers "already first"), closes the gap as the mentor through the real grant, checks the ordinals are 1..n, and then the swap succeeds; a second case shows a student's renumber touches no row (the service read shows the ordinal unchanged). 19 of 19 in that file and `phase-order`.
- New pure tests: `phase-order` (5, including every write landing on a free slot), `load-problem` (3, rendering the real `LoadNotice` through `svelte/server`).
- Full suite: 708 passed, 21 failed, 8 skipped before the dash fix; the 21 were the 20 storage tests (no storage container here, as in round one) and `no-dashes` itself. Pure project after the fix: 372 of 372.
- Browser, 375px, the real `MatchTimer` in its harness: the refused-run banner renders, its OK button is 52.9 by 44, and OK removes it. 0px overflow and no console errors on the match timer, student screen and notebook harnesses at 375 and 1440.

### Not verified

- `LoadNotice` was not seen on a real failing load; the loads were read, not broken on purpose against the stack.
- The phase change in the browser, against a signed-in mentor.
