// 圖形探索(規格 P12)。綁 #visual-controls [data-shape] 按鈕,在 #visual 內產生格紙 SVG。
// 契約:
//  - triangle/parallelogram/trapezoid 有 .vertex[data-role] 可拖圓點(pointerdown/move/up,吸附整數格線)。
//  - 拖曳即時更新 #live-base #live-height #live-area;公式:三角形 底×高÷2、平行四邊形 底×高、
//    梯形 (上底+下底)×高÷2。全部以整數(格)運算,字串由本檔最後一步才產生(可含 .5),不經浮點。
//  - box 用 #box-len #box-width #box-tall 三個 1~10 整數滑桿即時更新
//    #live-len #live-width #live-tall #live-volume。座標以「格」為單位,SVG 用 viewBox。
//  - 隨機性只經 deps.makeRng(固定種子),同種子同結果。

const SVGNS = 'http://www.w3.org/2000/svg';
const VIEW_W = 14;          // viewBox 寬(格)
const BASE_Y = 8;           // 底線所在列(整數格線)
const TOP_MIN = 1;          // 頂部限制 → 高介於 1..(BASE_Y-TOP_MIN)
const X_MIN = 1, X_MAX = 13;

const $ = (sel) => document.querySelector(sel);
let deps = null;
let current = null; // { shape, ... }

export function initVisual(d) {
  deps = d;
  const btns = document.querySelectorAll('#visual-controls [data-shape]');
  for (const b of btns) {
    b.addEventListener('click', () => {
      for (const o of btns) o.classList.toggle('selected', o === b);
      selectShape(b.dataset.shape);
    });
  }
}

function selectShape(shape) {
  const host = $('#visual');
  if (!host) return;
  host.innerHTML = '';
  if (shape === 'triangle') { current = makeTriangle(host); }
  else if (shape === 'parallelogram') { current = makeParallelogram(host); }
  else if (shape === 'trapezoid') { current = makeTrapezoid(host); }
  else if (shape === 'box') { current = makeBox(host); }
  else { current = null; host.textContent = '請選擇圖形。'; }
}

// ---- 精確字串:2×面積 必須是整數,字串只在最後產生,不經浮點運算 ----
function halfStr(n2) { // n2 = 面積×2(整數)
  if (n2 % 2 === 0) return String(n2 / 2);
  return `${(n2 - 1) / 2}.5`;
}

function svgRoot(host, vw, vh) {
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  svg.setAttribute('class', 'visual-svg');
  svg.setAttribute('style', 'width:100%;max-width:560px;height:auto;display:block;touch-action:none;user-select:none');
  host.appendChild(svg);
  return svg;
}

function el(tag, attrs, parent) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (parent) parent.appendChild(e);
  return e;
}

function grid(parent, vw, vh) {
  for (let x = 0; x <= vw; x++) el('line', { x1: x, y1: 0, x2: x, y2: vh, stroke: '#DCE7F4', 'stroke-width': 0.03 }, parent);
  for (let y = 0; y <= vh; y++) el('line', { x1: 0, y1: y, x2: vw, y2: y, stroke: '#DCE7F4', 'stroke-width': 0.03 }, parent);
}

function txt(parent, x, y, s, size = 0.55, anchor = 'start') {
  const t = el('text', { x, y, 'font-size': size, fill: '#123B6D', 'text-anchor': anchor }, parent);
  t.textContent = s;
  return t;
}

function setOut(id, v) { const o = $(`#${id}`); if (o) o.textContent = v; }

function clearShapeOutputs() {
  for (const id of ['live-base', 'live-height', 'live-area', 'live-len', 'live-width', 'live-tall', 'live-volume']) setOut(id, '—');
}

