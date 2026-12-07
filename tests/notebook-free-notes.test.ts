import { describe, expect, test } from 'vitest';
import { NOTEBOOK_SECTIONS, isFreeNoteKey } from '../src/lib/content/notebook';

describe('an answer under a prompt that no longer exists is not lost', () => {
	test('a free note and an orphaned answer both list as free notes', () => {
		expect(isFreeNoteKey('robot_design', '')).toBe(true);
		expect(isFreeNoteKey('robot_design', 'rd-a-prompt-that-was-renamed')).toBe(true);
	});

	test('an answer to a current prompt stays under its prompt (the control)', () => {
		for (const section of NOTEBOOK_SECTIONS) {
			for (const prompt of section.prompts) {
				expect(isFreeNoteKey(section.id, prompt.key), `${section.id}/${prompt.key}`).toBe(false);
			}
		}
		expect(NOTEBOOK_SECTIONS.some((s) => s.prompts.length > 0)).toBe(true);
	});

	test("one section's prompt key filed under another section is a free note there", () => {
		const rd = NOTEBOOK_SECTIONS.find((s) => s.id === 'robot_design')!;
		const other = NOTEBOOK_SECTIONS.find((s) => s.id !== 'robot_design' && s.prompts.length > 0)!;
		expect(isFreeNoteKey(other.id, rd.prompts[0].key)).toBe(true);
	});
});
