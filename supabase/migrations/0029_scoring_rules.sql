-- 0029_scoring_rules.sql
--
-- THE PRACTICE SCORE COULD SAY THINGS A REFEREE NEVER WOULD. Checked against
-- the 2026-27 BIOGLOW Robot Game Rulebook (p.8 to p.12) and the Challenge
-- Updates of 2026-10-14, which change no point value:
--
--   1. ONE-TIME LINES COULD BE COUNTED UP TO 20 TIMES. The mat screen shows a
--      quantity stepper on every line, and the price trigger multiplied by
--      it, so "vine touching the mat" could be 600 points. Only the per-item
--      lines are counted more than once: M02's seeds, M06's leaf fragments,
--      and M14's seeds and their bonus. Those lines now carry "each": true;
--      every other line is scored once.
--   2. M05 IS EITHER/OR. A root is partly extended (10) or completely
--      extended (20), never both. Both lines now carry "group": "extent", and
--      a run may hold only one line of a group in a mission.
--   3. EQUIPMENT INSPECTION AND PRECISION TOKENS WERE NOT IN THE TOTAL. The
--      rulebook adds 20 for inspection and up to 50 for tokens kept; the app
--      described both (src/lib/content/missions.ts MATCH_BASICS) and counted
--      neither. A run now records `inspection_passed` and `tokens_left`, and
--      its points include them. `tokens_left` null means "not recorded" and
--      scores nothing, so every run logged before this file keeps its total.
--
-- The token table is written twice, here and in MATCH_BASICS, because one is
-- SQL and one is the screen. tests/match-runs.test.ts prices every token
-- count through this function and compares it with MATCH_BASICS, so the two
-- cannot drift quietly.
--
-- Applied by the Supabase CLI (`supabase db push`), after 0028.
--
-- TO UNDO
--   drop trigger if exists match_runs_match_wide_points on public.match_runs;
--   drop function if exists public._match_runs_match_wide();
--   -- re-run 0015 section 4 (_match_run_scores_price, _match_runs_total)
--   drop function if exists public._match_wide_points(boolean, smallint);
--   alter table public.match_runs drop column if exists inspection_passed, drop column if exists tokens_left;
--   -- and re-run 0011's mission seed to drop "each" and "group" from scoring.

-- ---------------------------------------------------------------------------
-- 1 and 2. The mission data.
-- ---------------------------------------------------------------------------
update public.missions set scoring = jsonb_set(scoring, '{0,each}', 'true') where code in ('M02', 'M06');
update public.missions set scoring = jsonb_set(jsonb_set(scoring, '{0,each}', 'true'), '{1,each}', 'true') where code = 'M14';
update public.missions set scoring = jsonb_set(jsonb_set(scoring, '{0,group}', '"extent"'), '{1,group}', '"extent"') where code = 'M05';

do $$
begin
	if (select count(*) from public.missions m, jsonb_array_elements(m.scoring) l where l ? 'each') <> 4 then
		raise exception '0029 refuses: expected four per-item lines.';
	end if;
	if (select count(*) from public.missions m, jsonb_array_elements(m.scoring) l where l ->> 'group' = 'extent') <> 2 then
		raise exception '0029 refuses: expected M05''s two lines in one group.';
	end if;
end;
$$;

-- The price trigger: 0015's, plus the two rules above.
create or replace function public._match_run_scores_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_line jsonb;
	v_name text;
	v_scoring jsonb;
begin
	select m.scoring -> new.line_index, m.name, m.scoring into v_line, v_name, v_scoring
	from public.missions m
	where m.id = new.mission_id;

	if v_name is null then
		raise exception 'That mission is not in this season''s mission list.';
	end if;
	if v_line is null then
		raise exception '% does not have a scoring line number %.', v_name, new.line_index;
	end if;
	if new.quantity > 1 and coalesce((v_line ->> 'each')::boolean, false) is false then
		raise exception '% scores "%" once, not % times.', v_name, v_line ->> 'label', new.quantity;
	end if;
	if v_line ? 'group' and exists (
		select 1
		from public.match_run_scores s
		where s.run_id = new.run_id
			and s.mission_id = new.mission_id
			and s.line_index <> new.line_index
			and v_scoring -> s.line_index ->> 'group' = v_line ->> 'group'
	) then
		raise exception '% scores one of those lines, not both.', v_name;
	end if;

	new.points := new.quantity * coalesce((v_line ->> 'points')::integer, 0);
	return new;
end;
$$;
revoke all on function public._match_run_scores_price() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Inspection and tokens.
-- ---------------------------------------------------------------------------
alter table public.match_runs
	add column if not exists inspection_passed boolean not null default false,
	add column if not exists tokens_left smallint check (tokens_left is null or tokens_left between 0 and 6);

comment on column public.match_runs.inspection_passed is
	'Everything fit in one launch area under 12 in. Worth 20 (rulebook p.8).';
comment on column public.match_runs.tokens_left is
	'Precision tokens still on hand at the end of the run, 0 to 6; null means not recorded and scores nothing (rulebook p.8).';

create or replace function public._match_wide_points(p_inspection boolean, p_tokens smallint)
returns integer
language sql
immutable
set search_path = ''
as $$
	select (case when p_inspection then 20 else 0 end)
		+ (case p_tokens when 6 then 50 when 5 then 50 when 4 then 35 when 3 then 25
		                 when 2 then 15 when 1 then 10 else 0 end);
$$;
revoke all on function public._match_wide_points(boolean, smallint) from public, anon, authenticated;

create or replace function public._match_runs_total()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_run uuid;
begin
	if tg_op = 'DELETE' then
		v_run := old.run_id;
	else
		v_run := new.run_id;
	end if;

	update public.match_runs r
	set points = coalesce(
		(select sum(s.points)::integer from public.match_run_scores s where s.run_id = v_run),
		0
	) + public._match_wide_points(r.inspection_passed, r.tokens_left)
	where r.id = v_run;

	return null;
end;
$$;
revoke all on function public._match_runs_total() from public, anon, authenticated;

-- The run's own two answers price it directly, on insert and when corrected.
create or replace function public._match_runs_match_wide()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
	if tg_op = 'INSERT' then
		new.points := public._match_wide_points(new.inspection_passed, new.tokens_left);
	elsif new.inspection_passed is distinct from old.inspection_passed
		or new.tokens_left is distinct from old.tokens_left then
		new.points := coalesce(
			(select sum(s.points)::integer from public.match_run_scores s where s.run_id = new.id),
			0
		) + public._match_wide_points(new.inspection_passed, new.tokens_left);
	end if;
	return new;
end;
$$;
revoke all on function public._match_runs_match_wide() from public, anon, authenticated;

drop trigger if exists match_runs_match_wide_points on public.match_runs;
create trigger match_runs_match_wide_points
	before insert or update on public.match_runs
	for each row execute function public._match_runs_match_wide();

grant insert (inspection_passed, tokens_left) on public.match_runs to authenticated;
grant update (inspection_passed, tokens_left) on public.match_runs to authenticated;
