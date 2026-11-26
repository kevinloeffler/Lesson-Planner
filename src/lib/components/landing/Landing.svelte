<script lang="ts">
	import { STEPS } from '#lib/lesson/defaults.ts';
	import { CREATOR_NAME, CREATOR_URL, LICENSE_NAME, LICENSE_URL, METHOD_TITLE } from '#lib/credits.ts';
	import StepMotif from './StepMotif.svelte';

	/** Shared by "/" (anonymous visitors) and "/methode" (everyone). */
	let { loggedIn = false }: { loggedIn?: boolean } = $props();

	const cta = $derived(loggedIn ? { href: '/', label: 'Zu meinen Lektionen' } : { href: '/login', label: 'Anmelden und planen' });

	// What the app adds to each step of the method.
	const APP: Record<number, string> = {
		1: 'Thema, Klasse, Datum und Dauer hältst du auf einem Notizblock fest.',
		2: 'Eine Post-it-Wand mit Schnelleingabe und Timer. Post-its lassen sich frei verschieben, einfärben und aufräumen.',
		3: 'Ziehe Post-its auf Hauptthemen. Zähler zeigen, ob 2–3 Haupt- und 3–5 Unterthemen beisammen sind.',
		4: 'Eine Zielkarte mit Satzanfang, Verben von einfach bis anspruchsvoll und einer kurzen Checkliste.',
		5: 'Blöcke auf den Zeitstrahl ziehen, verschieben und in der Länge anpassen. Freie oder überzogene Minuten sind sofort sichtbar.',
		6: 'Die Planungstabelle füllt sich aus dem Zeitstrahl. Spalten passt du selbst an, danach drucken oder als PDF speichern.'
	};

	const CRITERIA = [
		{ title: 'Fachliche Richtigkeit', text: 'Stimmen Inhalte, Begriffe und Beispiele?' },
		{ title: 'Didaktische Angemessenheit', text: 'Passen Ziel, Inhalt und Umfang zur Klasse und zur Zeit?' },
		{ title: 'Methodische Vielfalt', text: 'Wechseln Sozialformen, Medien und Aktivitäten?' }
	];
</script>

<!-- Hero -->
<section class="paper border-b-[1.5px] border-ink">
	<div class="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.1fr_1fr] md:py-20">
		<div>
			<h1 class="hand text-[2.6rem] leading-[1.05] font-bold sm:text-6xl">{METHOD_TITLE}</h1>
			<p class="hand mt-4 text-2xl text-s2">Planen heisst Gestalten.</p>
			<p class="mt-5 max-w-[34rem] text-lg leading-relaxed text-ink-soft">
				Eine Lektion zu planen ist anspruchsvoll: Es braucht Fachwissen, Erfahrung und methodisch-didaktisches Können.
				Ein klares Vorgehen in sechs Schritten hilft, in der verfügbaren Zeit eine durchdachte Lektion zu gestalten.
				Diese App führt dich Schritt für Schritt durch die Methode.
			</p>
			<div class="mt-8 flex flex-wrap items-center gap-3">
				<a href={cta.href} class="btn btn-primary px-5 py-2.5 text-base">{cta.label}</a>
				<a href="#schritte" class="btn btn-ghost px-4 py-2.5 text-base">Die sechs Schritte</a>
			</div>
		</div>

		<!-- The one memorable element: brainstorm post-its pass the funnel and land on the timeline. -->
		<div class="scene relative mx-auto aspect-[5/4] w-full max-w-md" aria-hidden="true">
			<div class="note postit n1 hand" data-color="yellow">Wolken</div>
			<div class="note postit n2 hand" data-color="green">Regen</div>
			<div class="note postit n3 hand" data-color="blue">Meer</div>
			<div class="note postit n4 hand" data-color="pink">Sonne</div>
			<svg class="funnel" viewBox="0 0 120 90">
				<path d="M6 8h108L74 50v28l-28 10V50z" fill="var(--color-s3-wash)" stroke="var(--color-ink)" stroke-width="3" stroke-linejoin="round" />
				<path d="M6 8h108" stroke="var(--color-s3)" stroke-width="5" stroke-linecap="round" />
			</svg>
			<div class="bar">
				<span class="seg" style:--c="var(--color-note-yellow)" style:--w="18%" style:--d="1.5s"></span>
				<span class="seg" style:--c="var(--color-note-green)" style:--w="26%" style:--d="1.75s"></span>
				<span class="seg" style:--c="var(--color-note-blue)" style:--w="22%" style:--d="2s"></span>
				<span class="seg" style:--c="var(--color-note-violet)" style:--w="20%" style:--d="2.25s"></span>
				<span class="seg" style:--c="var(--color-note-pink)" style:--w="14%" style:--d="2.5s"></span>
			</div>
			<div class="ends hand"><span>↑ Start</span><span>Ende ↑</span></div>
		</div>
	</div>
