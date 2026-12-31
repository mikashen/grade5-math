// 進度儲存。schema 帶 version; 壞資料與舊 key 都要安全處理, 不可崩潰。
const KEY = 'math5.v1.progress';
const LEGACY_KEY = 'math5_progress';

function blank() { return { version: 1, topics: {} }; }

export function loadProgress(store = localStorage) {
  let raw = store.getItem(KEY);
  if (raw === null) {
    const legacy = store.getItem(LEGACY_KEY);
    if (legacy !== null) {
      const migrated = blank();
      try {
        const obj = JSON.parse(legacy);
        for (const [topicId, count] of Object.entries(obj || {})) {
          if (typeof count === 'number' && count >= 0) migrated.topics[String(topicId)] = { correct: count, streak: 0 };
        }
        store.setItem(KEY, JSON.stringify(migrated));
      } catch { store.setItem(KEY, JSON.stringify(blank())); }
      return migrated;
    }
    return blank();
  }
  try {
    const obj = JSON.parse(raw);
    if (!obj || obj.version !== 1 || typeof obj.topics !== 'object') return blank();
    const clean = blank();
    for (const [topicId, v] of Object.entries(obj.topics)) {
      if (v && Number.isInteger(v.correct) && v.correct >= 0 && Number.isInteger(v.streak) && v.streak >= 0) {
        clean.topics[String(topicId)] = { correct: v.correct, streak: v.streak };
      }
    }
    return clean;
  } catch {
    return blank();
  }
}

export function recordAnswer(topicId, correct, store = localStorage) {
  const p = loadProgress(store);
  const t = p.topics[topicId] || { correct: 0, streak: 0 };
  t.correct += correct ? 1 : 0;
  t.streak = correct ? t.streak + 1 : 0;
  p.topics[topicId] = t;
  store.setItem(KEY, JSON.stringify(p));
  return p;
}

export function clearProgress(store = localStorage) { store.removeItem(KEY); }
