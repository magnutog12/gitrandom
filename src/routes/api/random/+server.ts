import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const topic = url.searchParams.get('topic')?.trim();
	if (!topic) {
		return json({ error: 'Missing topic parameter' }, { status: 400 });
	}

	const language = url.searchParams.get('language')?.trim();
	const starsMin = url.searchParams.get('starsMin')?.trim();
	const starsMax = url.searchParams.get('starsMax')?.trim();
	const createdAfter = url.searchParams.get('createdAfter')?.trim();
	const license = url.searchParams.get('license')?.trim();

	// Build GitHub search query with qualifiers
	let query = topic;
	if (language) query += ` language:${language}`;
	if (starsMin && starsMax) {
		query += ` stars:${starsMin}..${starsMax}`;
	} else if (starsMin) {
		query += ` stars:>=${starsMin}`;
	} else if (starsMax) {
		query += ` stars:<=${starsMax}`;
	}
	if (createdAfter) query += ` created:>${createdAfter}`;
	if (license) query += ` license:${license}`;

	const page = Math.floor(Math.random() * 10) + 1;
	const perPage = 30;

	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json'
	};
	if (env.GITHUB_TOKEN) {
		headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
	}

	const searchUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=${perPage}&page=${page}`;

	const res = await fetch(searchUrl, { headers });

	if (!res.ok) {
		const body = await res.text();
		console.error('GitHub API error:', res.status, body);
		return json({ error: 'GitHub API request failed' }, { status: 502 });
	}

	const data = await res.json();
	const items = data.items;

	if (!items || items.length === 0) {
		return json({ error: 'No repositories found for that topic' }, { status: 404 });
	}

	const repo = items[Math.floor(Math.random() * items.length)];

	return json({
		name: repo.full_name,
		description: repo.description,
		stars: repo.stargazers_count,
		language: repo.language,
		url: repo.html_url
	});
};
