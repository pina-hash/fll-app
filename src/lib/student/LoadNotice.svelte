<script lang="ts">
	/**
	 * Shown when part of a page did not load. Plain words a nine-year-old can
	 * act on, one button that tries again, and nothing from the database.
	 */
	import { safeInvalidateAll } from './refresh';

	let { what = 'this page' }: { what?: string } = $props();
	let busy = $state(false);

	async function retry() {
		busy = true;
		await safeInvalidateAll();
		busy = false;
	}
</script>

<section class="ln" role="alert">
	<p class="ln__text">
		<strong>Some of {what} did not load.</strong> What you see may be missing things. Check the wifi, then try again.
	</p>
	<button class="btn btn--secondary" type="button" disabled={busy} onclick={retry}>
		{busy ? 'Trying' : 'Try again'}
	</button>
</section>

<style>
	.ln {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin: var(--space-3) 0;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--danger-text);
		border-radius: var(--radius-control);
		background: var(--surface-1);
	}
	.ln__text {
		margin: 0;
		flex: 1 1 14rem;
		color: var(--text-body);
	}
	.ln__text strong {
		color: var(--danger-text);
	}
</style>
