/**
 * Tiny pointer-based drag & drop (works with mouse, pen and touch, unlike
 * HTML5 DnD). Usage:
 *
 *   <div {@attach draggable({ payload, label, color })}>…</div>
 *   <section {@attach dropzone({ accepts, ondrop, id })}>…</section>
 *   <DragGhost />   (once per page)
 *
 * A drag starts after the pointer moved a few px, so clicks still work.
 */
import type { Attachment } from 'svelte/attachments';

export interface DragPayload {
	type: string;
	[key: string]: unknown;
}

interface DragState {
	payload: DragPayload;
	label: string;
	color?: string;
	x: number;
	y: number;
	/** Drop zone currently under the pointer. */
	over: string | null;
	/** Pointer position relative to the zone, 0..1 horizontally. */
	overX: number;
}

interface Zone {
	id: string;
	el: HTMLElement;
	accepts: (p: DragPayload) => boolean;
	ondrop: (p: DragPayload, e: { x: number; y: number; rect: DOMRect }) => void;
}

export const drag = $state<{ current: DragState | null }>({ current: null });
const zones = new Map<string, Zone>();

let zoneSeq = 0;

export function draggable(opts: () => { payload: DragPayload; label: string; color?: string; disabled?: boolean }): Attachment<HTMLElement> {
	return (el) => {
		let start: { x: number; y: number; id: number } | null = null;

		function down(e: PointerEvent) {
			if (e.button !== 0 || opts().disabled) return;
			const t = e.target as HTMLElement;
			if (t.closest('input, textarea, [contenteditable="true"], [data-nodrag]')) return;
			start = { x: e.clientX, y: e.clientY, id: e.pointerId };
			window.addEventListener('pointermove', move);
			window.addEventListener('pointerup', up);
			window.addEventListener('pointercancel', cancel);
		}

		function move(e: PointerEvent) {
			if (!start || e.pointerId !== start.id) return;
			if (!drag.current) {
				if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
				const o = opts();
				drag.current = { payload: o.payload, label: o.label, color: o.color, x: e.clientX, y: e.clientY, over: null, overX: 0 };
				el.setAttribute('data-dragging', '');
				document.body.style.userSelect = 'none';
			}
			e.preventDefault();
			drag.current.x = e.clientX;
			drag.current.y = e.clientY;
			const z = zoneAt(e.clientX, e.clientY, drag.current.payload);
			drag.current.over = z?.id ?? null;
			if (z) {
				const r = z.el.getBoundingClientRect();
				drag.current.overX = (e.clientX - r.left) / r.width;
			}
		}

		function up(e: PointerEvent) {
			if (drag.current) {
				const z = zoneAt(e.clientX, e.clientY, drag.current.payload);
				const payload = drag.current.payload;
				if (z) z.ondrop(payload, { x: e.clientX, y: e.clientY, rect: z.el.getBoundingClientRect() });
				// Swallow the click that follows a drag.
				el.addEventListener('click', stop, { capture: true, once: true });
				setTimeout(() => el.removeEventListener('click', stop, true), 0);
			}
			cancel();
		}
		const stop = (ev: Event) => {
			ev.stopPropagation();
			ev.preventDefault();
		};

		function cancel() {
			start = null;
			drag.current = null;
			el.removeAttribute('data-dragging');
			document.body.style.userSelect = '';
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', up);
			window.removeEventListener('pointercancel', cancel);
		}

		el.style.touchAction = 'none';
		el.addEventListener('pointerdown', down);
		return () => {
			cancel();
			el.removeEventListener('pointerdown', down);
		};
	};
}

export function dropzone(opts: () => Omit<Zone, 'el' | 'id'> & { id?: string }): Attachment<HTMLElement> {
	return (el) => {
		const id = opts().id ?? `z${++zoneSeq}`;
		zones.set(id, {
			id,
			el,
			accepts: (p) => opts().accepts(p),
			ondrop: (p, e) => opts().ondrop(p, e)
		});
		el.dataset.dropzone = id;
		return () => {
			zones.delete(id);
		};
	};
}

function zoneAt(x: number, y: number, p: DragPayload): Zone | null {
	// Innermost zone under the pointer that accepts the payload.
	let node = document.elementFromPoint(x, y) as HTMLElement | null;
	while (node) {
		const id = node.dataset?.dropzone;
		if (id) {
			const z = zones.get(id);
			if (z?.accepts(p)) return z;
		}
		node = node.parentElement;
	}
	return null;
}

/** True while something droppable on zone `id` is hovering it. */
export const isOver = (id: string) => drag.current?.over === id;
