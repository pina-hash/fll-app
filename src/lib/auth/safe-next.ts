/**
 * THE ONE RULE FOR WHERE A `next` PARAMETER MAY SEND SOMEBODY AFTER SIGN-IN.
 * The login screen and the Google callback both redirect to it, so both call
 * this rather than keeping a copy each.
 *
 * Same-origin paths only. Checking for a leading "//" was not enough: a
 * browser reads "/\\evil.com" as "//evil.com", so the value is resolved
 * against a throwaway origin and refused unless it stays on that origin.
 */
const PROBE = 'http://same.invalid';

export function safeNext(raw: string | null | undefined, fallback = '/app'): string {
	if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback;
	// Control characters (a tab or newline) are stripped by URL parsers and can
	// turn "/\t/evil.com" into "//evil.com".
	if (/[\u0000-\u001f\u007f]/.test(raw)) return fallback;
	let url: URL;
	try {
		url = new URL(raw, PROBE);
	} catch {
		return fallback;
	}
	if (url.origin !== PROBE) return fallback;
	return url.pathname + url.search + url.hash;
}
