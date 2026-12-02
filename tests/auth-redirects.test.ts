import { describe, expect, test } from 'vitest';
import { safeNext } from '../src/lib/auth/safe-next';
import { classifyPostgrest, isPermanent, refusalMessage } from '../src/lib/student/postgrest';

describe('safeNext: where sign-in may send somebody', () => {
	test('keeps same-origin paths, with their query', () => {
		expect(safeNext('/app/me')).toBe('/app/me');
		expect(safeNext('/app/tasks?team=2')).toBe('/app/tasks?team=2');
		expect(safeNext('/app/library/missions/M01#notes')).toBe('/app/library/missions/M01#notes');
	});

	test('refuses anything that could leave the site', () => {
		for (const raw of [
			'//evil.com',
			'/\\evil.com',
			'/\\/evil.com',
			'/\t/evil.com',
			'/\n/evil.com',
			'https://evil.com',
			'evil.com',
			'javascript:alert(1)',
			''
		]) {
			expect(safeNext(raw), JSON.stringify(raw)).toBe('/app');
		}
		expect(safeNext(null)).toBe('/app');
		expect(safeNext(undefined)).toBe('/app');
	});

	test('the fallback is configurable', () => {
		expect(safeNext('//x', '/login')).toBe('/login');
	});
});

describe('PostgREST errors in the write queue', () => {
	test('schema-cache and request errors are permanent, so they cannot jam the queue', () => {
		expect(isPermanent({ code: 'PGRST204' })).toBe(true);
		expect(isPermanent({ code: 'PGRST202' })).toBe(true);
		expect(isPermanent({ code: 'PGRST100' })).toBe(true);
		expect(classifyPostgrest({ code: 'PGRST204', message: 'no column' })).toEqual({
			message: 'This page is out of date. Reload it, then try again.'
		});
	});

	test('connection and expired-session errors stay transient', () => {
		expect(isPermanent({ code: 'PGRST000' })).toBe(false);
		expect(isPermanent({ code: 'PGRST003' })).toBe(false);
		expect(isPermanent({ code: 'PGRST301' })).toBe(false);
		expect(classifyPostgrest({ code: 'PGRST301', message: 'JWT expired' })).toBe('transient');
		expect(classifyPostgrest({ message: 'Failed to fetch' })).toBe('transient');
	});

	test('the SQLSTATE rules are unchanged', () => {
		expect(isPermanent({ code: '42501' })).toBe(true);
		expect(classifyPostgrest({ code: '23505' })).toBe('done');
		expect(classifyPostgrest(null)).toBe('done');
	});
});

describe('fetchPrincipal: an outage is not "no access"', async () => {
	const { fetchPrincipal, PrincipalUnavailable } = await import('../src/lib/auth/principal');
	const noWait = async () => {};
	const client = (answers: { data: unknown; error: { message: string } | null }[]) => {
		let i = 0;
		return { calls: () => i, rpc: async () => answers[Math.min(i++, answers.length - 1)] } as never;
	};
	const mentor = { kind: 'mentor', mentor_id: 'm1', display_name: 'Ms. M', email: 'm@boscotech.edu', is_admin: false };

	test('a blip that clears on retry still answers who it is', async () => {
		const c = client([{ data: null, error: { message: 'fetch failed' } }, { data: mentor, error: null }]);
		const p = await fetchPrincipal(c, noWait);
		expect(p?.kind).toBe('mentor');
	});

	test('a database that never answers THROWS, it does not answer nobody', async () => {
		const c = client([{ data: null, error: { message: 'fetch failed' } }]);
		await expect(fetchPrincipal(c, noWait)).rejects.toBeInstanceOf(PrincipalUnavailable);
	});

	test('a clean "nobody" is still null (the positive control for the line above)', async () => {
		const c = client([{ data: null, error: null }]);
		expect(await fetchPrincipal(c, noWait)).toBeNull();
	});
});

describe('what a child reads when the server says no', () => {
	test("this schema's own refusals (P0001) are shown as written", () => {
		expect(refusalMessage({ code: 'P0001', message: 'That phase has already run.' })).toBe(
			'That phase has already run.'
		);
	});

	test("the database's own text never reaches the screen", () => {
		const raw = [
			{ code: '42501', message: 'new row violates row-level security policy for table "tasks"' },
			{ code: '23503', message: 'insert or update on table "evidence" violates foreign key constraint' },
			{ code: '23514', message: 'new row for relation "match_runs" violates check constraint' },
			{ code: 'PGRST204', message: "Could not find the 'x' column of 'tasks' in the schema cache" },
			{ code: 'XX000', message: 'internal error in relation tasks' }
		];
		for (const e of raw) {
			const shown = refusalMessage(e);
			expect(shown).not.toMatch(/relation|policy|constraint|schema|table|column/i);
			expect(shown.length).toBeGreaterThan(10);
		}
	});
});
