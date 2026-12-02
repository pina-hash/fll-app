// tests/anon-code-limit.test.ts
//
// 0027: THE TWO ANON CODE DOORS COUNT WRONG CODES, AND STOP ANSWERING A CALLER
// WHO HAS TYPED TOO MANY. Both directions: a caller under the limit still
// gets a real team's roster; the same caller over it gets nothing, even for a
// real code; a different caller is untouched. Each caller here is a made-up
// address sent in the header the database reads first.

import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { Database } from '../src/lib/supabase/database.types';
import { LOCAL, RUN, cleanupRun, closeDb, createTeam, seedMentor, sql, type SeededTeam } from './db/harness';

function caller(ip: string) {
	return createClient<Database>(LOCAL.url, LOCAL.anonKey, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
		global: { headers: { 'cf-connecting-ip': ip } }
	});
}

const GUESSER = `guesser-${RUN}`;
const BYSTANDER = `bystander-${RUN}`;
let team: SeededTeam;

beforeAll(async () => {
	const mentor = await seedMentor('limit');
	team = await createTeam(mentor.client, 'Limit');
}, 60_000);

afterAll(async () => {
	await sql`delete from public.anon_code_failures where caller_hash in (md5(${GUESSER}), md5(${BYSTANDER}))`;
	await cleanupRun();
	await closeDb();
});

describe('wrong codes are counted per caller', () => {
	test('a miss is written down, hashed, never as the address', async () => {
		const { data, error } = await caller(GUESSER).rpc('team_login_roster', { p_join_code: 'ZZZZZZ' });
		expect(error).toBeNull();
		expect(data).toBeNull();
		const rows = await sql`select caller_hash from public.anon_code_failures where caller_hash = md5(${GUESSER})`;
		expect(rows).toHaveLength(1);
		const raw = await sql`select count(*)::int as n from public.anon_code_failures where caller_hash = ${GUESSER}`;
		expect(raw[0].n).toBe(0);
	});

	test('a hit is not counted, and a caller under the limit gets the roster', async () => {
		const { data, error } = await caller(GUESSER).rpc('team_login_roster', { p_join_code: team.joinCode });
		expect(error).toBeNull();
		expect((data as { team_id: string }).team_id).toBe(team.teamId);
		const rows = await sql`select 1 from public.anon_code_failures where caller_hash = md5(${GUESSER})`;
		expect(rows).toHaveLength(1);
	});

	test('a seat guess counts at the same door count', async () => {
		const { data, error } = await caller(GUESSER).rpc('student_claim_seat', {
			p_claim_code: 'ZZZZZZZZ',
			p_first_name: 'Guess',
			p_last_initial: 'G',
			p_grade: 6,
			p_pin: '123123'
		});
		expect(error).toBeNull();
		expect((data as { error?: string }).error).toMatch(/does not work/);
		const rows = await sql`select 1 from public.anon_code_failures where caller_hash = md5(${GUESSER})`;
		expect(rows).toHaveLength(2);
	});

	test('at 40 misses the caller is refused, even with a real code; another caller is not', async () => {
		await sql`
			insert into public.anon_code_failures (caller_hash)
			select md5(${GUESSER}) from generate_series(1, 38)`;

		const blocked = await caller(GUESSER).rpc('team_login_roster', { p_join_code: team.joinCode });
		expect(blocked.data).toBeNull();
		expect(blocked.error?.code).toBe('P0001');
		expect(blocked.error?.message).toMatch(/too many wrong codes/i);

		const seat = await caller(GUESSER).rpc('student_claim_seat', {
			p_claim_code: 'ZZZZZZZZ',
			p_first_name: 'Guess',
			p_last_initial: 'G',
			p_grade: 6,
			p_pin: '123123'
		});
		expect(seat.error?.message).toMatch(/too many wrong codes/i);

		const other = await caller(BYSTANDER).rpc('team_login_roster', { p_join_code: team.joinCode });
		expect(other.error).toBeNull();
		expect((other.data as { team_id: string }).team_id).toBe(team.teamId);
	});

	test('misses older than ten minutes no longer count', async () => {
		await sql`update public.anon_code_failures set failed_at = now() - interval '11 minutes' where caller_hash = md5(${GUESSER})`;
		const { data, error } = await caller(GUESSER).rpc('team_login_roster', { p_join_code: team.joinCode });
		expect(error).toBeNull();
		expect((data as { team_id: string }).team_id).toBe(team.teamId);
	});

	test('the table is closed to clients', async () => {
		const read = await caller(BYSTANDER).from('anon_code_failures' as never).select('*');
		expect(read.error).not.toBeNull();
	});
});
