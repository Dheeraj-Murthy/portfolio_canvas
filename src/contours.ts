// Coastlines and their contour rings. Rings are real cavalier_contours
// parallel offsets; if the wasm module fails to load we scale the blob instead.
type Vertex = [x: number, y: number, bulge: number];

interface Exports {
  memory: WebAssembly.Memory;
  input(n: number): number;
  output(): number;
  offset(dist: number): number;
}

let wasm: Exports | null = null;

export async function loadContours() {
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'contours.wasm');
    if (!res.ok) throw new Error(res.statusText);
    wasm = (await WebAssembly.instantiate(await res.arrayBuffer())).instance.exports as unknown as Exports;
    document.documentElement.dataset.contours = 'wasm';
  } catch (err) {
    console.warn('cavalier contours unavailable, using fallback rings', err);
    document.documentElement.dataset.contours = 'fallback';
  }
}

const N = 48;

function coastline(x: number, y: number, r: number, seed: number, t: number, amp: number): Vertex[] {
  const pts: [number, number][] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const k = 1 + amp * (0.13 * Math.sin(3 * a + seed) + 0.08 * Math.sin(5 * a + seed * 2.3 + t) + 0.04 * Math.sin(8 * a + seed * 4 - t));
    pts.push([x + Math.cos(a) * r * k * 1.15, y + Math.sin(a) * r * k * 0.88]);
  }
  const at = (i: number) => pts[(i + N) % N];
  const dist = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const curvature = (a: [number, number], b: [number, number], c: [number, number]) =>
    (2 * ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]))) / (dist(a, b) * dist(b, c) * dist(a, c));
  return pts.map((p, i) => {
    const k = (curvature(at(i - 1), p, at(i + 1)) + curvature(p, at(i + 1), at(i + 2))) / 2;
    const s = Math.max(-1, Math.min(1, (dist(p, at(i + 1)) * k) / 2));
    return [p[0], p[1], Math.tan(Math.asin(s) / 2)];
  });
}

function addToPath(path: Path2D, v: ArrayLike<number>, start: number, count: number) {
  path.moveTo(v[start], v[start + 1]);
  for (let i = 0; i < count; i++) {
    const a = start + i * 3, b = start + ((i + 1) % count) * 3;
    const x0 = v[a], y0 = v[a + 1], bulge = v[a + 2], x1 = v[b], y1 = v[b + 1];
    if (Math.abs(bulge) < 1e-6) {
      path.lineTo(x1, y1);
      continue;
    }
    const k = (1 - bulge * bulge) / (4 * bulge);
    const cx = (x0 + x1) / 2 - (y1 - y0) * k, cy = (y0 + y1) / 2 + (x1 - x0) * k;
    path.arc(cx, cy, Math.hypot(x0 - cx, y0 - cy), Math.atan2(y0 - cy, x0 - cx), Math.atan2(y1 - cy, x1 - cx), bulge < 0);
  }
  path.closePath();
}

export interface Land {
  coast: Path2D;
  /** One path per requested ring distance, nearest first. */
  rings: Path2D[];
}

export function land(x: number, y: number, r: number, seed: number, t: number, amp: number, distances: number[]): Land {
  const verts = coastline(x, y, r, seed, t, amp).flat();
  const coast = new Path2D();
  addToPath(coast, verts, 0, N);
  const rings = distances.map((d) => {
    const path = new Path2D();
    if (wasm) {
      const ptr = wasm.input(N);
      new Float64Array(wasm.memory.buffer, ptr, N * 3).set(verts);
      const len = wasm.offset(-d);
      const out = new Float64Array(wasm.memory.buffer, wasm.output(), len);
      for (let p = 0, i = 1; p < out[0]; p++) {
        const count = out[i];
        addToPath(path, out, i + 1, count);
        i += 1 + count * 3;
      }
    } else {
      const m = new DOMMatrix().translate(x, y).scale(1 + d / r).translate(-x, -y);
      path.addPath(coast, m);
    }
    return path;
  });
  return { coast, rings };
}
