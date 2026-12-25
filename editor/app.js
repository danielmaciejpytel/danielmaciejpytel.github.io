// The editor itself. Where the data comes from and where it goes is in local.js (this computer) and online.js (the site)
let backend;
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat(9).filter((k) => k != null && k !== false)); return e; };
const button = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });
const small = matchMedia('(max-width:760px)');
const view = { view: 'page', lang: 'pl', device: 'desk', slug: '' };
const frame = $('iframe'), popBox = $('#pop'), langName = { pl: 'Polski', en: 'English' };
let data, saved, before, past = [], future = [], pop = null, chosen = 'texts';

/* saving */
let timer, busy = false, again = false, notice = '', lastField = null, keys = 0;
const copy = () => JSON.stringify(data);
const nameOf = (p) => p[view.lang].name;
const project = (slug) => data.projects.find((p) => p.slug === slug);
const state = (text, bad = false) => { $('#state').textContent = text; $('#state').className = bad ? 'bad' : ''; };
const steps = () => { $('#publish').disabled = !backend.changed?.() && !pop?.dirty && copy() === saved; $('#undo').disabled = !past.length && !pop?.dirty; $('#redo').disabled = !future.length || !!pop; };
const unsaved = () => data && (pop?.dirty || copy() !== saved);
function remember(old) { past.push(old); if (past.length > 200) past.shift(); future = []; before = copy(); }
// In the window over the page nothing is saved before "Gotowe". On the board every change is saved by itself
function changed(field = null) {
  if (pop) { pop.dirty = true; steps(); return; }
  if (field === null || field !== lastField) remember(before); else before = copy();
  lastField = field;
  schedule();
}
function schedule() { state('Zapisuję'); clearTimeout(timer); timer = setTimeout(save, 500); steps(); }
async function save() {
  clearTimeout(timer);
  if (busy) { again = true; return; }
  busy = true;
  const text = pop ? pop.before : copy();
  try {
    if (text !== saved) { await backend.save(JSON.parse(text)); saved = text; pop?.shows.forEach((show) => show()); }
    state(backend.online ? `${backend.status()}${notice.replace('Zapisane', '')}` : notice || backend.status());
    notice = '';
    if (backend.online && view.view === 'board') loadCovers();
  } catch (e) { state(e.message === 'Failed to fetch' ? 'Edytor nie działa. Uruchom editor.cmd jeszcze raz' : `Niezapisane: ${e.message}`, true); if (!e.refused) timer = setTimeout(save, 3000); }
  busy = false;
  steps();
  if (again) { again = false; save(); }
}
function travel(from, to) {
  if (pop?.dirty) return cancel();
  close();
  if (!from.length) return;
  to.push(copy()); data = JSON.parse(from.pop()); before = copy(); lastField = null;
  if (chosen !== 'texts' && !project(chosen)) chosen = 'texts';
  if (view.slug && !project(view.slug)) view.slug = '';
  schedule(); draw();
}
$('#undo').onclick = () => travel(past, future);
$('#redo').onclick = () => travel(future, past);
addEventListener('beforeunload', (e) => { if (unsaved()) e.preventDefault(); });

/* fields. Each one can also show its text on the page while you type */
const tell = (message) => backend.tell(message);
function field(label, get, set, { area = false, path, lang, ...props } = {}) {
  const id = `f${++keys}`;
  const input = el(area ? 'textarea' : 'input', { value: get() ?? '', ...props });
  if (lang) input.lang = lang;
  const show = () => { if (pop && path && (!lang || lang === view.lang)) tell({ type: 'text', path, value: input.value }); };
  input.oninput = () => { set(input.value); show(); changed(id); };
  input.onblur = () => { if (lastField === id) lastField = null; };
  pop?.shows.push(show);
  return el('label', {}, label, input);
}
const prop = (label, owner, key, props, optional = false) => field(label, () => owner[key], (v) => { if (v === '' && optional) delete owner[key]; else owner[key] = v; }, props);
const act = (change) => { change(); changed(); if (pop) drawPop(); else draw(); };
const swap = (list, a, b) => { [list[a], list[b]] = [list[b], list[a]]; };
const arrows = (count, i, move, [back, on] = ['↑', '↓']) => [
  button(back, () => act(() => move(i, i - 1)), { disabled: !i, ariaLabel: 'Przesuń wcześniej' }),
  button(on, () => act(() => move(i, i + 1)), { disabled: i === count - 1, ariaLabel: 'Przesuń dalej' })];
