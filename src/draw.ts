import data from './data.json';

export const INK = '#2b2a26', RED = '#e0432b', PAPER = '#f1e9d2';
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

/** Character select screen, laid out around the window centre (600, 400). */
export function character(g: CanvasRenderingContext2D, t: number) {
  const x = 445, y = 455 + Math.sin(t * 2.5) * 5;
  g.lineWidth = 2;
  g.strokeStyle = INK;
  const shape = (fill: string, fn: () => void) => {
    g.beginPath();
    fn();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  shape('#e4d5a8', () => g.ellipse(x, 585, 105, 25, 0, 0, 7));
  shape('#3d4a63', () => g.ellipse(x - 28, y + 108, 19, 42, 0.1, 0, 7));
  shape('#3d4a63', () => g.ellipse(x + 28, y + 108, 19, 42, -0.1, 0, 7));
  shape(RED, () => {
    g.moveTo(x - 68, y + 95);
    g.bezierCurveTo(x - 95, y - 25, x + 95, y - 25, x + 68, y + 95);
    g.quadraticCurveTo(x, y + 125, x - 68, y + 95);
  });
  shape('#c98f65', () => g.ellipse(x, y - 65, 67, 72, 0, 0, 7));
  shape(INK, () => {
    g.moveTo(x - 68, y - 75);
    g.bezierCurveTo(x - 90, y - 185, x + 95, y - 185, x + 69, y - 72);
    g.quadraticCurveTo(x + 35, y - 118, x + 5, y - 100);
    g.quadraticCurveTo(x - 35, y - 125, x - 68, y - 75);
  });
  const blink = Math.sin(t * 1.3) > 0.97 ? 1.5 : 8;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(x + s * 25, y - 62, 6, blink, 0, 0, 7);
    g.fillStyle = INK;
    g.fill();
    g.beginPath();
    g.arc(x + s * 25, y - 62, 21, 0, 7);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(x - 5, y - 65);
  g.quadraticCurveTo(x, y - 73, x + 5, y - 65);
  g.moveTo(x - 25, y - 25);
  g.quadraticCurveTo(x, y - 3, x + 25, y - 25);
  g.stroke();
  shape('#9fb3ab', () => g.ellipse(x, y + 55, 62, 28, 0, 0, 7));
  text(g, '>_', x, y + 63, 'bold 22px "Courier New"');
  shape('#c98f65', () => g.arc(x - 66, y + 58, 17, 0, 7));
  shape('#c98f65', () => g.arc(x + 66, y + 58, 17, 0, 7));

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

export interface Pool { label: string; url: string; x: number; y: number }

export function whirlpool(g: CanvasRenderingContext2D, q: Pool, t: number, progress: number, hot: boolean) {
  const R = 38 + progress * 12, spin = t * (hot ? 3 : 1) + progress * progress * 14;
  g.beginPath();
  g.arc(q.x, q.y, R, 0, 7);
  g.fillStyle = progress >= 1 ? RED : hot ? '#cfe0da' : '#dfe8e0';
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 1.4;
  for (let arm = 0; arm < 3; arm++) {
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = spin + arm * 2.094 + i * 0.11, r = (i / 40) * R;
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
