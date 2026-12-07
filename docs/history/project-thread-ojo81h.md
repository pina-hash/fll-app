---
title: "Audit pass: sign-in redirects, the board after sign-in, the parent page's dates, a refused write that hid a task, and a dozen mentor-console defects (code only, no migration)"
date: 2026-12-02
branches: [claude/project-thread-ojo81h, main]
migrations: []
subsystems: ["auth", "student runtime", "board", "parent page", "mentor console", "accessibility"]
---

### What changed

A read of every route found 28 candidate defects; these were fixed.

- **Open redirect closed.** `next` after sign-in accepted `/\evil.com`, which a browser reads as `//evil.com`. One rule now, `src/lib/auth/safe-next.ts`, used by the login screen and the Google callback (they each had a copy). The `/app` guard keeps the query string, "Not my team" keeps `next`, and a failed Google attempt keeps it too.
- **A database blip is no longer "your account is not active".** `fetchPrincipal` retries, then throws `PrincipalUnavailable`; the hook answers 503 for `/app` instead of sending the child to a page whose only button signs them out. Still fails closed.
- **Board sign-in reloads the page.** The queue, realtime watch and wake lock are set up at mount and only with a board signed in, so after sign-in every "Done" tap did nothing until a manual reload.
- **Refused writes are shown and undone.** The board shows refused writes instead of "Saved". On the student home a refused "Done", claim or check-in drops its optimistic overlay, so the task stops hiding.
- **Write queue.** A tap before IndexedDB opened was written nowhere and then overwritten by the load; `enqueue` now waits and `#load` merges. A page left before the queue started no longer leaves a second queue replaying (the notebook's `gone` pattern, copied to the board, home and match pages). PostgREST `PGRST1xx`/`PGRST2xx` are permanent, so a schema-cache error cannot jam the queue behind it as "No wifi" forever.
- **Parent page.** Dates and times are formatted in the season's zone (`formatLongDay`, `formatShortDate`, `formatTime` in `src/lib/console/clock.ts`). The page renders on a UTC server, so a 4:30 PM session read as 12:30 AM the next day in the HTML, and a bare attendance date as the day before. An ended session no longer appears twice. Two children with the same first name and initial no longer crash the roster.
- **Mentor console.** Task "Clear all" no longer snaps all four teams back on. The task meeting picker shows a window around today (it held only the 20 latest-dated sessions, all months away) and labels use the whole season. Meeting control opens on the next session, not the last of the season. The team page no longer throws away a rename in progress on every realtime refetch, and no longer carries PINs or an armed "board off" between teams. A refused role change puts the real holder back in the select. "Make the missing links" no longer re-issues a parent link a mentor turned off. Cleared blockers sort by when they were cleared. The live board queues a refetch that arrives mid-fetch. Mission notes say a plain sentence instead of database text, and the team picker leaves out archived teams. Notebook deletion times use the season's zone.
- **Accessibility.** The student screen's two sheets are real dialogs (`src/lib/student/sheet.ts`: focus moves in, Tab stays in, Escape closes, focus returns), and the hidden camera input is out of the tab order. `aria-pressed` on the notebook's section tabs and outcome buttons and the media topic chips; `aria-current` on the team links of the plan, codegen and notebook pages.
- **Writing rule.** `tests/no-dashes.test.ts` makes "no em or en dash in any tracked file" a test. The only dash in the repo was inside the test that checks for them.

### Measured

- `svelte-check`: 0 errors, 0 warnings (was 0 and 1: an unused `.unused` selector on `/volunteer`).
- Full suite on a local stack: 699 passed, 20 failed, 8 skipped (before: 687, 20, 8). The 20 are all `mat-image-roundtrip` and `planner-mat`, which need the storage container; it could not be pulled in this container (Docker Hub rate limit), so they failed identically before and after.
- New pure tests: `auth-redirects` (9), `season-dates` (3, also run under `TZ=UTC` and `TZ=Asia/Tokyo`), `no-dashes` (2).
- Browser, 375px: the stuck sheet takes focus, 12 Tabs stay inside, Escape closes and focus returns to the "I'M STUCK" button; the camera input is `tabindex=-1`, `aria-hidden`. Public pages: 0px horizontal overflow at 375 and 1440, no unnamed controls, no unlabeled inputs.
- `curl`: `/app/tasks?team=2` signed out redirects to `/login?next=%2Fapp%2Ftasks%3Fteam%3D2`; the callback with `next=/\evil.com` falls back to `/login?reason=failed`.

### Not verified

- The parent page and the board were not rendered against seeded data; the date fix is covered by `season-dates`, the board change by reading it.
- Nothing against the hosted project; no signed-in phone or iPad.

### Left for later

- Deleting a meeting phase leaves an ordinal gap that blocks reordering its neighbours; the fix touches `0020`'s reorder RPC, so it needs a migration.
- Load errors still read as empty screens on the match page, the notebook, the team board and the mentor board (`loadError` is computed but not shown).
- `MatchTimer` has no way to show a refused run.
