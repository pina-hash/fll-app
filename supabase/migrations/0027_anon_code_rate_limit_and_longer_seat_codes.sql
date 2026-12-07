-- 0027_anon_code_rate_limit_and_longer_seat_codes.sql
--
-- THE TWO ANON DOORS THAT TAKE A CODE COULD BE ASKED AS OFTEN AS ANYONE
-- LIKED. `team_login_roster(join_code)` answers a team's roster of first
-- names to whoever holds its 6-character code, and `student_claim_seat`
-- hands a working student account on a team to whoever holds a live
-- 6-character seat code. Both are drawn from 32 symbols, so each space is
-- about 1.07 billion codes, and neither function counted a wrong guess. A
-- script at a few hundred calls a second walks into a team in days. Worse,
-- the seat door said "That is your team code" when a guess matched a TEAM
-- code, which made it an oracle for the roster door.
--
-- Applied by the Supabase CLI (`supabase db push`), after 0026.
--
-- WHAT THIS FILE DOES.
--   1. Records every wrong code at either door in `anon_code_failures`,
--      keyed by a hash of the caller's address (never the address itself).
--   2. Refuses both doors to a caller with 40 wrong codes in 10 minutes, and
--      to everybody once the whole site has 400 in 10 minutes. The second
--      limit is the one that holds when an attacker rotates the forwarded
--      address header: it bounds the guess rate at ~57,600 a day, which puts
--      a team code out of reach for years and an 8-character seat code out
--      of reach for good. A room of twenty children mistyping comes nowhere
--      near either.
--   3. A WRONG CODE MUST BE RECORDED, AND A RAISE WOULD ROLL THE RECORD BACK.
--      So the not-found path of each door now RETURNS instead of raising:
--      the roster door returns null (as it always has for a miss), and the
--      seat door returns {"error": "<sentence>"}, which the login page shows.
--      Every other refusal in the seat door still raises; each of them needs
--      a real code to reach.
--   4. New seat codes are 8 characters. Codes already printed keep working:
--      the column takes 6 or 8.
--
-- TO UNDO
--   drop function if exists public._anon_code_gate();
--   drop function if exists public._anon_code_failed();
--   drop table if exists public.anon_code_failures;  -- takes its policy with it
--   drop function if exists public._anon_code_caller();
--   -- then re-run sections 3 and 8 of 0019 (team_login_roster,
--   -- student_claim_seat, _generate_claim_code) to restore the old bodies,
--   -- and, only once no 8-character code is live:
--   -- alter table public.student_claim_codes alter column code type char(6);

-- ---------------------------------------------------------------------------
-- 1. The record of wrong codes.
-- ---------------------------------------------------------------------------
create table if not exists public.anon_code_failures (
	id bigint generated always as identity primary key,
	caller_hash text not null,
	failed_at timestamptz not null default now()
);
create index if not exists anon_code_failures_failed_at_idx on public.anon_code_failures (failed_at);
create index if not exists anon_code_failures_caller_idx on public.anon_code_failures (caller_hash, failed_at);

revoke all on public.anon_code_failures from anon, authenticated;
grant all on public.anon_code_failures to service_role;
alter table public.anon_code_failures enable row level security;
-- Deny-all, said out loud: this chain treats RLS with no policy as a bug,
-- so the "nobody" here is a policy rather than an absence.
drop policy if exists "nobody reads wrong codes" on public.anon_code_failures;
create policy "nobody reads wrong codes" on public.anon_code_failures
	for select to authenticated using (false);
comment on table public.anon_code_failures is
	'Wrong codes typed at the two anon code doors, by hashed caller address. Read and written only inside those doors (0027).';

-- The caller, as PostgREST forwards it. Hashed so the table never holds an
-- address. A missing header lands everyone in one bucket, which only makes
-- the per-caller limit stricter.
create or replace function public._anon_code_caller()
returns text
language sql
stable
set search_path = ''
as $$
	select md5(coalesce(
		nullif(btrim((h ->> 'cf-connecting-ip')), ''),
		nullif(btrim((h ->> 'x-real-ip')), ''),
		nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''),
		'unknown'
	))
	from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json as h) x;
$$;
revoke all on function public._anon_code_caller() from public, anon, authenticated;

-- Raises when this caller, or the whole site, has had too many wrong codes
-- lately. Called first by both doors, before anything is looked up.
create or replace function public._anon_code_gate()
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
	v_caller text := public._anon_code_caller();
	v_mine integer;
	v_all integer;
