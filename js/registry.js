// 主題註冊表(資料驅動)。主題是唯一題目來源; 測驗卷只從 built:true 的主題抽題。
import { u1 } from './problems/u1.js';
import { u2 } from './problems/u2.js';
import { u3 } from './problems/u3.js';
import { u4 } from './problems/u4.js';
import { u6 } from './problems/u6.js';
import { u8 } from './problems/u8.js';
import { u9 } from './problems/u9.js';
import { u10 } from './problems/u10.js';
import { evaluateSolution } from './parser.js';

const UNITS = {
  1: { name: '多位小數與加減', built: true, topics: u1 },
  2: { name: '因數與公因數', built: true, topics: u2 },
  3: { name: '倍數與公倍數', built: true, topics: u3 },
  4: { name: '擴分、約分與通分', built: true, topics: u4 },
  5: { name: '多邊形與扇形', built: false, topics: [] },
  6: { name: '異分母分數的加減', built: true, topics: u6 },
  7: { name: '線對稱圖形', built: false, topics: [] },
  8: { name: '整數四則運算', built: true, topics: u8 },
  9: { name: '面積(三角形、平行四邊形、梯形)', built: true, topics: u9 },
  10: { name: '柱體、錐體和球', built: true, topics: u10 },
};

export function allUnits() {
  return Object.entries(UNITS).map(([id, u]) => ({ unit: Number(id), name: u.name, built: u.built }));
}

export function allTopics() {
  const out = [];
  for (const [unit, u] of Object.entries(UNITS)) {
    for (const t of u.topics) out.push({ ...t, unit: Number(unit), unitName: u.name, built: u.built });
  }
  return out;
}

export function getTopic(id) { return allTopics().find((t) => t.id === id) || null; }

// 抽題範圍: 只收 built 單元的主題
export function topicsForUnits(units) {
  return allTopics().filter((t) => t.built && units.includes(t.unit));
}

export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

// 出題: 主題 make(rng) 產出 {prompt, solution, choices?, figure?, hintKey, kind};
// 正解一律由本函式經求值器算出, 出題器不得自帶 answer。
export function makeProblem(topic, rng) {
  const spec = topic.make(rng);
  if (!spec || typeof spec.solution !== 'string') throw new Error(`topic ${topic.id} 缺 solution`);
  const r = evaluateSolution(spec.solution);
  if (r.error) throw new Error(`topic ${topic.id} solution 非法: ${spec.solution} (${r.error})`);
  return { ...spec, topicId: topic.id, unit: topic.unit, kind: topic.kind || 'drill',
           hintKey: spec.hintKey || topic.hintKey, answer: r.value };
}
