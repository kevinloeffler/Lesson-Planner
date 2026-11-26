/** Optional `reasoning_effort` for OpenAI-compatible reasoning models. Empty = don't send it. */
export const REASONING_EFFORTS = [
	{ value: '', label: 'Standard (nicht mitsenden)' },
	{ value: 'none', label: 'Keine (none)' },
	{ value: 'minimal', label: 'Minimal (minimal)' },
	{ value: 'low', label: 'Niedrig (low)' },
	{ value: 'medium', label: 'Mittel (medium)' },
	{ value: 'high', label: 'Hoch (high)' }
] as const;

export type ReasoningEffort = (typeof REASONING_EFFORTS)[number]['value'];

export const parseReasoningEffort = (v: unknown): ReasoningEffort =>
	(REASONING_EFFORTS.find((e) => e.value === String(v ?? '').trim())?.value ?? '') as ReasoningEffort;
