// u9 面積(三角形、平行四邊形、梯形)。每題附 figure, 正解由 figure 數字組成的 solution 算出。
import { randInt, pick, guarded } from './util.js';

// 組合圖形答案領域名: 正整數、不超過合理面積上限(公尺方)。
function compOk(_spec, v) {
  return !!v && v.den === 1n && v.num > 0n && v.num <= 400n;
}

export const u9 = [
  {
    id: 'u9-triangle-area', name: '三角形面積', kind: 'drill', hintKey: 'area',
    make(rng) {
      return guarded(rng, () => {
        const base = randInt(rng, 3, 12), height = randInt(rng, 2, 10);
        return {
          prompt: `如圖, 學校花園裡有一塊三角形的草地, 它的底是 ${base} 公尺、高是 ${height} 公尺, 面積是多少平方公尺?`,
          solution: `${base}×${height}÷2`,
          figure: { type: 'triangle', base, height, unknown: 'area' },
        };
      });
    },
  },
  {
    id: 'u9-parallelogram-area', name: '平行四邊形面積', kind: 'drill', hintKey: 'area',
    make(rng) {
      return guarded(rng, () => {
        const base = randInt(rng, 3, 12), height = randInt(rng, 2, 9);
        return {
          prompt: `如圖, 停車場裡的一個汽車位是平行四邊形, 它的底是 ${base} 公尺、高是 ${height} 公尺, 面積是多少平方公尺?`,
          solution: `${base}×${height}`,
          figure: { type: 'parallelogram', base, height, unknown: 'area' },
        };
      });
    },
  },
  {
    id: 'u9-trapezoid-area', name: '梯形面積', kind: 'drill', hintKey: 'area',
    make(rng) {
      return guarded(rng, () => {
        const a = randInt(rng, 2, 8), b = randInt(rng, 3, 12), height = randInt(rng, 2, 9);
        if (a >= b) return null;
        return {
          prompt: `如圖, 阿嬤家有一塊梯形的菜園, 上底 ${a} 公尺、下底 ${b} 公尺、高 ${height} 公尺, 面積是多少平方公尺?`,
          solution: `(${a}+${b})×${height}÷2`,
          figure: { type: 'trapezoid', base: b, top: a, height, unknown: 'area' },
        };
      });
    },
  },
  {
    id: 'u9-triangle-height', name: '已知面積與底求高', kind: 'drill', hintKey: 'area',
    make(rng) {
      return guarded(rng, () => {
        const base = pick(rng, [2, 4, 6, 8, 10]);
        const height = randInt(rng, 3, 9);
        const area = base * height / 2;
        if (!Number.isInteger(area)) return null;
        return {
          prompt: `如圖, 一面三角形的布布告欄, 面積是 ${area} 平方公分, 它的底是 ${base} 公分, 高是多少公分?`,
          solution: `${area}×2÷${base}`,
          figure: { type: 'triangle', base, height: null, unknown: 'height', known: { area } },
        };
      });
    },
  },
  {
    id: 'u9-composite-cut', name: '組合圖形面積(補:大矩形挖洞)', kind: 'word', hintKey: 'area_cut',
    make(rng) {
      return guarded(rng, () => {
        const W = randInt(rng, 14, 24), H = randInt(rng, 10, 16);
        const s = randInt(rng, 3, Math.min(7, Math.floor(H / 2) - 1));
        const n = pick(rng, [1, 2]);
        if (2 * s + 4 > W) return null;
        // 挖洞位置: 左右均分, 整數格座標, 不超出外框
        const holes = [];
        for (let i = 0; i < n; i++) {
          const hx = n === 1 ? Math.round((W - s) / 2) : Math.round(((W - 2 * s) / 3) * (i + 1));
          const hy = Math.round((H - s) / 2);
          holes.push({ x: hx, y: hy, w: s, h: s });
        }
        const prompt = `如圖, 社區鄰里準備把一塊長 ${W} 公尺、寬 ${H} 公尺的長方形空地鋪草皮,`
          + ` 中間要挖 ${n} 個邊長 ${s} 公尺的正方形魚池。塗色部分鋪草皮, 草皮的面積是多少平方公尺?`;
        const dims = [
          { x: W / 2 + 1.2, y: 0.7, text: String(W), anchor: 'middle' },
          { x: W + 1.5, y: H / 2 + 0.9, text: String(H), anchor: 'start' },
          ...holes.map((o) => ({ x: o.x + o.w / 2 + 1.2, y: o.y - 0.3, text: String(o.w), anchor: 'middle' })),
        ];
        return {
          prompt,
          solution: n === 1 ? `${W}×${H}-${s}×${s}` : `${W}×${H}-${s}×${s}×${n}`,
          figure: { type: 'composite', w: W, h: H, holes, dims, unit: '公尺', unknown: 'area' },
        };
      }, compOk);
    },
  },
  {
    id: 'u9-composite-join', name: '組合圖形面積(拼:兩矩形拼接)', kind: 'word', hintKey: 'area_join',
    make(rng) {
      return guarded(rng, () => {
        const h = randInt(rng, 8, 14);
        const a = randInt(rng, 4, 10), b = randInt(rng, 4, 10);
        if (a === b) return null;
        const prompt = `如圖, 公園的遊樂區地面由左、右兩塊長方形磚區拼成, 左邊長 ${a} 公尺、右邊長 ${b} 公尺, 高都是 ${h} 公尺。`
          + ` 這塊遊戲區的面積是多少平方公尺?`;
        const dims = [
          { x: a / 2 + 1.2, y: 0.7, text: String(a), anchor: 'middle' },
          { x: a + 2 + b / 2 + 1.2, y: 0.7, text: String(b), anchor: 'middle' },
          { x: a + b + 3.5, y: h / 2 + 0.9, text: String(h), anchor: 'start' },
        ];
        return {
          prompt,
          solution: `${a}×${h}+${b}×${h}`,
          figure: {
            type: 'composite', w: a + b + 2, h,
            parts: [{ x: 0, y: 0, w: a, h }, { x: a + 2, y: 0, w: b, h }],
            dims, unit: '公尺', unknown: 'area',
          },
        };
      }, compOk);
    },
  },
  {
    id: 'u9-frame-border', name: '組合圖形面積(框路:外大減內)', kind: 'word', hintKey: 'area_frame',
    make(rng) {
      return guarded(rng, () => {
        const v = randInt(rng, 1, 3);
        const W = randInt(rng, 12, 22), H = randInt(rng, 10, 18);
        const prompt = `如圖, 長方形花園的外圍鋪了一圈寬 ${v} 公尺的石子路, 外圍長 ${W} 公尺、寬 ${H} 公尺。`
          + ` 石子路(塗色部分)的面積是多少平方公尺?`;
        const dims = [
          { x: W / 2 + 1.2, y: 0.7, text: String(W), anchor: 'middle' },
          { x: W + 1.5, y: H / 2 + 0.9, text: String(H), anchor: 'start' },
          { x: 0.35, y: 1.4, text: String(v), anchor: 'start' },
          { x: W - v + 1.2, y: H + 0.6, text: String(v), anchor: 'middle' },
        ];
        return {
          prompt,
          solution: `${W}×${H}-(${W}-${v}×2)×(${H}-${v}×2)`,
          figure: {
            type: 'composite', w: W, h: H,
            holes: [{ x: v, y: v, w: W - 2 * v, h: H - 2 * v }],
            dims, unit: '公尺', unknown: 'area',
          },
        };
      }, compOk);
    },
  },
];
