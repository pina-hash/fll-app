/**
 * How a PostgREST answer is classified for replay. Shared by the write queue
 * and the planner ops so the transient-versus-permanent rule (see
 * queue.svelte.ts's header) has exactly one implementation.
 */

/** Postgres says "you already have this row". For a replay that is success. */
export const DUPLICATE = '23505';

export type ApplyResult = 'done' | 'transient' | { message: string };

/**
 * A SQLSTATE from Postgres means the server decided; anything else is the wire.
 *
 * PostgREST's own codes are not SQLSTATEs, so they are sorted by group:
 * PGRST1xx (a malformed request) and PGRST2xx (a table, column or function
 * the schema cache does not have, which is what a schema change leaves
 * behind) will refuse every replay identically, so they are permanent.
 * PGRST0xx (cannot reach the database, the pool timed out) and PGRST3xx (the
 * session token expired or did not verify) heal on their own or after a
 * sign-in, so they stay transient. Before this, a PGRST204 at the head of the
 * queue jammed every op behind it and the screen said "No wifi" forever.
 */
export function isPermanent(error: { code?: string | null; message?: string } | null): boolean {
	const code = error?.code ?? '';
	if (/^PGRST[12]\d\d$/.test(code)) return true;
	return /^[0-9A-Z]{5}$/.test(code) && code !== DUPLICATE;
}

export function isDuplicate(error: { code?: string | null } | null): boolean {
	return error?.code === DUPLICATE;
}

/**
 * WHAT A CHILD READS WHEN THE SERVER SAYS NO.
 *
 * Every refusal this schema raises on purpose is `raise exception '...'`, which
 * arrives as P0001 with a sentence written for a person ("That phase has
 * already run."), so that one is shown as it is. Everything else is the
 * database's own text ("new row violates row-level security policy for table
 * tasks"), which names tables and means nothing to a nine-year-old, so it is
 * replaced by a plain sentence for its kind.
 */
export function refusalMessage(error: { code?: string | null; message?: string } | null): string {
	const code = error?.code ?? '';
	if (code === 'P0001' && error?.message) return error.message;
	if (code === '42501') return 'You are not allowed to change that. Ask a mentor.';
	if (code === '23503') return 'Something this needs was removed. Ask a mentor.';
	if (code.startsWith('PGRST')) return 'This page is out of date. Reload it, then try again.';
	if (code.startsWith('23') || code.startsWith('22')) return 'That did not fit the rules for it. Ask a mentor.';
	return 'The server turned this down. Ask a mentor.';
}

export function classifyPostgrest(
	error: { code?: string | null; message?: string } | null
): ApplyResult {
	if (!error) return 'done';
	if (isDuplicate(error)) return 'done';
	if (isPermanent(error)) return { message: refusalMessage(error) };
	return 'transient';
}
