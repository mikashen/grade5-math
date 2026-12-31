// 判卷。輸入是辨識後的符號字串(可能含多段 '=' 步驟), 正解是 Value。
// 契約: 逐段等式檢查, 錯誤定位在中間步; 精確比較, 無容差; 數值對但未約分判對並附註。
import { evaluateText, splitSegments, normalizeInput, equals, toDisplay, parse } from './parser.js';
import { fromString, makeFraction } from './value.js';

function fracOp(l, op, r) {
  if (op === '+') return makeFraction(l.num * r.den + r.num * l.den, l.den * r.den);
  if (op === '-') return makeFraction(l.num * r.den - r.num * l.den, l.den * r.den);
  if (op === '*') return makeFraction(l.num * r.num, l.den * r.den);
  if (r.num === 0n) return { error: 'divzero' };
  return makeFraction(l.num * r.den, l.den * r.num);
}

function claimedIsUnreducedFraction(text) {
  const t = text.trim();
  if (!/^\d+\/\d+$/.test(t)) return false;
  const [n, d] = t.split('/').map(BigInt);
  if (d === 0n) return false;
  let a = n, b = d;
  while (b) { const x = b; b = a % b; a = x; }
  return a > 1n;
}

// raw: 學生寫入經辨識的字串, 如 '24×3=72' 或 '0.1+0.2'(與 answer 比較)
// 回傳 { verdict: 'correct'|'wrong'|'incomplete'|'error', badStep?, reason?, note? }
export function grade(raw, answer) {
  const norm = normalizeInput(raw);
  if (!norm.ok) {
    if (norm.code === 'empty') return { verdict: 'incomplete', reason: 'empty' };
    return { verdict: 'error', reason: 'illegal', shown: norm.text };
  }
  const segs = splitSegments(raw);
  if (segs === null || segs.length === 0 || segs.some((s) => s === '')) {
    return { verdict: 'incomplete', reason: 'empty_segment' };
  }
  if (norm.text.endsWith('=')) {
    // 寫了等號但沒寫得數(如 '2+=' 或 '24×3='): 對五年級題型視為尚未完成
    const body = segs[segs.length - 1];
    const r = evaluateText(body);
    if (r.error === 'unexpected_end' || r.error === 'empty') return { verdict: 'incomplete', reason: 'missing_answer' };
  }
  const vals = [];
  for (let i = 0; i < segs.length; i++) {
    let r = evaluateText(segs[i]);
    if (r.error && segs.length > 1 && i === segs.length - 1) {
      r = { value: fromString(segs[i]) };
      if (!r.value) return { verdict: 'error', reason: 'number', badStep: i };
    }
    if (r.error) return { verdict: 'error', reason: r.error, badStep: i };
    vals.push(r.value);
  }
  for (let i = 0; i + 1 < vals.length; i++) {
    if (!equals(vals[i], vals[i + 1])) {
      return { verdict: 'wrong', badStep: i + 1, reason: 'step_mismatch' };
    }
  }
  const final = vals[vals.length - 1];
  if (!equals(final, answer)) return { verdict: 'wrong', reason: 'final_mismatch' };
  const note = claimedIsUnreducedFraction(segs[segs.length - 1]) ? '記得約分' : null;
  return { verdict: 'correct', note };
}

// 逐行檢查: rows 每行一個算式, 後一行必須與前一行等值(等價變形), 末行等於正解。
export function gradeRows(rows, answer) {
  const out = [];
  let prev = null;
  for (let i = 0; i < rows.length; i++) {
    const r = evaluateText(rows[i]);
    if (r.error) { out.push({ index: i, verdict: 'bad', reason: r.error }); prev = null; continue; }
    if (prev && !equals(prev, r.value)) { out.push({ index: i, verdict: 'bad', reason: 'not_equivalent' }); prev = r.value; continue; }
    out.push({ index: i, verdict: 'ok' });
    prev = r.value;
  }
  const lastVal = rows.length ? evaluateText(rows[rows.length - 1]) : null;
  const finalOk = !!(rows.length && out[out.length - 1].verdict === 'ok' && lastVal && !lastVal.error
    && equals(lastVal.value, answer));
  return { rows: out, finalOk };
}

// 計算流程拆解: 以 AST 實際求值順序產生步驟(先乘除後加減、括號優先), 非字串猜測。
// 回傳 { steps: [{text, value}], final } 或 { error }。
export function processSteps(raw) {
  const norm = normalizeInput(raw);
  if (!norm.ok) return { error: 'illegal' };
  const parts = norm.text.split('=');
  const ast = parse(parts[0]);
  if (ast.error) return { error: ast.error };
  const steps = [];
  const sym = { '*': '×', '/': '÷', '+': '+', '-': '-' };
  const display = (v) => (v.den === 1n ? v.num.toString() : toDisplay(v));
  const evalNode = (node) => {
    if (node.t === 'num') {
      const v = fromString(node.v);
      return v ? { value: v, text: node.v } : { error: 'number' };
    }
    if (node.t === 'paren') {
      const inner = evalNode(node.inner);
      if (inner.error) return inner;
      const simple = inner.value.den === 1n || /^\d+(\.\d+)?$/.test(node.inner.t === 'num' ? node.inner.v : '');
      return { value: inner.value, text: simple ? display(inner.value) : `(${display(inner.value)})` };
    }
    const lhs = evalNode(node.lhs);
    if (lhs.error) return lhs;
    const rhs = evalNode(node.rhs);
    if (rhs.error) return rhs;
    const out = fracOp(lhs.value, node.op, rhs.value);
    if (out.error) return out;
    steps.push({ text: `${lhs.text} ${sym[node.op]} ${rhs.text} = ${display(out)}`, value: out });
    return { value: out, text: display(out) };
  };
  const top = evalNode(ast);
  if (top.error) return { error: top.error };
  return { steps, final: { text: display(top.value), value: top.value } };
}

// 學生聲稱的最後得數與正解不同時, 找出流程中第一個與學生聲稱矛盾的步驟。
// 學生聲稱步驟由 '=' 段提供(每段是一個算式與其自稱結果)。
export function firstBadStep(raw) {
  const segs = splitSegments(raw) || [];
  const vals = [];
  for (const s of segs) {
    const r = evaluateText(s);
    vals.push(r.error ? null : r.value);
  }
  for (let i = 0; i + 1 < segs.length; i++) {
    if (vals[i] === null || vals[i + 1] === null) continue;
    if (!equals(vals[i], vals[i + 1])) return i + 1;
  }
  return null;
}
