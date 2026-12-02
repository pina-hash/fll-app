import { describe, expect, test } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/**
 * CLAUDE.md "Writing": never an em dash or an en dash, in any tracked file.
 * The rule was a grep a session was asked to remember; this makes it a test.
 * The codepoints are escaped so this file cannot fail its own check.
 */
const DASH = /[\u2013\u2014]/;
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|otf|llsp3|zip)$/i;

describe('writing rule', () => {
	test('no tracked text file contains an em dash or an en dash', () => {
		const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
			.split('\0')
			.filter((f) => f && !BINARY.test(f));
		expect(files.length).toBeGreaterThan(50);
		const offenders: string[] = [];
		for (const f of files) {
			let text: string;
			try {
				text = readFileSync(f, 'utf8');
			} catch {
				continue;
			}
			const lines = text.split('\n');
			lines.forEach((line, i) => {
				if (DASH.test(line)) offenders.push(`${f}:${i + 1}`);
			});
		}
		expect(offenders).toEqual([]);
	});

	test('the check bites (positive control)', () => {
		expect(DASH.test('a \u2014 b')).toBe(true);
		expect(DASH.test('4:30\u20136:00')).toBe(true);
		expect(DASH.test('4:30-6:00')).toBe(false);
	});
});
