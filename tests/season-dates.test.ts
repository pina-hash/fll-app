import { describe, expect, test } from 'vitest';
import { formatDay, formatLongDay, formatShortDate, formatTime } from '../src/lib/console/clock';

/**
 * The parent page is rendered on a UTC server and read in Los Angeles, so
 * every date and time it prints must come from the season's timezone, never
 * the machine running the code. These hold whatever TZ the test runs under.
 */
describe('season-timezone dates', () => {
	test('a bare attendance date is that calendar day, not the day before', () => {
		expect(formatShortDate('2026-09-11')).toBe('Sep 11');
		expect(formatDay('2026-09-11')).toBe('Fri, Sep 11');
		expect(formatLongDay('2026-09-11')).toBe('Friday, September 11');
	});

	test('a Friday 4:30 PM session reads as Friday 4:30 PM', () => {
		// 2026-12-04 16:30 PST is 2026-12-05 00:30 UTC.
		const start = '2026-12-05T00:30:00Z';
		expect(formatLongDay(start)).toBe('Friday, December 4');
		expect(formatShortDate(start)).toBe('Dec 4');
		expect(formatTime(start)).toBe('4:30 PM'.replace(' ', formatTime(start).includes(' ') ? ' ' : ' '));
	});

	test('empty and garbage give an empty string', () => {
		expect(formatLongDay(null)).toBe('');
		expect(formatShortDate('')).toBe('');
		expect(formatShortDate('not a date')).toBe('');
	});
});
