// The editor on the site itself: sign-in, a draft kept in this browser, and publishing through GitHub
import { start, ui, use } from './app.js';
import { check } from './check.js';
import { buildResult, checkKey, commit, head, historyUrl, keyUrl, rawUrl, readText, setKey } from './github.js';
import { adopt, apply, builtPicture, forgetPictures, showSlide } from './preview.js';
import { watch } from './page.js';
import { cleanName, pictureName, splitNames, sum } from './text.js';

const KEY = 'editor-key', DRAFT = 'editor-draft', PICTURES = 'src/assets/projects/', COVERS = 'src/assets/covers/', LARGEST = 2560;
const paths = { projects: 'data/projects.json', site: 'data/site.json' };
const $ = (s) => document.querySelector(s), { el, button, state } = ui;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fileText = (data) => `${JSON.stringify(data, null, 2)}\n`;

/* new pictures wait here until they are published */
const db = new Promise((done, fail) => { const r = indexedDB.open('editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('pictures'); r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); });
const store = async (mode, work) => { const box = (await db).transaction('pictures', mode).objectStore('pictures'), r = work(box); return new Promise((done, fail) => { r.onsuccess = () => done(r.result); r.onerror = () => fail(r.error); }); };
const waiting = new Map(); // name → { blob, url }
async function loadPictures() {
  const [names, blobs] = await Promise.all([store('readonly', (s) => s.getAllKeys()), store('readonly', (s) => s.getAll())]);
  names.forEach((name, i) => waiting.set(name, { blob: blobs[i], url: URL.createObjectURL(blobs[i]) }));
}
async function dropPictures() {
  waiting.forEach(({ url }) => URL.revokeObjectURL(url));
  waiting.clear();
  await store('readwrite', (s) => s.clear());
}
// Drawn anew: a sensible size, and without what a phone hides in a photo, such as the place where it was taken
async function shrink(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw Object.assign(new Error('Tego zdjęcia nie da się otworzyć. Wybierz PNG, JPG albo WebP'), { refused: true }); }
  const k = Math.min(1, LARGEST / Math.max(bitmap.width, bitmap.height)), canvas = el('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise((done) => canvas.toBlob(done, type, 0.92));
  return { blob, end: type === 'image/jpeg' ? 'jpg' : 'png' };
}

/* what is published, and what waits */
let base, data, pages = new Set(), frame, receive, tellPage = () => {}, shown = '', homePages = {}, publishing = false;
const changed = () => !same(data, base.data);
const pictureUrl = (name) => waiting.get(name)?.url ?? builtPicture(name) ?? rawUrl((base.files.has(COVERS + name) ? COVERS : PICTURES) + name);
const keepDraft = () => {
  if (changed()) localStorage.setItem(DRAFT, JSON.stringify({ data, from: Object.values(paths).map((p) => base.files.get(p)) })); else localStorage.removeItem(DRAFT);
};
async function readBase() {
  const now = await head(), [projects, site] = await Promise.all(Object.values(paths).map(async (p) => JSON.parse(await readText(now.files.get(p)))));
  return { ...now, data: { projects: splitNames(projects), site } };
}
const pageText = async (path) => (await fetch(path, { cache: 'reload' })).text();

const online = {
  online: true,
  view: {},
  changed,
  async load() {
    base = await readBase();
    await loadPictures();
    data = structuredClone(base.data);
    pages = new Set(data.projects.map((p) => p.slug));
    const draft = JSON.parse(localStorage.getItem(DRAFT) ?? 'null');
    if (draft) {
      const moved = !same(draft.from, Object.values(paths).map((p) => base.files.get(p)));
      if (!moved || await ui.ask('Masz nieopublikowane zmiany, ale strona zmieniła się w międzyczasie, na przykład na innym urządzeniu. Zachować Twoje zmiany z tego urządzenia? Zastąpią nowsze teksty.', 'Zachowaj moje')) data = { ...draft.data, projects: splitNames(draft.data.projects) };
      keepDraft();
    }
    if (!changed()) await dropPictures();
    return structuredClone(data);
  },
  hello: () => (changed() ? online.status() : null),
  status: () => (changed() ? 'Zmiany czekają na „Opublikuj”' : 'Brak zmian do opublikowania'),
  async save(next) {
    const has = async (name) => pictureName.test(name ?? '') && (waiting.has(name) || base.files.has(PICTURES + name) || base.files.has(COVERS + name));
    for (const kind of ['projects', 'site']) { const problem = await check(kind, next[kind], has); if (problem) throw Object.assign(new Error(problem), { refused: true }); }
    data = next;
    keepDraft();
    showData();
  },
  reset: () => showData(),
  tell: (message) => tellPage(message),
  listen(to, take) {
    frame = to; receive = take;
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument, slug = online.slug;
      if (!doc?.body?.childElementCount) return;
      if (!doc.querySelector('[data-live]')) { // no such page yet
        if (online.borrowed || !pages.delete(slug)) state('Podgląd tej strony się nie wczytał. Odśwież edytor', true); else online.show(online.lang, slug);
        return;
      }
      if (slug && online.borrowed) adopt(doc, online.borrowed, slug);
      showData();
      doc.querySelector('.hero-pic')?.dispatchEvent(new Event('pointerdown')); // slides stay still while editing
      doc.querySelector('.dots')?.addEventListener('click', (e) => { const n = [...doc.querySelectorAll('.dots button')].indexOf(e.target.closest('button')); if (n >= 0) showSlide(doc, n); });
      tellPage = watch(frame.contentWindow, receive);
    });
  },
  show(lang, slug) {
    // A project added a moment ago has no page yet: borrow one that has everything
    const borrowed = !slug || pages.has(slug) ? '' : base.data.projects.find((p) => pages.has(p.slug) && p.group !== 'featured' && p.shots && p.cover)?.slug;
    const src = `/${lang === 'pl' ? 'pl/' : ''}${slug ? `projects/${borrowed || slug}/` : ''}`, id = `${src} ${slug}`;
    Object.assign(online, { lang, slug, borrowed });
    if (id === shown) return;
    shown = id; tellPage = () => {}; frame.src = `${src}?edytor=${encodeURIComponent(slug)}`;
  },
  pictureUrl,
  async upload(file) {
    const { blob, end } = await shrink(file), clean = cleanName(file.name), taken = (name) => waiting.has(name) || base.files.has(PICTURES + name) || base.files.has(COVERS + name);
    let name = `${clean}.${end}`;
    for (let i = 2; taken(name); i++) name = `${clean}_${i}.${end}`;
    await store('readwrite', (s) => s.put(blob, name));
    waiting.set(name, { blob, url: URL.createObjectURL(blob) });
    return name;
  },
  async covers(now, lang) {
    const path = lang === 'pl' ? '/pl/' : '/';
    homePages[lang] ??= (async () => {
      const html = await pageText(path), page = new DOMParser().parseFromString(html, 'text/html');
      const css = await Promise.all([...page.querySelectorAll('link[rel=stylesheet],style')].map((x) => (x.href ? pageText(x.getAttribute('href')) : x.textContent)));
      return { html, css: css.join('\n') };
    })();
    const { html, css } = await homePages[lang], page = new DOMParser().parseFromString(html, 'text/html');
    page.querySelectorAll('.cover img').forEach((img) => img.removeAttribute('loading'));
    apply(page, now, lang, pictureUrl);
    showData(); // the drawn covers are known now
    return { css, covers: Object.fromEntries([...page.querySelectorAll('.card')].map((c) => [c.id, c.querySelector('.cover').outerHTML])) };
  }
};
function showData() {
  const doc = frame.contentDocument;
  if (doc?.querySelector('main') && doc.readyState !== 'loading') apply(doc, data, online.lang, pictureUrl);
}

/* publishing */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function publish() {
  if (publishing || !(await ui.settle()) || !changed()) return;
  publishing = true; $('#publish').textContent = 'Publikuję'; $('#publish').inert = true;
  try {
    state('Wysyłam na GitHuba');
    const now = await head(), before = Object.values(paths).map((p) => base.files.get(p)), next = structuredClone(data);
    if (!same(before, Object.values(paths).map((p) => now.files.get(p))) && !(await ui.ask('Strona zmieniła się w międzyczasie, na przykład na innym urządzeniu. Opublikować Twoją wersję? Zastąpi nowsze teksty.', 'Opublikuj moją'))) { state(online.status()); return; }
    const used = new Set([...next.projects.flatMap((p) => [p.cover, p.logo, ...(p.shots ?? [])]), ...next.site.slides.map((s) => s.image)]);
    const files = [...waiting].filter(([name]) => used.has(name)).map(([name, { blob }]) => ({ path: PICTURES + name, blob }));
    for (const kind of ['projects', 'site']) files.push({ path: paths[kind], text: fileText(next[kind]) });
    const sha = await commit(now, files, 'Update the site in the editor');
    const files2 = await head();
    base = { ...files2, data: next };
    keepDraft(); ui.steps();
    await follow(sha, sum(JSON.stringify(next.projects) + JSON.stringify(next.site)));
  } catch (e) {
    if (e.reason === 'key') signIn(e.message); else state(`Nieopublikowane: ${e.message}`, true);
  } finally { publishing = false; $('#publish').textContent = 'Opublikuj'; $('#publish').inert = false; }
}
// Saved. GitHub now builds the site, which takes a minute or two
async function follow(sha, version) {
  state('Zapisane. Strona odświeży się za minutę lub dwie');
  for (let i = 0; i < 75; i++) {
    await wait(4000);
    const html = await pageText('/pl/').catch(() => '');
    if (html.includes(`data-version="${version}"`)) {
      await pageText('/').catch(() => ''); // so that this browser does not keep the old one
      homePages = {}; forgetPictures(); pages = new Set(base.data.projects.map((p) => p.slug));
      if (!changed()) { await dropPictures(); shown = ''; ui.redraw(); }
      state(changed() ? online.status() : 'Opublikowane. Strona już to pokazuje');
      return;
    }
    if (i % 5 === 4 && await buildResult(sha) === 'failure') { state('Zapisane, ale GitHub nie zbudował strony. Dotychczasowa wersja działa dalej. Napisz do Claude', true); return; }
  }
  state('Zapisane na GitHubie, ale strona jeszcze się nie odświeżyła. Zajrzyj na nią za kilka minut');
}
async function more() {
  ui.finish();
  const d = $('dialog'), close = (work) => () => { d.onclose = () => { d.onclose = null; work?.(); }; d.close(); }, visit = (url) => () => { open(url, '_blank', 'noopener'); d.close(); };
  d.firstElementChild.replaceChildren(el('h2', { textContent: 'Więcej' }),
    button('Zobacz stronę', visit('/pl/')),
    button('Historia zmian na GitHubie', visit(historyUrl)),
    button('Odrzuć nieopublikowane zmiany', close(async () => { if (await ui.ask('Odrzucić wszystkie nieopublikowane zmiany? Tego nie da się cofnąć.', 'Odrzuć')) { data = structuredClone(base.data); keepDraft(); await dropPictures(); use(structuredClone(data)); showData(); state(online.status()); } }), { disabled: !changed(), className: 'danger' }),
    button('Wyloguj na tym urządzeniu', close(() => { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); location.href = '/pl/'; })),
    button('Zamknij', close()));
  d.onclose = null; d.showModal();
}

