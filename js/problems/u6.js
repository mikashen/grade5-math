// u6 異分母分數的加減。分數在解答式以 a÷b 表示, 求值器以精確分數計算。
import { randInt, pick, guarded } from './util.js';

const DEN_POOL = [2, 3, 4, 5, 6, 8, 10, 12];

export const u6 = [
  {
    id: 'u6-frac-same-add', name: '同分母分數加法', kind: 'drill', hintKey: 'frac_addsub',
    make(rng) {
      return guarded(rng, () => {
        const d = pick(rng, [5, 6, 7, 8, 9, 10, 11, 12]);
        const a = randInt(rng, 1, d - 2), b = randInt(rng, 1, d - 2);
        return { prompt: `${a}/${d} ＋ ${b}/${d} 等於多少?(答案請寫最簡分數)`, solution: `${a}÷${d}+${b}÷${d}` };
      });
    },
  },
  {
    id: 'u6-frac-diff-addsub', name: '異分母分數加減', kind: 'drill', hintKey: 'frac_addsub',
    make(rng) {
      return guarded(rng, () => {
        const d1 = pick(rng, DEN_POOL), d2 = pick(rng, DEN_POOL);
        if (d1 === d2) return null;
        const n1 = randInt(rng, 1, d1 - 1), n2 = randInt(rng, 1, d2 - 1);
        const plus = rng() < 0.6;
        const prompt = plus
          ? `${n1}/${d1} ＋ ${n2}/${d2} 等於多少?(答案請寫最簡分數)`
          : `${n1}/${d1} － ${n2}/${d2} 等於多少?(答案請寫最簡分數)`;
        const solution = plus ? `${n1}÷${d1}+${n2}÷${d2}` : `${n1}÷${d1}-${n2}÷${d2}`;
        return { prompt, solution };
      });
    },
  },
  {
    id: 'u6-pizza', name: '吃披薩共吃幾分之幾', kind: 'word', hintKey: 'frac_addsub',
    make(rng) {
      return guarded(rng, () => {
        const d1 = pick(rng, [2, 3, 4, 5, 6, 8]);
        const d2 = pick(rng, [2, 3, 4, 5, 6, 8]);
        if (d1 === d2) return null;
        const n1 = 1, n2 = randInt(rng, 1, d2 - 1);
        return {
          prompt: `小美吃了披薩的 ${n1}/${d1}, 小華吃了披薩的 ${n2}/${d2}, 兩人一共吃了幾分之幾個披薩?`,
          solution: `${n1}÷${d1}+${n2}÷${d2}`,
        };
      });
    },
  },
];
