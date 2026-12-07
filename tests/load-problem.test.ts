import { describe, expect, test, vi } from 'vitest';

// The notice's retry goes through the app's router, which only exists inside
// SvelteKit; the render needs none of it.
vi.mock('../src/lib/student/refresh', () => ({ safeInvalidateAll: async () => {} }));
import { render } from 'svelte/server';
import { loadFailed } from '../src/lib/student/load-problem';
import LoadNotice from '../src/lib/student/LoadNotice.svelte';

describe('a page that did not fully load says so', () => {
	test('any read with an error marks the page as failed', () => {
		expect(loadFailed({ error: null }, { error: { message: 'fetch failed' } })).toBe(true);
		expect(loadFailed({ error: { code: 'PGRST301' } })).toBe(true);
	});

	test('clean reads, and reads that were never made, do not (the control)', () => {
		expect(loadFailed({ error: null }, { error: undefined }, null, undefined)).toBe(false);
		expect(loadFailed()).toBe(false);
	});

	test('the notice is an alert in plain words with a retry, and names the page', () => {
		const { body } = render(LoadNotice, { props: { what: 'the notebook' } });
		expect(body).toContain('role="alert"');
		expect(body).toContain('Some of the notebook did not load.');
		expect(body).toContain('Try again');
		expect(body).not.toMatch(/PGRST|relation|policy|supabase/i);
	});
});
