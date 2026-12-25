// Reads and saves the site's files on GitHub with the key of the person signed in. Nothing goes anywhere else
const OWNER = 'danielmaciejpytel', REPO = 'danielmaciejpytel.github.io', BRANCH = 'main';
const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
const AUTHOR = { name: 'Daniel Pytel', email: `76128132+${OWNER}@users.noreply.github.com` };
export const historyUrl = `https://github.com/${OWNER}/${REPO}/commits/${BRANCH}`;
export const rawUrl = (path) => `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${path}`;
export const keyUrl = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Edytor strony', description: 'Edycja mojej strony', target_name: OWNER, expires_in: '366', contents: 'write' })}`;

export class Refused extends Error { constructor(message, reason) { super(message); this.refused = true; this.reason = reason; } }
let key = '';
export const setKey = (value) => { key = value; };

async function call(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(API + path, { method, cache: 'no-store', headers: { authorization: `Bearer ${key}`, ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  } catch { throw new Error('Brak połączenia z GitHubem. Sprawdź internet'); }
  if (res.ok) return res.json();
  if (res.status === 401) throw new Refused('Ten klucz nie działa. Mógł wygasnąć albo został wyłączony', 'key');
  if ((res.status === 403 || res.status === 429) && res.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub prosi o chwilę przerwy. Spróbuj za kilka minut');
  if (res.status === 403 || res.status === 404) throw new Refused(`Ten klucz nie pozwala zapisywać strony. Przy tworzeniu wybierz repozytorium ${REPO} i uprawnienie Contents: Read and write`, 'key');
  if (res.status === 409 || res.status === 422) throw new Refused('Strona zmieniła się w międzyczasie', 'moved');
  throw new Error(`GitHub nie odpowiada poprawnie (${res.status}). Spróbuj za chwilę`);
}

/** Saving an empty blob changes nothing on the site, but works only with a key that can save */
export const checkKey = () => call('/git/blobs', 'POST', { content: '', encoding: 'utf-8' });

/** The newest saved state: which files there are, and the text of a file */
export async function head() {
  const { object } = await call(`/git/ref/heads/${BRANCH}`), commit = await call(`/git/commits/${object.sha}`);
  const { tree } = await call(`/git/trees/${commit.tree.sha}?recursive=1`);
  return { commit: object.sha, tree: commit.tree.sha, files: new Map(tree.filter((f) => f.type === 'blob').map((f) => [f.path, f.sha])) };
}
export async function readText(sha) {
  const { content } = await call(`/git/blobs/${sha}`);
  return new TextDecoder().decode(Uint8Array.from(atob(content.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
}
const base64 = (blob) => new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result.split(',')[1]); r.onerror = fail; r.readAsDataURL(blob); });

/** One commit with all the files: { path, text } or { path, blob } */
export async function commit(from, files, message) {
  const tree = [];
  for (const { path, text, blob } of files) {
    const { sha } = await call('/git/blobs', 'POST', blob ? { content: await base64(blob), encoding: 'base64' } : { content: text, encoding: 'utf-8' });
    tree.push({ path, mode: '100644', type: 'blob', sha });
  }
  const next = await call('/git/trees', 'POST', { base_tree: from.tree, tree });
  const made = await call('/git/commits', 'POST', { message, tree: next.sha, parents: [from.commit], author: AUTHOR, committer: AUTHOR });
  await call(`/git/refs/heads/${BRANCH}`, 'PATCH', { sha: made.sha, force: false });
  return made.sha;
}
/** "failure" when GitHub could not build the site from this commit. Public information, so no key is sent */
export async function buildResult(sha) {
  try { const { workflow_runs: [run] } = await (await fetch(`${API}/actions/runs?head_sha=${sha}`, { cache: 'no-store' })).json(); return run?.conclusion ?? null; } catch { return null; }
}