// ---- 拖曳:pointerdown/pointermove/pointerup,client 座標 -> viewBox 格座標,吸附整數 ----
function makeDraggable(circle, svg, onMove) {
  circle.style.cursor = 'grab';
  circle.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    circle.setPointerCapture?.(ev.pointerId);
    const rect = () => svg.getBoundingClientRect();
    const move = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      const r = rect();
      const ux = Math.round(((e.clientX - r.left) / r.width) * VIEW_W);
      const uy = Math.round(((e.clientY - r.top) / r.height) * VIEW_H);
      onMove(ux, uy);
    };
    const up = (e) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
}

const VIEW_H = BASE_Y + 1.6; // viewBox 高(留標籤空間)
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function vertex(svg, role, x, y, onMove) {
  const c = el('circle', { cx: x, cy: y, r: 0.32, fill: '#FF7A1A', stroke: '#123B6D', 'stroke-width': 0.06, class: 'vertex', 'data-role': role }, svg);
  c.setAttribute('style', 'touch-action:none');
  makeDraggable(c, svg, (ux, uy) => onMove(clamp(ux, X_MIN, X_MAX), clamp(uy, TOP_MIN, BASE_Y)));
  return c;
}

function caption(host, s) {
  const p = document.createElement('p');
  p.textContent = s;
  p.setAttribute('style', 'margin:4px 0;font-size:15px');
  host.insertBefore(p, host.firstChild);
  return p;
}

// ---- 三角形:底兩點沿底線拖曳,頂點自由拖;面積 = 底×高÷2 ----
function makeTriangle(host) {
  clearShapeOutputs();
  caption(host, '三角形:拖橘色頂點(吸附整數格線),看底、高與面積 = 底×高÷2');
  const svg = svgRoot(host, VIEW_W, VIEW_H);
  const st = { a: { x: 2, y: BASE_Y }, b: { x: 8, y: BASE_Y }, c: { x: 5, y: 3 } };
  grid(svg, VIEW_W, VIEW_H);
  const poly = el('polygon', { fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }, svg);
  const hline = el('line', { stroke: '#FF7A1A', 'stroke-width': 0.05, 'stroke-dasharray': '0.25 0.2' }, svg);
  const blabel = txt(svg, 0, 0, '', 0.55, 'middle');
  const hlabel = txt(svg, 0, 0, '', 0.55);
  const va = vertex(svg, 'base-left', st.a.x, st.a.y, (x) => { st.a.x = clamp(x, X_MIN, st.b.x - 1); st.a.y = BASE_Y; draw(); });
  const vb = vertex(svg, 'base-right', st.b.x, st.b.y, (x) => { st.b.x = clamp(x, st.a.x + 1, X_MAX); st.b.y = BASE_Y; draw(); });
  const vc = vertex(svg, 'apex', st.c.x, st.c.y, (x, y) => { st.c.x = clamp(x, X_MIN, X_MAX); st.c.y = clamp(y, TOP_MIN, BASE_Y - 1); draw(); });
  function draw() {
    poly.setAttribute('points', `${st.a.x},${st.a.y} ${st.b.x},${st.b.y} ${st.c.x},${st.c.y}`);
    hline.setAttribute('x1', st.c.x); hline.setAttribute('x2', st.c.x);
    hline.setAttribute('y1', st.c.y); hline.setAttribute('y2', BASE_Y);
    for (const [c, p] of [[va, st.a], [vb, st.b], [vc, st.c]]) { c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); }
    const base = st.b.x - st.a.x;          // 整數
    const height = BASE_Y - st.c.y;        // 整數
    blabel.setAttribute('x', (st.a.x + st.b.x) / 2); blabel.setAttribute('y', BASE_Y + 0.8);
    blabel.textContent = `底 ${base}`;
    hlabel.setAttribute('x', st.c.x + 0.15); hlabel.setAttribute('y', (st.c.y + BASE_Y) / 2 + 0.2);
    hlabel.textContent = `高 ${height}`;
    setOut('live-base', String(base));
    setOut('live-height', String(height));
    setOut('live-area', halfStr(base * height)); // 整數運算後才轉字串
  }
  draw();
  return st;
}

