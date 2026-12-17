import data from './data.json';
import { land, loadContours } from './contours';
import { INK, PAPER, RED, arcText, character, text, whirlpool, type Pool } from './draw';
import type { Sky } from './sky';

type Island = (typeof data.islands)[number] & { coast?: Path2D };
const islands: Island[] = data.islands;

const canvas = document.querySelector<HTMLCanvasElement>('#map')!;
const g = canvas.getContext('2d')!;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const HOLD_MS = 900;

interface View { s: number; x: number; y: number }
let W = 0, H = 0, mobile = false;
let map: View = { s: 1, x: 0, y: 0 }, win: View = map;
let pointer = { x: -1e4, y: -1e4 };
let hover: Island | null = null;
let open: { island: Island; t0: number } | null = null;
let hold: { url: string; t0: number } | null = null;
let pools: Pool[] = [];
let trail: { x: number; y: number; t: number }[] = [];
let sky: Sky | null = null;

const pos = (b: Island) => (mobile ? b.mobile : b.desktop) as [number, number];
const fit = (w: number, h: number): View => {
  const s = Math.min(W / w, H / h);
  return { s, x: (W - w * s) / 2, y: (H - h * s) / 2 };
};
const toLocal = (v: View, p: { x: number; y: number }) => ({ x: (p.x - v.x) / v.s, y: (p.y - v.y) / v.s });
function use(v: View) {
  const d = devicePixelRatio;
  g.setTransform(d * v.s, 0, 0, d * v.s, d * v.x, d * v.y);
}

function resize() {
  W = innerWidth;
  H = innerHeight;
  mobile = H > W;
  canvas.width = W * devicePixelRatio;
  canvas.height = H * devicePixelRatio;
  map = mobile ? fit(700, 1240) : fit(1200, 800);
  // The open window is authored around (600, 400); centre that in the viewport.
  const s = Math.min(W / (mobile ? 640 : 780), H / 720);
  win = { s, x: W / 2 - 600 * s, y: H / 2 - 400 * s };
  sky?.resize();
}

function islandAt() {
  const p = toLocal(map, pointer);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const hit = [...islands].reverse().find((b) => b.coast && g.isPointInPath(b.coast, p.x, p.y)) ?? null;
  g.restore();
  return hit;
}

function poolAt() {
  const p = toLocal(win, pointer);
  return pools.find((q) => Math.hypot(p.x - q.x, p.y - q.y) < 55);
}

function show(island: Island | null) {
  open = island ? { island, t0: performance.now() } : null;
  pools = [];
  hold = null;
  hover = null;
}