const picture = (name) => el('img', { className: 'pic', src: backend.pictureUrl(name), alt: '' });
function upload(text, done, multiple = false) {
  const input = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple, hidden: true });
  input.onchange = async () => {
    try {
      const names = [];
      for (const file of input.files) { state(`Wgrywam ${file.name}`); names.push(await backend.upload(file)); }
      if (names.length && !input.isConnected) return state('Okienko zostało zamknięte przed końcem wgrywania. Wgraj zdjęcie jeszcze raz', true);
      if (names.length) { state('Zdjęcie wgrane'); act(() => done(names)); }
    } catch (e) { state(e.message, true); }
  };
  return [button(text, () => input.click()), input];
}
const langs = (now, set) => el('div', { className: 'set' }, ['pl', 'en'].map((l) => button(langName[l], () => set(l), { ariaPressed: String(l === now) })));

/* what can be edited: name of the part of the site, then its fields */
const siteNames = { tagline: 'Odręczne hasło', bar: 'Tekst na czarnym pasku', intro: 'Opis', browse: 'Pierwszy przycisk', mods: 'Nagłówek modyfikacji', games: 'Nagłówek gier', toolsTitle: 'Nagłówek narzędzi', contactTitle: 'Nagłówek linków', title: 'Tytuł karty w przeglądarce', compareText: 'Podpis animacji', fetched: 'Podpis pod liczbami', snowOn: 'Przycisk, gdy śnieg nie pada', snowOff: 'Przycisk, gdy śnieg pada', downloads: 'Podpis liczby pobrań' };
const linkNames = { github: 'Link do GitHuba', artstation: 'Link do ArtStation', linkedin: 'Link do LinkedIn' };
function even() {
  const input = el('input', { type: 'checkbox', checked: data.site.evenTitles !== false });
  const show = () => { if (pop) tell({ type: 'even', on: input.checked }); };
  input.onchange = () => { if (input.checked) delete data.site.evenTitles; else data.site.evenTitles = false; show(); changed(); };
  pop?.shows.push(show);
  return [el('label', { className: 'check' }, input, 'Wszystkie tytuły w jednej linii i w jednym rozmiarze'), el('p', { className: 'hint', textContent: 'Gdy jeden się nie mieści, maleją wszystkie razem.' })];
}
const projectFields = {
  name: (p, l) => [local(p, l, 'name', 'Nazwa'), pop && !view.slug && even()],
  line: (p, l) => local(p, l, 'line', 'Opis', true), kind: (p, l) => local(p, l, 'kind', 'Rodzaj'), status: (p, l) => local(p, l, 'status', 'Stan'), role: (p, l) => local(p, l, 'role', 'Twoja rola'), brush: (p, l) => local(p, l, 'brush', 'Odręczny dopisek'),
  stack: (p) => field('Technologie, po przecinku (pierwsza jest na karcie)', () => p.stack.join(', '), (v) => { p.stack = v.split(',').map((s) => s.trim()).filter(Boolean); }),
  title: (p, l) => field('Tytuł na okładce, każda linia osobno', () => (p[l].title ?? []).join('\n'), (v) => { const t = v.split('\n').map((s) => s.trim()).filter(Boolean); if (t.length) p[l].title = t; else delete p[l].title; }, { area: true, lang: l, path: `project:${p.slug}:title` }),
  shade: (p) => prop('Kolor cienia pod tytułem', p, 'shade', { type: 'color' }),
  repo: (p) => prop('Repozytorium na GitHubie (sama nazwa)', p, 'repo', {}, true),
  logo: (p) => el('div', { className: 'item' }, picture(p.logo), el('div', { className: 'tools' }, upload('Zmień logo', ([name]) => { p.logo = name; }))),
  cover: (p) => [
    pop && p.cover && picture(p.cover),
    !p.cover && el('p', { className: 'hint', textContent: 'Ten projekt nie ma zdjęcia na okładce.' }),
    el('div', { className: 'tools' }, upload(p.cover ? 'Zmień zdjęcie' : 'Wgraj zdjęcie', ([name]) => { p.cover = name; }), p.cover && button('Usuń zdjęcie', () => act(() => { delete p.cover; }))),
    el('p', { className: 'hint', textContent: 'Najważniejsza rzecz niech będzie po lewej, bo po prawej jest tytuł.' })],
  shots: (p) => {
    const shots = p.shots ?? [];
    return [shots.map((name, i) => el('div', { className: 'item line' }, picture(name), el('div', { className: 'tools' }, arrows(shots.length, i, (a, b) => swap(shots, a, b)), button('Usuń', () => act(() => { shots.splice(i, 1); if (!shots.length) delete p.shots; }))))),
      el('div', { className: 'tools' }, upload('Dodaj zrzuty', (names) => { p.shots = [...shots, ...names]; }, true))];
  },
  features: (p, l, at) => {
    const both = (change) => ['pl', 'en'].forEach((x) => change(p[x].features));
    const list = p[l].features.map((_, i) => i).filter((i) => at === undefined || i === +at);
    return [list.map((i) => el('div', { className: 'item' }, ['Nagłówek', 'Tekst'].map((label, k) => prop(label, p[l].features[i], k, { area: k === 1, lang: l, path: `project:${p.slug}:features.${i}.${k}` })),
      el('div', { className: 'tools' }, at === undefined && arrows(p[l].features.length, i, (a, b) => both((f) => swap(f, a, b))), at === undefined && button('Usuń punkt', () => act(() => both((f) => f.splice(i, 1))))))),
      at === undefined && el('div', { className: 'tools' }, button('Dodaj punkt', () => act(() => both((f) => f.push(['', ''])))))];
  }
};
const local = (p, l, key, label, area = false) => prop(label, p[l], key, { area, lang: l, path: `project:${p.slug}:${key}` });
const rows = (l, i) => ['Nagłówek', 'Tekst'].map((label, k) => prop(label, data.site[l].workRows[i], k, { lang: l, path: `site:workRows.${i}.${k}` }));
function slides() {
  const list = data.site.slides, ready = data.projects.filter((p) => p.group !== 'featured');
  return [list.map((s, i) => el('div', { className: 'item line' }, picture(s.image), el('div', { className: 'item', style: 'border:0;padding:0' },
    el('select', { ariaLabel: 'Projekt na slajdzie', onchange: (e) => act(() => { s.slug = e.target.value; }) }, !project(s.slug) && el('option', { value: s.slug, textContent: 'Wybierz projekt', selected: true }), ready.map((p) => el('option', { value: p.slug, textContent: nameOf(p), selected: p.slug === s.slug }))),
    el('div', { className: 'tools' }, arrows(list.length, i, (a, b) => swap(list, a, b)), upload('Zmień zdjęcie', ([name]) => { s.image = name; }), button('Usuń', () => act(() => list.splice(i, 1)), { disabled: list.length === 1 }))))),
    el('div', { className: 'tools' }, upload('Dodaj slajd ze zdjęciem', ([image]) => { list.push({ slug: ready[0].slug, image }); }))];
}
const siteText = (l, key) => prop(siteNames[key] ?? 'Napis', data.site[l], key, { area: key === 'intro', lang: l, path: `site:${key}` });
const shared = new Set(['stack', 'shade', 'repo', 'logo', 'cover', 'shots']);
function parse(path) {
  const [scope, a, b] = path.split(':');
  if (scope === 'project') {
    const [key, at] = b.split('.'), p = project(a);
    return { p, twoLangs: !shared.has(key), make: (l) => projectFields[key](p, l, at) };
  }
  const [key, i, k] = a.split('.');
  if (key === 'links') return { make: () => prop(linkNames[i], data.site.links, i, { type: 'url' }) };
  if (key === 'slides') return { make: slides };
  if (key === 'workRows') return { twoLangs: true, make: (l) => rows(l, i) };
  if (key === 'anims') return { twoLangs: true, make: (l) => prop('Napis na przycisku', data.site[l].anims[i], k, { lang: l, path }) };
  return { twoLangs: true, make: (l) => siteText(l, key) };
}

