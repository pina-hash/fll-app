/**
 * CLOSING THE GAP A DELETED PHASE LEAVES.
 *
 * `meeting_phase_reorder` (0020) swaps a phase with the one at EXACTLY
 * ordinal +/- 1, and the console's arrows look for the same thing. Deleting
 * phase 2 of 1, 2, 3 left 1 and 3, and from then on those two could never
 * swap: both arrows were disabled and the function would have said "already
 * first". Closing the gap on this side needs no migration, because a mentor
 * may already update `ordinal` directly (0006's column grant and policy).
 *
 * The plan moves each phase DOWN into the first free slot, lowest first, so
 * every target is empty when it is written and the unique (meeting_id,
 * ordinal) constraint never sees a collision mid-way.
 */
export interface OrderedPhase {
	id: string;
	ordinal: number;
}

export function compactionPlan(phases: readonly OrderedPhase[]): OrderedPhase[] {
	return [...phases]
		.sort((a, b) => a.ordinal - b.ordinal)
		.map((p, i) => ({ id: p.id, from: p.ordinal, ordinal: i + 1 }))
		.filter((p) => p.from !== p.ordinal)
		.map(({ id, ordinal }) => ({ id, ordinal }));
}

/** Writes one phase's ordinal and returns the rows it touched. */
export type SetOrdinal = (
	id: string,
	ordinal: number
) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

/**
 * Applies the plan, one row at a time, in order. Stops at the first refusal
 * and says so; what landed before it is still a valid, gap-smaller order.
 */
export async function closePhaseGaps(
	setOrdinal: SetOrdinal,
	phases: readonly OrderedPhase[]
): Promise<{ error: string | null; moved: number }> {
	let moved = 0;
	for (const step of compactionPlan(phases)) {
		const { data, error } = await setOrdinal(step.id, step.ordinal);
		if (error) return { error: error.message, moved };
		if (!data || data.length === 0) return { error: 'The phases could not be renumbered.', moved };
		moved++;
	}
	return { error: null, moved };
}
