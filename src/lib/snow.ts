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

// One snow crystal, drawn once at its own size. Six equal arms, everything else is random, so no two are alike. Far ones are plain stars
function crystal(r: number, ratio: number) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d')!, half = Math.ceil((r + 1) * ratio), chance = (p: number) => Math.random() < p;
  canvas.width = canvas.height = half * 2;
  g.translate(half, half);
  g.scale(ratio, ratio);
  g.strokeStyle = g.fillStyle = '#eef4ff';
  g.lineWidth = Math.max(0.55, r * between(0.07, 0.12));
  g.lineCap = 'round';
  const near = r > 3, lean = between(0.65, 1.15); // how far the branches lean out from the arm
  const count = !near ? 0 : r > 5 && chance(0.5) ? 3 : chance(0.6) ? 2 : 1, first = between(0.4, 0.55), longest = between(0.22, 0.4), grows = chance(0.35);
  const branches = Array.from({ length: count }, (_, n) => [first + n * ((0.84 - first) / count), longest * (grows ? 0.55 + n * 0.25 : 1 - n * 0.25)]);
  // The middle holds one thing at most, otherwise a small flake turns into a disc
  const middle = r > 4 ? Math.random() : 1, plate = middle < 0.3 ? between(0.3, 0.38) * r : 0, between6 = middle > 0.3 && middle < 0.55 ? between(0.28, 0.42) * r : 0, dots = near && chance(0.25);
  for (let arm = 0; arm < 6; arm++) {
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(0, -r * (dots ? 0.86 : 1));
    for (const [at, long] of branches) {
      const x = Math.sin(lean) * long * r, y = -(at + Math.cos(lean) * long) * r;
      g.moveTo(-x, y); g.lineTo(0, -at * r); g.lineTo(x, y);
    }
    if (plate) { g.moveTo(0, -plate); g.lineTo(plate * 0.866, -plate / 2); }
    if (between6) { g.moveTo(0, 0); g.lineTo(between6 / 2, -between6 * 0.866); }
    g.stroke();
    if (dots) { g.beginPath(); g.arc(0, -r * 0.88, r * 0.12, 0, 6.3); g.fill(); }
    g.rotate(Math.PI / 3);
  }
  return canvas;
}

// Light snowfall on a canvas; it stops when the tab or the canvas is out of sight
function snowfall(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!;
  let flakes: { x: number; y: number; v: number; a: number; p: number; turn: number; spin: number; look: HTMLCanvasElement }[] = [];
  let w = 0, h = 0, ratio = 1, frame = 0, last = 0, on = false, seen = true;
  const size = () => {
    ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.clientWidth === w && Math.abs(canvas.clientHeight - h) < 120) return;
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * ratio; canvas.height = h * ratio;
    flakes = Array.from({ length: Math.min(90, Math.max(24, Math.round((w * h) / 11000))) }, () => {
      const near = Math.random() ** 1.8, r = 1.7 + near * 5.3;
      return { x: Math.random() * w, y: Math.random() * h, v: 14 + near * 30, a: 0.35 + near * 0.4, p: Math.random() * 6.3, turn: Math.random() * 6.3, spin: between(-0.5, 0.5), look: crystal(r, ratio) };
    });
  };
  const clear = () => { g.resetTransform(); g.clearRect(0, 0, canvas.width, canvas.height); };
  const step = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clear();
    for (const f of flakes) {
      f.y += f.v * dt; f.p += dt * 0.7; f.turn += f.spin * dt; f.x += Math.sin(f.p) * 9 * dt + f.v * 0.12 * dt;
      if (f.y > h + 10) { f.y = -10; f.x = Math.random() * w; }
      if (f.x > w + 10) f.x = -10;
      g.globalAlpha = f.a;
      const c = Math.cos(f.turn), n = Math.sin(f.turn);
      g.setTransform(c, n, -n, c, f.x * ratio, f.y * ratio);
      g.drawImage(f.look, -f.look.width / 2, -f.look.height / 2);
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
