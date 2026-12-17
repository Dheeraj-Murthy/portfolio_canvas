import data from './data.json';
import { land, loadContours } from './contours';
import { INK, PAPER, RED, arcText, buoy, character, pebble, route, text, whirlpool, type Pool } from './draw';
import type { Sky } from './sky';

type Island = (typeof data.islands)[number] & { coast?: Path2D; heat?: number; phase?: number };
const islands: Island[] = data.islands;

const canvas = document.querySelector<HTMLCanvasElement>('#map')!;
const g = canvas.getContext('2d')!;
// Motion is part of the design, so it is on by default; the toggle turns it off.
let calm = false;
try { calm = localStorage.getItem('calm') === '1'; } catch { /* storage blocked */ }
const HOLD_MS = 900, OPEN_MS = 650, CLOSE_MS = 450;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
let last = 0, clock = 0;

interface View { s: number; x: number; y: number }
let W = 0, H = 0, mobile = false;
let map: View = { s: 1, x: 0, y: 0 }, win: View = map;
let pointer = { x: -1e4, y: -1e4 };
let hover: Island | null = null;
let open: { island: Island; p: number; closing: boolean } | null = null;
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

// Hand-placed [x, y, radius] per link count. The first link gets the biggest pool.
type Spot = [number, number, number];
const scatter: Record<number, Spot[]> = {
  1: [[600, 430, 62]],
  2: [[505, 425, 58], [735, 495, 36]],
  3: [[480, 410, 58], [740, 370, 36], [660, 540, 44]],
  4: [[455, 395, 54], [690, 350, 32], [790, 480, 42], [585, 540, 37]],
};
// Voyage stops, in date order along the route. Stops with a link are drawn as whirlpools.
const stopSpots: Spot[] = [[415, 390, 40], [565, 505, 46], [700, 380, 15], [800, 525, 15]];
// Where an island's facts float, around its single whirlpool.
const pebbleSpots: [number, number][] = [[425, 355], [765, 340], [405, 560], [795, 555]];

function poolAt() {
  const p = toLocal(win, pointer);
  return pools.find((q) => Math.hypot(p.x - q.x, p.y - q.y) < q.r + 16);
}

function show(island: Island | null) {
  if (island) open = { island, p: 0, closing: false };
  else if (open) open.closing = true;
  pools = [];
  hold = null;
  hover = null;
}

