import type { ImageMetadata } from 'astro';
import { glue, splitNames, sum } from '../../editor/text.js';
import projectsData from '../../data/projects.json';
import siteData from '../../data/site.json';
import statsData from '../../data/stats.json';

export type Lang = 'en' | 'pl';
type Text = { name: string; title?: string[]; kind: string; brush?: string; role: string; status: string; line: string; features: string[][] };
export type Project = {
  slug: string; repo?: string; nexus?: number; group: string; shade?: string;
  logo?: string; cover?: string; shots?: string[]; anims?: boolean; releaseNote?: boolean;
  stack: string[]; en: Text; pl: Text;
};
type Stats = { updated?: string; version?: string | null; release?: string | null; downloads?: number };

export const projects = (splitNames(projectsData) as Project[]).map((p) => ({ ...p, pl: glue(p.pl) as Text }));
export const statsOf = (p: Project): Stats => (statsData.projects as Record<string, Stats>)[p.slug] ?? {};
export const fetched = statsData.fetched as string | null;

const files = import.meta.glob<{ default: ImageMetadata }>('../assets/{projects,covers}/*', { eager: true });
export function image(name: string): ImageMetadata {
  const found = files[`../assets/projects/${name}`] ?? files[`../assets/covers/${name}`];
  if (!found) throw new Error(`Missing image: ${name}`);
  return found.default;
}

export const languages = [{ params: { lang: undefined }, props: { lang: 'en' as Lang } }, { params: { lang: 'pl' }, props: { lang: 'pl' as Lang } }];
export const url = (lang: Lang, path = '') => `/${lang === 'pl' ? 'pl/' : ''}${path}`;
export const date = (iso: string, lang: Lang) => new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Warsaw' }).format(new Date(iso));
export const number = (n: number, lang: Lang) => new Intl.NumberFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', { useGrouping: 'always' } as Intl.NumberFormatOptions).format(n);

export const links = siteData.links;
/** One size and one line for all titles, unless turned off in the editor */
export const evenTitles = (siteData as { evenTitles?: boolean }).evenTitles !== false || undefined;

// Marks for the editor: what a click opens (pick), which text it is (edit, live) and which picture (named)
export const version = sum(JSON.stringify(projectsData) + JSON.stringify(siteData));
const marks = (x: Record<string, string | undefined>) => x;
export const named = (picture?: string) => marks({ 'data-name': picture });
export const pick = (...paths: string[]) => marks({ 'data-edit': paths.join(' ') });
export const live = (path: string, parts?: 'lines' | 'sentences') => marks({ 'data-live': path, 'data-parts': parts });
export const edit = (path: string, parts?: 'lines' | 'sentences') => marks({ 'data-edit': path, 'data-live': path, 'data-parts': parts });
export const editor = (p: Project) => {
  const path = (key: string) => `project:${p.slug}:${key}`;
  return { edit: (key: string) => edit(path(key)), live: (key: string, parts?: 'lines') => live(path(key), parts), pick: (...keys: string[]) => pick(...keys.map(path)) };
};

// Texts and links are in data/site.json
export const ui = { en: siteData.en, pl: glue(siteData.pl) as typeof siteData.pl };
