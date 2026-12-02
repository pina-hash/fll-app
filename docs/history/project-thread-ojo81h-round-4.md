---
title: "Audit leftovers: wrong-code limit and 8-character seat codes, board tablets move tasks only, run loggers are the caller, and the practice score follows the rulebook"
date: 2026-12-02
branches: [claude/project-thread-ojo81h]
migrations: ["0027", "0028", "0029"]
subsystems: ["auth", "board", "match timer", "missions"]
---

Ledger 0008. Every change here needs its migration in production first, so this round is on the branch, not `main`.

### What changed

- **0027.** The two anon doors that take a code (`team_login_roster`, `student_claim_seat`) write each wrong code to `anon_code_failures`, hashed by caller address (Cloudflare's `cf-connecting-ip` first). A caller with 40 misses in 10 minutes is refused, and so is everyone once the site has 400. A miss now RETURNS instead of raising, because a raise would roll back the record: the roster door returns null as before, the seat door returns `{"error": ...}`, which the login page shows. New seat codes are 8 characters; printed 6-character cards still work. The test harness sends a per-run caller header so runs never inherit each other's misses.
- **0028.** A board tablet's update of a task may change status only (`tasks_board_status_only`). A run's `logged_by_student_id` and `logged_by_mentor_id` must each be empty or the caller.
- **0029.** Against the BIOGLOW rulebook (p.8 to p.12; the 2026-10-14 updates change no points): only M02, M06 and M14's lines are per item (`each`); every other line scores once, in the price trigger and on screen, where the stepper now shows only on per-item lines. M05's two lines are either/or (`group`). Runs record `inspection_passed` and `tokens_left`, and points include them (`_match_wide_points`, held equal to `matchWidePoints` by a test). Runs logged before keep their totals.

### Measured

- `npm test`: 733 pass, 8 skipped; the 20 failures are the storage tests, which need the storage container this sandbox cannot pull.
- Mutation: the pre-0028 logger policy turns 3 new tests red; disabling the board trigger turns 1 red. Both restored and green.
- Browser, `/dev/match-timer`: token buttons 61x44 at 375 (were 35 wide before the two-row layout), 127x44 at 1440, 0px overflow at both; ticking M05 "completely" clears "partially"; M05 has no stepper, seeds do.
- `svelte-check`: 0 errors, 0 warnings.

### Not verified

- Production. Nothing here is applied there; `supabase db push` needs the access token in Mr. Pina's `.env`.
- Which header Supabase's gateway forwards in production. The global limit holds even if every caller looks the same or spoofs a header.
- The M09 to M12 line grouping. The rulebook's p.11 text extracts interleaved, so the existing data was left as it is.

### Deferred

- M07's second bonus, and the maximum count of seeds and fragments, are not stated plainly in the text; the per-item stepper still stops at 20.
- The code generator's DRIVE correction sign waits for a hub test.
