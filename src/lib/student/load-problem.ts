/**
 * DID ANY PART OF THIS PAGE FAIL TO LOAD?
 *
 * Every load here reads several things at once and used to fold each failure
 * into `?? []`, so a dropped connection looked exactly like an empty team: no
 * tasks, no missions, a blank notebook a child would start writing again. A
 * page now asks this once over its results and shows `LoadNotice` when true.
 * The database's own words are never shown: they name tables.
 */
type Result = { error?: unknown } | null | undefined;

export function loadFailed(...results: Result[]): boolean {
	return results.some((r) => Boolean(r?.error));
}
