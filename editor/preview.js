// Shows data that is not published yet on a page of the site that was built from older data.
// The marks from src/lib/site.ts say what is where. Works on a shown page and on one only read into memory
import { count, glue, groups, wideCards } from './text.js';
import { write } from './page.js';

const TWO_LANGUAGES = ['name', 'title', 'kind', 'role', 'status', 'line', 'brush', 'features'];
const built = new Map(); // picture name → how a built page shows it
const drawings = new Map(); // project → its cover drawn in code
const originals = new WeakMap(); // page → its first cards
export const builtPicture = (name) => built.get(name)?.src;
export const forgetPictures = () => built.clear();

/** Turns the page of one project into the page of another one that has no page yet */
export function adopt(doc, from, to) {
  rename(doc.querySelector('article'), from, to);
  doc.querySelectorAll('.hero-text .row > a').forEach((a) => a.remove());
  for (const key of ['version', 'updated', 'downloads']) doc.querySelector(`.facts [data-edit="site:${key}"]`)?.parentElement.remove();
}
function rename(node, from, to) {
  for (const el of [node, ...node.querySelectorAll('*')])
    for (const key of ['edit', 'live']) if (el.dataset?.[key]) el.dataset[key] = el.dataset[key].replaceAll(`project:${from}:`, `project:${to}:`);
}

