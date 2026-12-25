// Snow: a random cap on top edges, new on every visit, and light snowfall in the background
type Point = [number, number];
const NS = 'http://www.w3.org/2000/svg';
const between = (a: number, b: number) => a + Math.random() * (b - a);

// Smooth random curve: values between 0 and 1, one new value about every `step` pixels
function wave(length: number, step: number) {
  const v = Array.from({ length: Math.ceil(length / step) + 3 }, Math.random);
  return (x: number) => {
    const i = Math.floor(x / step), t = x / step - i, s = t * t * (3 - 2 * t);
    return v[i] * (1 - s) + v[i + 1] * s;
  };
}

// Path of the snow lying on an edge given as points from left to right
function capPath(edge: Point[], size: number) {
  const width = edge[edge.length - 1][0];
  const y = (x: number) => { // height of the edge at x
    const i = Math.max(1, edge.findIndex((p) => p[0] >= x)), [a, b] = [edge[i - 1], edge[i]];
    return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
  };
  const parts: Point[] = [];
  let from = between(0, 8);
  if (width > 240 && Math.random() < 0.45) {
    const gap = between(0.25, 0.75) * width;
    parts.push([from, gap]);
    from = gap + between(28, 60);
  }
  parts.push([from, width - between(0, 6)]);
  const flat = edge.length > 2 ? edge[1][0] : width;
  const hills = wave(width, between(70, 130)), bumps = wave(width, 17), drips = wave(width, 13);
  return parts.map(([a, b]) => {
    const top: string[] = [], bottom: string[] = [];
    for (let x = a; ; x = Math.min(b, x + 5)) {
      const ends = Math.min(1, (x - a) / 26, (b - x) / 26), slope = x > flat ? 0.22 : 1;
      const up = size * ends * slope * (0.25 + 0.6 * hills(x) + 0.22 * bumps(x));
      const down = size * 0.42 * Math.min(1, ends * 3) * slope * drips(x);
      top.push(`${x.toFixed(1)} ${(y(x) - up).toFixed(1)}`);
      bottom.unshift(`${x.toFixed(1)} ${(y(x) + down).toFixed(1)}`);
      if (x >= b) break;
    }
    return `M${top.join('L')}L${bottom.join('L')}Z`;
  }).join('');
}

function caps() {
  const cut = 34; // the cut corner of the cards
  const kinds: [string, number, number, ((w: number, el: HTMLElement) => Point[])?][] = [
    // selector, size, chance, edge
    ['.card, .mod', 17, 1, (w) => [[0, 0], [w - cut, 0], [w, cut]]],
    ['.slide a', 10, 1], ['.mod-text .btn', 7, 0.8], ['.points > div', 11, 0.85],
    // the slanted top of the orange panel; on wide screens the panel stands beside the picture and CSS hides this cap
    ['.hero-text', 15, 1, (w, el) => [[0, 0], [w, -parseFloat(getComputedStyle(el).getPropertyValue('--rise')) || 0]]],
    ['footer', 24, 1, (w, el) => [[0, parseFloat(getComputedStyle(el).getPropertyValue('--slope'))], [w, 0]]]
  ];
  const watch = new ResizeObserver((list) => list.forEach(({ target }) => draw(target as HTMLElement)));
  const rules = new Map<Element, [number, ((w: number, el: HTMLElement) => Point[])?]>();
  const widths = new WeakMap<Element, number>();
  function draw(el: HTMLElement) {
    const w = el.offsetWidth;
    if (!w || widths.get(el) === w) return;
    widths.set(el, w);
    const [size, edge] = rules.get(el)!;
    el.querySelector(':scope > .snow')?.remove();
    const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    svg.setAttribute('class', 'snow');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.left = `${-el.clientLeft}px`;
    svg.style.top = `${-el.clientTop}px`;
    path.setAttribute('d', capPath(edge?.(w, el) ?? [[0, 0], [w, 0]], size * between(0.75, 1.2)));
    svg.append(path);
    el.append(svg);
  }
  for (const [selector, size, chance, edge] of kinds)
    document.querySelectorAll<HTMLElement>(selector).forEach((el) => {
      if (Math.random() > chance) return;
      rules.set(el, [size, edge]);
      watch.observe(el);
    });
}

