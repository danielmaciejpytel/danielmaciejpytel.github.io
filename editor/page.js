// Works on a page of the site shown inside the editor: shows what can be clicked and tells the editor about it
const span = (doc, text) => Object.assign(doc.createElement('span'), { textContent: text });
/** Puts a text in an element marked with data-live */
export function write(el, value) {
  const parts = el.dataset.parts;
  if (parts) return el.replaceChildren(...value.split(parts === 'lines' ? /\n/ : /(?<=\.) /).map((text) => span(el.ownerDocument, parts === 'lines' ? text : `${text} `)));
  const text = [...el.childNodes].find((n) => n.nodeType === 3); // the snow on a bar or a button stays
  if (text) text.textContent = value; else el.prepend(value);
}

/** Starts watching. Gives back the function that takes messages from the editor */
export function watch(window, tell) {
  const { document, location, sessionStorage } = window, addEventListener = window.addEventListener.bind(window);
  const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
  const same = (paths) => [...document.querySelectorAll('[data-edit]')].filter((el) => el.dataset.edit === paths);
  let picked = null, hovered = null;

  tell({ type: 'version', version: document.documentElement.dataset.version });
  const style = document.createElement('style');
  style.textContent = `[data-edit]:empty::before{content:"Kliknij i wpisz tekst";opacity:.6}
    [data-hovered]{outline:3px dashed #3fa9ff!important;outline-offset:4px!important}[data-picked]{outline:4px solid #3fa9ff!important;outline-offset:4px!important}
    .cover[data-edit],.hero-pic[data-edit],.slide{outline-offset:-4px!important}
    html[data-over],html[data-over] *{cursor:pointer!important}
    .edit-hint{position:fixed;z-index:99;pointer-events:none;background:#3fa9ff;color:#04121f;font:700 14px/1 'Archivo Variable',sans-serif;padding:7px 10px;border-radius:5px;white-space:nowrap}`;
  const hint = Object.assign(document.createElement('div'), { className: 'edit-hint', textContent: 'Kliknij, żeby edytować', hidden: true });
  document.head.append(style);
  document.body.append(hint);
  for (const el of document.querySelectorAll('[data-edit]:not(a,button)')) el.tabIndex = 0;

  // The topmost thing with a mark. A plain button, such as a slide dot, keeps its own job
  const under = (x, y) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const hit = el.closest('[data-edit]');
      if (hit || el.closest('button')) return hit;
    }
    return null;
  };
  const hover = (el) => {
    if (el === hovered) return;
    hovered?.removeAttribute('data-hovered');
    hovered = el;
    el?.setAttribute('data-hovered', '');
    document.documentElement.toggleAttribute('data-over', !!el);
    hint.hidden = !el;
    if (el) { const b = box(el); hint.style.cssText = `left:${Math.max(4, Math.min(b.x, window.innerWidth - 190))}px;top:${b.y > 34 ? b.y - 32 : Math.min(b.y + b.h + 4, window.innerHeight - 34)}px`; }
  };
  const mark = (el) => { picked?.removeAttribute('data-picked'); picked = el; el?.setAttribute('data-picked', ''); };
  const choose = (el) => {
    mark(el);
    hover(null);
    tell(el ? { type: 'pick', paths: el.dataset.edit, nth: same(el.dataset.edit).indexOf(el), box: box(el) } : { type: 'none' });
  };

  addEventListener('pointermove', (e) => e.pointerType === 'mouse' && hover(under(e.clientX, e.clientY)));
  document.documentElement.addEventListener('pointerleave', () => hover(null));
  addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    const target = e.target;
    if (target.closest('a')) e.preventDefault();
    choose(e.detail ? under(e.clientX, e.clientY) : target.closest('[data-edit]'));
  }, true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') tell({ type: 'cancel' });
    const el = e.target;
    if (e.key === 'Enter' && el.matches?.('[data-edit]:not(a,button)')) { e.preventDefault(); choose(el); }
  });
  const moved = () => { hover(null); if (picked) tell({ type: 'box', box: box(picked) }); };
  addEventListener('scroll', moved, { passive: true });
  addEventListener('resize', moved);

  const receive = (m) => {
    if (m.type === 'text') document.querySelectorAll('[data-live]').forEach((el) => { if (el.dataset.live === m.path) write(el, m.value); });
    if (m.type === 'even') document.documentElement.toggleAttribute('data-even', m.on);
    if (m.type === 'select') { mark(same(m.paths)[m.nth] ?? null); if (picked) tell({ type: 'box', box: box(picked) }); }
    if (m.type === 'clear') mark(null);
    if (m.type === 'reload') location.reload();
    // A phone: room for the sheet with the fields, and the picked thing above it
    if (m.type === 'room') {
      document.body.style.paddingBottom = m.bottom ? `${m.bottom}px` : '';
      if (m.bottom && picked) { const b = box(picked), free = window.innerHeight - m.bottom - 16; if (b.y + b.h > free || b.y < 0) window.scrollBy({ top: b.h > free ? b.y - 12 : b.y + b.h - free, behavior: 'instant' }); }
    }
  };

  // The page reloads after each save: go back to the slide that was on
  const dots = () => [...document.querySelectorAll('.dots button')];
  addEventListener('pagehide', () => sessionStorage.setItem('slide', String(dots().findIndex((d) => d.getAttribute('aria-pressed') === 'true'))));
  const start = () => { dots()[Number(sessionStorage.getItem('slide') ?? 0)]?.click(); mark(null); tell({ type: 'ready', path: location.pathname }); };
  if (document.readyState === 'complete') start(); else addEventListener('load', start);
  return receive;
}