// ---- 平行四邊形:底兩點沿底線,左上點自由拖(右上點由平移決定);面積 = 底×高 ----
function makeParallelogram(host) {
  clearShapeOutputs();
  caption(host, '平行四邊形:拖底邊兩點與左上點,看底與高,面積 = 底×高');
  const svg = svgRoot(host, VIEW_W, VIEW_H);
  const st = { a: { x: 2, y: BASE_Y }, b: { x: 8, y: BASE_Y }, d: { x: 4, y: 3 } };
  grid(svg, VIEW_W, VIEW_H);
  const poly = el('polygon', { fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }, svg);
  const hline = el('line', { stroke: '#FF7A1A', 'stroke-width': 0.05, 'stroke-dasharray': '0.25 0.2' }, svg);
  const blabel = txt(svg, 0, 0, '', 0.55, 'middle');
  const hlabel = txt(svg, 0, 0, '', 0.55);
  const va = vertex(svg, 'base-left', st.a.x, st.a.y, (x) => { st.a.x = clamp(x, X_MIN, st.b.x - 1); st.a.y = BASE_Y; fixD(); draw(); });
  const vb = vertex(svg, 'base-right', st.b.x, st.b.y, (x) => { st.b.x = clamp(x, st.a.x + 1, X_MAX); st.b.y = BASE_Y; fixD(); draw(); });
  const vd = vertex(svg, 'top-left', st.d.x, st.d.y, (x, y) => { st.d.x = clamp(x, X_MIN, X_MAX); st.d.y = clamp(y, TOP_MIN, BASE_Y - 1); fixD(); draw(); });
  function fixD() { // 保持非退化:斜邊不超過整排格子,右上點 ≤ X_MAX
    const base = st.b.x - st.a.x;
    st.d.x = clamp(st.d.x, X_MIN, X_MAX - base);
  }
  function draw() {
    const base = st.b.x - st.a.x;
    const c = { x: st.b.x + (st.d.x - st.a.x), y: st.d.y }; // 平移第四點
    poly.setAttribute('points', `${st.a.x},${st.a.y} ${st.b.x},${st.b.y} ${c.x},${c.y} ${st.d.x},${st.d.y}`);
    hline.setAttribute('x1', st.d.x); hline.setAttribute('x2', st.d.x);
    hline.setAttribute('y1', st.d.y); hline.setAttribute('y2', BASE_Y);
    va.setAttribute('cx', st.a.x); va.setAttribute('cy', st.a.y);
    vb.setAttribute('cx', st.b.x); vb.setAttribute('cy', st.b.y);
    vd.setAttribute('cx', st.d.x); vd.setAttribute('cy', st.d.y);
    const height = BASE_Y - st.d.y;
    blabel.setAttribute('x', (st.a.x + st.b.x) / 2); blabel.setAttribute('y', BASE_Y + 0.8);
    blabel.textContent = `底 ${base}`;
    hlabel.setAttribute('x', st.d.x + 0.15); hlabel.setAttribute('y', (st.d.y + BASE_Y) / 2 + 0.2);
    hlabel.textContent = `高 ${height}`;
    setOut('live-base', String(base));
    setOut('live-height', String(height));
    setOut('live-area', String(base * height));
  }
  draw();
  return st;
}

