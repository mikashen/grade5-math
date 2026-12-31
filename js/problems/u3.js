// u3 倍數與公倍數。正解一律由 solution 經求值器算出(lcm 為解答式函式)。
import { randInt, pick, guarded } from './util.js';

export const u3 = [
  {
    id: 'u3-lcm-two', name: '兩數最小公倍數', kind: 'drill', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 3, 12), b = randInt(rng, 3, 12);
        if (a === b) return null;
        return { prompt: `${a} 和 ${b} 的最小公倍數是幾?`, solution: `lcm(${a},${b})` };
      });
    },
  },
  {
    id: 'u3-lcm-three', name: '三數最小公倍數', kind: 'drill', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 2, 6), b = randInt(rng, 3, 8), c = randInt(rng, 4, 9);
        return { prompt: `${a}、${b} 和 ${c} 的最小公倍數是幾?`, solution: `lcm(lcm(${a},${b}),${c})` };
      });
    },
  },
  {
    id: 'u3-traffic-light', name: '紅綠燈同時亮', kind: 'word', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 3, 9), b = randInt(rng, 4, 11);
        if (a === b || a * b > 120) return null;
        return {
          prompt: `兩盞紅綠燈, 第一盞每 ${a} 秒變綠燈一次, 第二盞每 ${b} 秒變綠燈一次。剛同時變綠後, 下次同時變綠要再過多少秒?`,
          solution: `lcm(${a},${b})`,
          choices: null,
        };
      });
    },
  },
  {
    id: 'u3-lcm-choice', name: '最小公倍數選擇題', kind: 'choice', hintKey: 'gcd_lcm',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 3, 8), b = randInt(rng, 4, 10);
        if (a === b) return null;
        const l = _lcm(a, b);
        // 誘錯選項都是「不是公倍數」的數(段考常見手法), 正解恰一個由 guarded 驗證
        const cand = [l + 1, l - b, l + a, a * b + a, l - 1, l + b];
        const wrongs = [...new Set(cand.filter((x) => x > 0 && x % l !== 0))].slice(0, 3);
        if (wrongs.length !== 3) return null;
        const opts = [...new Set([String(l), ...wrongs.map(String)])];
        if (opts.length !== 4) return null;
        for (let i = opts.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [opts[i], opts[j]] = [opts[j], opts[i]];
        }
        return { prompt: `下面哪一個數是 ${a} 和 ${b} 的最小公倍數?`, solution: `lcm(${a},${b})`, choices: opts };
      });
    },
  },
];

function _lcm(a, b) {
  let x = a, y = b;
  while (y) { const t = y; y = x % y; x = t; }
  return (a * b) / x;
}
