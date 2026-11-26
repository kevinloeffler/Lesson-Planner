<script lang="ts">
	import { onMount } from 'svelte';
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let mode = $state<'login' | 'register'>('login');
	$effect.pre(() => {
		if (data.firstUser) mode = 'register';
		else if (form?.mode) mode = form.mode as 'login' | 'register';
	});
	let busy = $state(false);
	let passkeyError = $state('');
	let passkeySupported = $state(false);

	const next = () => {
		const n = page.url.searchParams.get('next');
		return n && n.startsWith('/') && !n.startsWith('//') ? n : '/';
	};

	async function done() {
		await invalidateAll();
		await goto(next(), { replaceState: true });
	}

	async function signInWithPasskey() {
		passkeyError = '';
		busy = true;
		const res = await authClient.signIn.passkey();
		busy = false;
		if (res?.error) {
			// Cancelling the browser dialog isn't an error worth shouting about.
			if (!/cancel|abort|NotAllowed/i.test(res.error.message ?? '')) {
				passkeyError = 'Anmelden mit Passkey hat nicht geklappt. Ist für dieses Konto ein Passkey eingerichtet?';
			}
			return;
		}
		await done();
	}

	onMount(() => {
		passkeySupported = typeof window.PublicKeyCredential !== 'undefined';
		// Conditional UI: the browser offers saved passkeys in the e-mail field's autofill.
		if (passkeySupported && PublicKeyCredential.isConditionalMediationAvailable) {
			PublicKeyCredential.isConditionalMediationAvailable().then((ok) => {
				if (!ok) return;
				authClient.signIn.passkey({ autoFill: true }).then((res) => {
					if (res && !res.error) done();
				});
			});
		}
	});
</script>

<svelte:head><title>Anmelden · Lektionsplanung</title></svelte:head>

<main class="paper grid min-h-screen place-items-center px-4 py-10">
	<div class="w-full max-w-sm">
		<h1 class="hand mb-1 text-4xl font-bold leading-tight">In 6 Schritten zur Lektionsplanung</h1>
		<p class="mb-8 text-ink-soft">
			Thema, Brainstorming, Selektion, Grobziel, Zeitstrahl, Unterrichtsplanung.
			<a href="/methode" class="mt-1 block text-sm underline underline-offset-2">Was ist die 6-Schritte-Methode?</a>
		</p>

		<div class="rounded-lg border-[1.5px] border-ink bg-white p-6 shadow-[4px_4px_0_var(--color-ink)]">
			{#if data.firstUser}
				<p class="mb-5 rounded-md bg-s1-wash px-3 py-2 text-sm">
					Noch gibt es keine Konten. Das erste Konto wird zum Administrator-Konto.
				</p>
			{:else if data.signupOpen}
				<div class="mb-5 flex gap-1 rounded-full bg-paper p-1" role="tablist">
					<button type="button" role="tab" aria-selected={mode === 'login'} class="flex-1 rounded-full py-1.5 text-sm font-semibold {mode === 'login' ? 'bg-ink text-white' : 'text-ink-soft'}" onclick={() => (mode = 'login')}>Anmelden</button>
					<button type="button" role="tab" aria-selected={mode === 'register'} class="flex-1 rounded-full py-1.5 text-sm font-semibold {mode === 'register' ? 'bg-ink text-white' : 'text-ink-soft'}" onclick={() => (mode = 'register')}>Konto erstellen</button>
				</div>
			{/if}

			<form
				method="post"
				action="?/{mode}"
				class="space-y-4"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				{#if mode === 'register'}
					<div>
						<label class="label" for="name">Name</label>
						<input class="field" id="name" name="name" autocomplete="name" value={form?.name ?? ''} />
					</div>
				{/if}
				<div>
					<label class="label" for="email">E-Mail</label>
					<input
						class="field"
						id="email"
						name="email"
						type="email"
						required
						autocomplete={mode === 'login' ? 'username webauthn' : 'email'}
						value={form?.email ?? ''}
					/>
				</div>
				<div>
					<label class="label" for="password">Passwort</label>
					<input class="field" id="password" name="password" type="password" required minlength={mode === 'register' ? 8 : undefined} autocomplete={mode === 'login' ? 'current-password' : 'new-password'} />
				</div>
				{#if form?.message}
					<p class="text-sm font-semibold text-s6" role="alert">{form.message}</p>
				{/if}
				<button class="btn btn-primary w-full justify-center" disabled={busy}>
					{mode === 'login' ? 'Anmelden' : 'Konto erstellen'}
				</button>
			</form>

			{#if mode === 'login' && passkeySupported}
				<div class="my-4 flex items-center gap-3 text-xs text-ink-faint">
					<span class="h-px flex-1 bg-line"></span>oder<span class="h-px flex-1 bg-line"></span>
				</div>
				<button type="button" class="btn w-full justify-center" onclick={signInWithPasskey} disabled={busy}>
					<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="4" /><path d="M3 21v-1a5 5 0 0 1 5-5h1M15 13a3 3 0 1 1 3 3v5l-1.5-1.5L18 18" /></svg>
					Mit Passkey anmelden
				</button>
				{#if passkeyError}<p class="mt-2 text-sm text-s6" role="alert">{passkeyError}</p>{/if}
			{/if}

			{#if !data.signupOpen && !data.firstUser}
				<p class="mt-5 text-xs text-ink-faint">Noch kein Konto? Eine Administratorin oder ein Administrator kann dir eines erstellen.</p>
			{/if}
		</div>
	</div>
</main>
