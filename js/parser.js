// 算式解析與求值。白名單字元、遞迴下降、不用 eval。語法:
//   expr   := term (('+'|'-') term)*
//   term   := factor (('×'|'÷'|'*'|'/') factor)*
//   factor := number | '(' expr ')'
// 五年級規則: 不出現負數結果; 除以零回 divzero。所有算術經 value.js 精確分數。
import { makeFraction, fromString, equals, isNegative, toDisplay } from './value.js';

const CANON_MAP = { '×': '*', '÷': '/', 'x': '*', 'X': '*', '−': '-', '－': '-' };
const WHITELIST = /^[\d.+\-*/()=]+$/;
const WHITELIST_FN = /^[\d.+\-*/()=,gcdlms]+$/; // 供解答式: 另允許小寫字母(限 gcd/lcm 函式)

export function normalizeInput(raw, opts = {}) {
  const wl = opts.allowFunctions ? WHITELIST_FN : WHITELIST;
  let out = '';
  for (const ch of String(raw)) {
    if (/\s/.test(ch)) continue;
    out += CANON_MAP[ch] || ch;
  }
  if (out === '') return { ok: false, code: 'empty', text: '' };
  if (!wl.test(out)) return { ok: false, code: 'illegal', text: out };
  if (opts.allowFunctions && !/^(?:[\d.+\-*/()=,]|gcd|lcm)*$/.test(out)) return { ok: false, code: 'illegal', text: out };
  return { ok: true, text: out };
}

function tokenize(text, opts = {}) {
  const toks = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch >= '0' && ch <= '9' || ch === '.') {
      let j = i;
      while (j < text.length && (text[j] >= '0' && text[j] <= '9' || text[j] === '.')) j++;
      const num = text.slice(i, j);
      if ((num.match(/\./g) || []).length > 1) return { error: 'number', at: i };
      toks.push({ t: 'num', v: num });
      i = j;
      continue;
    }
    if (opts.allowFunctions && ch >= 'a' && ch <= 'z') {
      let j = i;
      while (j < text.length && text[j] >= 'a' && text[j] <= 'z') j++;
      const name = text.slice(i, j);
      if (name !== 'gcd' && name !== 'lcm') return { error: 'illegal', at: i };
      toks.push({ t: 'fn', v: name });
      i = j;
      continue;
    }
    if (opts.allowFunctions && ch === ',') { toks.push({ t: ',' }); i++; continue; }
    if ('+-*/()=' .includes(ch)) { toks.push({ t: ch }); i++; continue; }
    return { error: 'illegal', at: i };
  }
  return { toks };
}

class Parser {
  constructor(toks) { this.toks = toks; this.pos = 0; }
  peek() { return this.toks[this.pos]; }
  next() { return this.toks[this.pos++]; }
  expect(t) { const tk = this.next(); return tk && tk.t === t ? tk : { bail: true }; }

  parseExpr() {
    let node = this.parseTerm();
    if (node.bail || node.error) return node;
    while (this.peek() && (this.peek().t === '+' || this.peek().t === '-')) {
      const op = this.next().t;
      const rhs = this.parseTerm();
      if (rhs.bail || rhs.error) return rhs;
      node = { t: 'bin', op, lhs: node, rhs };
    }
    return node;
  }
  parseTerm() {
    let node = this.parseFactor();
    if (node.bail || node.error) return node;
    while (this.peek() && (this.peek().t === '*' || this.peek().t === '/')) {
      const op = this.next().t;
      const rhs = this.parseFactor();
      if (rhs.bail || rhs.error) return rhs;
      node = { t: 'bin', op, lhs: node, rhs };
    }
    return node;
  }
  parseFactor() {
    const tk = this.peek();
    if (!tk) return { error: 'unexpected_end' };
    if (tk.t === 'num') { this.next(); return { t: 'num', v: tk.v }; }
    if (tk.t === 'fn') {
      this.next();
      const open = this.next();
      if (!open || open.t !== '(') return { error: 'paren' };
      const a = this.parseExpr();
      if (a.bail || a.error) return a;
      const comma = this.next();
      if (!comma || comma.t !== ',') return { error: 'paren' };
      const b = this.parseExpr();
      if (b.bail || b.error) return b;
      const close = this.next();
      if (!close || close.t !== ')') return { error: 'paren' };
      return { t: 'fn', name: tk.v, args: [a, b] };
    }
    if (tk.t === '(') {
      this.next();
      const node = this.parseExpr();
      if (node.bail || node.error) return node;
      const close = this.next();
      if (!close || close.t !== ')') return { error: 'paren' };
      return { t: 'paren', inner: node };
    }
    return { error: 'unexpected', at: this.pos };
  }
}