/* the window over the page */
function openPop(message) {
  finish();
  const paths = message.paths.split(' ');
  if (paths.some((path) => path.startsWith('project:') && !project(path.split(':')[1]))) return;
  pop = { paths, key: message.paths, nth: message.nth, box: message.box, lang: view.lang, before: copy(), dirty: false, shows: [] };
  drawPop();
  const first = popBox.querySelector('input:not([type=color],[type=file]),textarea');
  if (first && !small.matches) { first.focus(); first.setSelectionRange?.(first.value.length, first.value.length); } else if (!first) popBox.querySelector('button')?.focus();
}
function drawPop() {
  pop.shows = [];
  const parts = pop.paths.map(parse), owner = parts.find((x) => x.p)?.p;
  popBox.replaceChildren(
    el('div', { className: 'tools' }, el('b', { textContent: owner?.[pop.lang].name ?? (pop.key === 'site:slides' ? 'Slajdy na górze strony' : 'Tekst strony') }), parts.some((x) => x.twoLangs) && langs(pop.lang, (l) => { pop.lang = l; drawPop(); popBox.querySelector('input,textarea')?.focus(); })),
    ...parts.map((x) => x.make(pop.lang)).flat(9).filter(Boolean),
    el('div', { className: 'tools' }, owner && button('Cały projekt', () => { finish(); chosen = owner.slug; view.view = 'board'; document.body.classList.add('deep'); draw(); }), el('span', { style: 'flex:1' }), button('Anuluj', cancel), el('button', { className: 'main', textContent: 'Gotowe' })));
  popBox.hidden = false;
  place(); steps();
  if (small.matches) tell({ type: 'room', bottom: popBox.offsetHeight });
}
function place() {
  if (!pop || small.matches) return;
  const stage = $('#stage').getBoundingClientRect(), k = frame.scale, b = pop.box, w = popBox.offsetWidth, h = popBox.offsetHeight, gap = 12;
  const x = frame.offsetLeft + b.x * k, y = b.y * k, bw = b.w * k, bh = b.h * k;
  const clamp = (v, max) => Math.max(8, Math.min(v, max - 8));
  let left = clamp(x, stage.width - w), top;
  if (y + bh + gap + h < stage.height) top = y + bh + gap;
  else if (y - gap - h > 0) top = y - gap - h;
  else { top = clamp(y + bh / 2 - h / 2, stage.height - h); left = x - gap - w > 0 ? x - gap - w : clamp(x + bw + gap, stage.width - w); }
  popBox.style.left = `${left}px`; popBox.style.top = `${clamp(top, stage.height - h)}px`;
}
function close() { if (!pop) return; pop = null; popBox.hidden = true; popBox.replaceChildren(); tell({ type: 'clear' }); if (small.matches) tell({ type: 'room', bottom: 0 }); steps(); }
function cancel() {
  if (!pop) return;
  const { dirty, before: old } = pop;
  data = JSON.parse(old); close();
  if (dirty) { backend.reset(data); state('Bez zmian'); }
}
function finish() {
  if (!pop) return;
  const old = pop.before, dirty = pop.dirty && old !== copy();
  close();
  if (!dirty) return;
  const was = JSON.parse(old), texts = (d, l) => JSON.stringify([d.site[l], d.projects.map((p) => p[l])]);
  const [pl, en] = ['pl', 'en'].map((l) => texts(was, l) !== texts(data, l));
  notice = pl === en ? '' : `Zapisane. ${pl ? 'Angielski' : 'Polski'} tekst jest bez zmian`;
  remember(old); lastField = null;
  schedule(); save(); drawWhere();
}
popBox.onsubmit = (e) => { e.preventDefault(); finish(); };
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('dialog').open) cancel();
  if (e.ctrlKey && (e.key === 'Enter' || e.key === 's')) { e.preventDefault(); if (pop) finish(); else save(); }
});
function receive(m) {
  if (!data) return;
  if (m.type === 'pick') openPop(m);
  if (m.type === 'none') finish();
  if (m.type === 'cancel') cancel();
  if (m.type === 'box' && pop) { pop.box = m.box; place(); }
  if (m.type === 'ready') {
    if (pop) { tell({ type: 'select', paths: pop.key, nth: pop.nth }); if (pop.dirty) pop.shows.forEach((show) => show()); }
    if (view.view === 'board') loadCovers();
  }
}

