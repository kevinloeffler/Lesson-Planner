<script lang="ts">
	import { REASONING_EFFORTS } from '#lib/reasoning.ts';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const fmt = new Intl.DateTimeFormat('de-CH', { dateStyle: 'medium' });

	// One open panel per user row: set password, ban (with reason) or confirm deletion.
	type Panel = 'password' | 'ban' | 'remove' | 'ai';
	let open = $state<{ id: string; kind: Panel } | null>(null);
	const toggle = (id: string, kind: Panel) =>
		(open = open?.id === id && open.kind === kind ? null : { id, kind });

	let query = $state('');
	const shown = $derived(
		data.users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(query.trim().toLowerCase()))
	);
	const admins = $derived(data.users.filter((u) => u.role === 'admin').length);

	// Close the panel after a successful action; keep form values on error.
	const submit = () => async ({ result, update }: { result: { type: string }; update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: result.type === 'success' });
		if (result.type === 'success') open = null;
	};

	function generatePassword() {
		const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
		const bytes = crypto.getRandomValues(new Uint8Array(12));
		return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
	}
	let newPassword = $state('');

	// Global LLM form (presets fill URL + model)
	const presets = [
		{ name: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
		{ name: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'anthropic/claude-sonnet-5.5' },
		{ name: 'Mistral', url: 'https://api.mistral.ai/v1', model: 'mistral-small-latest' }
	];
	let gBaseUrl = $state(untrack(() => data.globalAi.baseUrl));
	let gModel = $state(untrack(() => data.globalAi.model));
	const limitText = (n: number) => (n > 0 ? String(n) : 'unbegrenzt');
	const userLimit = (u: { ai: { dailyLimit: number | null } }) => u.ai.dailyLimit ?? data.globalAi.dailyPerUser;
	let resetPassword = $state('');
</script>

<svelte:head><title>Benutzer · Lektionsplanung</title></svelte:head>

<AppHeader user={data.user} />

<main class="paper min-h-[calc(100vh-57px)] px-4 py-10 sm:px-8">
	<div class="mx-auto max-w-5xl space-y-8">
		<div>
			<a href="/" class="text-sm text-ink-soft underline underline-offset-2">Zurück zu meinen Lektionen</a>
			<h1 class="hand mt-3 text-4xl font-bold">Benutzer</h1>
			<p class="text-ink-soft">{data.users.length} {data.users.length === 1 ? 'Konto' : 'Konten'}, davon {admins} mit Admin-Rechten.</p>
		</div>

		{#if form?.message}
			<p class="rounded-md border-[1.5px] px-4 py-2 text-sm font-semibold {form.ok ? 'border-s1 bg-s1-wash' : 'border-s6 bg-s6-wash'}" role={form.ok ? 'status' : 'alert'}>
				{form.message}
			</p>
		{/if}

		<div class="grid gap-6 lg:grid-cols-[1fr_20rem]">
			<!-- Create account -->
			<section class="rounded-md border-[1.5px] border-ink bg-white p-6 shadow-[3px_3px_0_var(--color-ink)]">
				<h2 class="text-lg font-bold">Konto erstellen</h2>
				<p class="mt-1 text-sm text-ink-soft">Gib das Startpasswort persönlich weiter. Es lässt sich danach in den Einstellungen ändern.</p>
				<form method="post" action="?/create" class="mt-4 grid gap-4 sm:grid-cols-2" use:enhance={() => async ({ result, update }) => { await update({ reset: result.type === 'success' }); if (result.type === 'success') newPassword = ''; }}>
					<div>
						<label class="label" for="c-name">Name</label>
						<input class="field" id="c-name" name="name" autocomplete="off" />
					</div>
					<div>
						<label class="label" for="c-email">E-Mail</label>
						<input class="field" id="c-email" name="email" type="email" required autocomplete="off" />
					</div>
					<div>
						<label class="label" for="c-pw">Startpasswort</label>
						<div class="flex gap-2">
							<input class="field" id="c-pw" name="password" required minlength="8" autocomplete="new-password" bind:value={newPassword} />
							<button type="button" class="btn shrink-0 px-3 text-xs" onclick={() => (newPassword = generatePassword())}>Erzeugen</button>
						</div>
					</div>
					<div>
						<span class="label">Rolle</span>
						<div class="flex gap-4 pt-2 text-sm">
							<label class="flex items-center gap-1.5"><input type="radio" name="role" value="user" checked /> Benutzer:in</label>
							<label class="flex items-center gap-1.5"><input type="radio" name="role" value="admin" /> Admin</label>
						</div>
					</div>
					<div class="sm:col-span-2">
						<button class="btn btn-primary">Konto erstellen</button>
					</div>
				</form>
			</section>

			<!-- Sign-up toggle -->
			<section class="rounded-md border-[1.5px] border-ink bg-white p-6 shadow-[3px_3px_0_var(--color-ink)]">
				<h2 class="text-lg font-bold">Registrierung</h2>
				<p class="mt-1 text-sm text-ink-soft">
					{data.signupOpen
						? 'Offen: Alle können sich auf der Anmeldeseite selbst ein Konto erstellen.'
						: 'Geschlossen: Nur Admins können Konten erstellen.'}
				</p>
				<form method="post" action="?/signup" use:enhance class="mt-4">
					<input type="hidden" name="open" value={String(!data.signupOpen)} />
					<button class="switch flex items-center gap-3 text-sm font-semibold" role="switch" aria-checked={data.signupOpen}>
						<span class="track" class:on={data.signupOpen}><span class="knob"></span></span>
						Selbst-Registrierung {data.signupOpen ? 'an' : 'aus'}
					</button>
				</form>
			</section>
		</div>

		<!-- Global LLM -->
		<section class="rounded-md border-[1.5px] border-ink bg-white p-6 shadow-[3px_3px_0_var(--color-ink)]">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 class="text-lg font-bold">Schul-KI</h2>
					<p class="mt-1 max-w-prose text-sm text-ink-soft">
						Ein gemeinsames Sprachmodell für alle, die keinen eigenen API-Key hinterlegt haben. Wer einen eigenen Key
						hat, nutzt diesen ohne Limits.
					</p>
				</div>
				<p class="text-sm">
					<span class="inline-block size-2 rounded-full {data.globalAi.enabled ? 'bg-s1' : 'bg-line'}"></span>
					{data.globalAi.enabled ? 'Eingeschaltet' : 'Ausgeschaltet'} · heute {data.aiTotalToday} von {limitText(data.globalAi.dailyTotal)} Anfragen
				</p>
			</div>

			<div class="mt-4 flex flex-wrap gap-2">
				{#each presets as p (p.name)}
					<button type="button" class="btn px-3 py-1 text-xs" onclick={() => { gBaseUrl = p.url; gModel = p.model; }}>{p.name}</button>
				{/each}
			</div>

			<form method="post" action="?/globalAi" class="mt-4 grid gap-4 sm:grid-cols-2" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<div class="sm:col-span-2">
					<label class="label" for="g-url">Endpunkt (Base-URL, OpenAI-kompatibel)</label>
					<input class="field" id="g-url" name="baseUrl" bind:value={gBaseUrl} required />
				</div>
				<div>
					<label class="label" for="g-model">Modell</label>
					<input class="field" id="g-model" name="model" bind:value={gModel} placeholder="gpt-4.1-mini" />
				</div>
				<div class="sm:col-span-2">
					<label class="label" for="g-effort">Reasoning-Effort (optional)</label>
					<select class="field" id="g-effort" name="reasoningEffort" value={data.globalAi.reasoningEffort}>
						{#each REASONING_EFFORTS as e (e.value)}<option value={e.value}>{e.label}</option>{/each}
					</select>
					<p class="mt-1 text-xs text-ink-soft">Nur für Reasoning-Modelle (z. B. o4-mini, GPT-5). Bei anderen Modellen auf Standard lassen.</p>
				</div>
				<div>
					<label class="label" for="g-key">API-Key</label>
					<input class="field" id="g-key" name="apiKey" type="password" autocomplete="off" placeholder={data.globalAi.hasKey ? 'Gespeichert. Leer lassen, um ihn zu behalten.' : 'sk-…'} />
					{#if data.globalAi.hasKey}
						<label class="mt-1.5 flex items-center gap-2 text-xs text-ink-soft"><input type="checkbox" name="clearKey" /> Gespeicherten Key löschen</label>
					{/if}
				</div>

				<fieldset class="grid gap-4 rounded-md bg-paper p-4 sm:col-span-2 sm:grid-cols-3">
					<legend class="px-1 text-sm font-semibold">Limits <span class="font-normal text-ink-soft">(0 = unbegrenzt)</span></legend>
					<div>
						<label class="label" for="g-day">Anfragen pro Person und Tag</label>
						<input class="field" id="g-day" name="dailyPerUser" type="number" min="0" value={data.globalAi.dailyPerUser} />
					</div>
					<div>
						<label class="label" for="g-min">Anfragen pro Person und Minute</label>
						<input class="field" id="g-min" name="perMinute" type="number" min="0" value={data.globalAi.perMinute} />
					</div>
					<div>
						<label class="label" for="g-total">Anfragen pro Tag insgesamt</label>
						<input class="field" id="g-total" name="dailyTotal" type="number" min="0" value={data.globalAi.dailyTotal} />
					</div>
					<p class="text-xs text-ink-faint sm:col-span-3">Tageslimits beginnen um Mitternacht (Schweizer Zeit) neu. Fehlgeschlagene Anfragen zählen nur fürs Minutenlimit.</p>
				</fieldset>

				<label class="flex items-center gap-2 text-sm font-semibold sm:col-span-2">
					<input type="checkbox" name="enabled" checked={data.globalAi.enabled} /> Schul-KI für alle ohne eigenen Key einschalten
				</label>
				<div class="flex flex-wrap gap-2 sm:col-span-2">
					<button class="btn btn-primary">Schul-KI speichern</button>
					<button class="btn" formaction="?/testGlobalAi" formnovalidate>Verbindung testen</button>
				</div>
			</form>
		</section>

		<!-- User list -->
		<section class="rounded-md border-[1.5px] border-ink bg-white shadow-[3px_3px_0_var(--color-ink)]">
			<div class="flex flex-wrap items-center justify-between gap-3 border-b border-line px-6 py-4">
				<h2 class="text-lg font-bold">Alle Konten</h2>
				<input class="field max-w-64 py-1.5 text-sm" type="search" placeholder="Name oder E-Mail suchen" bind:value={query} aria-label="Konten durchsuchen" />
			</div>
			<ul class="divide-y divide-line">
				{#each shown as u (u.id)}
					{@const self = u.id === data.meId}
					<li class="px-6 py-4" class:opacity-60={u.banned && open?.id !== u.id}>
						<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
							<div class="min-w-0 flex-1">
								<p class="font-semibold">
									{u.name}
									{#if self}<span class="text-sm font-normal text-ink-faint">(du)</span>{/if}
									{#if u.role === 'admin'}<span class="ml-1 rounded-full bg-s4-wash px-2 py-0.5 text-xs font-semibold text-s4">Admin</span>{/if}
									{#if u.banned}<span class="ml-1 rounded-full bg-s6-wash px-2 py-0.5 text-xs font-semibold text-s6">Gesperrt</span>{/if}
								</p>
								<p class="truncate text-sm text-ink-soft">{u.email}</p>
								<p class="text-xs text-ink-faint">
									seit {fmt.format(u.createdAt)} · {u.lessons} {u.lessons === 1 ? 'Lektion' : 'Lektionen'} · {u.passkeys} {u.passkeys === 1 ? 'Passkey' : 'Passkeys'}
									· KI: {#if u.ai.ownKey}eigener Key{:else if u.ai.blocked}Schul-KI gesperrt{:else}{u.ai.usedToday} / {limitText(userLimit(u))} heute{/if}
									{#if u.banned && u.banReason} · Grund: {u.banReason}{/if}
								</p>
							</div>
							<div class="flex flex-wrap items-center gap-1">
								{#if !self}
									<form method="post" action="?/role" use:enhance>
										<input type="hidden" name="userId" value={u.id} />
										<input type="hidden" name="role" value={u.role === 'admin' ? 'user' : 'admin'} />
										<button class="btn btn-ghost px-3 py-1 text-xs">{u.role === 'admin' ? 'Admin-Rechte entziehen' : 'Zu Admin machen'}</button>
									</form>
								{/if}
								<button class="btn btn-ghost px-3 py-1 text-xs" aria-expanded={open?.id === u.id && open.kind === 'ai'} onclick={() => toggle(u.id, 'ai')}>KI-Zugang</button>
								<button class="btn btn-ghost px-3 py-1 text-xs" aria-expanded={open?.id === u.id && open.kind === 'password'} onclick={() => { resetPassword = ''; toggle(u.id, 'password'); }}>Passwort setzen</button>
								{#if !self}
									{#if u.banned}
										<form method="post" action="?/unban" use:enhance>
											<input type="hidden" name="userId" value={u.id} />
											<button class="btn btn-ghost px-3 py-1 text-xs">Entsperren</button>
										</form>
									{:else}
										<button class="btn btn-ghost px-3 py-1 text-xs" aria-expanded={open?.id === u.id && open.kind === 'ban'} onclick={() => toggle(u.id, 'ban')}>Sperren</button>
									{/if}
									<button class="btn btn-ghost px-3 py-1 text-xs text-s6" aria-expanded={open?.id === u.id && open.kind === 'remove'} onclick={() => toggle(u.id, 'remove')}>Löschen</button>
								{/if}
							</div>
						</div>

						{#if open?.id === u.id}
							<div class="mt-3 rounded-md bg-paper p-4">
								{#if open.kind === 'password'}
									<form method="post" action="?/password" class="flex flex-wrap items-end gap-2" use:enhance={submit}>
										<input type="hidden" name="userId" value={u.id} />
										<div class="min-w-52 flex-1">
											<label class="label" for="pw-{u.id}">Neues Passwort für {u.name}</label>
											<input class="field" id="pw-{u.id}" name="password" required minlength="8" autocomplete="new-password" bind:value={resetPassword} />
										</div>
										<button type="button" class="btn px-3 text-xs" onclick={() => (resetPassword = generatePassword())}>Erzeugen</button>
										<button class="btn btn-primary">Passwort setzen</button>
									</form>
								{:else if open.kind === 'ai'}
									<form method="post" action="?/aiAccess" class="flex flex-wrap items-end gap-4" use:enhance={submit}>
										<input type="hidden" name="userId" value={u.id} />
										<label class="flex items-center gap-2 pb-2 text-sm">
											<input type="checkbox" name="blocked" checked={u.ai.blocked} /> Schul-KI sperren
										</label>
										<div class="w-56">
											<label class="label" for="lim-{u.id}">Eigenes Tageslimit</label>
											<input class="field" id="lim-{u.id}" name="dailyLimit" type="number" min="0" value={u.ai.dailyLimit ?? ''} placeholder="Standard ({limitText(data.globalAi.dailyPerUser)})" />
										</div>
										<button class="btn btn-primary">Speichern</button>
									</form>
									<p class="mt-2 text-xs text-ink-soft">
										Heute {u.ai.usedToday} Anfragen über die Schul-KI. Leeres Limit = Standard, 0 = unbegrenzt.
										{#if u.ai.ownKey}Dieses Konto hat einen eigenen Key und nutzt die Schul-KI zurzeit nicht.{/if}
									</p>
								{:else if open.kind === 'ban'}
									<form method="post" action="?/ban" class="flex flex-wrap items-end gap-2" use:enhance={submit}>
										<input type="hidden" name="userId" value={u.id} />
										<div class="min-w-52 flex-1">
											<label class="label" for="ban-{u.id}">Grund (optional)</label>
											<input class="field" id="ban-{u.id}" name="reason" placeholder="z. B. hat die Schule verlassen" />
										</div>
										<button class="btn btn-primary">Sperren und abmelden</button>
									</form>
									<p class="mt-2 text-xs text-ink-soft">Gesperrte Konten können sich nicht mehr anmelden. Ihre Lektionen bleiben erhalten.</p>
								{:else}
									<form method="post" action="?/remove" class="flex flex-wrap items-center gap-3" use:enhance={submit}>
										<input type="hidden" name="userId" value={u.id} />
										<p class="flex-1 text-sm">
											<strong>{u.name}</strong> und {u.lessons === 1 ? 'die eine Lektion' : `alle ${u.lessons} Lektionen`} werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.
										</p>
										<button type="button" class="btn btn-ghost" onclick={() => (open = null)}>Abbrechen</button>
										<button class="btn" style="border-color: var(--color-s6); color: var(--color-s6)">Endgültig löschen</button>
									</form>
								{/if}
							</div>
						{/if}
					</li>
				{:else}
					<li class="px-6 py-6 text-sm text-ink-soft">Kein Konto passt zu «{query}».</li>
				{/each}
			</ul>
		</section>
	</div>
</main>

<style>
	.track {
		position: relative;
		width: 2.6rem;
		height: 1.5rem;
		border-radius: 999px;
		background: var(--color-line);
		transition: background 0.15s;
	}
	.track.on {
		background: var(--color-s1);
	}
	.knob {
		position: absolute;
		top: 3px;
		left: 3px;
		width: calc(1.5rem - 6px);
		height: calc(1.5rem - 6px);
		border-radius: 999px;
		background: white;
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.25);
		transition: transform 0.15s;
	}
	.track.on .knob {
		transform: translateX(1.1rem);
	}
</style>
