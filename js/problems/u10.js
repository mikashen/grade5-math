// u10 柱體、錐體和球(長方體與立方體, 段考考古題風格)。每題附圖; 正解由 solution 經求值器算出。
import { randInt, pick, guarded } from './util.js';

const NAMES = ['小傑', '小美', '阿賀', '小蘭', '老師', '媽媽'];

export const u10 = [
  {
    id: 'u10-box-volume', name: '水族箱的體積', kind: 'word', hintKey: 'solid',
    make(rng) {
      return guarded(rng, () => {
        const l = randInt(rng, 2, 9), w = randInt(rng, 2, 8), h = randInt(rng, 2, 6);
        return {
          prompt: `如圖, 一個水族箱內部的長是 ${l} 公分、寬是 ${w} 公分、高是 ${h} 公分, 它可以裝滿多少個 1 立方公分的積木?`,
          solution: `${l}×${w}×${h}`,
          figure: { type: 'box', len: l, width: w, tall: h, unknown: 'volume' },
        };
      });
    },
  },
  {
    id: 'u10-box-edge-sum', name: '鉄絲做長方體框架', kind: 'word', hintKey: 'solid',
    make(rng) {
      return guarded(rng, () => {
        const l = randInt(rng, 3, 12), w = randInt(rng, 2, 9), h = randInt(rng, 2, 7);
        const who = pick(rng, NAMES);
        return {
          prompt: `如圖, ${who}要用鐵絲做一個長 ${l} 公分、寬 ${w} 公分、高 ${h} 公分的長方體框架, 至少需要鐵絲多少公分?`,
          solution: `(${l}+${w}+${h})×4`,
          figure: { type: 'box', len: l, width: w, tall: h },
        };
      });
    },
  },
  {
    id: 'u10-cube-surface', name: '立方體表面積', kind: 'drill', hintKey: 'solid',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 2, 8);
        return {
          prompt: `一個立方體的每邊長都是 ${a} 公分(如圖), 它的表面積是多少平方公分?`,
          solution: `6×${a}×${a}`,
          figure: { type: 'box', len: a, width: a, tall: a, unknown: 'surface' },
        };
      });
    },
  },
  {
    id: 'u10-box-wrap', name: '禮盒包包裝紙', kind: 'word', hintKey: 'solid',
    make(rng) {
      return guarded(rng, () => {
        const l = randInt(rng, 2, 9), w = randInt(rng, 2, 8), h = randInt(rng, 2, 6);
        const who = pick(rng, NAMES);
        return {
          prompt: `如圖, ${who}要把一個長 ${l} 公分、寬 ${w} 公分、高 ${h} 公分的長方體禮盒整個外面包上包裝紙, 至少需要包裝紙多少平方公分?(不計接合部分)`,
          solution: `(${l}×${w}+${l}×${h}+${w}×${h})×2`,
          figure: { type: 'box', len: l, width: w, tall: h, unknown: 'surface' },
        };
      });
    },
  },
  {
    id: 'u10-cube-cut', name: '切巧克力塊', kind: 'word', hintKey: 'solid',
    make(rng) {
      return guarded(rng, () => {
        const l = randInt(rng, 2, 6), w = randInt(rng, 2, 5), h = randInt(rng, 2, 4);
        return {
          prompt: `如圖, 一塊長 ${l} 公分、寬 ${w} 公分、高 ${h} 公分的長方體巧克力, 要切成邊長 1 公分的小正立方體(恰切完), 一共可以切幾塊?`,
          solution: `${l}×${w}×${h}`,
          figure: { type: 'box', len: l, width: w, tall: h, unknown: 'volume' },
        };
      });
    },
  },
];
