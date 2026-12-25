// Titles of one kind share one size. When the longest does not fit in one line, all of them get smaller together
const width = (el: Element) => el.getBoundingClientRect().width;
const kinds: [string, string, (el: HTMLElement) => number][] = [
  // name in styles.css, selector, room for the text
  ['card', '.card h3', width],
  ['slide', '.slide b', width],
  ['mark', 'h2.mark', (el) => width(el) - 27],
  ['cover', '.card .title b span', (el) => el.closest('.cover')!.clientWidth * 0.91]
];
const SMALLEST = 0.6; // below this a title could not be read, so it breaks into lines again

function fit() {
  const root = document.documentElement, set = (kind: string, size: number, line: string) => { root.style.setProperty(`--size-${kind}`, String(size)); root.style.setProperty(`--line-${kind}`, line); };
  const on = root.hasAttribute('data-even');
  for (const [kind] of kinds) set(kind, 1, on ? 'nowrap' : 'normal');
  if (!on) return;
  const text = document.createRange();
  const sizes = kinds.map(([, selector, room]) => Math.min(1, ...[...document.querySelectorAll<HTMLElement>(selector)].map((el) => {
    text.selectNodeContents(el);
    const long = width(text as unknown as Element), free = room(el);
    return long > free + 0.1 ? Math.floor(((free - 1) / long) * 1000) / 1000 : 1;
  })));
  kinds.forEach(([kind], i) => { if (sizes[i] < SMALLEST) set(kind, SMALLEST, 'normal'); else set(kind, sizes[i], 'nowrap'); });
}

export function even() {
  let last = 0, asked = 0;
  const again = () => { cancelAnimationFrame(asked); asked = requestAnimationFrame(fit); };
  fit();
  document.fonts.ready.then(fit);
  document.fonts.addEventListener('loadingdone', again);
  new ResizeObserver(() => { if (last !== (last = document.documentElement.clientWidth)) fit(); }).observe(document.documentElement);
  // In the editor the texts change on the page
  if (window.parent !== window) {
    new MutationObserver(again).observe(document.querySelector('main')!, { childList: true, characterData: true, subtree: true });
    new MutationObserver(again).observe(document.documentElement, { attributeFilter: ['data-even'] });
  }
}