// 回傳 AST(單一算式, 不含 '=') 或 {error}
export function parse(text, opts = {}) {
  const { toks, error } = tokenize(text, opts);
  if (error) return { error };
  const p = new Parser(toks);
  const node = p.parseExpr();
  if (node.bail) return { error: 'unexpected_end' };
  if (node.error) return node;
  if (p.pos !== toks.length) return { error: 'unexpected', at: p.pos };
  return node;
}

export function evaluate(node) {
  if (node.t === 'num') {
    const v = fromString(node.v);
    if (!v) return { error: 'number' };
    return { value: v };
  }
  if (node.t === 'paren') return evaluate(node.inner);
  if (node.t === 'fn') {
    const a = evaluate(node.args[0]);
    if (a.error) return a;
    const b = evaluate(node.args[1]);
    if (b.error) return b;
    if (a.value.den !== 1n || b.value.den !== 1n) return { error: 'number' };
    if (a.value.num === 0n || b.value.num === 0n) return { error: 'divzero' };
    const abs = (x) => (x < 0n ? -x : x);
    const gcd = (x, y) => { x = abs(x); y = abs(y); while (y) { const t = y; y = x % y; x = t; } return x; };
    const g = gcd(a.value.num, b.value.num);
    if (node.name === 'gcd') return { value: { kind: 'fraction', num: g, den: 1n } };
    return { value: { kind: 'fraction', num: abs(a.value.num * b.value.num) / g, den: 1n } };
  }
  if (node.t === 'bin') {
    const l = evaluate(node.lhs);
    if (l.error) return l;
    const r = evaluate(node.rhs);
    if (r.error) return r;
    let out;
    if (node.op === '+') out = makeFraction(l.value.num * r.value.den + r.value.num * l.value.den, l.value.den * r.value.den);
    else if (node.op === '-') out = makeFraction(l.value.num * r.value.den - r.value.num * l.value.den, l.value.den * r.value.den);
    else if (node.op === '*') out = makeFraction(l.value.num * r.value.num, l.value.den * r.value.den);
    else {
      if (r.value.num === 0n) return { error: 'divzero' };
      out = makeFraction(l.value.num * r.value.den, l.value.den * r.value.num);
    }
    if (isNegative(out)) return { error: 'negative' };
    return { value: out };
  }
  return { error: 'ast' };
}

export function evaluateText(raw, opts = {}) {
  const norm = normalizeInput(raw, opts);
  if (!norm.ok) return { error: norm.code };
  const ast = parse(norm.text, opts);
  if (ast.error) return ast;
  return evaluate(ast);
}

export function evaluateSolution(solution) { return evaluateText(solution, { allowFunctions: true }); }

// '24×3=72' -> ['24*3','72']; 開頭 '=' 視為等號前綴, 首段空字串移除
export function splitSegments(raw) {
  const norm = normalizeInput(raw);
  if (!norm.ok) return null;
  return norm.text.split('=').filter((s, i, arr) => !(s === '' && (i === 0 || i === arr.length - 1)));
}

export { equals, toDisplay, makeFraction, fromString };
