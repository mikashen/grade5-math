// u2 因數與公因數。正解一律由 solution 經求值器算出(gcd 為解答式函式)。
import { randInt, pick, guarded } from './util.js';

function coprime(rng) {
  while (true) {
    const x = randInt(rng, 2, 9), y = randInt(rng, 2, 9);
    let a = x, b = y;
    while (b) { const t = b; b = a % b; a = t; }
    if (a === 1 && x !== y) return [x, y];
  }
}

export const u2 = [
  {
    id: 'u2-gcd-two', name: '兩數最大公因數', kind: 'drill', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const g = randInt(rng, 2, 8);
        const [x, y] = coprime(rng);
        const a = g * x, b = g * y;
        if (a < 6 || b < 6) return null;
        return { prompt: `${a} 和 ${b} 的最大公因數是幾?`, solution: `gcd(${a},${b})` };
      });
    },
  },
  {
    id: 'u2-gcd-rope', name: '繩子最長等長剪切', kind: 'word', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const g = randInt(rng, 3, 9);
        const [x, y] = coprime(rng);
        const a = g * x, b = g * y;
        if (a < 12 || b < 12) return null;
        return {
          prompt: `兩條繩子長 ${a} 公分和 ${b} 公分, 要剪成同樣長且盡量長的段而沒有剩餘, 每段長多少公分?`,
          solution: `gcd(${a},${b})`,
        };
      });
    },
  },
  {
    id: 'u2-gcd-three', name: '三數最大公因數', kind: 'drill', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const g = randInt(rng, 2, 6);
        const x = randInt(rng, 2, 7), y = randInt(rng, 3, 8), z = randInt(rng, 5, 11);
        const a = g * x, b = g * y, c = g * z;
        return { prompt: `${a}、${b} 和 ${c} 的最大公因數是幾?`, solution: `gcd(gcd(${a},${b}),${c})` };
      });
    },
  },
  {
    id: 'u2-gcd-choice', name: '最大公因數選擇題', kind: 'choice', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const g = randInt(rng, 3, 9);
        const [x, y] = coprime(rng);
        const a = g * x, b = g * y;
        if (a < 10 || b < 10) return null;
        // 段考考古題手法: 誘錯為「是其中一個數的因數但不是公因數」的數
        const cand = [g + 1, x, y, Math.max(2, g - 1), a, Math.min(b, g * 2)];
        const wrongs = [...new Set(cand.filter((v) => v > 0 && !(a % v === 0 && b % v === 0) && v !== g))].slice(0, 3);
        if (wrongs.length !== 3) return null;
        const opts = [...new Set([String(g), ...wrongs.map(String)])];
        if (opts.length !== 4) return null;
        for (let i = opts.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [opts[i], opts[j]] = [opts[j], opts[i]];
        }
        return { prompt: `下面哪一個數是 ${a} 和 ${b} 的最大公因數?`, solution: `gcd(${a},${b})`, choices: opts };
      });
    },
  },
];
