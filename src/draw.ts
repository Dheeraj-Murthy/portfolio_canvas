import data from './data.json';

export const INK = '#2b2a26', RED = '#e0432b', PAPER = '#dfe6df';
const { character: me } = data;

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, color = INK) {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.fillText(s, x, y);
}

export function arcText(g: CanvasRenderingContext2D, s: string, x: number, y: number, R: number, a: number, font: string) {
  g.font = font;
  g.fillStyle = INK;
  g.textAlign = 'center';
  for (const ch of s) {
    const w = g.measureText(ch).width + 1;
    a += w / 2 / R;
    g.save();
    g.translate(x + Math.cos(a) * R, y + Math.sin(a) * R);
    g.rotate(a + Math.PI / 2);
    g.fillText(ch, 0, 0);
    g.restore();
    a += w / 2 / R;
  }
}

// Frames from Steamboat Willie (1928, public domain), tiled into one sprite sheet. Source:
// https://commons.wikimedia.org/wiki/File:Excerpt_from_Steamboat_Willie_(1928),_used_as_part_of_Walt_Disney_Animation_Studios_Logo.gif
const willie = new Image();
willie.src = import.meta.env.BASE_URL + 'willie.jpg';
const SPRITE = { frames: 46, cols: 7, w: 360, h: 300, fps: 4 };

function portrait(g: CanvasRenderingContext2D, t: number) {
  const x = 432, y = 450 + Math.sin(t * 2.5) * 4;
  const blob = new Path2D();
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const k = 1 + 0.035 * Math.sin(3 * a + 1) + 0.02 * Math.sin(5 * a + t);
    blob.lineTo(x + Math.cos(a) * 168 * k, y + Math.sin(a) * 142 * k);
  }
  blob.closePath();
  g.fillStyle = '#d8d8d8';
  g.fill(blob);
  if (willie.complete && willie.naturalWidth) {
    // t advances once per 1400 ms.
    const f = Math.floor(t * 1.4 * SPRITE.fps) % SPRITE.frames;
    g.save();
    g.clip(blob);
    g.drawImage(willie, (f % SPRITE.cols) * SPRITE.w, Math.floor(f / SPRITE.cols) * SPRITE.h, SPRITE.w, SPRITE.h, x - 180, y - 150, 360, 300);
    g.restore();
  }
  g.stroke(blob);
}

/** Character select screen, laid out around the window centre (600, 400). */
export function character(g: CanvasRenderingContext2D, t: number) {
  g.lineWidth = 2;
  g.strokeStyle = INK;
  portrait(g, t);

  text(g, '< PLAYER 1 >', 445, 635, 'bold 17px "Courier New"', Math.sin(t * 4) > 0 ? RED : INK);
  text(g, me.name, 715, 255, 'bold 44px "Courier New"', RED);
  text(g, 'class: ' + me.class, 715, 295, 'italic 19px Georgia');
  text(g, me.level, 715, 325, '16px Georgia');
  (me.stats as [string, number][]).forEach(([name, value], i) => {
    const sy = 385 + i * 43;
    text(g, name, 715, sy - 12, '14px "Courier New"');
    const wave = (to: number, color: string) => {
      g.beginPath();
      for (let k = 0; k <= 40 * to; k++) g.lineTo(625 + k * 4.5, sy + Math.sin(k * 0.55 + t * 2) * 3);
      g.strokeStyle = color;
      g.lineWidth = 10;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.stroke();
    };
    wave(1, '#e8dfc4');
    wave(value, value < 0.3 ? RED : '#7f9a6b');
  });
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
  text(g, 'special move: ' + me.special, 715, 607, 'italic 16px Georgia');
}

export interface Pool { label: string; url: string; x: number; y: number; r: number; arms: number; dir: 1 | -1 }

export function whirlpool(g: CanvasRenderingContext2D, q: Pool, t: number, progress: number, hot: boolean) {
  const R = q.r + progress * 12, spin = q.dir * (t * (hot ? 3 : 1) * (44 / q.r) + progress * progress * 14);
  g.beginPath();
  g.arc(q.x, q.y, R, 0, 7);
  g.fillStyle = progress >= 1 ? RED : hot ? '#cfe0da' : '#dfe8e0';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.4;
  for (let arm = 0; arm < q.arms; arm++) {
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = spin + (arm * Math.PI * 2) / q.arms + q.dir * i * 0.11, r = (i / 40) * R;
      g.lineTo(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r);
    }
    g.stroke();
  }
  if (progress > 0) {
    g.beginPath();
    g.arc(q.x, q.y, R + 7, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    g.strokeStyle = RED;
    g.lineWidth = 4;
    g.stroke();
    g.strokeStyle = INK;
  }
  text(g, progress >= 1 ? 'let go!' : q.label, q.x, q.y + R + 22, 'bold 15px "Courier New"', progress >= 1 || hot ? RED : INK);
}

/** A dotted route through the given points, marching in the direction of travel. */
export function route(g: CanvasRenderingContext2D, points: [number, number][], t: number) {
  g.beginPath();
  g.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], mx = (x0 + x1) / 2;
    g.bezierCurveTo(mx, y0, mx, y1, x1, y1);
  }
  g.strokeStyle = RED;
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.setLineDash([2, 11]);
  g.lineDashOffset = -t * 9;
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
  g.strokeStyle = INK;
  g.lineWidth = 1.2;
}

export function buoy(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
  const bob = Math.sin(t * 2 + x) * 3;
  g.beginPath();
  g.arc(x, y + bob, 15, 0, 7);
  g.fillStyle = '#e4d5a8';
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(x, y + bob, 6, 0, 7);
  g.fillStyle = RED;
  g.fill();
}

/** A fact written on a pebble, bobbing on a dotted tether tied to (tx, ty). */
export function pebble(g: CanvasRenderingContext2D, label: string, x: number, y: number, tx: number, ty: number, t: number, i: number) {
  x += Math.sin(t * 0.8 + i * 1.7) * 5;
  y += Math.cos(t * 1.1 + i * 2.3) * 6;
  g.beginPath();
  g.moveTo(tx, ty);
  g.quadraticCurveTo((tx + x) / 2, (ty + y) / 2 + 38, x, y);
  g.setLineDash([2, 8]);
  g.stroke();
  g.setLineDash([]);
  g.save();
  g.translate(x, y);
  g.rotate(Math.sin(i * 2.9) * 0.12 + Math.sin(t + i) * 0.03);
  g.font = '14px "Courier New"';
  g.beginPath();
  g.ellipse(0, 0, g.measureText(label).width / 2 + 26, 25, 0, 0, 7);
  g.fillStyle = ['#e4d5a8', '#f6c9a8', '#c9d6c0', '#f0dc9a'][i % 4];
  g.fill();
  g.stroke();
  text(g, label, 0, 5, '14px "Courier New"');
  g.restore();
}