// A flake is three crossed bars with cut ends, as blunt as the slashes and letters of the site
const bars = new Path2D(), arm = Math.sin(Math.PI / 3);
for (const [x, y] of [[0, 1], [arm, 0.5], [arm, -0.5]]) { bars.moveTo(-x, -y); bars.lineTo(x, y); }

// The snowfall starts light and gets thicker with the time spent on the site, up to `most` times after `full` seconds.
// Only visible time counts. It carries over to the next page of the site; a new visit starts light again
const most = 3, full = 240;
let spent = 0;
function clock() {
  const inside = document.referrer.startsWith(location.origin + '/');
  try { if (inside) spent = Number(sessionStorage.getItem('snow-time')) || 0; } catch { /* storage is blocked */ }
  setInterval(() => {
    if (document.hidden) return;
    spent++;
    try { sessionStorage.setItem('snow-time', String(spent)); } catch { /* storage is blocked */ }
  }, 1000);
}

// Light snowfall on a canvas; it stops when the tab or the canvas is out of sight
function snowfall(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!;
  let flakes: { x: number; y: number; v: number; a: number; p: number; turn: number; spin: number; r: number }[] = [];
  let w = 0, h = 0, ratio = 1, start = 0, frame = 0, last = 0, on = false, seen = true;
  const count = () => Math.round(start * (1 + (most - 1) * Math.min(1, spent / full)));
  const size = () => {
    ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.clientWidth === w && Math.abs(canvas.clientHeight - h) < 120) return;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    g.strokeStyle = '#eef4ff';
    g.lineWidth = 0.3;
    start = Math.min(90, Math.max(24, Math.round((w * h) / 11000)));
    const now = count(); // the rest waits above the top edge for its turn
    flakes = Array.from({ length: start * most }, (_, i) => {
      const near = Math.random() ** 1.8, r = 1.7 + near * 5.3;
      return { x: Math.random() * w, y: i < now ? Math.random() * h : -10, v: 14 + near * 30, a: 0.35 + near * 0.4, p: Math.random() * 6.3, turn: Math.random() * 6.3, spin: between(-0.5, 0.5), r };
    });
  };
  const clear = () => { g.resetTransform(); g.clearRect(0, 0, canvas.width, canvas.height); };
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clear();
    for (const f of flakes.slice(0, count())) {
      f.y += f.v * dt; f.p += dt * 0.7; f.turn += f.spin * dt; f.x += Math.sin(f.p) * 9 * dt + f.v * 0.12 * dt;
      if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; }
      if (f.x > w + 10) f.x = -10;
      g.globalAlpha = f.a;
      const c = Math.cos(f.turn), n = Math.sin(f.turn);
      const k = f.r * ratio;
      g.setTransform(c * k, n * k, -n * k, c * k, f.x * ratio, f.y * ratio);
      g.stroke(bars);
    }
    frame = requestAnimationFrame(step);
  };
  const update = () => {
    cancelAnimationFrame(frame);
    if (!on) return clear();
    if (seen && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(step); }
  };
  new ResizeObserver(size).observe(canvas);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; update(); }).observe(canvas);
  document.addEventListener('visibilitychange', update);
  size();
  return (value: boolean) => { on = value; update(); };
}

export function snow() {
  caps();
  clock();
  const layers = [...document.querySelectorAll<HTMLCanvasElement>('canvas.fall')].map(snowfall);
  const button = document.querySelector<HTMLButtonElement>('.snow-switch')!;
  let saved: string | null = null;
  try { saved = localStorage.getItem('snow'); } catch { /* storage is blocked */ }
  let on = saved ? saved === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const apply = () => {
    layers.forEach((set) => set(on));
    button.textContent = (on ? button.dataset.on : button.dataset.off)!;
  };
  button.hidden = false;
  button.addEventListener('click', () => {
    on = !on;
    try { localStorage.setItem('snow', on ? 'on' : 'off'); } catch { /* storage is blocked */ }
    apply();
  });
  apply();
}
