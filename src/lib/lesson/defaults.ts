import type { LessonData, PlanColumn, NoteColor } from './types';

export const uid = () =>
	typeof crypto !== 'undefined' && 'randomUUID' in crypto
		? crypto.randomUUID().slice(0, 8)
		: Math.random().toString(36).slice(2, 10);

export const STEPS = [
	{
		n: 1,
		slug: 'thema',
		title: 'Thema',
		color: 'var(--s1)',
		lead: 'Benenne das Thema.',
		hint: 'Um was geht es?'
	},
	{
		n: 2,
		slug: 'brainstorming',
		title: 'Brainstorming',
		color: 'var(--s2)',
		lead: 'Notiere alle Wörter, so schnell wie möglich, die dir in den Sinn kommen.',
		hint: 'Ergänze danach deine Wörter, indem du im Internet zu diesem Thema recherchierst. Die Hälfte der Zeit wird für die Ermittlung des Inhalts verwendet.'
	},
	{
		n: 3,
		slug: 'selektion',
		title: 'Selektion',
		color: 'var(--s3)',
		lead: 'Bestimme 2–3 Hauptthemen aus dem Brainstorming.',
		hint: 'Definiere für jedes Hauptthema 3–5 Unterthemen. Ziehe Post-its auf die Hauptthemen.'
	},
	{
		n: 4,
		slug: 'grobziel',
		title: 'Grobziel definieren',
		color: 'var(--s4)',
		lead: 'Formuliere ein Grobziel, um eine erste Vorstellung der Lektion zu erhalten.',
		hint: 'Am Ende der Lektion kann …'
	},
	{
		n: 5,
		slug: 'zeitstrahl',
		title: 'Zeitstrahl erstellen',
		color: 'var(--s5)',
		lead: 'Mache eine Grobeinteilung der Lektion mit den ausgewählten Haupt- und Unterthemen.',
		hint: 'Berücksichtige schon jetzt Anfang und Ende. Chronologie und Zeitbedarf werden sichtbar.'
	},
	{
		n: 6,
		slug: 'planung',
		title: 'Lektionsplanung übertragen',
		color: 'var(--s6)',
		lead: 'Übertrage den Zeitstrahl in die Unterrichtsplanung.',
		hint: 'Überprüfe deine Lektion anschliessend anhand der drei Hauptkriterien.'
	}
] as const;

export const NOTE_COLORS: NoteColor[] = ['yellow', 'green', 'blue', 'pink', 'orange', 'violet'];

/** Colours for timeline blocks, taken from the step palette. */
export const BLOCK_COLORS = ['#f4d35e', '#8fd19e', '#8ec5ea', '#b9a3e3', '#f2a7a0', '#7fd1c9'];

export const DEFAULT_COLUMNS = (): PlanColumn[] => [
	{ id: 'zeit', label: 'Zeit', width: 0.7, role: 'time' },
	{ id: 'phase', label: 'Phase', width: 1, role: 'phase' },
	{ id: 'inhalt', label: 'Inhalt / Unterthemen', width: 2, role: 'content' },
	{ id: 'aktivitaet', label: 'Lehrer- & Schüleraktivität', width: 2.2 },
	{ id: 'sozialform', label: 'Sozialform', width: 1 },
	{ id: 'medien', label: 'Medien', width: 1 }
];

export function emptyLesson(): LessonData {
	return {
		version: 1,
		topic: { title: '', subject: '', level: '', date: '', durationMin: 45, notes: '' },
		brainstorm: { notes: [], timerStartedAt: null, timerSeconds: 5 * 60 },
		selection: { mainTopics: [] },
		goal: { text: '', details: '' },
		timeline: {
			blocks: [
				{
					id: uid(),
					title: 'Einstieg',
					minutes: 5,
					kind: 'start',
					color: BLOCK_COLORS[0],
					subtopicIds: [],
					note: ''
				},
				{
					id: uid(),
					title: 'Abschluss',
					minutes: 5,
					kind: 'end',
					color: BLOCK_COLORS[3],
					subtopicIds: [],
					note: ''
				}
			]
		},
		plan: { columns: DEFAULT_COLUMNS(), rows: [] },
		review: {
			correctness: { checked: false, note: '' },
			didactics: { checked: false, note: '' },
			methods: { checked: false, note: '' }
		},
		currentStep: 1
	};
}

/** Fill in fields missing from older saved documents. */
export function normalizeLesson(raw: unknown): LessonData {
	const base = emptyLesson();
	const d = (raw ?? {}) as Partial<LessonData>;
	return {
		...base,
		...d,
		topic: { ...base.topic, ...d.topic },
		brainstorm: { ...base.brainstorm, ...d.brainstorm },
		selection: { ...base.selection, ...d.selection },
		goal: { ...base.goal, ...d.goal },
		timeline: { ...base.timeline, ...d.timeline },
		plan: { ...base.plan, ...d.plan },
		review: { ...base.review, ...d.review },
		version: 1
	};
}
