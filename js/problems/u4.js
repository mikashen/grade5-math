// u4 擴分、約分與通分。分數以 a÷b 形式進入解答式, 由求值器算出正解。
import { randInt, pick, guarded } from './util.js';

function coprime(rng, lo, hi) {
  while (true) {
    const x = randInt(rng, lo, hi), y = randInt(rng, lo + 1, hi + 1);
    if (x >= y) continue;
    let a = x, b = y;
    while (b) { const t = b; b = a % b; a = t; }
    if (a === 1) return [x, y];
  }
}

export const u4 = [
  {
    id: 'u4-expand', name: '擴分填充', kind: 'drill', hintKey: 'expand',
    make(rng) {
      return guarded(rng, () => {
        const [m, n] = coprime(rng, 1, 8);
        const k = randInt(rng, 2, 6);
        const d2 = n * k;
        if (d2 > 72) return null;
        return { prompt: `把 ${m}/${n} 擴分成母數是 ${d2} 的分數, 分子應該是幾?`, solution: `${m}×(${d2}÷${n})` };
      });
    },
  },
  {
    id: 'u4-reduce-num', name: '約分求分子', kind: 'drill', hintKey: 'reduce',
    make(rng) {
      return guarded(rng, () => {
        const [m0, n0] = coprime(rng, 1, 9);
        const k = randInt(rng, 2, 5);
        const m = m0 * k, n = n0 * k;
        return { prompt: `把 ${m}/${n} 約分成最簡分數後, 分子是幾?`, solution: `${m}÷gcd(${m},${n})` };
      });
    },
  },
  {
    id: 'u4-reduce-den', name: '約分求分母', kind: 'drill', hintKey: 'reduce',
    make(rng) {
      return guarded(rng, () => {
        const [m0, n0] = coprime(rng, 1, 9);
        const k = randInt(rng, 2, 5);
        const m = m0 * k, n = n0 * k;
        return { prompt: `把 ${m}/${n} 約分成最簡分數後, 分母是幾?`, solution: `${n}÷gcd(${m},${n})` };
      });
    },
  },
  {
    id: 'u4-common-den', name: '通分求最小公母數', kind: 'drill', hintKey: 'reduce',
    make(rng) {
      return guarded(rng, () => {
        const pool = [2, 3, 4, 5, 6, 8];
        const d1 = pick(rng, pool), d2 = pick(rng, pool);
        if (d1 === d2) return null;
        return { prompt: `3/${d1} 和 5/${d2} 通分時, 最小公母數是幾?`, solution: `lcm(${d1},${d2})` };
      });
    },
  },
];