/* sign-in */
const from = new URLSearchParams(location.search).get('from') ?? '/pl/';
async function enter(key) {
  setKey(key);
  await checkKey();
  $('#login').hidden = true;
  const [, slug = ''] = from.match(/projects\/([a-z0-9-]+)\/$/) ?? [];
  Object.assign(online.view, { lang: from.startsWith('/pl/') ? 'pl' : 'en', slug });
  $('#more').hidden = $('#publish').hidden = false;
  $('#publish').onclick = publish; $('#more').onclick = more;
  await start(online);
}
function signIn(problem = '') {
  const input = el('input', { type: 'password', required: true, autocomplete: 'current-password', spellcheck: false, placeholder: 'github_pat_…' }), keep = el('input', { type: 'checkbox', checked: true });
  const go = el('button', { className: 'main', textContent: 'Wejdź' }), error = el('p', { className: 'error', role: 'alert', textContent: problem, hidden: !problem });
  const step = (...x) => el('li', {}, ...x), b = (text) => el('b', { textContent: text });
  const form = el('form', {}, el('h1', { textContent: 'Edytor strony' }), el('p', { textContent: 'Wklej klucz z GitHuba, żeby edytować.' }), el('label', {}, 'Klucz', input), el('label', { className: 'check' }, keep, 'Zapamiętaj na tym urządzeniu'), error, go,
    el('details', {}, el('summary', { textContent: 'Jak zrobić klucz?' }), el('ol', {},
      step('Otwórz ', el('a', { href: keyUrl, target: '_blank', rel: 'noopener', textContent: 'formularz klucza na GitHubie' }), '. Większość pól jest już wypełniona.'),
      step('W „Repository access” zaznacz ', b('Only select repositories'), ' i wybierz ', b('danielmaciejpytel.github.io'), '.'),
      step('Na dole kliknij ', b('Generate token'), '.'),
      step('Skopiuj klucz i wklej go tutaj. GitHub pokazuje go tylko raz.')), el('p', { className: 'hint', textContent: 'Klucz działa tylko dla tej strony i zostaje w tej przeglądarce. Wyłączysz go na GitHubie w Settings, Developer settings, Personal access tokens.' })),
    el('a', { className: 'back', href: from.startsWith('/') && !from.startsWith('//') ? from : '/', textContent: 'Wróć na stronę' }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const key = input.value.trim(), fail = (text) => { error.textContent = text; error.hidden = false; };
    if (/^gh[a-z]_/.test(key)) return fail('Ten klucz otwiera całe Twoje konto. Zrób klucz tylko dla tej strony, instrukcja jest niżej');
    go.disabled = true; go.textContent = 'Sprawdzam';
    try {
      setKey(key); await checkKey();
      localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);
      (keep.checked ? localStorage : sessionStorage).setItem(KEY, key);
      if (base) { $('#login').hidden = true; state(online.status()); } else await enter(key);
    } catch (x) { fail(x.message); }
    go.disabled = false; go.textContent = 'Wejdź';
  };
  $('#login').replaceChildren(form); $('#login').hidden = false;
}

if (window.top === window) {
  const key = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
  if (key) enter(key).catch((e) => signIn(e.message)); else signIn();
}
