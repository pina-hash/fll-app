import { describe, expect, test } from 'vitest';
import { closePhaseGaps, compactionPlan } from '../src/lib/console/phase-order';

describe('closing the gap a deleted phase leaves', () => {
	test('a hole in the middle moves everything after it down by one', () => {
		expect(compactionPlan([{ id: 'a', ordinal: 1 }, { id: 'c', ordinal: 3 }, { id: 'd', ordinal: 4 }])).toEqual([
			{ id: 'c', ordinal: 2 },
			{ id: 'd', ordinal: 3 }
		]);
	});

	test('several holes, in any input order, land on 1..n lowest first', () => {
		const plan = compactionPlan([
			{ id: 'z', ordinal: 9 },
			{ id: 'x', ordinal: 2 },
			{ id: 'y', ordinal: 5 }
		]);
		expect(plan).toEqual([
			{ id: 'x', ordinal: 1 },
			{ id: 'y', ordinal: 2 },
			{ id: 'z', ordinal: 3 }
		]);
	});

	test('a plan with no holes needs no writes (the control)', () => {
		expect(compactionPlan([{ id: 'a', ordinal: 1 }, { id: 'b', ordinal: 2 }])).toEqual([]);
		expect(compactionPlan([])).toEqual([]);
	});

	test('every write lands on a slot that is free at that moment', () => {
		const phases = [1, 4, 5, 9, 10].map((o, i) => ({ id: `p${i}`, ordinal: o }));
		const taken = new Map(phases.map((p) => [p.ordinal, p.id]));
		for (const step of compactionPlan(phases)) {
			expect(taken.has(step.ordinal)).toBe(false);
			const from = phases.find((p) => p.id === step.id)!.ordinal;
			taken.delete(from);
			taken.set(step.ordinal, step.id);
		}
		expect([...taken.keys()].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
	});

	test('closePhaseGaps stops at the first refusal and says so', async () => {
		const writes: string[] = [];
		const result = await closePhaseGaps(
			async (id) => {
				writes.push(id);
				return id === 'c' ? { data: [], error: null } : { data: [{ id }], error: null };
			},
			[{ id: 'a', ordinal: 1 }, { id: 'b', ordinal: 3 }, { id: 'c', ordinal: 5 }, { id: 'd', ordinal: 7 }]
		);
		expect(writes).toEqual(['b', 'c']);
		expect(result.moved).toBe(1);
		expect(result.error).toMatch(/could not be renumbered/);
	});
});
