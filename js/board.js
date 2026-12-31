// 格線畫布。預設 1 列(測驗卷填空), 練習模式用 rows=4、cols=20 的多列書寫板。
// 契約(規格 P03): 筆畫依多數點落入的格歸屬; tap 空白單格=清除該格且不影響他格;
// commit 後顯示符號文字; 覆寫該格。格座標一律用線性 idx = row*cols+col。

export const CELL_W = 64;
export const CELL_H = 92;

export class CellBoard {
  constructor(container, opts = {}) {
    this.cols = opts.cols || 10;
    this.rows = opts.rows || 1;
    this.onChange = opts.onChange || (() => {});
    this.dpr = Math.max(1, window.devicePixelRatio || 1);
    this.strokesPerCell = new Map(); // idx -> [{x,y}[]]
    this.committed = new Map();      // idx -> Symbol {ch, source}
    this.activeCell = 0;
    this._drawing = null;
    this._pending = null;   // 被 pointercancel 中斷、等待續接的筆畫
    this._last = null;      // 上一筆提交(同字多筆連續時歸同格)

    // 手機等窄螢幕:格子渲染太小寫不了,自動減半欄數(邏輯座標仍是 CELL_W/H 每格)。
    const minCellPx = opts.minCellPx || 34;
    const avail = container.getBoundingClientRect().width || window.innerWidth || 1024;
    if (opts.responsive !== false && avail > 0 && avail / this.cols < minCellPx) {
      this.cols = Math.max(5, Math.round(this.cols / 2));
      this.activeCell = 0;
    }

    container.classList.add('cellboard');
    container.board = this; // 供測試/除錯取用實例
    container.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'cellgrid';
    grid.style.display = 'grid';
    grid.style.gridTemplateColumns = `repeat(${this.cols}, minmax(0, 1fr))`;
    grid.style.gridTemplateRows = `repeat(${this.rows}, minmax(0, 1fr))`;
    for (let i = 0; i < this.rows * this.cols; i++) {
      const c = document.createElement('div');
      c.className = 'cell';
      c.dataset.idx = String(i);
      c.dataset.row = String(Math.floor(i / this.cols));
      c.dataset.col = String(i % this.cols);
      grid.appendChild(c);
    }
    container.appendChild(grid);
    this.grid = grid;

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.cols * CELL_W * this.dpr;
    this.canvas.height = this.rows * CELL_H * this.dpr;
    // 響應式:畫布以正常文件流撐出容器高度, 依容器寬度等比縮放 —— 所有格子一次看全, 不出現捲軸。
    this.canvas.style.width = '100%';
    this.canvas.style.height = 'auto';
    this.canvas.style.display = 'block';
    this.canvas.className = 'cellboard-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 容器尺寸變動時(縮放瀏覽器視窗)跟隨重繪, 符號文字與格線同步。
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.redraw());
      this._ro.observe(container);
    }

    this.canvas.style.touchAction = 'none';
    this.canvas.addEventListener('pointerdown', (e) => this._down(e));
    this.canvas.addEventListener('pointermove', (e) => this._move(e));
    this.canvas.addEventListener('pointerup', () => this._up());
    this.canvas.addEventListener('pointercancel', () => this._cancel());
    // 兜底: Chrome 的 pointerup 偶爾送不到 canvas(implicit capture 失效), window 層接管收尾。
    // _up/_cancel 冪等: canvas 已收過時 _drawing 為 null, window 端直接 return。
    const winUp = () => { if (this._drawing) this._up(); };
    const winCancel = () => { if (this._drawing) this._cancel(); };
    window.addEventListener('pointerup', winUp);
    window.addEventListener('pointercancel', winCancel);
  }

  get activeRow() { return Math.floor(this.activeCell / this.cols); }
  get activeCol() { return this.activeCell % this.cols; }

  _pos(e) {
    // 渲染尺寸可能因響應式縮放小於邏輯尺寸(64×92/格), 一律換算回邏輯座標。
    const r = this.canvas.getBoundingClientRect();
    const sx = r.width > 0 ? (this.cols * CELL_W) / r.width : 1;
    const sy = r.height > 0 ? (this.rows * CELL_H) / r.height : 1;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }

  _cellIdxAt(p) {
    const col = Math.min(this.cols - 1, Math.max(0, Math.floor(p.x / CELL_W)));
    const row = Math.min(this.rows - 1, Math.max(0, Math.floor(p.y / CELL_H)));
    return row * this.cols + col;
  }

  _down(e) {
    // 不 preventDefault: 保持 Chrome 原生 pointer capture 語義(pointerup 必達 canvas)
    const p = this._pos(e);
    // 觸控被瀏覽器手勢(滾動/返回手勢)觸發 pointercancel 後緊接落指於同處 → 續寫原筆畫,
    // 不再把同一筆切斷成多段各送辨識。
    if (this._pending) {
      const pend = this._pending;
      const last = pend.drawing.points[pend.drawing.points.length - 1];
      if (Date.now() - pend.at < 450 && Math.hypot(p.x - last.x, p.y - last.y) < 28) {
        clearTimeout(pend.timer);
        this._pending = null;
        this._drawing = pend.drawing;
        return;
      }
      this._dropPending(true);
    }
    this._drawing = { points: [p], counts: new Map() };
    this._bump(p);
    this.activeCell = this._cellIdxAt(p);
    this._markActive();
  }

  _move(e) {
    if (!this._drawing) return;
    e.preventDefault();
    const p = this._pos(e);
    const last = this._drawing.points[this._drawing.points.length - 1];
    if (Math.abs(p.x - last.x) < 1 && Math.abs(p.y - last.y) < 1) return;
    this._drawing.points.push(p);
    this._bump(p);
    this.redraw();
  }

  _bump(p) {
    const idx = this._cellIdxAt(p);
    this._drawing.counts.set(idx, (this._drawing.counts.get(idx) || 0) + 1);
  }

  _majorityCell(d = this._drawing) {
    let best = this.activeCell, bestN = -1;
    for (const [idx, n] of d.counts) {
      if (n > bestN) { best = idx; bestN = n; }
    }
    return best;
  }

  _commitStroke(d) {
    // 真 tap(按下一點未移動) = 清除該格; 兩點以上一律視為筆畫(真人資料短起筆也照記)
    if (d.points.length < 2) {
      const idx = this._cellIdxAt(d.points[0]);
      this.activeCell = idx;
      this.strokesPerCell.delete(idx);
      this.committed.delete(idx);
      return;
    }
    const stroke = d.points.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
    let idx = this._majorityCell(d);
    // 同字多筆:起筆貼近上一筆尾端且時距短 → 歸同一格(如分兩筆畫的「0」不被拆到兩格)
    const now = Date.now();
    if (this._last && now - this._last.t < 450) {
      const first = stroke[0];
      if (Math.hypot(first.x - this._last.end.x, first.y - this._last.end.y) < 18) idx = this._last.idx;
    }
    if (this.committed.has(idx)) this.committed.delete(idx); // 蓋寫視為重寫該格
    if (!this.strokesPerCell.has(idx)) this.strokesPerCell.set(idx, []);
    this.strokesPerCell.get(idx).push(stroke);
    this.activeCell = idx;
    this._last = { t: now, end: stroke[stroke.length - 1], idx };
  }

  _cancel() {
    if (!this._drawing) return;
    const d = this._drawing;
    this._drawing = null;
    const timer = setTimeout(() => this._dropPending(true), 450);
    this._pending = { drawing: d, at: Date.now(), timer };
    this.redraw();
  }

  _dropPending(commit) {
    if (!this._pending) return;
    clearTimeout(this._pending.timer);
    const d = this._pending.drawing;
    this._pending = null;
    if (commit) {
      this._commitStroke(d);
      this.redraw();
      this.onChange(this);
    } else {
      this.redraw();
    }
  }

  _up() {
    if (this._pending) this._dropPending(true);
    if (!this._drawing) return;
    const d = this._drawing;
    this._drawing = null;
    this._commitStroke(d);
    this.redraw();
    this.onChange(this);
  }

  _markActive() {
    for (const el of this.grid.children) {
      el.classList.toggle('active', Number(el.dataset.idx) === this.activeCell);
    }
  }

  redraw() {
    // 符號文字隨縮放跟隨(邏輯 64px 格在窄容器縮小時, 字也等比例)
    const box = this.canvas.getBoundingClientRect();
    const scale = box.width > 0 ? Math.min(1, box.width / (this.cols * CELL_W)) : 1;
    this.grid.style.fontSize = `${Math.max(14, Math.round(40 * scale))}px`;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.cols * CELL_W, this.rows * CELL_H);
    // 列分隔線: 多列書寫時讓每條算式有清楚的一行
    if (this.rows > 1) {
      ctx.strokeStyle = '#c9d6e8';
      ctx.lineWidth = 1.5;
      for (let r = 1; r < this.rows; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * CELL_H);
        ctx.lineTo(this.cols * CELL_W, r * CELL_H);
        ctx.stroke();
      }
    }
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1b3a6b';
    for (const strokes of this.strokesPerCell.values()) {
      for (const s of strokes) {
        ctx.beginPath();
        s.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }
    }
    if (this._drawing) {
      ctx.beginPath();
      this._drawing.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    } else if (this._pending) {
      ctx.beginPath();
      this._pending.drawing.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
    for (const el of this.grid.children) {
      const idx = Number(el.dataset.idx);
      const sym = this.committed.get(idx);
      el.textContent = sym ? sym.ch : '';
      el.classList.toggle('committed', !!sym);
    }
    this._markActive();
  }

  strokesOf(idx) { return this.strokesPerCell.get(idx) || []; }
  committedSymbol(idx) { return this.committed.get(idx) || null; }
  hasAny() { return this.strokesPerCell.size > 0 || this.committed.size > 0; }

  clearCell(idx) {
    this._dropPending(false);
    this.strokesPerCell.delete(idx);
    this.committed.delete(idx);
    this.redraw();
    this.onChange(this);
  }

  clearRow(row) {
    this._dropPending(false);
    for (let c = 0; c < this.cols; c++) {
      const idx = row * this.cols + c;
      this.strokesPerCell.delete(idx);
      this.committed.delete(idx);
    }
    this.redraw();
    this.onChange(this);
  }

  clearAll() {
    this._dropPending(false);
    this._last = null;
    this.strokesPerCell.clear();
    this.committed.clear();
    this.activeCell = 0;
    this.redraw();
    this.onChange(this);
  }

  commitSymbol(idx, symbol) {
    this._dropPending(false);
    this.strokesPerCell.delete(idx);
    this.committed.set(idx, symbol);
    this.activeCell = idx;
    this.redraw();
    this.onChange(this);
  }

  isEmptyCell(idx) {
    return !this.committed.has(idx) && !this.strokesPerCell.has(idx);
  }

  // 從 startIdx(含)往後找第一個空格; 找不到回 -1。
  nextEmptyFrom(startIdx) {
    for (let i = startIdx; i < this.rows * this.cols; i++) {
      if (this.isEmptyCell(i)) return i;
    }
    return -1;
  }

  // 在 activeRow 找第一個空格; 該列滿則依序往後列找; 全滿回 -1。
  nextEmptyInRow(row) {
    const start = Math.max(0, Math.min(this.rows - 1, row)) * this.cols;
    for (let i = start; i < (Math.max(0, Math.min(this.rows - 1, row)) + 1) * this.cols; i++) {
      if (this.isEmptyCell(i)) return i;
    }
    return this.nextEmptyFrom(start + this.cols);
  }

  // 供判卷: 每列拼出字串(未 commit 的筆畫格以 '?' 佔位, 呼叫方應先辨識)。
  rowsTexts() {
    const out = [];
    for (let r = 0; r < this.rows; r++) {
      const line = [];
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const sym = this.committed.get(idx);
        if (sym) { line.push(sym.ch); continue; }
        if (this.strokesPerCell.has(idx)) line.push('?');
      }
      out.push(line.join(''));
    }
    return out;
  }
}