function drawMap(t: number, ms: number, dt: number) {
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
    const [x, y] = pos(b), target = b === hover ? 1 : 0;
    const heat = (b.heat = calm ? target : (b.heat ?? 0) + (target - (b.heat ?? 0)) * (1 - Math.exp(-dt / 110)));
    // Integrate the phase so changing speed on hover doesn't jump the coastline.
    b.phase = (b.phase ?? 0) + (calm ? 0 : (dt / 1400) * (0.3 + 1.2 * heat));
    const distances = [1, 2, 3, 4, 5].map((k) => k * (17 + heat * (4 + 4 * Math.sin(t * 3 - k))));
    const { coast, rings } = land(x, y, b.r, b.seed, b.phase, 1, distances);
    b.coast = coast;
    rings.forEach((ring, i) => {
      g.globalAlpha = ((0.28 + 0.22 * heat) / (i + 1)) * 1.6;
      g.stroke(ring);
    });
    g.globalAlpha = 1;
    g.fillStyle = '#e4d5a8';
    g.fill(coast);
    g.globalAlpha = heat;
    g.fillStyle = '#f6c9a8';
    g.fill(coast);
    g.globalAlpha = 1;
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

  const [kx, ky] = mobile ? [622, 110] : [405, 738], p = toLocal(map, pointer);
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
  const { island: b, p, closing } = open!;
  // Opening overshoots slightly like something surfacing; closing eases straight back down.
  const k = closing ? p * p * (3 - 2 * p) : 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);
  const fade = clamp(p * 2.5);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PAPER;
  g.globalAlpha = 0.78 * fade;
  g.beginPath();
  g.arc(0, 0, (W + H) * 2 * devicePixelRatio, 0, 7);
  g.fill();
  g.globalAlpha = 1;

  const [ix, iy] = pos(b);
  const from = { x: map.x + ix * map.s, y: map.y + iy * map.s }, to = { x: W / 2, y: H / 2 };
  const s = map.s + (win.s - map.s) * k;
  use({ s, x: from.x + (to.x - from.x) * k - 600 * s, y: from.y + (to.y - from.y) * k - 400 * s });
  const { coast, rings } = land(600, 400, b.r + (310 - b.r) * k, b.seed, t * 0.3, 0.55, [20, 40, 60, 80]);
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
  rings.forEach((ring, i) => {
    g.globalAlpha = (0.3 / (i + 1)) * fade;
    g.stroke(ring);
  });
  g.globalAlpha = fade;
  g.fillStyle = '#fbf6e6';
  g.fill(coast);
  g.lineWidth = 2;
  g.stroke(coast);
  pools = [];
  const shown = clamp((p - 0.5) / 0.5);
  if (shown === 0) { g.globalAlpha = 1; return; }
  g.globalAlpha = shown * shown;
  g.translate(0, (1 - shown) * 24);

  if (b.id === 'me') {
    character(g, t);
    text(g, '~ click anywhere to sink ~', 600, 672, 'italic 15px Georgia');
  } else if ('links' in b && b.links) {
    text(g, b.name, 600, 240, 'bold 46px "Courier New"', RED);
    text(g, b.sub, 600, 275, 'italic 20px Georgia');
    const stops = 'stops' in b && b.stops ? b.stops : null;
    const lines = 'lines' in b && b.lines ? b.lines : [];
    const spots: Spot[] = stops
      ? b.links.map((_, i) => stopSpots[stops.findIndex((s) => s.link === i)])
      : lines.length ? [[600, 455, 54]] : scatter[b.links.length];
    if (stops) {
      route(g, stopSpots.map(([x, y]) => [x, y]), t);
      stops.forEach((s, i) => {
        const [x, y, r] = stopSpots[i];
        if (s.link === undefined) {
          buoy(g, x, y, t);
          text(g, s.title, x, y + r + 25, 'bold 15px "Courier New"');
        }
        text(g, s.when, x, y + r + (s.link === undefined ? 44 : 41), 'italic 14px Georgia');
      });
    }
    lines.forEach((l, i) => pebble(g, l, ...pebbleSpots[i], 600, 455, t, i));
    pools = b.links.map((l, i) => {
      const [x, y, r] = spots[i], drift = t * 0.9 + i * 2.1 + b.seed;
      return { ...l, x: x + Math.sin(drift) * 5, y: y + Math.cos(drift * 0.8) * 5, r, arms: 2 + ((i + b.seed) % 3), dir: (i + b.seed) % 2 ? 1 : -1 };
    });
    const hot = poolAt();
    for (const q of pools) whirlpool(g, q, t, hold?.url === q.url ? Math.min(1, (ms - hold.t0) / HOLD_MS) : 0, hot === q);
    text(g, 'hold a whirlpool to dive in', 600, 640, 'italic 15px Georgia');
  }
}

function frame(ms: number) {
  const dt = Math.min(50, ms - (last || ms)), d = devicePixelRatio;
  last = ms;
  if (!calm) clock += dt;
  const t = clock / 1400;
  if (open) {
    open.p = calm ? (open.closing ? 0 : 1) : clamp(open.p + (open.closing ? -dt / CLOSE_MS : dt / OPEN_MS));
    if (open.closing && open.p === 0) open = null;
  }
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, W, H);
  const banner = drawMap(t, ms, dt);
  if (open) drawWindow(t, ms);
  g.globalAlpha = 1;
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
  if (!calm) trail.push({ ...pointer, t: performance.now() });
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

const toggle = document.querySelector<HTMLButtonElement>('#calm')!;
const label = () => (toggle.textContent = calm ? 'make waves' : 'calm seas');
toggle.addEventListener('click', () => {
  calm = !calm;
  trail = [];
  try { localStorage.setItem('calm', calm ? '1' : '0'); } catch { /* storage blocked */ }
  label();
});
label();

resize();
loadContours().finally(() => {
  requestAnimationFrame(frame);
  import('./sky')
    .then((m) => m.createSky())
    .then((s) => (sky = s))
    .catch((err) => console.warn('CanvasKit unavailable, staying on Path2D', err));
});