begin
	select count(*) filter (where f.caller_hash = v_caller), count(*)
	into v_mine, v_all
	from public.anon_code_failures f
	where f.failed_at > now() - interval '10 minutes';

	if v_mine >= 40 or v_all >= 400 then
		raise exception 'Too many wrong codes. Wait ten minutes, then try again, or ask a mentor.';
	end if;
end;
$$;
revoke all on function public._anon_code_gate() from public, anon, authenticated;

-- Writes one wrong code down, and sweeps anything older than a day so the
-- table stays the size of a day.
create or replace function public._anon_code_failed()
returns void
language sql
volatile
set search_path = ''
as $$
	delete from public.anon_code_failures where failed_at < now() - interval '1 day';
	insert into public.anon_code_failures (caller_hash) values (public._anon_code_caller());
$$;
revoke all on function public._anon_code_failed() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The roster door. Same answer as 0019 for a hit; a miss is recorded.
--    Now plpgsql and volatile, because it writes.
-- ---------------------------------------------------------------------------
create or replace function public.team_login_roster(p_join_code text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
	v_team public.teams%rowtype;
begin
	perform public._anon_code_gate();

	select t.* into v_team
	from public.teams t
	where t.join_code = upper(btrim(coalesce(p_join_code, '')))
		and t.archived_at is null;

	if not found then
		perform public._anon_code_failed();
		return null;
	end if;

	return jsonb_build_object(
		'team_id', v_team.id,
		'team_name', v_team.name,
		'short_name', v_team.short_name,
		'join_code', v_team.join_code,
		'size_cap', public.team_size_cap(),
		'roster_size', (
			select count(*) from public.students s
			where s.team_id = v_team.id and s.deactivated_at is null
		),
		'roster_full', (
			select count(*) from public.students s
			where s.team_id = v_team.id and s.deactivated_at is null
		) >= public.team_size_cap(),
		'students', coalesce((
			select jsonb_agg(
				jsonb_build_object(
					'first_name', s.first_name,
					'last_initial', s.last_initial,
					'slug', s.slug
				)
				order by s.first_name, s.last_initial, s.slug
			)
			from public.students s
			where s.team_id = v_team.id and s.deactivated_at is null
		), '[]'::jsonb)
	);
end;
$$;
revoke all on function public.team_login_roster(text) from public;
grant execute on function public.team_login_roster(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Longer seat codes for every card printed from now on.
-- ---------------------------------------------------------------------------
alter table public.student_claim_codes alter column code type text;
alter table public.student_claim_codes drop constraint if exists student_claim_codes_code_shape;
alter table public.student_claim_codes add constraint student_claim_codes_code_shape
	check (code ~ '^[A-HJ-NP-Z2-9]{6}([A-HJ-NP-Z2-9]{2})?$');

drop function if exists public._generate_claim_code();
create function public._generate_claim_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
	v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	v_bytes bytea := extensions.gen_random_bytes(8);
	v_code text := '';
	v_i int;
begin
	for v_i in 0..7 loop
		v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % 32) + 1, 1);
	end loop;
	return v_code;
