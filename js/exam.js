// 測驗卷模式(規格 P11)。只綁定 index.html 既有元素: #exam-scope #exam-size #exam-picks
// #btn-gen-exam #btn-grade #btn-show-answers #btn-print #exam-list #exam-result。
// 契約:
//  - 範圍 mid=第1~5單元、final=第1~10單元、custom=勾選單元;只從 topicsForUnits 的 built 主題抽題。
//  - 題數 10/20/30,主題輪換(round-robin,隨機起點)分散。
//  - 批改與結果區只出現 ✓/✗ 與得分;正解字串在按「顯示答案」前不進入 DOM(不寫 title/alt)。
//  - 決定性重放契約(驗收腳本以同一條管線重算正解用):
//      topics = topicsForUnits(units); rng = makeRng(seed);
//      offset = Math.floor(rng() * topics.length);
//      for i in 0..size-1: topic = topics[(offset + i) % topics.length]; makeProblem(topic, rng)
//    seed 同步記錄於 #exam-list[data-seed] 與 window.__examAudit.seed。
//    測試可預設 #exam-list[data-forced-seed] 以固定種子重現同一卷(用後即清)。
import { topicsForUnits } from './registry.js';

const SCOPE_UNITS = { mid: [1, 2, 3, 4, 5], final: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
const $ = (sel) => document.querySelector(sel);
const SVGNS = 'http://www.w3.org/2000/svg';

let deps = null;
let paper = null; // { scope, size, units, seed, items, answersShown }
let genRound = 0;
let gradeToken = 0;

export function initExamPanel(d) {
  deps = d;
  const els = {
    scope: $('#exam-scope'), size: $('#exam-size'), picks: $('#exam-picks'),
    gen: $('#btn-gen-exam'), grade: $('#btn-grade'), show: $('#btn-show-answers'),
    print: $('#btn-print'), list: $('#exam-list'), result: $('#exam-result'),
  };
  if (!els.scope || !els.list) return;

  buildPicks(els.picks);
  const syncPicks = () => { els.picks.style.display = els.scope.value === 'custom' ? '' : 'none'; };
  els.scope.addEventListener('change', syncPicks);
  syncPicks();

  els.gen.addEventListener('click', () => generate(els));
  els.grade.addEventListener('click', () => gradePaper(els));
  els.show.addEventListener('click', () => showAnswers(els));
  els.print.addEventListener('click', () => window.print());
}

// ---- 自選單元 checkbox(只列 built 單元,由本檔動態產生) ----
function buildPicks(container) {
  container.innerHTML = '';
  for (const u of deps.allUnits()) {
    if (!u.built) continue;
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.unit = String(u.unit);
    cb.value = String(u.unit);
    label.appendChild(cb);
    label.appendChild(document.createTextNode(`第 ${u.unit} 單元 ${u.name} `));
    container.appendChild(label);
  }
}

function checkedUnits(container) {
  return [...container.querySelectorAll('input[type=checkbox]:checked')].map((c) => Number(c.value));
}

function say(els, msg) {
  els.result.textContent = msg;
  els.result.dataset.score = 'none';
}

// ---- 產生測驗卷 ----
function generate(els) {
  const scope = els.scope.value;
  const size = Number(els.size.value);
  if (![10, 20, 30].includes(size)) return;
  let units = SCOPE_UNITS[scope];
  if (scope === 'custom') {
    units = checkedUnits(els.picks);
    if (!units.length) { say(els, '自選範圍請先勾選至少一個單元。'); return; }
  }
  const topics = topicsForUnits(units);
  if (!topics.length) { say(els, '這個範圍還沒有可出題的主題。'); return; }

  let seed;
  const forced = els.list.dataset.forcedSeed;
  if (forced !== undefined && forced !== '') {
    seed = Number(forced) >>> 0;
    delete els.list.dataset.forcedSeed; // 用後即清,之後按產生回到亂數種子
  } else {
    seed = ((Date.now() & 0x7fffffff) ^ (genRound++ * 0x9e3779b9)) >>> 0;
  }
  const rng = deps.makeRng(seed);
  const offset = Math.floor(rng() * topics.length);

  paper = { scope, size, units, seed, items: [], answersShown: false, token: ++gradeToken };
  els.list.innerHTML = '';
  for (let i = 0; i < size; i++) {
    const topic = topics[(offset + i) % topics.length];
    const problem = deps.makeProblem(topic, rng);
    const item = renderItem(els.list, problem, i);
    paper.items.push(item);
  }
  els.list.dataset.seed = String(seed);
  els.list.dataset.scope = scope;
  els.list.dataset.size = String(size);
  paper.token = ++gradeToken; // 作廢進行中的批改
  say(els, '');
  els.result.textContent = `已產生 ${scope === 'custom' ? '自選' : scope === 'mid' ? '期中' : '期末'}卷,共 ${size} 題。`;
  exposeAudit();
}

function renderItem(list, problem, idx) {
  const root = document.createElement('div');
  root.className = 'exam-q';
  root.dataset.idx = String(idx);
  root.dataset.verdict = 'none';

  const head = document.createElement('div');
  head.className = 'q-head';
  const no = document.createElement('span');
  no.className = 'q-no';
  no.textContent = `${idx + 1}. `;
  const body = document.createElement('span');
  body.className = 'q-nums';
  body.textContent = problem.prompt; // textContent:不經 innerHTML,prompt 原樣呈現
  const mark = document.createElement('span');
  mark.className = 'q-mark';
  head.append(no, body, mark);
  root.appendChild(head);

  const choiceTexts = normalizeChoices(problem);
  if (choiceTexts) {
    const box = document.createElement('div');
    box.className = 'q-choices';
    for (const txt of choiceTexts) {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = `exam-q-${idx}`;
      radio.dataset.choice = txt;
      label.appendChild(radio);
      label.appendChild(document.createTextNode(' ' + txt));
      box.appendChild(label);
    }
    root.appendChild(box);
  }

  const figure = figureFor(problem);
  if (figure) {
    const holder = document.createElement('div');
    holder.className = 'q-figure';
    holder.appendChild(figure);
    root.appendChild(holder);
  }

  const pad = document.createElement('div');
  pad.className = 'q-answer-pad';
  root.appendChild(pad);
  list.appendChild(root);
  const board = new deps.CellBoard(pad, { rows: 2, cols: 20 });
  return { problem, root, mark, board, choiceTexts, verdict: null };
}

// ---- choices:原样呈現題目自帶選項;<4 以確定性誘錯補齊,>4 保留正解取 4 ----
function normalizeChoices(problem) {
  const raw = problem.choices;
  if (!Array.isArray(raw) || !raw.length) return null;
  const texts = raw.map(normalizeChoice).filter((s) => s !== null);
  if (!texts.length) return null;
  const ansStr = deps.toDisplay(problem.answer);
  const uniq = [...new Set(texts)];
  const isRight = (t) => deps.grade(t, problem.answer).verdict === 'correct';
  if (uniq.length > 4) {
    const right = uniq.filter(isRight);
    const rest = uniq.filter((t) => !isRight(t)).slice(0, 4 - Math.min(1, right.length));
    return [...right.slice(0, 1), ...rest].slice(0, 4);
  }
  if (uniq.length < 4) {
    const n = Number(ansStr);
    const cands = [];
    const base = Number.isFinite(n) ? n : 0;
    for (let k = 1; k <= 6 && uniq.length + cands.length < 4; k++) {
      for (const c of [base - k, base + k, base * 2 + k]) {
        if (c < 0 || !Number.isInteger(c)) continue;
        const s = String(c);
        if (s !== ansStr && !uniq.includes(s) && !cands.includes(s)) cands.push(s);
        if (uniq.length + cands.length >= 4) break;
      }
    }
    uniq.push(...cands.slice(0, 4 - uniq.length));
  }
  return uniq;
}

function normalizeChoice(c) {
  if (typeof c === 'string') return c.trim() === '' ? null : c.trim();
  if (typeof c === 'number') return String(c);
  if (c && typeof c === 'object') {
    const v = c.text ?? c.label ?? c.ch ?? c.value;
    if (v === undefined || v === null) return null;
    const s = String(v).trim();
    return s === '' ? null : s;
  }
  return null;
}

// ---- 附圖:优先用題目自帶 figure;u9 沒有 figure 時由 prompt 推導 ----
let curAnsStr = null; // 本題正解字串(僅供附圖防呆:任何標號撞上正解一律改畫 ?)
function figureFor(problem) {
  try {
    curAnsStr = deps.toDisplay(problem.answer);
    if (problem.figure) {
      const el = renderFigureSvg(problem.figure);
      if (el) return el;
    }
    if (problem.unit === 9) {
      const spec = deriveFigure(problem);
      if (spec) return renderFigureSvg(spec);
    }
  } catch { /* 附圖失敗不影響答卷 */ } finally {
    curAnsStr = null;
  }
  return null;
}

// 由 prompt 解析已知邊;未知邊(即正解)一律標 ?,絕不把正解畫進圖裡。
function deriveFigure(problem) {
  const p = String(problem.prompt || '');
  const ansStr = deps.toDisplay(problem.answer);
  let shape = null;
  if (p.includes('平行四邊形')) shape = 'parallelogram';
  else if (p.includes('梯形')) shape = 'trapezoid';
  else if (p.includes('三角形')) shape = 'triangle';
  if (!shape) return null;
  const grab = (...keys) => {
    for (const k of keys) {
      const m = p.match(new RegExp(`${k}\\s*(?:是|等于|等於|[:：])?\\s*(\\d+(?:\\.\\d+)?)`));
      if (m && m[1] !== ansStr) return m[1];
    }
    return null;
  };
  const fig = { shape, unknown: [] };
  if (shape === 'trapezoid') {
    fig.top = grab('上底');
    fig.bottom = grab('下底', '底');
    fig.height = grab('高');
    if (!fig.top) fig.unknown.push('top');
    if (!fig.bottom) fig.unknown.push('bottom');
    if (!fig.height) fig.unknown.push('height');
  } else {
    fig.base = grab('底');
    fig.height = grab('高');
    if (!fig.base) fig.unknown.push('base');
    if (!fig.height) fig.unknown.push('height');
  }
  fig.area = grab('面積', '面積是');
  if (!fig.area || fig.area === ansStr) fig.unknown.push('area');
  return fig;
}

// ---- renderFigureSvg(figure):格紙背景 SVG,座標以「格」為單位,已知邊標數字、未知邊標 ? ----
export function renderFigureSvg(figure) {
  if (!figure) return null;
  if (typeof figure === 'string') {
    if (figure.trim().startsWith('<svg')) {
      const holder = document.createElement('div');
      holder.innerHTML = figure; // 信任來源:本地主題資料
      return holder.firstChild;
    }
    return renderFigureSvg({ shape: figure });
  }
  if (Array.isArray(figure.points)) return renderPointsFigure(figure);
  const shape = String(figure.shape || figure.kind || figure.type || '').toLowerCase();
  const num = (v) => {
    if (v === null || v === undefined) return '?';
    const s = String(v).trim();
    if (!s || /^[?？]$/.test(s) || /多少|未知|unknown/.test(s)) return '?';
    const m = s.match(/\d+(?:\.\d+)?/);
    return m ? m[0] : '?';
  };
  const ALIAS = {
    base: ['base', 'b', '底'], height: ['height', 'h', '高'], top: ['top', 'a', '上底'],
    bottom: ['bottom', 'b2', '下底', 'base', '底'], len: ['len', 'l', '長', '長度'],
    width: ['width', 'w', '寬'], tall: ['tall', 't', '高'], area: ['area', '面積', 's'],
  };
  const g = (k) => {
    const unk = Array.isArray(figure.unknown) ? figure.unknown
      : (figure.unknown ? [String(figure.unknown)] : []);
    if (unk.includes(k)) return '?';
    const src = [figure, figure.known || {}];
    for (const key of ALIAS[k] || [k]) {
      for (const o of src) {
        if (o[key] !== undefined && o[key] !== null) {
          const s = num(o[key]);
          if (curAnsStr !== null && s === curAnsStr) return '?'; // 防呆:不畫正解
          return s;
        }
      }
    }
    return '?';
  };
  const UNK = (s) => s === '?';
  const unkList = Array.isArray(figure.unknown) ? figure.unknown
    : (figure.unknown ? [String(figure.unknown)] : []);
  let baseLbl, topLbl, heightLbl, lenLbl, widthLbl, tallLbl;
  let base, top, height, len, width, tall;
  if (shape === 'triangle' || shape === 'parallelogram') {
    baseLbl = g('base'); heightLbl = g('height');
    base = toNum(baseLbl, 6); height = toNum(heightLbl, 4);
  } else if (shape === 'trapezoid') {
    topLbl = g('top'); baseLbl = g('bottom'); heightLbl = g('height');
    top = toNum(topLbl, 3); base = toNum(baseLbl, 8); height = toNum(heightLbl, 4);
  } else if (shape === 'box' || shape === 'rect' || shape === 'rectangularprism' || shape === 'cube' || shape === 'cuboid') {
    lenLbl = g('len'); widthLbl = g('width'); tallLbl = g('tall');
    len = toNum(lenLbl, 5); width = toNum(widthLbl, 3); tall = toNum(tallLbl, 3);
  } else if (shape === 'composite') {
    // 組合圖形在下方繪製區處理
  } else return null;
  const label = (x, y, t, mid) => {
    const el = svgEl('text', { x, y, 'font-size': 0.62, fill: '#123B6D', 'text-anchor': mid ? 'middle' : 'start' });
    el.textContent = t;
    return el;
  };
  // 文字寬度粗估(中文字 ~0.66、其他 ~0.4 邏輯單元), 用於確保標尺不被 viewBox 右緣裁切
  const textW = (t) => [...String(t)].reduce((s, c) => s + (/[\u2e80-\uffef]/.test(c) ? 0.66 : 0.4), 0);
  const rightEdge = (x, t, mid) => (mid ? Number(x) - textW(t) / 2 : Number(x)) + textW(t);
  const U = 26; // 1 格 = 26px(縮放由 viewBox 負責)
  let maxW = 320;
  const els = [];
  let vw, vh;
  if (shape === 'box') {
    const dx = 0.7, dy = 0.5, ox = 1.2, oy = tall + 1.6;
    const wTxt = UNK(widthLbl) ? '?' : `寬 ${widthLbl}`;
    vw = Math.max(len + 2.4 + dx, ox + len + dx + 0.1 + textW(wTxt) + 0.4); vh = tall + 2.4 + dy;
    grid(els, vw, vh);
    els.push(svgEl('rect', { x: ox, y: oy - tall, width: len, height: tall, fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.07 }));
    els.push(svgEl('polygon', { points: `${ox},${oy - tall} ${ox + len},${oy - tall} ${ox + len + dx},${oy - tall - dy} ${ox + dx},${oy - tall - dy}`, fill: '#EAF2F9', stroke: '#123B6D', 'stroke-width': 0.07 }));
    els.push(svgEl('polygon', { points: `${ox + len},${oy - tall} ${ox + len},${oy} ${ox + len + dx},${oy - dy} ${ox + len + dx},${oy - tall - dy}`, fill: '#FFF7E8', stroke: '#123B6D', 'stroke-width': 0.07 }));
    for (let i = 1; i < len; i++) els.push(svgEl('line', { x1: ox + i, y1: oy - tall, x2: ox + i, y2: oy, stroke: '#c9d6e8', 'stroke-width': 0.04 }));
    for (let j = 1; j < tall; j++) els.push(svgEl('line', { x1: ox, y1: oy - j, x2: ox + len, y2: oy - j, stroke: '#c9d6e8', 'stroke-width': 0.04 }));
    els.push(label(ox + len / 2, oy + 0.8, UNK(lenLbl) ? '?' : `長 ${lenLbl}`, true));
    els.push(label(ox + len + dx + 0.1, oy - dy / 2, wTxt));
    els.push(label(ox - 0.9, oy - tall / 2 + 0.2, UNK(tallLbl) ? '?' : `高 ${tallLbl}`));
  } else if (shape === 'composite') {
    // 組合圖形(段考考古題風格):外框/拼塊/挖洞 + 已知邊標尺, 未知面積標 ?
    const W = toNum(figure.w, 12), H = toNum(figure.h, 8);
    const cx = 1.0, cy = H + 0.6;
    maxW = 430;
    // 先算所有標尺文字(含防呆改 ?), 據此決定 viewBox 寬度, 右側數字不被裁切
    const dimEntries = [];
    let need = W + 2.4;
    for (const d of figure.dims || []) {
      const raw = String(d.text ?? '?');
      let t = raw;
      if (curAnsStr !== null) {
        const m = raw.match(/\d+(?:\.\d+)?/);
        if (m && m[0] === curAnsStr) t = '?'; // 防呆:標尺撞上正解一律改 ?
      }
      const x = cx + Number(d.x);
      need = Math.max(need, rightEdge(x, t, d.anchor === 'middle') + 0.5);
      dimEntries.push({ x, y: (cy - H) + Number(d.y), t, mid: d.anchor === 'middle' });
    }
    if (figure.unit) need = Math.max(need, textW(`（單位：${figure.unit}）`) + 0.6);
    vw = Math.max(W + 3, need); vh = H + 2.8;
    grid(els, vw, vh);
    if (!(figure.parts || []).length) {
      els.push(svgEl('rect', { x: cx, y: cy - H, width: W, height: H, fill: '#E3ECF7', stroke: '#123B6D', 'stroke-width': 0.08 }));
    }
    for (const p of figure.parts || []) {
      els.push(svgEl('rect', { x: cx + p.x, y: cy - H + p.y, width: p.w, height: p.h, fill: '#CFE0F2', stroke: '#123B6D', 'stroke-width': 0.08 }));
    }
    for (const hd of figure.holes || []) {
      els.push(svgEl('rect', { x: cx + hd.x, y: cy - H + hd.y, width: hd.w, height: hd.h, fill: '#FFFFFF', stroke: '#123B6D', 'stroke-width': 0.08 }));
    }
    for (const d of dimEntries) els.push(label(d.x, d.y, d.t, d.mid));
    if (figure.unit) els.push(label(vw / 2, vh - 0.4, `（單位：${figure.unit}）`, true));
    if (unkList.includes('area')) els.push(label(cx + W / 2, cy - H / 2 + 0.3, '?', true));
  } else {
    const ox = 1.2;
    let by, vh_;
    if (shape === 'triangle') {
      vh_ = height + 2.4; by = vh_ - 1.6;      // 依實際高決定畫布, 頂點不超出上緣
    } else if (shape === 'parallelogram') {
      vh_ = height + 2.4; by = vh_ - 1.6;
    } else { // trapezoid
      vh_ = height + 2.4; by = vh_ - 1.6;
    }
    vh = Math.max(9.6, vh_);
    by = Math.max(by, vh - 1.6);
    const unknownArea = unkList.includes('area') || g('area') === '?';
    let pts, heightX;
    if (shape === 'triangle') {
      const apex = ox + (base + 1) / 2;
      heightX = apex;
      const hTxt = UNK(heightLbl) ? '?' : `高 ${heightLbl}`;
      vw = Math.max(7, base + 2.4 + 1, heightX + 0.15 + textW(hTxt) + 0.4);
      const bTxt = UNK(baseLbl) ? '?' : `底 ${baseLbl}`;
      pts = `${ox},${by} ${ox + base},${by} ${apex},${by - height}`;
      grid(els, vw, vh);
      els.push(svgEl('polygon', { points: pts, fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }));
      els.push(svgEl('line', { x1: heightX, y1: by - height, x2: heightX, y2: by, stroke: '#FF7A1A', 'stroke-width': 0.06, 'stroke-dasharray': '0.25 0.2' }));
      els.push(label(ox + base / 2, by + 0.8, bTxt, true));
      els.push(label(heightX + 0.15, by - height / 2 + 0.25, hTxt));
      if (unknownArea) els.push(label(ox + (base + 2) / 2, by - height / 3, '?', true));
      else { const t = label(ox + (base + 2) / 2, by - height / 3, `面積 ${g('area')}`, true); t.setAttribute('fill', '#5b7ea6'); els.push(t); }
    } else if (shape === 'parallelogram') {
      const slant = toNum(figure.slant ?? figure.skew ?? 1, 1);
      const hTxt = UNK(heightLbl) ? '?' : `高 ${heightLbl}`;
      vw = Math.max(8, base + slant + 2.6, ox + slant + 0.15 + textW(hTxt) + 0.4);
      pts = `${ox},${by} ${ox + base},${by} ${ox + base + slant},${by - height} ${ox + slant},${by - height}`;
      grid(els, vw, vh);
      els.push(svgEl('polygon', { points: pts, fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }));
      els.push(svgEl('line', { x1: ox + slant, y1: by - height, x2: ox + slant, y2: by, stroke: '#FF7A1A', 'stroke-width': 0.06, 'stroke-dasharray': '0.25 0.2' }));
      els.push(label(ox + base / 2, by + 0.8, UNK(baseLbl) ? '?' : `底 ${baseLbl}`, true));
      els.push(label(ox + slant + 0.15, by - height / 2 + 0.25, hTxt));
      if (unknownArea) els.push(label(ox + (base + slant) / 2 + 0.4, by - height / 2, '?', true));
      else { const t = label(ox + (base + slant) / 2 + 0.4, by - height / 2, `面積 ${g('area')}`, true); t.setAttribute('fill', '#5b7ea6'); els.push(t); }
    } else { // trapezoid
      const hTxt = UNK(heightLbl) ? '?' : `高 ${heightLbl}`;
      vw = Math.max(8, base + 2.6, ox + base + 0.15 + textW(hTxt) + 0.4);
      pts = `${ox},${by} ${ox + base},${by} ${ox + base},${by - height} ${ox + base - top},${by - height}`;
      grid(els, vw, vh);
      els.push(svgEl('polygon', { points: pts, fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }));
      els.push(svgEl('line', { x1: ox + base, y1: by - height, x2: ox + base, y2: by, stroke: '#FF7A1A', 'stroke-width': 0.06, 'stroke-dasharray': '0.25 0.2' }));
      els.push(label(ox + base / 2, by + 0.8, UNK(baseLbl) ? '?' : `下底 ${baseLbl}`, true));
      els.push(label(ox + base - top / 2, by - height - 0.3, UNK(topLbl) ? '?' : `上底 ${topLbl}`, true));
      els.push(label(ox + base + 0.15, by - height / 2 + 0.25, hTxt));
      if (unknownArea) els.push(label(ox + (2 * base - top) / 2, by - height / 2, '?', true));
      else { const t = label(ox + (2 * base - top) / 2, by - height / 2, `面積 ${g('area')}`, true); t.setAttribute('fill', '#5b7ea6'); els.push(t); }
    }
  }
  const svg = svgEl('svg', {
    viewBox: `0 0 ${vw} ${vh}`,
    style: `width:${Math.min(maxW, vw * U)}px;height:auto;display:block;touch-action:none`,
  });
  for (const e of els) if (e) svg.appendChild(e);
  return svg;
}

function toNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function grid(parent, vw, vh) {
  for (let x = 0; x <= Math.ceil(vw); x++)
    parent.push(svgEl('line', { x1: x, y1: 0, x2: x, y2: Math.ceil(vh), stroke: '#DCE7F4', 'stroke-width': 0.035 }));
  for (let y = 0; y <= Math.ceil(vh); y++)
    parent.push(svgEl('line', { x1: 0, y1: y, x2: Math.ceil(vw), y2: y, stroke: '#DCE7F4', 'stroke-width': 0.035 }));
}

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function renderPointsFigure(figure) {
  const pts = figure.points.map((p) => `${p.x},${p.y}`).join(' ');
  const xs = figure.points.map((p) => p.x), ys = figure.points.map((p) => p.y);
  const vw = Math.max(...xs, 8) + 1.5, vh = Math.max(...ys, 6) + 1.5;
  const els = [];
  grid(els, vw, vh);
  els.push(svgEl('polygon', { points: pts, fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }));
  for (const t of figure.labels || []) {
    const el = svgEl('text', { x: t.x, y: t.y, 'font-size': 0.62, fill: '#123B6D' });
    el.textContent = String(t.text ?? '?');
    els.push(el);
  }
  const svg = svgEl('svg', { viewBox: `0 0 ${vw} ${vh}`, style: 'width:260px;height:auto;display:block' });
  for (const e of els) svg.appendChild(e);
  return svg;
}

// ---- 批改:只認作答格線(辨识→grade);選項題允許以勾選保底。只標 ✓/✗ 與得分 ----
async function gradePaper(els) {
  if (!paper || !paper.items.length) return;
  const token = ++gradeToken;
  const items = paper.items.slice();
  let score = 0;
  for (const it of items) {
    const res = await collectBoardText(it);
    if (token !== gradeToken) return;
    let verdict = null;
    if (res && res.low > 0) {
      // 有筆畫辨識失敗:不評成不計分,標待修正(手機觸控誤切筆畫時不會誤判錯)
      it.root.dataset.verdict = 'unrecognized';
      it.mark.textContent = '❓';
      continue;
    }
    if (res && res.seg !== null) {
      verdict = deps.grade(res.seg, it.problem.answer).verdict === 'correct' ? 'ok' : 'bad';
    } else {
      const checked = it.root.querySelector('input[type=radio]:checked');
      if (checked) verdict = deps.grade(checked.dataset.choice, it.problem.answer).verdict === 'correct' ? 'ok' : 'bad';
    }
    if (token !== gradeToken) return; // 已被重新生成作廢
    if (verdict) {
      if (it.verdict === null) deps.recordAnswer(it.problem.topicId, verdict === 'ok');
      it.verdict = verdict;
      score += verdict === 'ok' ? 1 : 0;
    }
    it.root.dataset.verdict = verdict || 'none';
    it.mark.textContent = verdict === 'ok' ? '✓' : verdict === 'bad' ? '✗' : '';
  }
  if (token !== gradeToken) return;
  els.result.textContent = `答對 ${score}/${items.length}`;
  els.result.dataset.score = `${score}/${items.length}`;
  exposeAudit();
}

async function collectBoardText(it) {
  const { rows, cols } = it.board;
  const rowTexts = [];
  let low = 0;
  for (let r = 0; r < rows; r++) {
    const parts = [];
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const committed = it.board.committedSymbol(idx);
      if (committed) { parts.push(committed.ch); continue; }
      const strokes = it.board.strokesOf(idx);
      if (!strokes.length) continue;
      const res = await deps.recognizeStrokes(strokes);
      if (res && res.symbol && res.symbol.ch !== '?' && (res.symbol.conf ?? 1) >= 0.5) parts.push(res.symbol.ch);
      else { parts.push('?'); low++; }
    }
    rowTexts.push(parts.join(''));
  }
  // 多列作答:最後一個非空列是最後一行;
  // 該行可直接写得數, 也可寫完整算式(「48+67=115」), 判卷以最後一段「=」為準。
  const used = rowTexts.filter((t) => t !== '');
  if (!used.length) return null;
  const seg = used[used.length - 1].split('=').pop().trim();
  if (seg === '') return null;
  return { seg, low };
}

// ---- 顯示答案:此時才把正解寫進 DOM(.q-ans) ----
function showAnswers(els) {
  if (!paper) return;
  for (const it of paper.items) {
    let ans = it.root.querySelector('.q-ans');
    if (!ans) {
      ans = document.createElement('p');
      ans.className = 'q-ans';
      it.root.appendChild(ans);
    }
    ans.textContent = `正解:${deps.toDisplay(it.problem.answer)}`;
  }
  paper.answersShown = true;
}

// ---- 驗收稽核快照(非 DOM;供煙霧測試用 registry 重算比對) ----
function exposeAudit() {
  if (!paper) { window.__examAudit = null; return; }
  window.__examAudit = {
    scope: paper.scope, size: paper.size, units: paper.units.slice(), seed: paper.seed,
    items: paper.items.map((it, i) => ({
      idx: i, topicId: it.problem.topicId, unit: it.problem.unit, prompt: it.problem.prompt,
      hasChoices: !!it.choiceTexts, choices: it.choiceTexts ? it.choiceTexts.slice() : null,
      verdict: it.verdict, ans: deps.toDisplay(it.problem.answer),
    })),
  };
}