</section>

<!-- The six steps -->
<section id="schritte" class="mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:px-8">
	<h2 class="hand text-4xl font-bold">Die sechs Schritte</h2>
	<p class="mt-2 max-w-[40rem] text-ink-soft">
		Die Hälfte der Zeit fliesst in die Ermittlung des Inhalts (Schritte 1 bis 3), die andere Hälfte in Ziel, Ablauf und
		die eigentliche Planung.
	</p>

	<ol class="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
		{#each STEPS as s (s.n)}
			<li class="step flex flex-col rounded-md border-[1.5px] border-ink bg-white p-5" style:--c={s.color}>
				<div class="flex items-start justify-between gap-3">
					<span class="num hand grid size-11 shrink-0 place-items-center rounded-full text-2xl font-bold text-white">{s.n}</span>
					<StepMotif n={s.n} color={s.color} />
				</div>
				<h3 class="hand mt-3 text-2xl leading-tight font-bold">{s.title}</h3>
				<span class="mt-1 block h-[3px] w-16 rounded-full" style:background={s.color}></span>
				<p class="mt-3 font-semibold leading-snug">{s.lead}</p>
				<p class="mt-1.5 text-sm leading-snug text-ink-soft">{s.hint}</p>
				<p class="app mt-auto pt-4 text-sm leading-snug">
					<span class="font-semibold">In der App:</span>
					{APP[s.n]}
				</p>
			</li>
		{/each}
	</ol>

	<p class="mt-6 text-sm text-ink-soft">
		Optional unterstützt eine KI: Sie schlägt Begriffe vor, wählt Haupt- und Unterthemen aus, formuliert Grobziele und
		füllt Zeilen der Planung. Die Entscheidungen triffst du.
	</p>
</section>

<!-- Review -->
<section class="mx-auto max-w-6xl px-5 pb-16 sm:px-8">
	<div class="review flex flex-col gap-6 rounded-md border-[1.5px] border-ink p-6 sm:flex-row sm:items-center sm:p-8">
		<div class="flex items-center gap-4 sm:w-80 sm:shrink-0">
			<svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
				<circle cx="23" cy="23" r="15" fill="white" stroke="var(--color-s5)" stroke-width="5" />
				<path d="M34 34l16 16" stroke="var(--color-s5)" stroke-width="7" stroke-linecap="round" />
			</svg>
			<div>
				<h2 class="hand text-3xl leading-tight font-bold">Überprüfe deine Lektion</h2>
				<p class="text-sm text-ink-soft">anhand dieser drei Hauptkriterien.</p>
			</div>
		</div>
		<ul class="grid flex-1 gap-3 sm:border-l-2 sm:border-ink/20 sm:pl-6">
			{#each CRITERIA as c (c.title)}
				<li class="flex items-start gap-3">
					<span class="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-s1 text-sm text-white" aria-hidden="true">✓</span>
					<span><span class="font-semibold">{c.title}</span> <span class="text-ink-soft">{c.text}</span></span>
				</li>
			{/each}
		</ul>
	</div>
</section>

<!-- Credit -->
<section class="paper border-t-[1.5px] border-ink">
	<div class="mx-auto max-w-6xl px-5 py-14 sm:px-8">
		<div class="credit max-w-2xl -rotate-1 bg-white p-6 sm:p-8">
			<h2 class="hand text-3xl font-bold">Woher die Methode kommt</h2>
			<p class="mt-3 leading-relaxed">
				Die Methode «{METHOD_TITLE}» wurde von
				<a href={CREATOR_URL} target="_blank" rel="noopener noreferrer" class="font-semibold underline underline-offset-2">{CREATOR_NAME}</a>
				entwickelt und steht unter der Lizenz
				<a href={LICENSE_URL} target="_blank" rel="noopener noreferrer license" class="underline underline-offset-2">{LICENSE_NAME}</a>.
			</p>
			<p class="mt-2 leading-relaxed text-ink-soft">
				Diese Web-App ist eine interaktive Umsetzung seiner Methode. Schritte, Leitfragen und Kriterien folgen seiner
				Darstellung.
			</p>
			<a href={cta.href} class="btn btn-primary mt-6">{cta.label}</a>
		</div>
	</div>
</section>

<style>
	.step {
		box-shadow: 3px 3px 0 var(--color-ink);
	}
	.num {
		background: var(--c);
	}
	.app {
		border-top: 1.5px dashed var(--color-line);
		margin-top: auto;
	}
	.review {
		background: var(--color-s5-wash);
		box-shadow: 3px 3px 0 var(--color-ink);
	}
	.credit {
		border: 1.5px solid var(--color-ink);
		box-shadow: 6px 7px 0 -1px rgb(29 42 53 / 0.14);
	}

	/* ── hero scene ─────────────────────────────────────────── */
	.scene {
		container-type: inline-size;
	}
	.note {
		position: absolute;
		width: 26cqw;
		padding: 2.2cqw 2.4cqw;
		font-size: 4.6cqw;
		line-height: 1.1;
		top: 4%;
		animation: drop 1.1s cubic-bezier(0.5, 0, 0.75, 0) both;
	}
	.n1 {
		left: 4%;
		--r: -8deg;
		animation-delay: 0.3s;
	}
	.n2 {
		left: 27%;
		top: 0;
		--r: 4deg;
		animation-delay: 0.5s;
	}
	.n3 {
		left: 50%;
		--r: -3deg;
		animation-delay: 0.7s;
	}
	.n4 {
		left: 71%;
		top: 2%;
		--r: 9deg;
		animation-delay: 0.9s;
	}
	/* Notes drop in above the funnel, then the timeline fills segment by segment. */
	@keyframes drop {
		0% {
			transform: translateY(-14cqw) rotate(var(--r));
			opacity: 0;
		}
		25% {
			opacity: 1;
		}
		70% {
			transform: translateY(0) rotate(var(--r));
		}
		100% {
			transform: translateY(0) rotate(var(--r));
			opacity: 1;
		}
	}
	.funnel {
		position: absolute;
		left: 20%;
		width: 60%;
		top: 28%;
	}
	.bar {
		position: absolute;
		left: 6%;
		right: 6%;
		bottom: 14%;
		height: 11cqw;
		display: flex;
		border: 2px solid var(--color-ink);
		border-radius: 3px;
		background: white;
		overflow: hidden;
	}
	.seg {
		width: var(--w);
		background: var(--c);
		border-right: 2px solid var(--color-ink);
		transform-origin: left;
		animation: grow 0.45s ease-out both;
		animation-delay: var(--d);
	}
	.seg:last-child {
		border-right: 0;
	}
	@keyframes grow {
		from {
			transform: scaleX(0);
		}
		to {
			transform: scaleX(1);
		}
	}
	.ends {
		position: absolute;
		left: 4%;
		right: 4%;
		bottom: 2%;
		display: flex;
		justify-content: space-between;
		font-size: 4.4cqw;
		font-weight: 700;
	}
</style>
