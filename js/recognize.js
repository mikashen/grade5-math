// 辨識。規則先行(水平線→−、雙水平線→=、垂直細線→1), 其餘走 CNN。
// 前處理與訓練端一致: bbox 最長邊縮到 22px、置中於 28×28、線寬 2.5, 以 alpha 通道當灰階
// (修正舊版 >128 硬二值化與訓練端 PIL 反鋸齒灰階不一致的舊缺陷)。
// 契約: 任何辨識失敗路徑都讓狀態可見(#model-status), 靜默降級禁止。

const BMP = 28;
const MODEL_URL = 'assets/cnn_stroke_model_v2.onnx';
export const RULE_CLASSES = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  '+', '-', '×', '÷', '/', '=', '.', '(', ')'];

let session = null;
export function modelState() { return session ? 'ready' : 'fallback'; }

export async function loadModel(onStatus) {
  const set = (s) => { if (onStatus) onStatus(s); };
  try {
    if (typeof ort === 'undefined') throw new Error('ort 未載入');
    // 以頁面所在目錄解析絕對路徑(相對路徑在 worker 內解析會錯位而永遠 hang)
    const base = location.pathname.replace(/[^/]*$/, '');
    ort.env.wasm.wasmPaths = base + 'vendor/ort/';
    const url = base + MODEL_URL;
    const creating = ort.InferenceSession.create(url, { executionProviders: ['wasm'] });
    const guard = new Promise((_, rej) => setTimeout(() => rej(new Error('模型載入逾時')), 20000));
    session = await Promise.race([creating, guard]);
    set('ready');
  } catch (e) {
    session = null;
    set('fallback');
  }
  return session;
}

// 依訓練端 render_strokes 的幾何把一筆畫轉成 28×28 灰階(0..1)
export function strokesToBitmap(strokes, lineWidth = 2.5) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const s of strokes) for (const p of s) {
    if (p.x < x1) x1 = p.x; if (p.x > x2) x2 = p.x;
    if (p.y < y1) y1 = p.y; if (p.y > y2) y2 = p.y;
  }
  const w = Math.max(1, x2 - x1 + 1), h = Math.max(1, y2 - y1 + 1);
  const scale = Math.min(22 / w, 22 / h);
  const ox = 14 - (w * scale) / 2 - x1 * scale;
  const oy = 14 - (h * scale) / 2 - y1 * scale;
  const off = document.createElement('canvas');
  off.width = BMP; off.height = BMP;
  const c = off.getContext('2d');
  c.clearRect(0, 0, BMP, BMP);
  c.strokeStyle = '#fff';
  c.lineWidth = lineWidth;
  c.lineCap = 'round';
  for (const s of strokes) {
    c.beginPath();
    s.forEach((p, i) => {
      const X = p.x * scale + ox, Y = p.y * scale + oy;
      if (i === 0) c.moveTo(X, Y); else c.lineTo(X, Y);
    });
    if (s.length === 1) c.lineTo(s[0].x * scale + ox + 0.01, s[0].y * scale + oy + 0.01);
    c.stroke();
  }
  const data = c.getImageData(0, 0, BMP, BMP).data;
  const out = new Float32Array(BMP * BMP);
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3] / 255; // alpha 當墨量
  return out;
}

function strokeGeometry(strokes) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const s of strokes) for (const p of s) {
    if (p.x < x1) x1 = p.x; if (p.x > x2) x2 = p.x;
    if (p.y < y1) y1 = p.y; if (p.y > y2) y2 = p.y;
  }
  return { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 };
}

function isStraightLine(stroke) {
  if (stroke.length < 2) return true;
  const { x1, y1, x2, y2 } = strokeGeometry([stroke]);
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 6) return true;
  for (const p of stroke) {
    const cross = Math.abs((x2 - x1) * (p.y - y1) - (y2 - y1) * (p.x - x1)) / len;
    if (cross > 2.5) return false;
  }
  return true;
}

// 直線規則表(規格 P05): 單筆水平線→−、雙水平線→=、垂直細長線→1。
export function ruleSymbol(strokes) {
  const geos = strokes.map((s) => ({ g: strokeGeometry([s]), straight: isStraightLine(s) }));
  if (!geos.every((v) => v.straight)) return null;
  const allG = strokeGeometry(strokes);
  if (allG.h < 1 || allG.w < 1) return null;
  const horizontals = geos.filter((v) => v.g.w > 12 && v.g.h <= Math.max(4, v.g.w * 0.25));
  const verticals = geos.filter((v) => v.g.h > 12 && v.g.w <= Math.max(4, v.g.h * 0.25));
  if (geos.length === 1 && horizontals.length === 1) return { ch: '-', conf: 0.95, source: 'rule' };
  if (geos.length === 2 && horizontals.length === 2) {
    const [a, b] = [...geos].sort((p, q) => p.g.y1 - q.g.y1);
    const dy = b.g.y1 - a.g.y1;
    const dw = Math.abs(b.g.w - a.g.w) / Math.max(a.g.w, b.g.w);
    if (dy >= 6 && dy <= allG.h && dw < 0.5) return { ch: '=', conf: 0.95, source: 'rule' };
    return null;
  }
  if (geos.length === 1 && verticals.length === 1 && geos[0].g.h / Math.max(1, geos[0].g.w) >= 4) {
    return { ch: '1', conf: 0.9, source: 'rule' };
  }
  return null;
}

export async function cnnTop3(strokes, allowed) {
  if (!session) return [];
  const bmp = strokesToBitmap(strokes);
  const input = new ort.Tensor('float32', bmp, [1, 1, BMP, BMP]);
  const feeds = {};
  feeds[session.inputNames[0]] = input;
  const results = await session.run(feeds);
  const logits = results[session.outputNames[0]].data;
  let max = -Infinity;
  for (const v of logits) if (v > max) max = v;
  let sum = 0;
  const exps = new Array(logits.length);
  for (let i = 0; i < logits.length; i++) { exps[i] = Math.exp(logits[i] - max); sum += exps[i]; }
  const probs = exps.map((e) => e / sum);
  const idx = probs.map((p, i) => [RULE_CLASSES[i], p])
    .filter(([ch]) => !allowed || allowed.includes(ch))
    .sort((a, b) => b[1] - a[1]);
  return idx.slice(0, 3).map(([ch, p]) => ({ ch, conf: p, source: 'cnn' }));
}

// 主辨識: 規則优先, 否則 CNN。回傳 { symbol, top3 }。無筆畫回 null。
export async function recognizeStrokes(strokes, allowed) {
  if (!strokes.length) return null;
  const rule = ruleSymbol(strokes);
  if (rule && (!allowed || allowed.includes(rule.ch))) {
    return { symbol: rule, top3: [rule] };
  }
  const top3 = await cnnTop3(strokes, allowed);
  if (!top3.length) {
    return { symbol: { ch: '?', conf: 0, source: 'fallback' }, top3: [] };
  }
  const symbol = top3[0].conf >= 0.30 ? top3[0] : { ch: '?', conf: top3[0].conf, source: 'fallback' };
  return { symbol, top3 };
}
