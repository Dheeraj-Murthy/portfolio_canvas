// Second canvas, lazy-loaded: CanvasKit (Skia) draws paper grain and the
// banner as real text-on-path. The site is fully usable without it.
import CanvasKitInit from 'canvaskit-wasm';
import wasmUrl from 'canvaskit-wasm/bin/canvaskit.wasm?url';
import fontUrl from 'dejavu-fonts-ttf/ttf/DejaVuSerif-Italic.ttf?url';
import data from './data.json';

export interface Banner { x: number; y: number; r: number; angle: number; size: number }
export interface Sky { resize(): void; draw(banner: Banner | null): void }

export async function createSky(): Promise<Sky> {
  const [ck, fontData] = await Promise.all([
    CanvasKitInit({ locateFile: () => wasmUrl }),
    fetch(fontUrl).then((r) => {
      if (!r.ok) throw new Error('font: ' + r.statusText);
      return r.arrayBuffer();
    }),
  ]);
  const typeface = ck.Typeface.MakeFreeTypeFaceFromData(fontData);
  if (!typeface) throw new Error('could not parse font');
  const font = new ck.Font(typeface, 14);
  const effect = ck.RuntimeEffect.Make(`
    half4 main(float2 p) {
      float n = fract(sin(dot(floor(p), float2(12.9898, 78.233))) * 43758.5453);
      float a = n * 0.055;
      return half4(half3(0.17, 0.16, 0.15) * a, a);
    }`);
  if (!effect) throw new Error('grain shader failed to compile');
  const grain = new ck.Paint();
  grain.setShader(effect.makeShader([]));
  const ink = new ck.Paint();
  ink.setColor(ck.Color(43, 42, 38));
  ink.setAntiAlias(true);

  const el = document.querySelector<HTMLCanvasElement>('#sky')!;
  let surface: import('canvaskit-wasm').Surface | null = null;
  const resize = () => {
    surface?.delete();
    el.width = innerWidth * devicePixelRatio;
    el.height = innerHeight * devicePixelRatio;
    surface = ck.MakeWebGLCanvasSurface(el);
    if (!surface) throw new Error('no WebGL surface');
  };
  resize();
  document.documentElement.dataset.sky = 'canvaskit';

  return {
    resize,
    draw(b) {
      if (!surface) return;
      const c = surface.getCanvas();
      c.clear(ck.TRANSPARENT);
      c.save();
      c.scale(devicePixelRatio, devicePixelRatio);
      c.drawPaint(grain);
      if (b) {
        font.setSize(b.size * 0.88);
        const builder = new ck.PathBuilder();
        builder.addArc(ck.LTRBRect(b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r), (b.angle * 180) / Math.PI, 200);
        const path = builder.detachAndDelete();
        const blob = ck.TextBlob.MakeOnPath(data.banner, path, font);
        c.drawTextBlob(blob, 0, 0, ink);
        blob.delete();
        path.delete();
      }
      c.restore();
      surface.flush();
    },
  };
}
