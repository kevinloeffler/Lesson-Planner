// Shared data model for a lesson plan. The whole plan is stored as one JSON
// document per lesson (see src/lib/server/db/schema.ts), so this file is the
// single source of truth for its shape.

export type NoteColor = 'yellow' | 'green' | 'blue' | 'pink' | 'orange' | 'violet';
export type NoteSource = 'self' | 'research' | 'ai';

export interface Note {
	id: string;
	text: string;
	/** Position on the brainstorm board in board pixels. */
	x: number;
	y: number;
	/** Small rotation in degrees so the board feels hand-made. */
	rot: number;
	color: NoteColor;
	source: NoteSource;
}

export interface Subtopic {
	id: string;
	text: string;
	/** Note this subtopic was created from, if any. */
	noteId?: string;
}

export interface MainTopic {
	id: string;
	title: string;
	noteId?: string;
	subtopics: Subtopic[];
}

export type BlockKind = 'start' | 'main' | 'end' | 'break';

export interface TimelineBlock {
	id: string;
	title: string;
	minutes: number;
	kind: BlockKind;
	/** Index into STEP palette / block palette. */
	color: string;
	mainTopicId?: string;
	subtopicIds: string[];
	note: string;
}

export interface PlanColumn {
	id: string;
	label: string;
	/** Relative width (fr units). */
	width: number;
	/** Built-in columns are filled from the timeline. */
	role?: 'time' | 'phase' | 'content';
}

export interface PlanRow {
	id: string;
	blockId?: string;
	cells: Record<string, string>;
}

export interface ReviewItem {
	checked: boolean;
	note: string;
}

export interface LessonData {
	version: 1;
	topic: {
		title: string;
		subject: string;
		level: string;
		date: string;
		durationMin: number;
		notes: string;
	};
	brainstorm: {
		notes: Note[];
		/** Started timestamp of the "first quick round" timer. */
		timerStartedAt: number | null;
		timerSeconds: number;
	};
	selection: {
		mainTopics: MainTopic[];
	};
	goal: {
		text: string;
		details: string;
	};
	timeline: {
		blocks: TimelineBlock[];
		/** Optional real start time ("08:20") to show clock times. */
		startTime?: string;
	};
	plan: {
		columns: PlanColumn[];
		rows: PlanRow[];
	};
	review: {
		correctness: ReviewItem;
		didactics: ReviewItem;
		methods: ReviewItem;
	};
	currentStep: number;
}

export interface LessonSummary {
	id: string;
	title: string;
	subject: string;
	level: string;
	updatedAt: number;
	currentStep: number;
}

export interface AiSettings {
	baseUrl: string;
	model: string;
	reasoningEffort: string;
	hasKey: boolean;
}