export function apply(doc, data, lang, pictureUrl) {
  const find = (slug) => data.projects.find((p) => p.slug === slug);
  const all = (sel, from = doc) => [...from.querySelectorAll(sel)];
  const make = (tag, props = {}, marks = {}) => { const el = Object.assign(doc.createElement(tag), props); Object.assign(el.dataset, marks); return el; };

  if (!originals.has(doc)) {
    for (const img of all('img[data-name]')) built.set(img.dataset.name, { src: img.getAttribute('src'), srcset: img.getAttribute('srcset'), sizes: img.getAttribute('sizes') });
    for (const a of all('.card .art,.hero-pic > .art')) drawings.set(slugOf(a.closest('[data-edit]')), a.cloneNode(true));
    originals.set(doc, new Map(all('.card').map((c) => [c.id, c.cloneNode(true)])));
  }
  const firstCards = originals.get(doc);

  function slugOf(el) { return el?.dataset.edit?.match(/project:([^:]+):/)?.[1]; }
  const setPicture = (img, name) => {
    if (img.dataset.name === name) return;
    const known = built.get(name);
    for (const key of ['srcset', 'sizes']) if (known?.[key]) img.setAttribute(key, known[key]); else img.removeAttribute(key);
    img.setAttribute('src', known?.src ?? pictureUrl(name));
    img.dataset.name = name;
  };
  // A cover is a picture, a drawing made in code, or nothing
  const setCover = (box, p) => {
    let img = box.querySelector(':scope > img');
    const art = box.querySelector('.art');
    if (p.cover) {
      art?.remove();
      if (!img) { img = make('img', { alt: '' }); box.prepend(img); }
      setPicture(img, p.cover);
    } else {
      img?.remove();
      if (!art && drawings.has(p.slug)) box.prepend(doc.importNode(drawings.get(p.slug), true));
    }
  };
  // As many children as there are items. New ones copy the last one
  const fit = (box, sel, n, blank) => {
    const now = all(`:scope > ${sel}`, box);
    while (now.length > n) now.pop().remove();
    while (now.length < n) { const el = now.length ? now.at(-1).cloneNode(true) : blank(); (now.at(-1) ? now.at(-1).after(el) : box.append(el)); now.push(el); }
    return now;
  };
  const cards = (grid, list, wide = 0) => {
    const now = new Map(all(':scope > .card', grid).map((c) => [c.id, c]));
    const next = list.map((p, i) => {
      let card = now.get(p.slug) ?? firstCards.get(p.slug)?.cloneNode(true);
      if (!card) { const [slug, some] = [...firstCards][0]; card = some.cloneNode(true); card.id = p.slug; card.querySelector('.snow')?.remove(); card.querySelector('.cover .art')?.remove(); rename(card, slug, p.slug); }
      card.classList.toggle('big', i < wide);
      const cover = card.querySelector('.cover');
      cover.style.setProperty('--shade', p.shade);
      setCover(cover, p);
      card.querySelector('.chip').textContent = p.stack[0];
      return card;
    });
    if (next.some((c, i) => c !== grid.children[i]) || next.length !== grid.children.length) grid.replaceChildren(...next);
  };

  /* home page */
  const games = data.projects.filter((p) => p.group === 'game'), hero = doc.querySelector('.hero:not(.sub)');
  if (hero) {
    all('.counts span').forEach((el, i) => { el.textContent = count(data.projects, groups[i], lang); });
    const slides = data.site.slides.filter((s) => find(s.slug)), pic = hero.querySelector('.hero-pic');
    fit(pic, '.slide', slides.length).forEach((el, i) => {
      const p = find(slides[i].slug), a = el.querySelector('a');
      setPicture(el.querySelector('img'), slides[i].image);
      rename(a, slugOf(a), p.slug);
      a.querySelector('.kind').textContent = `${p[lang].kind}, ${p.stack[0]}`;
    });
    fit(pic.querySelector('.dots'), 'button', slides.length).forEach((b, i) => b.setAttribute('aria-label', find(slides[i].slug)[lang].name));
    showSlide(doc, Math.max(0, Math.min(slides.length - 1, all('.slide').findIndex((s) => s.classList.contains('on')))));
    cards(doc.querySelector('#projects .grid'), games, wideCards(games.length));
    cards(doc.querySelector('#tools .grid'), data.projects.filter((p) => p.group === 'tool'));
    const label = doc.querySelector('.count b')?.nextSibling;
    if (label) label.textContent = ` ${textOf(data, 'site:downloads', lang).toLowerCase().replace('nexus', 'Nexus')}`;
  }

  /* page of a project */
  const sub = doc.querySelector('.hero.sub'), p = sub && find(slugOf(sub.querySelector('h1')));
  if (p) {
    sub.querySelector('h1').classList.toggle('long', p[lang].name.length > 16);
    if (p.group !== 'featured') setCover(sub.querySelector('.hero-pic'), p);
    const stack = doc.querySelector(`.facts [data-edit="project:${p.slug}:stack"]`);
    if (stack) stack.textContent = p.stack.join(', ');
    const points = doc.querySelector('.points'), blank = () => { const div = make('div'); div.append(make('dt'), make('dd')); return div; };
    fit(points, 'div', p[lang].features.length, blank).forEach((div, i) => {
      div.dataset.edit = `project:${p.slug}:features.${i}`;
      ['dt', 'dd'].forEach((tag, k) => { div.querySelector(tag).dataset.live = `${div.dataset.edit}.${k}`; });
    });
    let shots = doc.querySelector('.shots');
    if (!shots && p.shots) {
      const section = make('section', { className: 'wrap block' });
      shots = make('div', { className: 'shots' }, { edit: `project:${p.slug}:shots` });
      section.append(shots); points.closest('section').before(section);
    }
    if (shots) {
      const names = p.shots ?? [];
      shots.closest('section').hidden = !names.length;
      shots.classList.toggle('one', names.length === 1);
      fit(shots, 'img', names.length, () => make('img', { alt: '' })).forEach((img, i) => setPicture(img, names[i]));
    }
    const at = data.projects.indexOf(p);
    cards(doc.querySelector('article > nav .grid'), [...data.projects.slice(at + 1), ...data.projects.slice(0, at)].filter((q) => q.group !== 'featured').slice(0, 3));
  }

  /* both */
  doc.documentElement.toggleAttribute('data-even', data.site.evenTitles !== false);
  for (const img of all('[data-edit*=":logo"] img[data-name],.art-logo img[data-name]')) setPicture(img, data.projects.find((q) => q.group === 'featured').logo);
  const snow = doc.querySelector('.snow-switch');
  if (snow) { const { snowOn, snowOff } = data.site[lang], on = snow.textContent && snow.textContent === snow.dataset.on; Object.assign(snow.dataset, { on: snowOff, off: snowOn }); if (snow.textContent) snow.textContent = on ? snowOff : snowOn; }
  for (const el of all('[data-live]')) {
    const value = textOf(data, el.dataset.live, lang);
    if (value !== undefined && value !== shownText(el)) write(el, value);
  }
}
function textOf(data, path, lang) {
  const [scope, a, b] = path.split(':');
  const dig = (from, keys) => keys.split('.').reduce((x, k) => x?.[k], from);
  let value;
  if (scope === 'site') value = dig(data.site[lang], a);
  else {
    const p = data.projects.find((q) => q.slug === a), two = TWO_LANGUAGES.includes(b.split('.')[0]);
    if (!p) return undefined;
    value = b === 'title' ? (p[lang].title ?? [p[lang].name]).join('\n') : dig(two ? p[lang] : p, b) ?? '';
    if (!two) return value;
  }
  return lang === 'pl' ? glue(value) : value;
}
function shownText(el) {
  const spans = [...el.querySelectorAll(':scope > span')];
  if (el.dataset.parts === 'lines') return spans.map((s) => s.textContent).join('\n');
  if (el.dataset.parts) return spans.map((s) => s.textContent.trim()).join(' ');
  return [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
}
export function showSlide(doc, n) {
  doc.querySelectorAll('.slide').forEach((s, i) => s.classList.toggle('on', i === n));
  doc.querySelectorAll('.dots button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === n)));
}
