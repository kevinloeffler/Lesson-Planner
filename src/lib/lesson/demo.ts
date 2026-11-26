// A fully worked example lesson that every new account receives, so the app
// can be explored with real content in every step.
import { BLOCK_COLORS, DEFAULT_COLUMNS, emptyLesson } from './defaults';
import { syncFromTimeline } from '#lib/components/plan/sync.ts';
import type { LessonData, Note, NoteColor, NoteSource } from './types';

type NoteSpec = [id: string, text: string, color: NoteColor, source: NoteSource];

// Notes are laid out in a loose grid so the board looks hand-made.
const NOTES: NoteSpec[] = [
	['n-verdunstung', 'Verdunstung', 'yellow', 'self'],
	['n-sonne', 'Sonne als Motor', 'yellow', 'self'],
	['n-wolken', 'Wolken', 'blue', 'self'],
	['n-kondensation', 'Kondensation', 'blue', 'research'],
	['n-regen', 'Regen, Schnee, Hagel', 'blue', 'self'],
	['n-niederschlag', 'Niederschlag', 'green', 'self'],
	['n-versickern', 'Versickerung ins Grundwasser', 'green', 'research'],
	['n-fluesse', 'Bäche & Flüsse', 'green', 'self'],
	['n-meer', 'Meer', 'yellow', 'self'],
	['n-gletscher', 'Gletscher als Wasserspeicher', 'violet', 'research'],
	['n-trinkwasser', 'Trinkwasser aus der Leitung', 'pink', 'self'],
	['n-pflanzen', 'Pflanzen geben Wasser ab', 'orange', 'ai'],
	['n-experiment', 'Experiment: Kochtopf mit Deckel', 'orange', 'ai'],
	['n-nebel', 'Nebel', 'blue', 'self'],
	['n-pfuetze', 'Pfütze trocknet aus', 'yellow', 'self'],
	['n-kreislauf', 'Wasser geht nie verloren', 'pink', 'ai'],
	['n-aggregat', 'fest – flüssig – gasförmig', 'violet', 'research'],
	['n-bodensee', 'Bodensee', 'green', 'self']
];

function notes(): Note[] {
	const cols = 6;
	return NOTES.map(([id, text, color, source], i) => {
		const col = i % cols;
		const row = Math.floor(i / cols);
		// Deterministic jitter so the demo looks the same for everyone.
		const j = (i * 37) % 23;
		return {
			id,
			text,
			color,
			source,
			x: 60 + col * 190 + (j - 11),
			y: 60 + row * 150 + ((j * 3) % 17) - 8,
			rot: ((i * 5) % 7) - 3
		};
	});
}