// ---- 梯形:下底兩點沿底線,上底兩點同一列自由拖;面積 = (上底+下底)×高÷2 ----
function makeTrapezoid(host) {
  clearShapeOutputs();
  caption(host, '梯形:拖下底兩點與上底兩點(上底同列),面積 = (上底+下底)×高÷2');
  const svg = svgRoot(host, VIEW_W, VIEW_H);
  const st = { a: { x: 2, y: BASE_Y }, b: { x: 11, y: BASE_Y }, d: { x: 4, y: 3 }, c: { x: 8, y: 3 } };
  grid(svg, VIEW_W, VIEW_H);
  const poly = el('polygon', { fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.08 }, svg);
  const hline = el('line', { stroke: '#FF7A1A', 'stroke-width': 0.05, 'stroke-dasharray': '0.25 0.2' }, svg);
  const b1 = txt(svg, 0, 0, '', 0.55, 'middle');
  const b2 = txt(svg, 0, 0, '', 0.55, 'middle');
  const hl = txt(svg, 0, 0, '', 0.55);
  const inTop = (x) => clamp(x, st.a.x, st.b.x);
  const va = vertex(svg, 'base-left', st.a.x, st.a.y, (x) => { st.a.x = clamp(x, X_MIN, st.b.x - 1); st.a.y = BASE_Y; st.d.x = inTop(st.d.x); st.c.x = inTop(st.c.x); fixTop(); draw(); });
  const vb = vertex(svg, 'base-right', st.b.x, st.b.y, (x) => { st.b.x = clamp(x, st.a.x + 1, X_MAX); st.b.y = BASE_Y; st.d.x = inTop(st.d.x); st.c.x = inTop(st.c.x); fixTop(); draw(); });
  const vd = vertex(svg, 'top-left', st.d.x, st.d.y, (x, y) => { st.d.y = clamp(y, TOP_MIN, BASE_Y - 1); st.c.y = st.d.y; st.d.x = clamp(x, st.a.x, st.c.x - 1); fixTop(); draw(); });
  const vc = vertex(svg, 'top-right', st.c.x, st.c.y, (x) => { st.c.x = clamp(x, st.d.x + 1, st.b.x); fixTop(); draw(); });
  function fixTop() {
    st.d.x = clamp(st.d.x, st.a.x, st.b.x - 1);
    st.c.x = clamp(st.c.x, st.d.x + 1, st.b.x);
    st.c.y = st.d.y;
  }
  function draw() {
    poly.setAttribute('points', `${st.a.x},${st.a.y} ${st.b.x},${st.b.y} ${st.c.x},${st.c.y} ${st.d.x},${st.d.y}`);
    hline.setAttribute('x1', st.d.x); hline.setAttribute('x2', st.d.x);
    hline.setAttribute('y1', st.d.y); hline.setAttribute('y2', BASE_Y);
    for (const [cc, p] of [[va, st.a], [vb, st.b], [vc, st.c], [vd, st.d]]) { cc.setAttribute('cx', p.x); cc.setAttribute('cy', p.y); }
    const bottom = st.b.x - st.a.x;
    const top = st.c.x - st.d.x;
    const height = BASE_Y - st.d.y;
    b1.setAttribute('x', (st.a.x + st.b.x) / 2); b1.setAttribute('y', BASE_Y + 0.8); b1.textContent = `下底 ${bottom}`;
    b2.setAttribute('x', (st.d.x + st.c.x) / 2); b2.setAttribute('y', st.d.y - 0.3); b2.textContent = `上底 ${top}`;
    hl.setAttribute('x', st.d.x + 0.15); hl.setAttribute('y', (st.d.y + BASE_Y) / 2 + 0.2); hl.textContent = `高 ${height}`;
    setOut('live-base', String(bottom));
    setOut('live-height', String(height));
    setOut('live-area', halfStr((top + bottom) * height));
    const topOut = $('#visual [data-live="top"]');
    if (topOut) topOut.textContent = String(top);
  }
  const note = document.createElement('p');
  note.setAttribute('style', 'margin:4px 0;font-size:15px');
  note.textContent = '上底:';
  const span = document.createElement('span');
  span.setAttribute('data-live', 'top');
  span.setAttribute('style', 'font-weight:700');
  note.appendChild(span);
  host.appendChild(note);
  draw();
  return st;
}

