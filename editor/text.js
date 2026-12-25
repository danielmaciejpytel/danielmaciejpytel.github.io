// Small text rules shared by the site and its editor
// Polish typography: a one-letter word stays with the next word, never alone at the end of a line
export const glue = (x) =>
  typeof x === 'string' ? x.replace(/(?<![\p{L}\p{N}])([aiouwz]) /giu, '$1\u00a0')
    : Array.isArray(x) ? x.map(glue)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, glue(v)]))
    : x;

const forms = { en: { game: { one: 'game', other: 'games' }, featured: { one: 'mod', other: 'mods' }, tool: { one: 'tool', other: 'tools' } },
  pl: { game: { one: 'gra', few: 'gry', other: 'gier' }, featured: { one: 'mod', few: 'mody', other: 'modów' }, tool: { one: 'narzędzie', few: 'narzędzia', other: 'narzędzi' } } };
export const groups = ['game', 'featured', 'tool'];
/** "7 gier": how many projects a group has */
export function count(projects, group, lang) {
  const n = projects.filter((p) => p.group === group).length, words = forms[lang][group];
  return `${n}\u00a0${words[new Intl.PluralRules(lang).select(n)] ?? words.other}`;
}
/** Wide cards first, so that the last row is always full */
export const wideCards = (games) => [0, 4, 2][games % 3];

/** Names and cover titles used to be shared by both languages. A draft kept in a browser or an editor left open may still hold such data */
export const splitNames = (projects) => projects.map((p) => {
  if (p.name === undefined) return p;
  const { name, title, en, pl, ...rest } = p, own = () => ({ name, ...(title && { title: [...title] }) });
  return { ...rest, en: { ...own(), ...en }, pl: { ...own(), ...pl } };
});

/** Tells one version of the data from another, to see whether a page already shows the newest one */
export const sum = (text) => { let n = 5381; for (let i = 0; i < text.length; i++) n = (n * 33 + text.charCodeAt(i)) | 0; return String(n); };

export const pictureName = /^[a-z0-9_]+\.(png|jpe?g|webp)$/;
export const cleanName = (file) => file.replace(/\.[^.]*$/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/gi, 'l').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'obraz';
