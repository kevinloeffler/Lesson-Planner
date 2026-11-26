<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import { authClient } from '#lib/auth-client.ts';
	import { REASONING_EFFORTS } from '#lib/reasoning.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const presets = [
		{ name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
		{ name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-5.5' },
		{ name: 'Mistral', url: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' },
		{ name: 'Ollama (lokal)', url: 'http://localhost:11434/v1', model: 'llama3.1' }
	];

	// Form fields start from the saved settings; presets overwrite them locally.
	let baseUrl = $state(untrack(() => data.ai.baseUrl));
	let model = $state(untrack(() => data.ai.model));

	const fmt = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' });
	const keep = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
	const clear = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: true });

	// ── passkeys ───────────────────────────────────────────────
	let passkeySupported = $state(false);
	let passkeyBusy = $state(false);
	let passkeyError = $state('');
	let renaming = $state<string | null>(null);
	onMount(() => (passkeySupported = typeof window.PublicKeyCredential !== 'undefined'));

	function defaultPasskeyName() {
		const ua = navigator.userAgent;
		const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Gerät';
		return `${device} (${fmt.format(new Date())})`;
	}

	async function addPasskey() {
		passkeyBusy = true;
		passkeyError = '';
		const res = await authClient.passkey.addPasskey({ name: defaultPasskeyName() });
		passkeyBusy = false;
		if (res?.error) {
			if (!/cancel|abort|NotAllowed/i.test(res.error.message ?? '')) {
				passkeyError = `Passkey konnte nicht hinzugefügt werden. ${res.error.message ?? ''}`;
			}
			return;
		}
		await invalidateAll();
	}

	const st = $derived(data.aiStatus);
	const msg = (section: string) => (form?.section === section ? form : null);
</script>

<svelte:head><title>Einstellungen · Lektionsplanung</title></svelte:head>

<AppHeader user={data.user} />

