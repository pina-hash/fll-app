/**
 * A bottom sheet that behaves like a dialog for keyboard and VoiceOver users:
 * focus moves into it when it opens, Tab stays inside it, Escape closes it,
 * and focus goes back to whatever opened it when it closes. Touch users never
 * notice any of it; a child with a switch or a screen reader is no longer left
 * behind the scrim.
 */
const FOCUSABLE =
	'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function sheet(node: HTMLElement, close: () => void) {
	let onClose = close;
	const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

	const items = () => [...node.querySelectorAll<HTMLElement>(FOCUSABLE)];
	queueMicrotask(() => {
		if (!node.contains(document.activeElement)) items()[0]?.focus();
	});

	function onKey(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			onClose();
			return;
		}
		if (event.key !== 'Tab') return;
		const list = items();
		if (list.length === 0) return;
		const first = list[0];
		const last = list[list.length - 1];
		if (event.shiftKey && document.activeElement === first) {
			event.preventDefault();
			last.focus();
		} else if (!event.shiftKey && document.activeElement === last) {
			event.preventDefault();
			first.focus();
		}
	}
	node.addEventListener('keydown', onKey);

	return {
		update(next: () => void) {
			onClose = next;
		},
		destroy() {
			node.removeEventListener('keydown', onKey);
			if (opener?.isConnected) opener.focus();
		}
	};
}