// ---- 長方體:三個 1~10 整數滑桿,即時更新長/寬/高/體積 ----
function makeBox(host) {
  clearShapeOutputs();
  const rng = deps.makeRng(5001); // 固定種子:同種子同初始值
  const init = () => 1 + Math.floor(rng() * 10);
  const v0 = { len: init(), width: init(), tall: init() };
  caption(host, '長方體:拖動長、寬、高滑桿(1~10 整數),數單位立方,體積 = 長×寬×高');
  const controls = document.createElement('div');
  controls.setAttribute('class', 'box-controls');
  const mk = (id, name, val) => {
    const wrap = document.createElement('label');
    wrap.append(document.createTextNode(`${name}:`));
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.id = id;
    inp.min = '1'; inp.max = '10'; inp.step = '1';
    inp.value = String(val);
    wrap.appendChild(inp);
    controls.appendChild(wrap);
    return inp;
  };
  const len = mk('box-len', '長', v0.len);
  const width = mk('box-width', '寬', v0.width);
  const tall = mk('box-tall', '高', v0.tall);
  host.appendChild(controls);
  const svg = svgRoot(host, 14, 12);
  const sync = () => {
    const l = clamp(Number(len.value) || 1, 1, 10);
    const w = clamp(Number(width.value) || 1, 1, 10);
    const h = clamp(Number(tall.value) || 1, 1, 10);
    setOut('live-len', String(l));
    setOut('live-width', String(w));
    setOut('live-tall', String(h));
    setOut('live-volume', String(l * w * h));
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const dx = 0.7, dy = 0.5, ox = 1.5, oy = h + 2.5;
    svg.setAttribute('viewBox', `0 0 ${l + 3.2} ${h + 3.4}`);
    grid(svg, l + 3.2, h + 3.4);
    el('rect', { x: ox, y: oy - h, width: l, height: h, fill: '#FFE9D2', stroke: '#123B6D', 'stroke-width': 0.07 }, svg);
    el('polygon', { points: `${ox},${oy - h} ${ox + l},${oy - h} ${ox + l + dx},${oy - h - dy} ${ox + dx},${oy - h - dy}`, fill: '#EAF2F9', stroke: '#123B6D', 'stroke-width': 0.07 }, svg);
    el('polygon', { points: `${ox + l},${oy - h} ${ox + l},${oy} ${ox + l + dx},${oy - dy} ${ox + l + dx},${oy - h - dy}`, fill: '#FFF7E8', stroke: '#123B6D', 'stroke-width': 0.07 }, svg);
    for (let i = 1; i < l; i++) el('line', { x1: ox + i, y1: oy - h, x2: ox + i, y2: oy, stroke: '#c9d6e8', 'stroke-width': 0.04 }, svg);
    for (let j = 1; j < h; j++) el('line', { x1: ox, y1: oy - j, x2: ox + l, y2: oy - j, stroke: '#c9d6e8', 'stroke-width': 0.04 }, svg);
    for (let k = 1; k < w; k++) {
      el('line', { x1: ox + (l * k) / w, y1: oy - h, x2: ox + (l * k) / w + dx, y2: oy - h - dy, stroke: '#c9d6e8', 'stroke-width': 0.03 }, svg);
    }
    const t1 = el('text', { x: ox + l / 2, y: oy + 0.7, 'font-size': 0.55, fill: '#123B6D', 'text-anchor': 'middle' }, svg);
    t1.textContent = `長 ${l}`;
    const t2 = el('text', { x: ox - 1.3, y: oy - h / 2 + 0.2, 'font-size': 0.55, fill: '#123B6D' }, svg);
    t2.textContent = `高 ${h}`;
    const t3 = el('text', { x: ox + l + dx + 0.1, y: oy - dy / 2, 'font-size': 0.55, fill: '#123B6D' }, svg);
    t3.textContent = `寬 ${w}`;
  };
  for (const inp of [len, width, tall]) inp.addEventListener('input', sync);
  sync();
  return { len, width, tall };
}