export function demoLesson(): LessonData {
	const d = emptyLesson();

	d.topic = {
		title: 'Der Wasserkreislauf',
		subject: 'NMG – Natur, Mensch, Gesellschaft',
		level: '5. Klasse',
		date: '',
		durationMin: 45,
		notes:
			'Beispiel-Lektion: Sie zeigt alle sechs Schritte ausgefüllt. Du kannst sie frei bearbeiten, duplizieren oder löschen.\n\nVorwissen: Die Klasse kennt die Aggregatzustände von Wasser aus der letzten Lektion.'
	};

	d.brainstorm = { notes: notes(), timerStartedAt: null, timerSeconds: 5 * 60 };

	d.selection.mainTopics = [
		{
			id: 'm-weg',
			title: 'Der Weg des Wassers',
			noteId: 'n-kreislauf',
			subtopics: [
				{ id: 's-verdunstung', text: 'Verdunstung durch die Sonne', noteId: 'n-verdunstung' },
				{ id: 's-kondensation', text: 'Kondensation und Wolkenbildung', noteId: 'n-kondensation' },
				{ id: 's-niederschlag', text: 'Niederschlag', noteId: 'n-niederschlag' },
				{ id: 's-abfluss', text: 'Versickerung und Abfluss', noteId: 'n-versickern' }
			]
		},
		{
			id: 'm-experiment',
			title: 'Den Kreislauf im Experiment sehen',
			noteId: 'n-experiment',
			subtopics: [
				{ id: 's-aufbau', text: 'Versuchsaufbau: Glas, Folie, Eiswürfel' },
				{ id: 's-beobachten', text: 'Beobachten und protokollieren' },
				{ id: 's-deuten', text: 'Beobachtung auf die Natur übertragen' }
			]
		},
		{
			id: 'm-alltag',
			title: 'Wasser bei uns',
			noteId: 'n-trinkwasser',
			subtopics: [
				{ id: 's-bodensee', text: 'Unser Trinkwasser kommt aus dem Bodensee', noteId: 'n-bodensee' },
				{ id: 's-gletscher', text: 'Gletscher als Speicher', noteId: 'n-gletscher' },
				{ id: 's-verloren', text: 'Wasser geht nie verloren', noteId: 'n-kreislauf' }
			]
		}
	];

	d.goal = {
		text: 'Am Ende der Lektion können die Schülerinnen und Schüler die vier Stationen des Wasserkreislaufs benennen und an einer Skizze in der richtigen Reihenfolge erklären.',
		details:
			'Feinziele:\n– Sie erklären, warum die Sonne den Kreislauf antreibt.\n– Sie beschreiben die Beobachtung im Experiment mit Fachbegriffen.\n– Sie nennen ein Beispiel, wo der Wasserkreislauf in ihrer Umgebung sichtbar ist.'
	};

	d.timeline = {
		startTime: '08:20',
		blocks: [
			{
				id: 'b-einstieg',
				title: 'Einstieg',
				minutes: 5,
				kind: 'start',
				color: BLOCK_COLORS[0],
				subtopicIds: [],
				note: 'Bild einer Pfütze am Morgen und am Nachmittag: Wo ist das Wasser hin?'
			},
			{
				id: 'b-weg',
				title: 'Der Weg des Wassers',
				minutes: 12,
				kind: 'main',
				color: BLOCK_COLORS[1],
				mainTopicId: 'm-weg',
				subtopicIds: ['s-verdunstung', 's-kondensation', 's-niederschlag', 's-abfluss'],
				note: ''
			},
			{
				id: 'b-experiment',
				title: 'Experiment',
				minutes: 15,
				kind: 'main',
				color: BLOCK_COLORS[2],
				mainTopicId: 'm-experiment',
				subtopicIds: ['s-aufbau', 's-beobachten', 's-deuten'],
				note: ''
			},
			{
				id: 'b-alltag',
				title: 'Wasser bei uns',
				minutes: 8,
				kind: 'main',
				color: BLOCK_COLORS[4],
				mainTopicId: 'm-alltag',
				subtopicIds: ['s-bodensee', 's-verloren'],
				note: ''
			},
			{
				id: 'b-abschluss',
				title: 'Abschluss',
				minutes: 5,
				kind: 'end',
				color: BLOCK_COLORS[3],
				subtopicIds: [],
				note: 'Kreislauf-Skizze beschriften, Ausblick auf nächste Lektion'
			}
		]
	};

	d.plan = { columns: DEFAULT_COLUMNS(), rows: [] };
	syncFromTimeline(d);

	const own: Record<string, { aktivitaet: string; sozialform: string; medien: string }> = {
		'b-einstieg': {
			aktivitaet:
				'LP zeigt zwei Fotos derselben Pfütze. SuS stellen Vermutungen an, wohin das Wasser verschwunden ist.',
			sozialform: 'Plenum',
			medien: 'Beamer, 2 Fotos'
		},
		'b-weg': {
			aktivitaet:
				'LP erklärt den Kreislauf anhand einer Tafelskizze. SuS ergänzen die Fachbegriffe auf ihrem Arbeitsblatt.',
			sozialform: 'Plenum, Einzelarbeit',
			medien: 'Wandtafel, Arbeitsblatt 1'
		},
		'b-experiment': {
			aktivitaet:
				'SuS bauen in Gruppen den Versuch auf (warmes Wasser im Glas, Folie, Eiswürfel), beobachten 8 Min. und halten Beobachtungen im Protokoll fest. LP geht herum und stellt Leitfragen.',
			sozialform: 'Gruppenarbeit (4er)',
			medien: 'Gläser, Frischhaltefolie, Eiswürfel, Wasserkocher, Protokollblatt'
		},
		'b-alltag': {
			aktivitaet:
				'SuS überlegen zu zweit, wo sie den Kreislauf auf dem Schulweg sehen. Kurzer Austausch im Plenum, LP ergänzt: Trinkwasser aus dem Bodensee.',
			sozialform: 'Partnerarbeit, Plenum',
			medien: 'Karte Bodensee'
		},
		'b-abschluss': {
			aktivitaet:
				'SuS beschriften die leere Kreislauf-Skizze selbständig. Zwei SuS erklären sie der Klasse.',
			sozialform: 'Einzelarbeit, Plenum',
			medien: 'Arbeitsblatt 2'
		}
	};
	for (const r of d.plan.rows) {
		const extra = r.blockId ? own[r.blockId] : undefined;
		if (extra) Object.assign(r.cells, extra);
	}

	d.review = {
		correctness: {
			checked: true,
			note: 'Fachbegriffe mit dem Lehrmittel abgeglichen.'
		},
		didactics: {
			checked: true,
			note: 'Vom Alltagsbeispiel (Pfütze) zum Modell und zurück in die Umgebung.'
		},
		methods: {
			checked: false,
			note: 'Experiment braucht genug warmes Wasser: Wasserkocher vorher bereitstellen.'
		}
	};

	d.currentStep = 1;
	return d;
}
