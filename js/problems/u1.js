// u1 多位小數與加減(康軒五上, 段考考古題風格)。正解一律由 solution 經求值器算出。
import { randInt, pick, guarded } from './util.js';
import { toDecimalString } from '../value.js';

const cents = (rng, lo, hi) => (randInt(rng, lo, hi) / 100).toFixed(2);
const NAMES = ['小傑', '小美', '阿賀', '小蘭', '小涵', '阿豪'];

export const u1 = [
  {
    id: 'u1-decimal-add', name: '兩位小數加法', kind: 'drill', hintKey: 'decimal_addsub',
    make(rng) {
      return guarded(rng, () => {
        const a = cents(rng, 120, 495), b = cents(rng, 120, 495);
        return { prompt: `${a} ＋ ${b} 等於多少?`, solution: `${a}+${b}` };
      }, (spec, v) => {
        const dec = toDecimalString(v);
        return dec !== null && dec.split('.').pop().length <= 2;
      });
    },
  },
  {
    id: 'u1-decimal-sub', name: '兩位小數減法(退位)', kind: 'drill', hintKey: 'decimal_addsub',
    make(rng) {
      return guarded(rng, () => {
        const a = cents(rng, 320, 990), b = cents(rng, 110, 289);
        const ca = Number(a.split('.')[1]), cb = Number(b.split('.')[1]);
        if (ca >= cb) return null; // 小數部分不夠減 → 必產生借位(退位)
        return { prompt: `${a} － ${b} 等於多少?`, solution: `${a}-${b}` };
      }, (spec, v) => toDecimalString(v) !== null);
    },
  },
  {
    id: 'u1-shopping-change', name: '商店找回', kind: 'word', hintKey: 'decimal_addsub',
    make(rng) {
      return guarded(rng, () => {
        const who = pick(rng, NAMES);
        const pay = pick(rng, ['50', '100']);
        const p1 = cents(rng, 150, 990), p2 = cents(rng, 150, 990);
        return {
          prompt: `${who}到書店買了一本筆記本 ${p1} 元和一支原子筆 ${p2} 元, 付給店員 ${pay} 元, 應找回多少元?`,
          solution: `${pay}-(${p1}+${p2})`,
        };
      });
    },
  },
  {
    id: 'u1-walk-distance', name: '比較距離(小數加法)', kind: 'word', hintKey: 'decimal_addsub',
    make(rng) {
      return guarded(rng, () => {
        const who1 = pick(rng, NAMES), who2 = pick(rng, NAMES.filter((n) => n !== NAMES[0]));
        const a = (randInt(rng, 600, 1900) / 1000).toFixed(3);
        const b = (randInt(rng, 10, 95) / 100).toFixed(2);
        return {
          prompt: `${who1}家到圖書館的距離是 ${a} 公里, 比${who2}家到圖書館的距離少 ${b} 公里, ${who2}家到圖書館的距離是多少公里?`,
          solution: `${a}+${b}`,
        };
      }, (spec, v) => {
        const dec = toDecimalString(v);
        return dec !== null && dec.split('.').pop().length <= 3;
      });
    },
  },
];
