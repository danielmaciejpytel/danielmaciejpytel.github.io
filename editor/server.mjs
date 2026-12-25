// Local editor for the site: edits data/projects.json, data/site.json and the pictures. Reachable only from this computer
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { check } from './check.js';
import { cleanName, pictureName as plainName } from './text.js';

const PORT = 4322, SITE = 4321, KEEP = 40;
const root = fileURLToPath(new URL('..', import.meta.url));
const pictures = `${root}src/assets/projects/`, covers = `${root}src/assets/covers/`, history = `${root}data/history/`;
const files = { projects: `${root}data/projects.json`, site: `${root}data/site.json` };
const hash = (text) => createHash('sha1').update(text).digest('hex');
const exists = (path) => access(path).then(() => true, () => false);

const hasPicture = async (name) => plainName.test(name ?? '') && ((await exists(pictures + name)) || (await exists(covers + name)));

// One copy per file every ten minutes of work, the newest KEEP copies stay
async function remember(kind) {
  await mkdir(history, { recursive: true });
  const mine = (await readdir(history)).filter((f) => f.startsWith(`${kind}_`)).sort();
  const stamp = new Date().toISOString().slice(0, 15).replace(/[:T]/g, '-');
  if (mine.some((f) => f.includes(stamp))) return;
  await copyFile(files[kind], `${history}${kind}_${stamp}0.json`);
  for (const f of mine.slice(0, Math.max(0, mine.length + 1 - KEEP))) await rm(history + f);
}

// Windows refuses for a moment while another program, such as the preview or an antivirus, reads the file
async function patiently(work) {
  for (let i = 0; ; i++) {
    try { return await work(); } catch (e) { if (i === 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; }
    await new Promise((r) => setTimeout(r, 100));
  }
}

async function save(kind, { data, version }) {
  const now = await patiently(() => readFile(files[kind], 'utf8'));
  if (hash(now) !== version) return [409, { error: 'Plik zmienił się poza edytorem. Odśwież tę stronę, żeby wczytać nową wersję.' }];
  const error = await check(kind, data, hasPicture);
  if (error) return [422, { error }];
  const next = JSON.stringify(data, null, 2) + '\n';
  if (next !== now) {
    await patiently(() => remember(kind));
    await patiently(() => writeFile(`${files[kind]}.new`, next));
    await patiently(() => rename(`${files[kind]}.new`, files[kind]));
  }
  return [200, { version: hash(next) }];
}

async function addPicture(original, body) {
  const base = cleanName(original);
  const picture = sharp(body, { limitInputPixels: 80e6 });
  const { format } = await picture.metadata();
  const type = { jpeg: 'jpg', png: 'png', webp: 'webp' }[format];
  if (!type) return [422, { error: 'Wgraj obraz PNG, JPG albo WebP' }];
  let name = `${base}.${type}`;
  for (let i = 2; (await exists(pictures + name)) || (await exists(covers + name)); i++) name = `${base}_${i}.${type}`;
  await writeFile(pictures + name, await picture.rotate().resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true }).toFormat(format, { quality: 92 }).toBuffer());
  return [200, { name }];
}

async function read(req, limit) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    if ((size += part.length) > limit) throw new Error('Plik jest za duży (najwięcej 30 MB)');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

async function answer(req) {
  const { pathname } = new URL(req.url, 'http://localhost'), [, area, name] = pathname.split('/').map(decodeURIComponent);
  if (req.method === 'GET') {
    if (pathname === '/') {
      const [page, body] = await Promise.all(['editor.html', 'body.html'].map((f) => readFile(new URL(f, import.meta.url), 'utf8')));
      return [200, page.replace('<!-- body.html -->', () => body), 'text/html; charset=utf-8'];
    }
    if (area === 'app' && ['app.js', 'local.js', 'text.js', 'editor.css'].includes(name)) return [200, await readFile(new URL(name, import.meta.url)), name.endsWith('.css') ? 'text/css' : 'text/javascript'];
    if (area === 'data') {
      const [projects, site] = await Promise.all([readFile(files.projects, 'utf8'), readFile(files.site, 'utf8')]);
      return [200, { projects: { data: JSON.parse(projects), version: hash(projects) }, site: { data: JSON.parse(site), version: hash(site) } }];
    }
    // The site itself, for the covers on the board
    if (area === 'site') {
      const page = await fetch(`http://localhost:${SITE}${req.url.slice(5)}`);
      return [page.status, Buffer.from(await page.arrayBuffer()), page.headers.get('content-type') ?? 'text/plain'];
    }
    if (area === 'picture' && plainName.test(name)) {
      const path = (await exists(pictures + name)) ? pictures + name : covers + name;
      return [200, await sharp(path).resize({ width: 320, withoutEnlargement: true }).webp().toBuffer(), 'image/webp'];
    }
  }
  // Other web pages cannot send this header here without permission, so they cannot change anything
  if (req.method === 'POST' && req.headers['x-editor'] === '1') {
    if (area === 'data' && Object.hasOwn(files, name)) return save(name, JSON.parse(await read(req, 2e6)));
    if (area === 'picture' && name) return addPicture(name, await read(req, 30e6));
  }
  return [404, { error: 'Nie ma takiej strony' }];
}

let queue = Promise.resolve(); // changes are saved one after another
const server = createServer((req, res) => {
  const run = async () => {
    let status, body, type;
    try {
      if (req.headers.host !== `localhost:${PORT}`) [status, body] = [403, { error: 'Edytor działa tylko na tym komputerze' }];
      else [status, body, type] = await answer(req);
    } catch (e) { [status, body] = [500, { error: e.message }]; }
    res.writeHead(status, { 'content-type': type ?? 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY' });
    res.end(type ? body : JSON.stringify(body));
  };
  if (req.method === 'GET') run(); else queue = queue.then(run);
});

// null: nothing is there, false: another program has taken the port
const answers = (port, sign) => fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(20_000) }).then(async (r) => (await r.text()).includes(sign), () => null);
const siteAnswers = () => answers(SITE, 'data-edit=');
const open = () => { if (!process.argv.includes('--no-open')) spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}/`], { windowsHide: true }); };
const running = await answers(PORT, '<title>Edytor strony'), siteRunning = await siteAnswers();
if (running === false || siteRunning === false) { console.error(`Port ${running === false ? PORT : SITE} zajmuje inny program. Zamknij go i spróbuj jeszcze raz.`); process.exit(1); }
if (running) { console.log('Edytor już działa, otwieram go w przeglądarce.'); open(); }
else {
  let site;
  if (!siteRunning) {
    site = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'dev', '--port', String(SITE)], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit());
    process.on('exit', () => site.kill());
    let ready = null;
    for (let i = 0; i < 60 && !ready; i++) { ready = await siteAnswers(); if (!ready) await new Promise((r) => setTimeout(r, 500)); }
    if (!ready) { console.error('Podgląd strony się nie uruchomił.'); process.exit(1); }
  }
  server.listen(PORT, '127.0.0.1', () => { console.log(`\n  Edytor strony: http://localhost:${PORT}/\n  Zostaw to okno otwarte. Zamknij je, kiedy skończysz.\n`); open(); });
}