{#snippet feedback(section: string)}
	{@const f = msg(section)}
	{#if f && 'message' in f && f.message}<p class="text-sm font-semibold text-s6" role="alert">{f.message}</p>{/if}
	{#if f && 'saved' in f && f.saved}<p class="text-sm font-semibold text-s1" role="status">{f.saved}</p>{/if}
{/snippet}

<main class="paper min-h-[calc(100vh-57px)] px-4 py-10">
	<div class="mx-auto max-w-xl space-y-6">
		<div>
			<a href="/" class="text-sm text-ink-soft underline underline-offset-2">Zurück zu meinen Lektionen</a>
			<h1 class="hand mt-3 text-4xl font-bold">Einstellungen</h1>
		</div>

		<!-- Account -->
		<section class="card">
			<h2 class="text-lg font-bold">Konto</h2>
			<p class="mt-1 text-sm text-ink-soft">{data.user.email}{data.user.isAdmin ? ' · Admin' : ''}</p>
			<form method="post" action="?/name" class="mt-4 flex items-end gap-2" use:enhance={keep}>
				<div class="flex-1">
					<label class="label" for="name">Name</label>
					<input class="field" id="name" name="name" value={data.user.name} autocomplete="name" />
				</div>
				<button class="btn">Speichern</button>
			</form>
			<div class="mt-2">{@render feedback('account')}</div>
		</section>

		<!-- Password -->
		<section class="card">
			<h2 class="text-lg font-bold">Passwort ändern</h2>
			<form method="post" action="?/password" class="mt-4 space-y-4" use:enhance={clear}>
				<!-- helps password managers associate the new password with the account -->
				<input type="text" name="username" value={data.user.email} autocomplete="username" hidden readonly />
				<div>
					<label class="label" for="pw-current">Aktuelles Passwort</label>
					<input class="field" id="pw-current" name="current" type="password" required autocomplete="current-password" />
				</div>
				<div>
					<label class="label" for="pw-new">Neues Passwort</label>
					<input class="field" id="pw-new" name="new" type="password" required minlength="8" autocomplete="new-password" />
				</div>
				{@render feedback('password')}
				<button class="btn btn-primary">Passwort ändern</button>
			</form>
		</section>

		<!-- Passkeys -->
		<section class="card">
			<h2 class="text-lg font-bold">Passkeys</h2>
			<p class="mt-1 text-sm text-ink-soft">
				Mit einem Passkey meldest du dich per Fingerabdruck, Gesichtserkennung oder Geräte-PIN an, ganz ohne Passwort.
			</p>

			{#if data.passkeys.length}
				<ul class="mt-4 divide-y divide-line rounded-md border border-line">
					{#each data.passkeys as p (p.id)}
						<li class="flex flex-wrap items-center gap-2 px-3 py-2.5">
							{#if renaming === p.id}
								<form method="post" action="?/renamePasskey" class="flex flex-1 gap-2" use:enhance={() => async ({ update }) => { await update({ reset: false }); renaming = null; }}>
									<input type="hidden" name="id" value={p.id} />
									<input class="field py-1 text-sm" name="name" value={p.name} aria-label="Name des Passkeys" />
									<button class="btn px-3 py-1 text-xs">Speichern</button>
								</form>
							{:else}
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-semibold">{p.name || 'Passkey'}</p>
									<p class="text-xs text-ink-faint">
										{p.deviceType === 'multiDevice' ? 'Synchronisiert' : 'Nur auf diesem Gerät'}{p.createdAt ? ` · hinzugefügt ${fmt.format(p.createdAt)}` : ''}
									</p>
								</div>
								<button class="btn btn-ghost px-3 py-1 text-xs" onclick={() => (renaming = p.id)}>Umbenennen</button>
								<form method="post" action="?/deletePasskey" use:enhance>
									<input type="hidden" name="id" value={p.id} />
									<button class="btn btn-ghost px-3 py-1 text-xs text-s6">Entfernen</button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}

			<div class="mt-4 space-y-2">
				{#if passkeySupported}
					<button class="btn btn-primary" onclick={addPasskey} disabled={passkeyBusy}>
						{passkeyBusy ? 'Warte auf Bestätigung …' : data.passkeys.length ? 'Weiteren Passkey hinzufügen' : 'Passkey hinzufügen'}
					</button>
				{:else}
					<p class="text-sm text-ink-soft">Dieser Browser unterstützt keine Passkeys.</p>
				{/if}
				{#if passkeyError}<p class="text-sm text-s6" role="alert">{passkeyError}</p>{/if}
				{@render feedback('passkeys')}
			</div>
		</section>

		<!-- AI -->
		<section class="card">
			<h2 class="text-lg font-bold">KI-Unterstützung</h2>
			<p class="mt-1 text-sm text-ink-soft">
				Die KI schlägt im Brainstorming weitere Begriffe vor, wählt Haupt- und Unterthemen aus, formuliert Grobziele
				und füllt Zeilen der Unterrichtsplanung.
			</p>

			<div class="mt-4 rounded-md px-4 py-3 text-sm {st.kind === 'none' ? 'bg-paper' : 'bg-s1-wash'}" role="status">
				{#if st.kind === 'global'}
					<p class="font-semibold">Du nutzt die Schul-KI.</p>
					<p class="mt-0.5 text-ink-soft">
						{#if st.dailyLimit > 0}
							Heute {st.usedToday} von {st.dailyLimit} Anfragen verwendet.
							<span class="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-white">
								<span class="block h-full rounded-full {st.usedToday >= st.dailyLimit ? 'bg-s6' : 'bg-s1'}" style:width="{Math.min(100, (st.usedToday / st.dailyLimit) * 100)}%"></span>
							</span>
						{:else}
							Heute {st.usedToday} Anfragen, ohne Tageslimit.
						{/if}
					</p>
					<p class="mt-1.5 text-ink-soft">Mit einem eigenen API-Key unten gibt es keine Limits.</p>
				{:else if st.kind === 'own'}
					<p class="font-semibold">Du nutzt deinen eigenen API-Key, ohne Limits.</p>
					{#if st.globalAvailable}<p class="mt-0.5 text-ink-soft">Löschst du den Key, nutzt du stattdessen die Schul-KI.</p>{/if}
				{:else if st.reason === 'blocked'}
					<p class="font-semibold">Die Schul-KI ist für dein Konto gesperrt.</p>
					<p class="mt-0.5 text-ink-soft">Mit einem eigenen API-Key kannst du die KI-Funktionen trotzdem nutzen.</p>
				{:else}
					<p class="font-semibold">Keine KI eingerichtet.</p>
					<p class="mt-0.5 text-ink-soft">Hinterlege unten einen eigenen API-Key, um die KI-Funktionen zu nutzen.</p>
				{/if}
			</div>

			<h3 class="mt-6 font-semibold">Eigener API-Key (optional)</h3>
			<p class="mt-1 text-sm text-ink-soft">
				Jeder Dienst mit OpenAI-kompatibler Schnittstelle funktioniert. Der Key bleibt auf dem Server und wird nie an
				den Browser zurückgegeben.
			</p>

			<div class="mt-5 flex flex-wrap gap-2">
				{#each presets as p (p.name)}
					<button
						type="button"
						class="btn px-3 py-1 text-xs"
						onclick={() => {
							baseUrl = p.url;
							model = p.model;
						}}>{p.name}</button
					>
				{/each}
			</div>

			<form method="post" action="?/save" class="mt-5 space-y-4" use:enhance={keep}>
				<div>
					<label class="label" for="baseUrl">Endpunkt (Base-URL)</label>
					<input class="field" id="baseUrl" name="baseUrl" bind:value={baseUrl} placeholder="https://api.openai.com/v1" />
				</div>
				<div>
					<label class="label" for="model">Modell</label>
					<input class="field" id="model" name="model" bind:value={model} placeholder="gpt-4.1-mini" />
				</div>
				<div>
					<label class="label" for="reasoningEffort">Reasoning-Effort (optional)</label>
					<select class="field" id="reasoningEffort" name="reasoningEffort" value={data.ai.reasoningEffort}>
						{#each REASONING_EFFORTS as e (e.value)}<option value={e.value}>{e.label}</option>{/each}
					</select>
					<p class="mt-1 text-xs text-ink-soft">Nur für Reasoning-Modelle (z. B. o4-mini, GPT-5). Bei anderen Modellen auf Standard lassen.</p>
				</div>
				<div>
					<label class="label" for="apiKey">API-Key</label>
					<input
						class="field"
						id="apiKey"
						name="apiKey"
						type="password"
						autocomplete="off"
						placeholder={data.ai.hasKey ? 'Gespeichert. Leer lassen, um ihn zu behalten.' : 'sk-…'}
					/>
					{#if data.ai.hasKey}
						<label class="mt-2 flex items-center gap-2 text-sm text-ink-soft">
							<input type="checkbox" name="clearKey" /> Gespeicherten Key löschen
						</label>
					{/if}
				</div>
				{@render feedback('ai')}
				<button class="btn btn-primary">KI-Einstellungen speichern</button>
			</form>
		</section>
	</div>
</main>

<style>
	.card {
		border-radius: 0.375rem;
		border: 1.5px solid var(--color-ink);
		background: white;
		padding: 1.5rem;
		box-shadow: 3px 3px 0 var(--color-ink);
	}
</style>
