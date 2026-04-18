import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { Groq } from 'groq-sdk';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const repoName = url.searchParams.get('repo')?.trim();
	if (!repoName) {
		return json({ error: 'Missing repo parameter' }, { status: 400 });
	}

	const headers: Record<string, string> = {
		Accept: 'application/vnd.github+json'
	};
	if (env.GITHUB_TOKEN) {
		headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
	}

	try {
		const [repoRes, readmeRes, languagesRes] = await Promise.all([
			fetch(`https://api.github.com/repos/${encodeURI(repoName)}`, { headers }),
			fetch(`https://api.github.com/repos/${encodeURI(repoName)}/readme`, {
				headers: { ...headers, Accept: 'application/vnd.github.raw+json' }
			}),
			fetch(`https://api.github.com/repos/${encodeURI(repoName)}/languages`, { headers })
		]);

		if (!repoRes.ok) {
			return json({ error: 'Failed to fetch repository details' }, { status: 502 });
		}

		const repo = await repoRes.json();
		const readme = readmeRes.ok ? await readmeRes.text() : '';
		const languages = languagesRes.ok ? (await languagesRes.json() as Record<string, number>) : {};

		// Truncate README to avoid blowing up the context
		const truncatedReadme = readme.slice(0, 4000);
		const languageList = Object.keys(languages).slice(0, 10).join(', ');
		const topics = ((repo.topics as string[]) || []).join(', ');

		const groq = new Groq({ apiKey: env.GROQ_API_KEY });

		const completion = await groq.chat.completions.create({
			model: 'llama-3.1-8b-instant',
			temperature: 0.7,
			max_completion_tokens: 512,
			messages: [
				{
					role: 'system',
					content: `You reverse-engineer the most likely prompt someone would give an AI coding assistant to generate a given GitHub repository. Output ONLY the prompt text, nothing else. No preamble, no quotes, no explanation. The prompt should be natural, concise, and specific — like something a developer would actually type. Focus on what the project does, the tech stack, and key features.`
				},
				{
					role: 'user',
					content: `Analyze this repository and generate the prompt that was most likely used to create it.

Name: ${repo.full_name}
Description: ${repo.description || 'None'}
Languages: ${languageList || 'Unknown'}
Topics: ${topics || 'None'}
Stars: ${repo.stargazers_count}
License: ${(repo.license as Record<string, string> | null)?.spdx_id || 'None'}

README (truncated):
${truncatedReadme || 'No README available.'}`
				}
			]
		});

		const prompt = completion.choices[0]?.message?.content?.trim();
		if (!prompt) {
			return json({ error: 'Failed to generate prompt' }, { status: 500 });
		}

		return json({ prompt });
	} catch (e) {
		console.error('Analyze error:', e);
		return json({ error: 'Failed to analyze repository' }, { status: 500 });
	}
};