function drawMap(t: number, ms: number) {
  use(map);
  const home = islands[0], [hx, hy] = pos(home);
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
  g.lineCap = 'round';
  g.setLineDash([2, 9]);
  g.beginPath();
  for (const b of islands.slice(1)) {
    const [x, y] = pos(b);
    g.moveTo(hx, hy);
    g.quadraticCurveTo((hx + x) / 2 + 60, (hy + y) / 2 - 60, x, y);
  }
  g.globalAlpha = 0.45;
  g.stroke();
  g.setLineDash([]);

  trail = trail.filter((q) => ms - q.t < 700);
  for (const q of trail) {
    const p = toLocal(map, q);
    g.beginPath();
    g.arc(p.x, p.y, 4 + (ms - q.t) / 22, 0, 7);
    g.globalAlpha = 0.5 * (1 - (ms - q.t) / 700);
    g.stroke();
  }

  for (const b of islands) {
    const hot = b === hover, [x, y] = pos(b);
    const distances = [1, 2, 3, 4, 5].map((k) => k * (hot ? 21 + 4 * Math.sin(t * 3 - k) : 17));
    const { coast, rings } = land(x, y, b.r, b.seed, t * (hot ? 1.5 : 0.3), 1, distances);
    b.coast = coast;
    rings.forEach((ring, i) => {
      g.globalAlpha = ((hot ? 0.5 : 0.28) / (i + 1)) * 1.6;
      g.stroke(ring);
    });
    g.globalAlpha = 1;
    g.fillStyle = hot ? '#f6c9a8' : '#e4d5a8';
    g.fill(coast);
    g.save();
    g.clip(coast);
    g.fillStyle = INK;
    g.globalAlpha = 0.13;
    g.beginPath();
    for (let dx = x - b.r * 1.4; dx < x + b.r * 1.4; dx += 9)
      for (let dy = y; dy < y + b.r * 1.2; dy += 9) {
        const r = 0.6 + ((dy - y) / b.r) * 2;
        g.moveTo(dx + r, dy);
        g.arc(dx, dy, r, 0, 7);
      }
    g.fill();
    g.restore();
    g.stroke(coast);
    text(g, b.name, x, y + 6, 'bold ' + (b.r > 100 ? 34 : 24) + 'px "Courier New"', b.id === 'me' ? RED : INK);
    text(g, b.sub, x, y + 30, 'italic 15px Georgia');
  }

  const banner = { x: hx, y: hy, r: 188, angle: -2.75 + Math.sin(t * 0.2) * 0.3 };
  if (!sky) arcText(g, data.banner, banner.x, banner.y, banner.r, banner.angle, 'italic 16px Georgia');

  const [cx, cy] = mobile ? [500, 1190] : [870, 755];
  [...data.counter].forEach((n, i) => {
    const x = cx + i * 29, y = cy + Math.sin(t * 2 + i) * 5;
    g.beginPath();
    g.arc(x, y, 13, 0, 7);
    g.fillStyle = INK;
    g.fill();
    text(g, n, x, y + 5, 'bold 15px "Courier New"', PAPER);
  });
  text(g, data.footer, mobile ? 150 : 175, mobile ? 1197 : 765, 'italic 16px Georgia');

  const [kx, ky] = mobile ? [635, 590] : [1135, 385], p = toLocal(map, pointer);
  g.save();
  g.translate(kx, ky);
  g.rotate(p.x < -5000 ? 0 : Math.atan2(p.y - ky, p.x - kx) + Math.PI / 2);
  g.beginPath();
  g.arc(0, 0, 42, 0, 7);
  g.stroke();
  g.beginPath();
  g.moveTo(0, -38);
  g.quadraticCurveTo(16, 0, 0, 12);
  g.quadraticCurveTo(-16, 0, 0, -38);
  g.fillStyle = RED;
  g.fill();
  g.restore();
  return banner;
}

function drawWindow(t: number, ms: number) {
  const { island: b, t0 } = open!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PAPER;
  g.globalAlpha = 0.78;
  g.beginPath();
  g.arc(0, 0, (W + H) * 2 * devicePixelRatio, 0, 7);
  g.fill();
  g.globalAlpha = 1;

  const e = calm.matches ? 1 : Math.min(1, (ms - t0) / 450), k = 1 - Math.pow(1 - e, 3);
  const [ix, iy] = pos(b);
  const from = { x: map.x + ix * map.s, y: map.y + iy * map.s }, to = { x: W / 2, y: H / 2 };
  const s = map.s + (win.s - map.s) * k;
  use({ s, x: from.x + (to.x - from.x) * k - 600 * s, y: from.y + (to.y - from.y) * k - 400 * s });
  const { coast, rings } = land(600, 400, b.r + (310 - b.r) * k, b.seed, t * 0.3, 0.55, [20, 40, 60, 80]);
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
  rings.forEach((ring, i) => {
    g.globalAlpha = 0.3 / (i + 1);
    g.stroke(ring);
  });
  g.globalAlpha = 1;
  g.fillStyle = '#fbf6e6';
  g.fill(coast);
  g.lineWidth = 2;
  g.stroke(coast);
  pools = [];
  if (e < 0.7) return;

  if (b.id === 'me') {
    character(g, t);
    text(g, '~ click anywhere to sink ~', 600, 672, 'italic 15px Georgia');
  } else if ('links' in b && b.links) {
    text(g, b.name, 600, 240, 'bold 46px "Courier New"', RED);
    text(g, b.sub, 600, 275, 'italic 20px Georgia');
    const n = b.links.length, dx = mobile ? 115 : 135;
    pools = b.links.map((l, i) => ({
      ...l,
      x: n === 3 && i === 2 ? 600 : 600 + (i % 2 ? dx : -dx),
      y: n > 2 ? (i < 2 ? 365 : 510) : 430,
    }));
    const hot = poolAt();
    for (const q of pools) whirlpool(g, q, t, hold?.url === q.url ? Math.min(1, (ms - hold.t0) / HOLD_MS) : 0, hot === q);
    text(g, 'hold a whirlpool to dive in', 600, 640, 'italic 15px Georgia');
  } else {
    text(g, b.name, 600, 285, 'bold 48px "Courier New"', RED);
    text(g, b.sub, 600, 322, 'italic 21px Georgia');
    ('lines' in b && b.lines ? b.lines : []).forEach((l, i) => text(g, l, 600, 385 + i * 42, '21px Georgia'));
    text(g, '~ click anywhere to sink ~', 600, 588, 'italic 16px Georgia');
  }
}

