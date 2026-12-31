// u8 整數四則運算(括號優先、先乘除後加減)。正解一律由 solution 經求值器算出。
import { randInt, pick, guarded } from './util.js';

export const u8 = [
  {
    id: 'u8-add-two', name: '兩位數加法', kind: 'drill', hintKey: 'mixed_ops',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 11, 79), b = randInt(rng, 11, 79);
        return { prompt: `${a} ＋ ${b} 等於多少?`, solution: `${a}+${b}` };
      });
    },
  },
  {
    id: 'u8-mul-2x1', name: '兩位數乘一位數', kind: 'drill', hintKey: 'mixed_ops',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 12, 29), b = randInt(rng, 2, 9);
        return { prompt: `${a} × ${b} 等於多少?`, solution: `${a}×${b}` };
      });
    },
  },
  {
    id: 'u8-exact-div', name: '除法除盡', kind: 'drill', hintKey: 'mixed_ops',
    make(rng) {
      return guarded(rng, () => {
        const d = randInt(rng, 11, 24), q = randInt(rng, 3, 9);
        const div = d * q;
        return { prompt: `${div} ÷ ${d} 等於多少?`, solution: `${div}÷${d}` };
      });
    },
  },
  {
    id: 'u8-mixed-paren', name: '含括號混合運算', kind: 'drill', hintKey: 'mixed_ops',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 3, 12), b = randInt(rng, 2, 9), c = randInt(rng, 2, 6), d = randInt(rng, 2, 8);
        const forms = [
          { prompt: `${a} ＋ ${b} × (${c} ＋ ${d}) 等於多少?`, solution: `${a}+${b}×(${c}+${d})` },
          { prompt: `(${a} ＋ ${b}) × ${c} 等於多少?`, solution: `(${a}+${b})×${c}` },
          { prompt: `${a} × ${b} － ${c} × ${d} 等於多少?`, solution: `${a}×${b}-${c}×${d}` },
        ];
        return pick(rng, forms);
      });
    },
  },
  {
    id: 'u8-buy-boxes', name: '買整盒文具', kind: 'word', hintKey: 'mixed_ops',
    make(rng) {
      return guarded(rng, () => {
        const per = randInt(rng, 3, 12), price = randInt(rng, 5, 18), boxes = randInt(rng, 2, 5);
        return {
          prompt: `一盒筆有 ${per} 枝, 每枝 ${price} 元, 老師買 ${boxes} 盒當獎品, 一共要多少元?`,
          solution: `${per}×${price}×${boxes}`,
        };
      });
    },
  },
  {
    id: 'u8-change', name: '付錢找回', kind: 'word', hintKey: 'mixed_ops',
    make(rng) {
      return guarded(rng, () => {
        const pay = pick(rng, ['50', '100', '200']);
        const n = randInt(rng, 2, 6), price = randInt(rng, 3, 15);
        return {
          prompt: `每個鉛筆盒 ${price} 元, 買 ${n} 個, 付了 ${pay} 元, 應找回多少元?`,
          solution: `${pay}-(${n}×${price})`,
        };
      });
    },
  },
];
