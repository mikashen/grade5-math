// 提示階梯(資料驅動)。每題依 hintKey 取三級提示, 提示文字不得含有正解字串。
// 契約由 verify/checks/hints.test.mjs 強制: 對每個 hintKey 配任何正解, 三級文字均不含該字串。
const GENERIC = {
  frac_addsub: [
    '分數相加減之前, 先確認分母相同嗎?',
    '先找兩個分母的最小公倍數當公母數, 再擴分。',
    '把其中一個分數先擴分成公母數的版本, 再寫出新的算式。',
  ],
  reduce: [
    '約分是分子與分母同除一個相同的數, 你用的是最大公因數嗎?',
    '先求分子與分母的最大公因數。',
    '分子與分母各除以它們的最大公因數, 寫出新分數。',
  ],
  expand: [
    '擴分是分子與分母同乘一個相同的數。',
    '比較兩個分母, 它們相差幾倍?',
    '分母乘了幾倍, 分子就跟著乘幾倍。',
  ],
  gcd_lcm: [
    '因數是能整除這個數的數, 倍數是這個數乘整數得來的。',
    '先把每個數的因數(或倍數)一個一個列出來。',
    '列出所有公因數後, 選最大的那個(或最小的公倍數)。',
  ],
  decimal_addsub: [
    '小數加減最重要的一件事是什麼要對齊?',
    '小數點要對齊, 也就是相同位數對齊再加減。',
    '補 0 讓兩個數的小數位數相同, 再整齊直式計算。',
  ],
  mixed_ops: [
    '四則運算的先後順序還記得嗎?',
    '先算括號裡, 再算乘除, 最後加減。',
    '先把最裡邊的括號算出來, 寫成新的算式。',
  ],
  area: [
    '這個圖形的面積公式還記得嗎?',
    '面積公式是底乘以高再除以 2(三角形)。',
    '把題目的底和高代進公式, 先算乘法部分。',
  ],
  area_cut: [
    '塗色的面積可以用「大矩形 − 挖掉的矩形」來想嗎?',
    '先算外面大長方形的面積, 再算每個挖掉的正方形面積。',
    '大長方形面積減掉所有小正方形面積, 寫成一條算式再算。',
  ],
  area_join: [
    '這個圖形可以拆成幾個長方形?',
    '沿著邊把它切成左、右兩個長方形, 分別算面積。',
    '左邊長方形的面積加右邊長方形的面積, 就得到全部。',
  ],
  area_frame: [
    '外圈的路可以用「外面的大矩形 − 裡面的空白矩形」來想嗎?',
    '先算外邊大長方形的面積, 再算裡面空白的長方形面積。',
    '裡面的長是外長減兩個路寬、寬是外寬減兩個路寬, 兩者相減就是路面積。',
  ],
  solid: [
    '先想想這個立體圖形有幾個面、幾條邊、幾個頂點?',
    '長方體有 6 個面、12 條邊、8 個頂點, 你可以從這個基礎推。',
    '照著圖形一個一個數, 或用公式: 長方體的體積是長×寬×高。',
  ],
  _default: [
    '題目問的是什麼? 先圈出關鍵字。',
    '先把已知的數字標在紙上, 想第一步要算什麼。',
    '照著公式或步驟, 先算出第一小題的中間結果。',
  ],
};

export function hintsFor(problem) {
  const key = problem && GENERIC[problem.hintKey] ? problem.hintKey : '_default';
  const levels = GENERIC[key].slice();
  const answerTokens = collectTokens(problem);
  return levels.map((text, i) => {
    const leaks = answerTokens.some((t) => hasNumberToken(text, t));
    return leaks ? GENERIC._default[i] : text;
  });
}

function collectTokens(problem) {
  const out = [];
  const v = problem && problem.answer;
  if (v && v.den === 1n) out.push(v.num.toString());
  if (v && v.den !== 1n) out.push(`${v.num}/${v.den}`);
  if (problem && typeof problem.answerText === 'string') out.push(problem.answerText);
  return out;
}

function hasNumberToken(text, token) {
  const esc = token.replace(/[.*+?^${}()|[\]\\/]/g, (c) => '\\' + c);
  const re = new RegExp(`(?<![\d./])${esc}(?![\d./])`);
  return re.test(text);
}

export function hintLevels() { return 3; }
