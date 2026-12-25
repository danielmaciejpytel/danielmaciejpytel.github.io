// Data that would break the site is refused, with a reason. The same rules on this computer and on the site
export async function check(kind, data, hasPicture) {
  const text = (v) => typeof v === 'string';
  if (kind === 'site') {
    if (!['links', 'slides', 'en', 'pl'].every((k) => data?.[k] && typeof data[k] === 'object')) return 'Plik tekstów jest niepełny';
    if (![undefined, false, true].includes(data.evenTitles)) return 'Zły zapis ustawienia tytułów';
    if (!Object.values(data.links).every((v) => /^https:\/\/\S+$/.test(v))) return 'Link musi zaczynać się od https://';
    if (!Array.isArray(data.slides) || !data.slides.length) return 'Na górze strony musi zostać co najmniej jeden slajd';
    for (const { slug, image } of data.slides) if (!text(slug) || !(await hasPicture(image))) return `Slajd ${slug}: nie ma obrazu ${image}`;
    return;
  }
  if (!Array.isArray(data) || data.filter((p) => p.group === 'featured').length !== 1) return 'Lista projektów jest niepełna';
  const seen = new Set();
  for (const p of data) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug ?? '') || seen.has(p.slug)) return `Zły albo powtórzony adres projektu: ${p.slug}`;
    seen.add(p.slug);
    for (const [lang, language] of [['pl', 'polsku'], ['en', 'angielsku']]) if (!text(p[lang]?.name) || !p[lang].name.trim()) return `Projekt ${p.slug} musi mieć nazwę po ${language}`;
    const { name } = p.pl;
    if (!Array.isArray(p.stack) || !p.stack.length || !p.stack.every((s) => text(s) && s)) return `${name}: wpisz co najmniej jedną technologię`;
    if (p.shade && !/^#[0-9a-f]{6}$/i.test(p.shade)) return `${name}: zły kolor cienia`;
    for (const lang of ['pl', 'en']) {
      const x = p[lang];
      if (!x || !['kind', 'role', 'status', 'line'].every((k) => text(x[k])) || !Array.isArray(x.features) || !x.features.every((f) => f.length === 2 && f.every(text))) return `${name}: brakuje pól (${lang})`;
    }
    for (const picture of [p.cover, p.logo, ...(p.shots ?? [])].filter(Boolean))
      if (!(await hasPicture(picture))) return `${name}: nie ma obrazu ${picture}`;
  }
}