function frame(ms: number) {
  const t = calm.matches ? 0 : ms / 1400, d = devicePixelRatio;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, W, H);
  const banner = drawMap(t, ms);
  if (open) drawWindow(t, ms);
  sky?.draw(open ? null : { x: map.x + banner.x * map.s, y: map.y + banner.y * map.s, r: banner.r * map.s, angle: banner.angle, size: 16 * map.s });
  requestAnimationFrame(frame);
}

function track(e: PointerEvent) {
  pointer = { x: e.clientX, y: e.clientY };
  hover = open ? null : islandAt();
  canvas.style.cursor = hover || (open && poolAt()) ? 'pointer' : 'default';
}

canvas.addEventListener('pointermove', (e) => {
  track(e);
  if (!calm.matches) trail.push({ ...pointer, t: performance.now() });
});
canvas.addEventListener('pointerdown', (e) => {
  track(e);
  const q = open && poolAt();
  if (q) {
    canvas.setPointerCapture(e.pointerId);
    hold = { url: q.url, t0: performance.now() };
  }
});
canvas.addEventListener('pointerup', (e) => {
  track(e);
  if (hold && performance.now() - hold.t0 >= HOLD_MS && poolAt()?.url === hold.url) window.open(hold.url, '_blank', 'noopener');
  // Clear after the click event has been dispatched.
  setTimeout(() => (hold = null));
});
canvas.addEventListener('pointercancel', () => (hold = null));
canvas.addEventListener('contextmenu', (e) => hold && e.preventDefault());
canvas.addEventListener('click', () => {
  if (open) {
    if (!hold && !poolAt()) show(null);
  } else show(islandAt());
});
addEventListener('keydown', (e) => e.key === 'Escape' && show(null));
addEventListener('resize', resize);

// Keyboard and screen reader mirror of everything on the canvas.
const nav = document.querySelector('#a11y')!;
for (const b of islands) {
  const button = document.createElement('button');
  button.textContent = b.name + ', ' + b.sub;
  button.addEventListener('click', () => show(b));
  nav.append(button);
  for (const l of 'links' in b && b.links ? b.links : []) {
    const a = document.createElement('a');
    Object.assign(a, { href: l.url, target: '_blank', rel: 'noopener', textContent: b.name + ': ' + l.label });
    nav.append(a);
  }
}

resize();
loadContours().finally(() => {
  requestAnimationFrame(frame);
  import('./sky')
    .then((m) => m.createSky())
    .then((s) => (sky = s))
    .catch((err) => console.warn('CanvasKit unavailable, staying on Path2D', err));
});