/* the page */
function drawPage() {
  backend.show(view.lang, view.slug);
  const box = $('#stage').getBoundingClientRect(), width = small.matches ? box.width : view.device === 'phone' ? 390 : Math.max(1200, box.width);
  frame.scale = Math.min(1, box.width / width);
  frame.style.cssText = `width:${width}px;height:${box.height / frame.scale}px;transform:scale(${frame.scale});left:${Math.max(0, (box.width - width) / 2)}px`;
  place();
}
new ResizeObserver(() => { if (data) drawPage(); }).observe($('#stage'));
function drawWhere() {
  $('#where').replaceChildren(el('option', { value: '', textContent: 'Strona główna' }), ...data.projects.map((p) => el('option', { value: p.slug, textContent: nameOf(p) })));
  $('#where').value = view.slug;
}
$('#where').onchange = (e) => { finish(); view.slug = e.target.value; draw(); };

/* the board. Covers are taken from the site itself, so they look exactly the same */
let covers = {}, coversLang, sheet;
async function loadCovers() {
  const { lang } = view;
  try {
    const got = await backend.covers(data, lang);
    if (lang !== view.lang) return;
    coversLang = lang;
    if (!sheet) { sheet = new CSSStyleSheet(); document.head.append(el('style', { textContent: (got.css.match(/@font-face\s*{[^}]*}/g) ?? []).join('\n') })); }
    sheet.replaceSync(got.css.replace(/:root/g, ':host'));
    covers = got.covers;
    document.querySelectorAll('.thumb[data-slug]').forEach(fill);
  } catch { state('Nie mogę wczytać okładek', true); }
}
function fill(box) {
  const html = covers[box.dataset.slug];
  if (!html || box.shown === html) return;
  if (!box.shadowRoot) box.attachShadow({ mode: 'open' }).adoptedStyleSheets = [sheet];
  box.shadowRoot.innerHTML = box.shown = html;
}
function thumb(p) {
  const box = el('span', { className: 'thumb' });
  if (p.group === 'featured') { box.append(el('img', { src: backend.pictureUrl(p.logo), alt: '' })); return box; }
  box.dataset.slug = p.slug; fill(box);
  return box;
}
let justDragged = false;
function drawBoard() {
  const pick = (id) => () => { if (justDragged) return; chosen = id; lastField = null; document.body.classList.add('deep'); drawBoard(); $('#drawer').scrollTop = 0; };
  const tile = (p) => {
    const t = el('button', { type: 'button', className: `tile${p.group === 'featured' ? ' still' : ''}`, onclick: pick(p.slug), ariaPressed: String(chosen === p.slug) }, thumb(p), el('b', { textContent: nameOf(p) }));
    t.dataset.tile = p.slug;
    return t;
  };
  const group = (id) => {
    const grid = el('div', { className: 'grid' }, data.projects.filter((p) => p.group === id).map(tile), id === 'game' && button('+ Dodaj projekt', add, { className: 'plus' }));
    grid.dataset.group = id;
    return grid;
  };
  const top = $('#tiles').scrollTop, deep = $('#drawer').scrollTop, open = $('#drawer details')?.open;
  $('#tiles').replaceChildren(el('p', { className: 'hint', textContent: small.matches ? 'Dotknij okładki, żeby edytować. Przytrzymaj i przeciągnij, żeby zmienić kolejność.' : 'Przeciągnij okładkę, żeby zmienić kolejność. Kliknij, żeby edytować. Zmiany zapisują się same.' }),
    el('h2', { textContent: 'Gry' }), group('game'), el('h2', { textContent: 'Narzędzia i poradniki' }), group('tool'), el('h2', { textContent: 'Modyfikacje i teksty strony' }),
    el('div', { className: 'grid' }, data.projects.filter((p) => p.group === 'featured').map(tile), button('Teksty strony', pick('texts'), { className: 'plus', ariaPressed: String(chosen === 'texts') })));
  const p = project(chosen);
  $('#drawer').replaceChildren(button('← Wróć do projektów', () => { document.body.classList.remove('deep'); drawBoard(); }, { id: 'back' }), ...(p ? projectForm(p) : textsForm()).flat(9).filter(Boolean));
  if (open && $('#drawer details')) $('#drawer details').open = true;
  $('#tiles').scrollTop = top; $('#drawer').scrollTop = deep;
}
// One way of dragging for a mouse and a finger. A finger has to hold for a moment first, so that the board can still be scrolled
$('#tiles').addEventListener('pointerdown', (e) => {
  const tile = e.target.closest('.tile:not(.still)'), finger = e.pointerType !== 'mouse';
  if (!tile || e.button) return;
  const box = tile.getBoundingClientRect(), from = { x: e.clientX, y: e.clientY }, tiles = $('#tiles');
  let ghost = null, at = from, scroll = 0;
  const begin = () => {
    const p = project(tile.dataset.tile);
    ghost = el('div', { className: 'tile ghost' }, thumb(p), el('b', { textContent: nameOf(p) }));
    ghost.style.cssText = `width:${box.width}px;left:${box.left}px;top:${box.top}px`;
    document.body.append(ghost); tile.classList.add('drag'); navigator.vibrate?.(15);
    scroll = setInterval(() => { const r = tiles.getBoundingClientRect(), by = at.y < r.top + 50 ? -9 : at.y > r.bottom - 50 ? 9 : 0; if (by) { tiles.scrollTop += by; follow(); } }, 16);
  };
  const hold = finger && setTimeout(begin, 350);
  const follow = () => {
    ghost.style.translate = `${at.x - from.x}px ${at.y - from.y}px`;
    const under = document.elementFromPoint(at.x, at.y), grid = under?.closest('[data-group]'), over = under?.closest('.tile');
    if (!grid || over === tile) return;
    if (!over) { if (!grid.contains(tile)) grid.insertBefore(tile, grid.querySelector('.plus')); return; }
    const r = over.getBoundingClientRect(), after = at.x > r.left + r.width / 2;
    if ((after ? over.nextSibling : over.previousSibling) !== tile) over[after ? 'after' : 'before'](tile);
  };
  const move = (m) => {
    if (m.pointerId !== e.pointerId) return;
    at = { x: m.clientX, y: m.clientY };
    const far = Math.hypot(at.x - from.x, at.y - from.y);
    if (!ghost && finger) { if (far > 10) end(); return; }
    if (!ghost && far > 6) begin();
    if (ghost) follow();
  };
  const still = (m) => { if (ghost) m.preventDefault(); };
  const end = (m) => {
    if (m && m.pointerId !== e.pointerId) return;
    clearTimeout(hold); clearInterval(scroll);
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); tiles.removeEventListener('touchmove', still);
    if (!ghost) return;
    ghost.remove(); justDragged = true; setTimeout(() => { justDragged = false; }, 60);
    const was = data.projects.map((p) => p.slug + p.group).join();
    if (m?.type === 'pointerup' && was !== order().map((p) => p.slug + p.group).join()) act(() => { data.projects = order(); }); else drawBoard();
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  tiles.addEventListener('touchmove', still, { passive: false });
});
$('#tiles').addEventListener('contextmenu', (e) => { if (e.target.closest('.tile') && e.pointerType !== 'mouse') e.preventDefault(); });
function order() {
  const now = ['game', 'tool'].flatMap((id) => [...document.querySelectorAll(`[data-group=${id}] .tile`)].map((t) => ({ ...project(t.dataset.tile), group: id })));
  return [...data.projects.filter((p) => p.group === 'featured'), ...now];
}
const shift = (p, by, text) => {
  const mine = data.projects.filter((q) => q.group === p.group), other = mine[mine.indexOf(p) + by];
  return button(text, () => act(() => swap(data.projects, data.projects.indexOf(p), data.projects.indexOf(other))), { disabled: !other });
};
const setLang = (l) => { view.lang = l; draw(); };
function projectForm(p) {
  const l = view.lang, F = projectFields, featured = p.group === 'featured', title = (text) => el('h3', { textContent: text });
  return [
    el('div', { className: 'tools' }, el('h2', { textContent: nameOf(p) }), langs(l, setLang)),
    thumb(p), featured ? el('div', { className: 'tools' }, upload('Zmień logo', ([name]) => { p.logo = name; })) : F.cover(p),
    F.name(p, l), !featured && F.brush(p, l), F.line(p, l), F.kind(p, l), F.status(p, l), F.role(p, l), F.stack(p), F.repo(p), !featured && [F.title(p, l), F.shade(p)],
    !featured && [title('Zrzuty ekranu'), F.shots(p)],
    title('Co jest w środku'), F.features(p, l), title('Projekt'),
    !featured && el('div', { className: 'tools' }, shift(p, -1, 'Przesuń wcześniej'), shift(p, 1, 'Przesuń dalej')),
    el('div', { className: 'tools' }, button('Otwórz jego stronę', () => { view.slug = p.slug; view.view = 'page'; draw(); }),
      !featured && button('Usuń projekt', async () => { if (await ask(`Usunąć „${nameOf(p)}” ze strony? Cofniesz to przyciskiem Cofnij, a zdjęcia zostają na dysku.`, 'Usuń projekt')) act(() => { data.projects.splice(data.projects.indexOf(p), 1); data.site.slides = data.site.slides.length > 1 ? data.site.slides.filter((s) => s.slug !== p.slug) : data.site.slides; chosen = 'texts'; if (view.slug === p.slug) view.slug = ''; }); }, { className: 'danger' }))];
}
const rest = ['projects', 'tools', 'contact', 'more', 'nexus', 'downloads', 'compare', 'compareText', 'repo', 'download', 'oldBuild', 'role_', 'status', 'stack', 'version', 'updated', 'features', 'next', 'fetched', 'snowOn', 'snowOff', 'lost', 'back'];
function textsForm() {
  const l = view.lang, s = data.site[l];
  return [
    el('div', { className: 'tools' }, el('h2', { textContent: 'Teksty strony' }), langs(l, setLang)),
    el('h3', { textContent: 'Tytuły projektów i działów' }), even(), el('h3', { textContent: 'Napisy' }),
    ['tagline', 'bar', 'intro', 'browse', 'mods', 'games', 'toolsTitle', 'contactTitle', 'title'].map((key) => siteText(l, key)),
    el('h3', { textContent: 'Slajdy na górze strony' }), slides(),
    el('h3', { textContent: 'Stopka' }), [0, 1, 2].map((i) => el('div', { className: 'item' }, rows(l, i))),
    el('h3', { textContent: 'Linki' }), Object.keys(linkNames).map((key) => prop(linkNames[key], data.site.links, key, { type: 'url' })),
    el('details', {}, el('summary', { textContent: 'Pozostałe napisy' }), el('div', { style: 'display:grid;gap:12px;margin-top:12px' }, rest.map((key) => prop(`„${data.site.pl[key]}”`, s, key, { lang: l }))))];
}
function ask(text, ok, extra = []) {
  return new Promise((r) => {
    const d = $('dialog');
    d.firstElementChild.replaceChildren(el('p', { textContent: text }), ...extra, el('div', { className: 'tools' }, el('button', { value: 'ok', className: 'main', textContent: ok }), button('Anuluj', () => d.close(''))));
    d.onclose = () => r(d.returnValue === 'ok');
    d.returnValue = ''; d.showModal();
  });
}
async function add() {
  const input = el('input', { required: true, maxLength: 60 });
  if (!(await ask('Nowy projekt pojawi się na końcu gier.', 'Dodaj projekt', [el('label', {}, 'Nazwa projektu', input)])) || !input.value.trim()) return;
  const name = input.value.trim();
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/gi, 'l').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'projekt';
  const own = () => ({ name, title: name.split(/\s+/).slice(0, 2) });
  let slug = base;
  for (let i = 2; project(slug); i++) slug = `${base}-${i}`;
  act(() => {
    data.projects.splice(data.projects.findLastIndex((p) => p.group === 'game') + 1 || 1, 0, { slug, group: 'game', stack: ['Unity 6'], shade: '#141312',
      en: { ...own(), kind: 'game', role: 'Solo project', status: 'In development', line: '', features: [], brush: '' }, pl: { ...own(), kind: 'gra', role: 'Projekt solo', status: 'W rozwoju', line: '', features: [], brush: '' } });
    chosen = slug;
    document.body.classList.add('deep');
  });
}
$('#drawer').onsubmit = (e) => e.preventDefault();

