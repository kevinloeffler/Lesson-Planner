/** Client helper for /api/ai. Throws an Error with a German message on failure. */
export async function askAi<T = { items: string[] }>(payload: Record<string, unknown>): Promise<T> {
	const res = await fetch('/api/ai', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(payload)
	});
	if (!res.ok) {
		let msg = `Fehler ${res.status}`;
		try {
			msg = (await res.json()).message ?? msg;
		} catch {
			/* ignore */
		}
		throw new Error(msg);
	}
	return res.json();
}
