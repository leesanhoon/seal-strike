/* Web Worker: runs the YOLOX-Nano hand-seal model (Kazuhito00/NARUTO-HandSignDetection, MIT)
   Input message: {type:'frame', id, data: Uint8ClampedArray RGBA SIZExSIZE (letterboxed, top-left)}
   Output: {type:'result', id, ms, dets:[{cls, score, box:[x1,y1,x2,y2]}]} in SIZE-space */
importScripts('vendor/ort/ort.wasm.min.js');

const SIZE = 416;
const STRIDES = [8, 16, 32];
let session = null, inputName = null;
let grid = null; // [gx, gy, stride] per anchor

function buildGrid() {
  const g = [];
  for (const s of STRIDES) {
    const n = SIZE / s;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) g.push(x, y, s);
  }
  grid = new Float32Array(g);
}

async function init(base) {
  ort.env.wasm.numThreads = 1; // GitHub Pages cannot send COOP/COEP headers
  ort.env.wasm.wasmPaths = base + 'vendor/ort/';
  session = await ort.InferenceSession.create(base + 'model/yolox_nano.onnx', {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all'
  });
  inputName = session.inputNames[0];
  buildGrid();
  postMessage({ type: 'ready', inputs: session.inputNames, outputs: session.outputNames });
}

function iou(a, b) {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[2], b[2]), y2 = Math.min(a[3], b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
  return ua > 0 ? inter / ua : 0;
}

async function run(id, rgba) {
  const t0 = performance.now();
  const plane = SIZE * SIZE;
  const f = new Float32Array(3 * plane);
  // model was trained on OpenCV BGR frames, 0..255, no normalisation
  for (let i = 0, p = 0; i < plane; i++, p += 4) {
    f[i] = rgba[p + 2];
    f[plane + i] = rgba[p + 1];
    f[2 * plane + i] = rgba[p];
  }
  const out = await session.run({ [inputName]: new ort.Tensor('float32', f, [1, 3, SIZE, SIZE]) });
  const o = out[session.outputNames[0]];
  const data = o.data, n = o.dims[1], c = o.dims[2], nc = c - 5;
  const cand = [];
  for (let i = 0; i < n; i++) {
    const b = i * c, obj = data[b + 4];
    if (obj < 0.1) continue;
    let best = 0, bc = -1;
    for (let k = 0; k < nc; k++) { const s = data[b + 5 + k]; if (s > best) { best = s; bc = k; } }
    const score = obj * best;
    if (score < 0.1) continue;
    const gx = grid[i * 3], gy = grid[i * 3 + 1], st = grid[i * 3 + 2];
    const cx = (data[b] + gx) * st, cy = (data[b + 1] + gy) * st;
    const w = Math.exp(data[b + 2]) * st, h = Math.exp(data[b + 3]) * st;
    cand.push({ cls: bc, score, box: [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2] });
  }
  cand.sort((a, b) => b.score - a.score);
  const keep = [];
  for (const d of cand) {
    if (keep.every(k => iou(k.box, d.box) <= 0.45)) keep.push(d);
    if (keep.length >= 5) break;
  }
  postMessage({ type: 'result', id, ms: performance.now() - t0, dets: keep, shape: o.dims });
}

onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'init') await init(m.base);
    else if (m.type === 'frame') await run(m.id, m.data);
  } catch (err) {
    postMessage({ type: 'error', id: m.id, message: String(err && err.message || err) });
  }
};
