// 出題共用小幫手(純模組, 可在 Node 執行)。
// 防呆原則: 答案一律經求值器算出, 出題器反覆重試直到通過所有領域規則, 過關才交卷。
import { evaluateSolution } from '../parser.js';
import { toDecimalString } from '../value.js';

export function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

export function tokensOf(text) {
  return String(text).match(/\d+(?:\.\d+)?|\d+\/\d+/g) || [];
}

function answerVariants(v) {
  const out = new Set([`${v.num}/${v.den}`]);
  if (v.den === 1n) out.add(v.num.toString());
  else {
    const dec = toDecimalString(v);
    if (dec) out.add(dec);
  }
  return out;
}

function decimalPlaces(v) {
  let d = v.den, k = 0n;
  while (d % 2n === 0n) { d /= 2n; k++; }
  while (d % 5n === 0n) { d /= 5n; k++; }
  if (d !== 1n) return null;
  return Number(k);
}

// 領域名規則(規格 P02 a 條): 整數, 或最簡分數且分母≤24, 非負。
// 小數答案的位數限制(≤2 位)由 u1 各主題的 extraOk 把關(小數題以分數等值表示)。
export function answerOk(v) {
  if (!v) return false;
  if (v.num < 0n) return false;
  if (v.den === 1n) return true;
  return v.den <= 24n;
}

// 反覆重試直到 spec 通過全部規則。ok 回傳 false 時重抽, 超過上限拋錯(驗證會抓住)。
export function guarded(rng, gen, extraOk) {
  for (let tries = 0; tries < 400; tries++) {
    const spec = gen(rng);
    if (!spec) continue;
    const r = evaluateSolution(spec.solution);
    if (r.error) continue;
    const v = r.value;
    if (!answerOk(v)) continue;
    const variants = answerVariants(v);
    // 規則 b: prompt 不得出現正解字串。選擇題的正確選項本身就是答案, 不計入洩漏檢查。
    const leaked = tokensOf(spec.prompt).some((tok) => variants.has(tok));
    if (leaked) continue;
    if (spec.choices) {
      const set = new Set(spec.choices);
      if (set.size !== 4) continue;
      let correctCount = 0;
      for (const c of spec.choices) {
        const cr = evaluateSolution(String(c));
        if (cr.error) { correctCount = -1; break; }
        if (cr.value.num === v.num && cr.value.den === v.den) correctCount++;
      }
      if (correctCount !== 1) continue;
    }
    if (extraOk && !extraOk(spec, v)) continue;
    return spec;
  }
  throw new Error('guarded: 400 次重試仍湊不出合法題');
}
