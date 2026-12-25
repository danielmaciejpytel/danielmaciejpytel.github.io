// Pulls public numbers from GitHub and Nexus Mods into data/stats.json. Needs no keys (GITHUB_TOKEN only raises GitHub's limit).
// If a service fails, the last saved numbers stay in place.
import { readFile, writeFile } from 'node:fs/promises';

const OWNER = 'danielmaciejpytel';
const CYBERPUNK_ID = 3333;
const file = (name) => new URL(`../data/${name}`, import.meta.url);
const projects = JSON.parse(await readFile(file('projects.json'), 'utf8'));
let old = { projects: {} };
try { old = JSON.parse(await readFile(file('stats.json'), 'utf8')); } catch {}

async function json(url, options = {}) {
  const res = await fetch(url, { ...options, headers: { 'user-agent': 'portfolio-site-build', ...options.headers }, signal: AbortSignal.timeout(20_000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function github(p) {
  if (!p.repo) return {};
  const base = `https://api.github.com/repos/${OWNER}/${p.repo}`;
  const options = process.env.GITHUB_TOKEN ? { headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } } : {};
  const [repo, release] = await Promise.all([json(base, options), json(`${base}/releases/latest`, options)]);
  if (!repo) throw new Error('repository is not public');
  return { updated: repo.pushed_at, version: release?.tag_name ?? null, release: release?.html_url ?? null };
}

async function nexus(p) {
  const query = `{legacyMods(ids:[{gameId:${CYBERPUNK_ID},modId:${p.nexus}}]){nodes{downloads}}}`;
  const res = await json('https://api.nexusmods.com/v2/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) });
  const mod = res?.data?.legacyMods?.nodes?.[0];
  if (!mod) throw new Error('mod not found');
  return { downloads: mod.downloads };
}

const stats = {};
let failed = 0;
await Promise.all(projects.map(async (p) => {
  stats[p.slug] = { ...old.projects[p.slug] };
  for (const [name, read] of [['GitHub', github], ...(p.nexus ? [['Nexus', nexus]] : [])]) {
    try { Object.assign(stats[p.slug], await read(p)); } catch (e) { failed++; console.warn(`! ${p.slug}: ${name} failed (${e.message}), kept the last numbers`); }
  }
}));
const sorted = Object.fromEntries(projects.map((p) => [p.slug, stats[p.slug]]));
await writeFile(file('stats.json'), JSON.stringify({ fetched: failed ? old.fetched ?? null : new Date().toISOString(), projects: sorted }, null, 2) + '\n');
console.log(`Saved numbers for ${projects.length} projects${failed ? `, ${failed} failed` : ''}`);