function draw() {
  const board = view.view === 'board';
  $('#board').hidden = !board; $('#page').classList.toggle('off', board); $('#where').hidden = board;
  document.querySelectorAll('.only-page').forEach((x) => { x.hidden = board; });
  document.querySelectorAll('[data-set]').forEach((b) => {
    const [key, value] = b.dataset.set.split('=');
    b.setAttribute('aria-pressed', String(view[key] === value));
    b.onclick = () => { finish(); view[key] = value; draw(); };
  });
  drawWhere(); drawPage(); steps();
  if (board) { drawBoard(); if (coversLang !== view.lang || backend.online) loadCovers(); }
}

// iOS keeps the page under its keyboard: fit the editor in what is left
const fitScreen = () => { if (small.matches) Object.assign(document.body.style, { height: `${visualViewport.height}px`, top: `${visualViewport.offsetTop}px` }); };
for (const what of ['resize', 'scroll']) visualViewport?.addEventListener(what, fitScreen);
small.addEventListener('change', () => { Object.assign(document.body.style, { height: '', top: '' }); if (data) draw(); });

/** Finishes what is being edited and saves it. False when the data was refused */
async function settle() {
  finish();
  await save();
  while (busy) await new Promise((r) => setTimeout(r, 40));
  return copy() === saved;
}
export const ui = { ask, button, el, state, finish, settle, steps, redraw: () => draw() };
/** Puts other data in the editor, for example after a published version was loaded. The steps back start anew */
export function use(next) { pop = null; popBox.hidden = true; data = next; past = []; future = []; before = saved = copy(); chosen = 'texts'; if (view.slug && !project(view.slug)) view.slug = ''; draw(); }
export async function start(from) {
  backend = from;
  Object.assign(view, backend.view);
  backend.listen(frame, receive);
  try {
    data = await backend.load();
    before = saved = copy(); state(backend.hello?.() ?? 'Kliknij to, co chcesz zmienić'); draw(); loadCovers();
  } catch (e) { state(`Nie mogę wczytać danych: ${e.message}`, true); }
}
