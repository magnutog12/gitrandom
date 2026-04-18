<script lang="ts">
	import { browser } from '$app/environment';

	type Repo = {
		name: string;
		description: string | null;
		stars: number;
		language: string | null;
		url: string;
	};

	type SavedRepo = Repo & { savedAt: number; favorited?: boolean };

	// Core state
	let topic = $state('');
	let repo = $state<Repo | null>(null);
	let error = $state('');
	let loading = $state(false);

	// Prompt analysis
	let analyzingPrompt = $state(false);
	let generatedPrompt = $state<string | null>(null);
	let promptError = $state('');
	let copied = $state(false);

	// Filters
	let showFilters = $state(false);
	let filterLanguage = $state('');
	let filterStarsMin = $state('');
	let filterStarsMax = $state('');
	let filterCreatedAfter = $state('');
	let filterLicense = $state('');

	// History & favorites
	let sidebarTab = $state<'history' | 'favorites'>('history');
	let showSidebar = $state(false);
	let history = $state<SavedRepo[]>(loadStorage('gitrandom-history', []));
	let favorites = $state<SavedRepo[]>(loadStorage('gitrandom-favorites', []));

	function loadStorage<T>(key: string, fallback: T): T {
		if (!browser) return fallback;
		try {
			const raw = localStorage.getItem(key);
			return raw ? JSON.parse(raw) : fallback;
		} catch {
			return fallback;
		}
	}

	function saveHistory() {
		if (!browser) return;
		localStorage.setItem('gitrandom-history', JSON.stringify(history));
	}

	function saveFavorites() {
		if (!browser) return;
		localStorage.setItem('gitrandom-favorites', JSON.stringify(favorites));
	}

	function addToHistory(r: Repo) {
		// Avoid duplicates at the top
		history = [{ ...r, savedAt: Date.now() }, ...history.filter((h) => h.name !== r.name)].slice(0, 50);
		saveHistory();
	}

	function toggleFavorite(r: Repo) {
		const idx = favorites.findIndex((f) => f.name === r.name);
		if (idx >= 0) {
			favorites = favorites.filter((_, i) => i !== idx);
		} else {
			favorites = [{ ...r, savedAt: Date.now(), favorited: true }, ...favorites];
		}
		saveFavorites();
	}

	function isFavorited(name: string): boolean {
		return favorites.some((f) => f.name === name);
	}

	function clearHistory() {
		history = [];
		saveHistory();
	}

	async function generate() {
		const q = topic.trim();
		if (!q) return;

		loading = true;
		error = '';
		repo = null;
		generatedPrompt = null;
		promptError = '';

		try {
			const params = new URLSearchParams({ topic: q });
			if (filterLanguage.trim()) params.set('language', filterLanguage.trim());
			if (filterStarsMin.trim()) params.set('starsMin', filterStarsMin.trim());
			if (filterStarsMax.trim()) params.set('starsMax', filterStarsMax.trim());
			if (filterCreatedAfter.trim()) params.set('createdAfter', filterCreatedAfter.trim());
			if (filterLicense.trim()) params.set('license', filterLicense.trim());

			const res = await fetch(`/api/random?${params}`);
			const data = await res.json();

			if (!res.ok) {
				error = data.error || 'Something went wrong';
				return;
			}

			repo = data;
			addToHistory(data);
		} catch {
			error = 'Failed to fetch. Please try again.';
		} finally {
			loading = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Enter') generate();
	}

	async function analyzePrompt() {
		if (!repo) return;
		analyzingPrompt = true;
		promptError = '';
		generatedPrompt = null;

		try {
			const res = await fetch(`/api/analyze?repo=${encodeURIComponent(repo.name)}`);
			const data = await res.json();

			if (!res.ok) {
				promptError = data.error || 'Failed to analyze';
				return;
			}

			generatedPrompt = data.prompt;
		} catch {
			promptError = 'Failed to analyze repository.';
		} finally {
			analyzingPrompt = false;
		}
	}

	async function copyPrompt() {
		if (!generatedPrompt) return;
		await navigator.clipboard.writeText(generatedPrompt);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}

	function selectFromSidebar(r: SavedRepo) {
		repo = { name: r.name, description: r.description, stars: r.stars, language: r.language, url: r.url };
		generatedPrompt = null;
		promptError = '';
		showSidebar = false;
	}

	function formatStars(n: number): string {
		if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
		return String(n);
	}

	function timeAgo(ts: number): string {
		const diff = Date.now() - ts;
		const mins = Math.floor(diff / 60000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins}m ago`;
		const hrs = Math.floor(mins / 60);
		if (hrs < 24) return `${hrs}h ago`;
		const days = Math.floor(hrs / 24);
		return `${days}d ago`;
	}

	const licenses = [
		['', 'Any'],
		['mit', 'MIT'],
		['apache-2.0', 'Apache 2.0'],
		['gpl-3.0', 'GPL 3.0'],
		['bsd-2-clause', 'BSD 2-Clause'],
		['bsd-3-clause', 'BSD 3-Clause'],
		['mpl-2.0', 'MPL 2.0'],
		['unlicense', 'Unlicense']
	];
</script>

<svelte:head>
	<title>GitRandom</title>
</svelte:head>

<!-- Sidebar overlay -->
{#if showSidebar}
	<button class="fixed inset-0 z-40 bg-black/50" onclick={() => (showSidebar = false)} aria-label="Close sidebar"></button>
{/if}

<!-- Sidebar -->
<aside
	class="fixed right-0 top-0 z-50 flex h-full w-80 flex-col border-l border-zinc-800 bg-zinc-950 transition-transform duration-200 {showSidebar ? 'translate-x-0' : 'translate-x-full'}"
>
	<div class="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
		<div class="flex gap-1">
			<button
				onclick={() => (sidebarTab = 'history')}
				class="rounded-md px-3 py-1.5 text-sm font-medium transition {sidebarTab === 'history' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'}"
			>
				History
			</button>
			<button
				onclick={() => (sidebarTab = 'favorites')}
				class="rounded-md px-3 py-1.5 text-sm font-medium transition {sidebarTab === 'favorites' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'}"
			>
				Favorites
			</button>
		</div>
		<button onclick={() => (showSidebar = false)} aria-label="Close sidebar" class="text-zinc-400 hover:text-zinc-200">
			<svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
				<path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
			</svg>
		</button>
	</div>

	<div class="flex-1 overflow-y-auto">
		{#if sidebarTab === 'history'}
			{#if history.length === 0}
				<p class="p-4 text-center text-sm text-zinc-500">No history yet. Discover some repos!</p>
			{:else}
				<div class="flex items-center justify-between border-b border-zinc-800/50 px-4 py-2">
					<span class="text-xs text-zinc-500">{history.length} repos</span>
					<button onclick={clearHistory} class="text-xs text-zinc-500 hover:text-red-400 transition">Clear all</button>
				</div>
				{#each history as item (item.name)}
					<button
						onclick={() => selectFromSidebar(item)}
						class="flex w-full flex-col gap-1 border-b border-zinc-800/50 px-4 py-3 text-left transition hover:bg-zinc-900"
					>
						<span class="text-sm font-medium text-indigo-400 truncate">{item.name}</span>
						<div class="flex items-center gap-3 text-xs text-zinc-500">
							<span>&#9733; {formatStars(item.stars)}</span>
							{#if item.language}<span>{item.language}</span>{/if}
							<span class="ml-auto">{timeAgo(item.savedAt)}</span>
						</div>
					</button>
				{/each}
			{/if}
		{:else}
			{#if favorites.length === 0}
				<p class="p-4 text-center text-sm text-zinc-500">No favorites yet. Heart a repo to save it!</p>
			{:else}
				{#each favorites as item (item.name)}
					<button
						onclick={() => selectFromSidebar(item)}
						class="flex w-full flex-col gap-1 border-b border-zinc-800/50 px-4 py-3 text-left transition hover:bg-zinc-900"
					>
						<span class="text-sm font-medium text-indigo-400 truncate">{item.name}</span>
						<div class="flex items-center gap-3 text-xs text-zinc-500">
							<span>&#9733; {formatStars(item.stars)}</span>
							{#if item.language}<span>{item.language}</span>{/if}
						</div>
					</button>
				{/each}
			{/if}
		{/if}
	</div>
</aside>

<main class="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 text-zinc-100">
	<!-- History/Favorites toggle button -->
	<button
		onclick={() => (showSidebar = true)}
		title="History & Favorites"
		class="fixed right-4 top-4 z-30 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-zinc-400 transition hover:border-indigo-500 hover:text-indigo-400"
	>
		<svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
			<path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
		</svg>
	</button>

	<div class="w-full max-w-lg">
		<h1 class="mb-2 text-center text-4xl font-bold tracking-tight">GitRandom</h1>
		<p class="mb-8 text-center text-zinc-400">Discover random repos and get inspired!</p>

		<div class="flex gap-2">
			<input
				type="text"
				bind:value={topic}
				onkeydown={handleKeydown}
				placeholder="Enter a topic... e.g. python, Svelte, machine learning"
				class="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-zinc-100 placeholder-zinc-500 outline-none transition focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
			/>
			<button
				onclick={generate}
				disabled={loading || !topic.trim()}
				class="rounded-lg bg-indigo-600 px-5 py-2.5 font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
			>
				{loading ? 'Finding...' : 'Search'}
			</button>
		</div>

		<!-- Filter toggle -->
		<button
			onclick={() => (showFilters = !showFilters)}
			class="mt-3 flex items-center gap-1.5 text-sm text-zinc-500 transition hover:text-zinc-300"
		>
			<svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
				<path stroke-linecap="round" stroke-linejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75" />
			</svg>
			Filters
			<svg class="h-3 w-3 transition {showFilters ? 'rotate-180' : ''}" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
				<path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
			</svg>
		</button>

		<!-- Filter panel -->
		{#if showFilters}
			<div class="mt-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
				<div class="grid grid-cols-2 gap-3">
					<div>
						<label for="f-lang" class="mb-1 block text-xs text-zinc-400">Language</label>
						<input
							id="f-lang"
							type="text"
							bind:value={filterLanguage}
							placeholder="e.g. Python"
							class="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
						/>
					</div>
					<div>
						<label for="f-license" class="mb-1 block text-xs text-zinc-400">License</label>
						<select
							id="f-license"
							bind:value={filterLicense}
							class="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-indigo-500"
						>
							{#each licenses as [value, label]}
								<option {value}>{label}</option>
							{/each}
						</select>
					</div>
					<div>
						<label for="f-stars-min" class="mb-1 block text-xs text-zinc-400">Stars min</label>
						<input
							id="f-stars-min"
							type="number"
							bind:value={filterStarsMin}
							placeholder="0"
							min="0"
							class="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
						/>
					</div>
					<div>
						<label for="f-stars-max" class="mb-1 block text-xs text-zinc-400">Stars max</label>
						<input
							id="f-stars-max"
							type="number"
							bind:value={filterStarsMax}
							placeholder="Any"
							min="0"
							class="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500"
						/>
					</div>
					<div class="col-span-2">
						<label for="f-created" class="mb-1 block text-xs text-zinc-400">Created after</label>
						<input
							id="f-created"
							type="date"
							bind:value={filterCreatedAfter}
							class="w-full rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-indigo-500"
						/>
					</div>
				</div>
			</div>
		{/if}

		{#if error}
			<p class="mt-4 text-center text-red-400">{error}</p>
		{/if}

		{#if repo}
			<div class="mt-6 flex gap-3 items-start">
				<a
					href={repo.url}
					target="_blank"
					rel="noopener noreferrer"
					class="flex-1 block rounded-xl border border-zinc-800 bg-zinc-900 p-6 transition hover:border-zinc-600"
				>
					<h2 class="mb-2 text-xl font-semibold text-indigo-400 truncate">{repo.name}</h2>
					<p class="mb-4 text-zinc-300 line-clamp-3">
						{repo.description || 'No description provided.'}
					</p>
					<div class="flex gap-4 text-sm text-zinc-400">
						<span title="Stars">&#9733; {formatStars(repo.stars)}</span>
						{#if repo.language}
							<span>{repo.language}</span>
						{/if}
					</div>
				</a>
				<div class="flex shrink-0 flex-col gap-2">
					<button
						onclick={() => repo && toggleFavorite(repo)}
						title={repo && isFavorited(repo.name) ? 'Remove from favorites' : 'Add to favorites'}
						class="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-3 transition hover:border-pink-500 {repo && isFavorited(repo.name) ? 'text-pink-400' : 'text-zinc-400 hover:text-pink-400'}"
					>
						<svg class="h-5 w-5" fill={repo && isFavorited(repo.name) ? 'currentColor' : 'none'} viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
							<path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
						</svg>
					</button>
					<button
						onclick={analyzePrompt}
						disabled={analyzingPrompt}
						title="Analyze likely generation prompt"
						class="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-3 text-zinc-400 transition hover:border-indigo-500 hover:text-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed"
					>
						{#if analyzingPrompt}
							<svg class="h-5 w-5 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
								<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
								<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
							</svg>
						{:else}
							<svg class="h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor">
								<path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 0 0-2.455 2.456Z" />
							</svg>
						{/if}
					</button>
				</div>
			</div>

			{#if promptError}
				<p class="mt-3 text-center text-sm text-red-400">{promptError}</p>
			{/if}

			{#if generatedPrompt}
				<div class="mt-3 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
					<div class="mb-2 flex items-center justify-between">
						<h3 class="text-sm font-medium text-zinc-400">Likely generation prompt</h3>
						<button
							onclick={copyPrompt}
							class="rounded-md px-2 py-1 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-200"
						>
							{copied ? 'Copied!' : 'Copy'}
						</button>
					</div>
					<pre class="whitespace-pre-wrap text-sm text-zinc-200 leading-relaxed">{generatedPrompt}</pre>
				</div>
			{/if}
		{/if}
	</div>
</main>
