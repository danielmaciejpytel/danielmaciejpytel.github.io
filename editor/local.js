// The editor on this computer: data in the files next to it, preview from the local copy of the site
import { splitNames, sum } from './text.js';
const SITE = 'http://localhost:4321';
const version = {}, saved = {};
let frame, shown, pageVersion, timer;

async function post(path, body) {
  const res = await fetch(path, { method: 'POST', headers: { 'x-editor': '1' }, body });
  const out = await res.json();
  if (!res.ok) throw Object.assign(new Error(out.error), { refused: res.status < 500 });
  return out;
}
const tell = (message) => frame.contentWindow.postMessage(message, SITE);

// The preview reloads by itself after a save. If it missed that, for example in the middle of another reload, ask it again
function follow(tries = 0) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (pageVersion === sum(saved.projects + saved.site) || tries === 8) return;
    if (tries < 4) tell({ type: 'reload' }); else frame.src = shown;
    follow(tries + 1);
  }, 1000);
}

export const local = {
  view: {},
  async load() {
    const got = await (await fetch('/data')).json(), data = {};
    for (const kind of ['projects', 'site']) { data[kind] = kind === 'projects' ? splitNames(got[kind].data) : got[kind].data; version[kind] = got[kind].version; saved[kind] = JSON.stringify(data[kind]); }
    return data;
  },
  async save(data) {
    for (const kind of ['projects', 'site']) {
      const text = JSON.stringify(data[kind]);
      if (text === saved[kind]) continue;
      version[kind] = (await post(`/data/${kind}`, `{"data":${text},"version":"${version[kind]}"}`)).version;
      saved[kind] = text;
    }
    follow();
  },
  status: () => 'Wszystko zapisane',
  tell,
  listen(to, receive) {
    frame = to;
    addEventListener('message', (e) => {
      if (e.origin !== SITE || e.source !== frame.contentWindow) return;
      if (e.data.type === 'version') pageVersion = e.data.version; else receive(e.data);
    });
  },
  reset: () => tell({ type: 'reload' }),
  show(lang, slug) {
    const src = `${SITE}/${lang === 'pl' ? 'pl/' : ''}${slug ? `projects/${slug}/` : ''}`;
    if (src !== shown) { shown = src; frame.src = src; }
  },
  pictureUrl: (name) => `/picture/${name}`,
  upload: async (file) => (await post(`/picture/${encodeURIComponent(file.name)}`, file)).name,
  // Covers from the site itself, so they look exactly the same
  async covers(_, lang) {
    const page = new DOMParser().parseFromString(await (await fetch(lang === 'pl' ? '/site/pl/' : '/site/')).text(), 'text/html');
    for (const img of page.querySelectorAll('.cover img')) {
      img.setAttribute('src', `/site${img.getAttribute('src')}`); img.removeAttribute('loading');
      if (img.srcset) img.setAttribute('srcset', img.getAttribute('srcset').replace(/(^|,\s*)\//g, '$1/site/'));
    }
    return { css: [...page.querySelectorAll('style')].map((s) => s.textContent).join('\n').replace(/url\((["']?)\//g, 'url($1/site/'),
      covers: Object.fromEntries([...page.querySelectorAll('.card')].map((c) => [c.id, c.querySelector('.cover').outerHTML])) };
  }
};