end;
$$;
revoke all on function public._generate_claim_code() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. The seat door. 0019's body, with the gate first and the not-found path
--    returning {"error": ...} so the miss is recorded.
-- ---------------------------------------------------------------------------
create or replace function public.student_claim_seat(
	p_claim_code text,
	p_first_name text,
	p_last_initial text,
	p_grade smallint,
	p_pin text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_code text := upper(btrim(coalesce(p_claim_code, '')));
	v_claim public.student_claim_codes%rowtype;
	v_team public.teams%rowtype;
	v_first text := btrim(coalesce(p_first_name, ''));
	v_initial text := upper(btrim(coalesce(p_last_initial, '')));
	v_cap integer := public.team_size_cap();
	v_active integer;
	v_base text;
	v_slug text;
	v_n int := 1;
	v_auth_id uuid := gen_random_uuid();
	v_student_id uuid;
	v_email text;
begin
	perform public._anon_code_gate();

	select c.* into v_claim
	from public.student_claim_codes c
	where c.code = v_code
	for update;

	if not found then
		-- RETURNED, NOT RAISED, so the wrong code stays written down (0027).
		-- The team-code hint stays: it costs a guess like any other miss.
		perform public._anon_code_failed();
		if exists (select 1 from public.teams t where t.join_code = v_code) then
			return jsonb_build_object('error', 'That is your team code, not your seat code. Your seat code is on the card a mentor gave you.');
		end if;
		return jsonb_build_object('error', 'That seat code does not work. Check the card a mentor gave you.');
	end if;

	if v_claim.voided_at is not null then
		raise exception 'That seat code was cancelled. Ask a mentor for a new card.';
	end if;
	if v_claim.claimed_at is not null then
		raise exception 'That seat code has already been used. Ask a mentor for a new card.';
	end if;

	select t.* into v_team
	from public.teams t
	where t.id = v_claim.team_id and t.archived_at is null
	for update;
	if not found then
		raise exception 'That team is not here any more. Ask a mentor.';
	end if;

	if length(v_first) not between 1 and 40 then
		raise exception 'Type your first name.';
	end if;
	if v_initial !~ '^[A-Z]$' then
		raise exception 'Type the first letter of your last name.';
	end if;
	if p_grade is null or p_grade not between 1 and 12 then
		raise exception 'Pick your grade.';
	end if;
	if coalesce(p_pin, '') !~ '^[0-9]{6}$' then
		raise exception 'A PIN is exactly 6 numbers.';
	end if;

	-- Belt and braces, the way student_self_enroll and student_move_team do
	-- it: the trigger beneath this would refuse anyway, but the sentence a
	-- child reads should name the team rather than the rule. Counted under
	-- the same advisory lock the trigger takes.
	perform pg_advisory_xact_lock(hashtext('public.students.team_cap'), hashtext(v_team.id::text));
	select count(*) into v_active
	from public.students s
	where s.team_id = v_team.id and s.deactivated_at is null;
	if v_active >= v_cap then
		raise exception 'Everybody on % has already signed in. Ask a mentor which team you are on.', v_team.name;
	end if;

	v_base := public._student_slug_base(v_first, v_initial);
	if v_base = '' then
		raise exception 'That name has no letters or numbers to build a login from.';
	end if;
	v_slug := v_base;
	while exists (select 1 from public.students s where s.team_id = v_team.id and s.slug = v_slug) loop
		v_n := v_n + 1;
		v_slug := v_base || v_n::text;
	end loop;
	v_email := public._student_email(v_team.join_code, v_slug);

	-- SPEND THE SEAT FIRST. See the header: marking the code claimed hands
	-- the seat to the student about to be inserted, rather than asking the
	-- cap to hold seven for one statement. Both halves of the claim are
	-- written together, because the check constraint says a claim always
	-- names its student; the composite foreign key is deferred, so naming a
	-- student who is two statements away is legal until commit.
	v_student_id := gen_random_uuid();
	update public.student_claim_codes
	set claimed_at = now(), claimed_student_id = v_student_id
	where id = v_claim.id;

	perform set_config('fll.creating_student', 'on', true);

	insert into auth.users (
		instance_id, id, aud, role, email, encrypted_password,
		email_confirmed_at, invited_at,
		confirmation_token, confirmation_sent_at,
		recovery_token, email_change_token_new, email_change,
		email_change_token_current, email_change_confirm_status,
		phone_change, phone_change_token, reauthentication_token,
		raw_app_meta_data, raw_user_meta_data,
		is_super_admin, is_sso_user, is_anonymous, created_at, updated_at
	) values (
		'00000000-0000-0000-0000-000000000000', v_auth_id, 'authenticated', 'authenticated',
		v_email, extensions.crypt(p_pin, extensions.gen_salt('bf', 10)),
		now(), null,
		'', null,
		'', '', '',
		'', 0,
		'', '', '',
		jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
		jsonb_build_object('first_name', v_first, 'last_initial', v_initial),
		false, false, false, now(), now()
	);

	insert into auth.identities (
		id, user_id, provider_id, provider, identity_data,
		last_sign_in_at, created_at, updated_at
	) values (
		gen_random_uuid(), v_auth_id, v_auth_id::text, 'email',
		jsonb_build_object('sub', v_auth_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
		null, now(), now()
	);

	insert into public.students (id, team_id, first_name, last_initial, grade, slug, auth_user_id)
	values (v_student_id, v_team.id, v_first, v_initial, p_grade, v_slug, v_auth_id);

	perform set_config('fll.creating_student', 'off', true);

	return jsonb_build_object(
		'student_id', v_student_id,
		'team_id', v_team.id,
		'team_name', v_team.name,
		'short_name', v_team.short_name,
		'join_code', v_team.join_code,
		'first_name', v_first,
		'last_initial', v_initial,
		'slug', v_slug,
		'email', v_email
	);
end;
$$;

revoke all on function public.student_claim_seat(text, text, text, smallint, text) from public;
grant execute on function public.student_claim_seat(text, text, text, smallint, text) to anon;
