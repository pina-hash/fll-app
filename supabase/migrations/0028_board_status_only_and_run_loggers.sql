-- 0028_board_status_only_and_run_loggers.sql
--
-- TWO WRITES THAT TRUSTED THE CALLER FURTHER THAN THEY MEANT TO.
--
-- 1. A BOARD DEVICE COULD REWRITE A TASK, NOT ONLY CLOSE IT. 0010 gave the
--    board's shared tablet an UPDATE policy on its own team's tasks so a
--    child can move a card to done. The column grant beneath it is the one
--    students and mentors share (0007: meeting, title, detail, role, status,
--    assignee), so the tablet could rename a task, move it to another
--    meeting or take a child's name off it. A board is a room device with no
--    person behind it, so it gets status and nothing else. A board signed in
--    as nobody but the board is told so in words.
--
-- 2. A RUN COULD NAME ANYONE AS ITS LOGGER. 0015's insert policy checks the
--    team, not `logged_by_student_id` or `logged_by_mentor_id`, so a student
--    could log a run "by" a teammate or "by" a mentor. Each named logger must
--    now be the caller; either may be left empty (the board logs with both
--    empty, as it always has).
--
-- Applied by the Supabase CLI (`supabase db push`), after 0027.
--
-- TO UNDO
--   drop trigger if exists tasks_board_status_only on public.tasks;
--   drop function if exists public._tasks_board_status_only();
--   drop policy if exists "mentors, the team and its board log match_runs" on public.match_runs;
--   create policy "mentors, the team and its board log match_runs" on public.match_runs
--     for insert to authenticated with check (
--       (select public.is_mentor())
--       or team_id = (select public.current_student_team_id())
--       or team_id = (select public.current_board_team_id()));

-- ---------------------------------------------------------------------------
-- 1. Board devices change status only.
-- ---------------------------------------------------------------------------
create or replace function public._tasks_board_status_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	-- A mentor or a signed-in student is a person; this rule is for the tablet.
	if public.is_mentor() or public.current_student_id() is not null then
		return new;
	end if;
	if public.current_board_team_id() is null then
		return new;
	end if;
	if new.title is distinct from old.title
		or new.detail is distinct from old.detail
		or new.role is distinct from old.role
		or new.meeting_id is distinct from old.meeting_id
		or new.assigned_student_id is distinct from old.assigned_student_id
		or new.evidence_required is distinct from old.evidence_required
	then
		raise exception 'The team board can only move a task. Sign in to change it.';
	end if;
	return new;
end;
$$;
revoke all on function public._tasks_board_status_only() from public, anon, authenticated;

-- Named to sort before tasks_close_stamp, so it judges the row the caller
-- sent rather than the stamped one.
drop trigger if exists tasks_board_status_only on public.tasks;
create trigger tasks_board_status_only
	before update on public.tasks
	for each row execute function public._tasks_board_status_only();

-- ---------------------------------------------------------------------------
-- 2. A run's logger is the caller.
-- ---------------------------------------------------------------------------
drop policy if exists "mentors, the team and its board log match_runs" on public.match_runs;
create policy "mentors, the team and its board log match_runs" on public.match_runs
	for insert to authenticated
	with check (
		((select public.is_mentor())
			or team_id = (select public.current_student_team_id())
			or team_id = (select public.current_board_team_id()))
		and (logged_by_student_id is null or logged_by_student_id = (select public.current_student_id()))
		and (logged_by_mentor_id is null or logged_by_mentor_id = (select public.current_mentor_id()))
	);
