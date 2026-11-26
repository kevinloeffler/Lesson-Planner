import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { requireUser } from '#lib/server/session.ts';
import { AiCallError, chat, checkGlobalLimits, logRequest, markFailed, resolveAi } from '#lib/server/ai.ts';

/**
 * Proxy to the user's own OpenAI-compatible endpoint (bring your own key).
 * The key never reaches the browser. Each task returns a list of strings
 * (or rows for `activities`) so the UI can turn them into post-its etc.
 */

type Task = 'brainstorm' | 'subtopics' | 'goal' | 'activities' | 'selection';

interface Body {
	task: Task;
	topic: string;
	subject?: string;
	level?: string;
	durationMin?: number;
	existing?: string[];
	mainTopic?: string;
	mainTopics?: { title: string; subtopics: string[] }[];
	goal?: string;
	block?: { title: string; minutes: number; content: string };
	/** For 'selection': all brainstorm terms. */
	notes?: string[];
	columns?: string[];
}

const SYSTEM =
	'Du bist eine erfahrene Lehrperson und Didaktikerin in der Schweiz. Du hilfst beim Planen einer Lektion. ' +
	'Schreibe auf Deutsch in Schweizer Rechtschreibung (ss statt ß). Antworte ausschliesslich mit gültigem JSON ohne Erklärungen.';

function context(b: Body) {
	return [
		`Thema: ${b.topic || '(noch kein Thema)'}`,
		b.subject && `Fach: ${b.subject}`,
		b.level && `Klasse/Gruppe: ${b.level}`,
		b.durationMin && `Dauer: ${b.durationMin} Minuten`
	]
		.filter(Boolean)
		.join('\n');
}

function prompt(b: Body): string {
	switch (b.task) {
		case 'brainstorm':
			return `${context(b)}

Brainstorming für die Lektionsplanung. Bereits notierte Begriffe: ${JSON.stringify(b.existing ?? [])}.
Ergänze 12 weitere, unterschiedliche Begriffe (Fachbegriffe, Aspekte, Beispiele, Fragen, Anknüpfungspunkte an die Lebenswelt), die noch nicht vorkommen.
Jeder Begriff höchstens 4 Wörter.
Antwortformat: {"items": ["…", "…"]}`;
		case 'subtopics':
			return `${context(b)}
Hauptthema: ${b.mainTopic}
Bereits gewählte Unterthemen: ${JSON.stringify(b.existing ?? [])}
Schlage 5 passende Unterthemen für dieses Hauptthema vor (je höchstens 5 Wörter), die noch nicht vorkommen.
Antwortformat: {"items": ["…"]}`;
		case 'goal':
			return `${context(b)}
Haupt- und Unterthemen: ${JSON.stringify(b.mainTopics ?? [])}
Formuliere 3 alternative Grobziele für diese Lektion. Jedes beginnt mit "Am Ende der Lektion können die Schülerinnen und Schüler …", ist ein einziger Satz und beschreibt ein überprüfbares Verhalten.
Antwortformat: {"items": ["…", "…", "…"]}`;
		case 'selection': {
			const given = b.mainTopics ?? [];
			const rule = given.length
				? `Die Lehrperson hat bereits diese Hauptthemen festgelegt (Titel und evtl. schon gewählte Unterthemen): ${JSON.stringify(given)}.
Behalte genau diese Hauptthemen in dieser Reihenfolge und übernimm ihre Titel unverändert. Ist ein Titel leer, gib ihm einen passenden kurzen Titel.
Ergänze jedes Hauptthema auf insgesamt 3–5 Unterthemen. Bereits gewählte Unterthemen bleiben erhalten und kommen zuerst. Füge keine weiteren Hauptthemen hinzu.`
				: `Bestimme 2–3 Hauptthemen und ordne jedem 3–5 Unterthemen zu.`;
			return `${context(b)}

Selektion nach dem Brainstorming. Begriffe aus dem Brainstorming: ${JSON.stringify(b.notes ?? [])}.
${rule}
Verwende für Titel und Unterthemen möglichst die Begriffe aus dem Brainstorming wörtlich. Eigene Begriffe nur, wenn etwas Wichtiges fehlt. Jeder Begriff höchstens 5 Wörter, kein Begriff doppelt.
Antwortformat: {"mainTopics": [{"title": "…", "subtopics": ["…"]}]}`;
		}
		case 'activities':
			return `${context(b)}
Grobziel: ${b.goal || '-'}
Abschnitt der Lektion: "${b.block?.title}" (${b.block?.minutes} Min.), Inhalt: ${b.block?.content || '-'}
Fülle für diesen Abschnitt die folgenden Spalten einer Unterrichtsplanung aus: ${JSON.stringify(b.columns ?? [])}.
Kurz und konkret, Stichworte statt Fliesstext.
Antwortformat: {"row": {"<Spaltenname>": "…"}}`;
	}
}

export const POST: RequestHandler = async ({ request, fetch }) => {
	const user = requireUser('api');
	const status = resolveAi(user.id);
	if (status.kind === 'none') {
		error(
			400,
			status.reason === 'blocked'
				? 'Die Schul-KI ist für dein Konto gesperrt. Du kannst in den Einstellungen einen eigenen API-Key hinterlegen.'
				: 'KI ist nicht eingerichtet. Hinterlege Endpunkt, Modell und API-Key in den Einstellungen.'
		);
	}

	const body = (await request.json()) as Body;
	if (!['brainstorm', 'subtopics', 'goal', 'activities', 'selection'].includes(body.task)) error(400, 'Unbekannte Aufgabe');

	if (status.kind === 'global') {
		const limited = checkGlobalLimits(user.id, status);
		if (limited) error(429, limited);
	}

	const logId = logRequest(user.id, body.task, status.kind);
	let content: string;
	try {
		content = await chat(
			status.endpoint,
			[
				{ role: 'system', content: SYSTEM },
				{ role: 'user', content: prompt(body) }
			],
			{ fetch }
		);
	} catch (e) {
		markFailed(logId);
		if (e instanceof AiCallError) error(e.status, e.message);
		throw e;
	}

	const parsed = parseJson(content);
	if (!parsed) {
		markFailed(logId);
		error(502, 'Die KI-Antwort war kein gültiges JSON. Versuche es nochmals.');
	}

	if (body.task === 'activities') {
		const row = parsed.row && typeof parsed.row === 'object' ? parsed.row : {};
		return json({ row: Object.fromEntries(Object.entries(row).map(([k, v]) => [k, String(v)])) });
	}
	if (body.task === 'selection') {
		const mainTopics = (Array.isArray(parsed.mainTopics) ? parsed.mainTopics : [])
			.filter((m: unknown) => m && typeof m === 'object')
			.map((m: { title?: unknown; subtopics?: unknown }) => ({
				title: String(m.title ?? '').trim(),
				subtopics: Array.isArray(m.subtopics) ? m.subtopics.map(String).map((s: string) => s.trim()).filter(Boolean) : []
			}));
		return json({ mainTopics });
	}
	const items = Array.isArray(parsed.items) ? parsed.items.map(String).filter(Boolean) : [];
	return json({ items });
};

/** Models sometimes wrap JSON in ``` fences or add prose; find the first object. */
function parseJson(s: string): Record<string, any> | null {
	const cleaned = s.replace(/```(?:json)?/g, '');
	const start = cleaned.indexOf('{');
	const end = cleaned.lastIndexOf('}');
	if (start < 0 || end <= start) return null;
	try {
		return JSON.parse(cleaned.slice(start, end + 1));
	} catch {
		return null;
	}
}
