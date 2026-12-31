// 練習模式狀態機與全站接線。狀態只能經 transition() 合法遷移(規格 PracticeState)。
import { CellBoard } from './board.js';
import * as recognize from './recognize.js';
import { allUnits, allTopics, makeProblem, makeRng } from './registry.js';
import { hintsFor } from './hints.js';
import { grade, processSteps } from './grade.js';
import { toDisplay } from './value.js';
import { loadProgress, recordAnswer } from './storage.js';
import { initExamPanel, renderFigureSvg } from './exam.js';
import { initVisual } from './visual.js';

const TRANSITIONS = {
  idle: ['presenting'],
  presenting: ['writing'],
  writing: ['checking', 'presenting'],
  checking: ['correct', 'wrong', 'writing'],
  correct: ['presenting'],
  wrong: ['checking', 'writing', 'presenting', 'shown'],
  shown: ['presenting', 'writing'],
};

const $ = (sel) => document.querySelector(sel);
const els = {};
let state = 'idle';
const stateLog = [];

function transition(to) {
  if (!TRANSITIONS[state] || !TRANSITIONS[state].includes(to)) {
    els.practice.dataset.illegal = `${state}->${to}`;
    return false;
  }
  delete els.practice.dataset.illegal;
  state = to;
  stateLog.push(to);
  els.practice.dataset.state = to;
  return true;
}

let topic = null, problem = null, hintLevel = 0, rngCounter = 1;
let board = null;

function renderProblemFigure() {
  if (!els.problemFigure) return;
  els.problemFigure.innerHTML = '';
  if (!problem || !problem.figure) return;
  const el = renderFigureSvg(problem.figure);
  if (el && !el.dataset?.unsupported) els.problemFigure.appendChild(el);
  els.problemFigure.hidden = !el;
}

function newProblem() {
  if (!topic) return;
  problem = makeProblem(topic, makeRng(Date.now() + (rngCounter++) * 7919));
  els.problemText.textContent = problem.prompt;
  els.problemAnswerText.hidden = true;
  board.clearAll();
  renderProblemFigure();
  hintLevel = 0;
  els.hint.hidden = true; els.hint.textContent = ''; delete els.hint.dataset.level;
  els.process.innerHTML = '';
  els.candidates.innerHTML = '';
  delete els.feedback.dataset.verdict; els.feedback.textContent = '';
  transition('presenting');
  transition('writing');
}

function renderTopics() {
  els.unitGrid.innerHTML = '';
  for (const u of allUnits()) {
    const b = document.createElement('button');
    b.className = 'unit-btn';
    b.textContent = u.name;
    b.dataset.unit = String(u.unit);
    b.disabled = !u.built;
    b.onclick = () => renderTopicCards(u.unit);
    els.unitGrid.appendChild(b);
  }
}

function renderTopicCards(unit) {
  els.topicGrid.innerHTML = '';
  for (const t of allTopics().filter((t) => t.unit === unit && t.built)) {
    const b = document.createElement('button');
    b.className = 'topic-card';
    b.dataset.topicId = t.id;
    b.textContent = t.name;
    b.onclick = () => {
      topic = t;
      for (const el of els.topicGrid.children) el.classList.toggle('selected', el.dataset.topicId === t.id);
      newProblem();
    };
    els.topicGrid.appendChild(b);
  }
}

async function commitPendingCells() {
  const pending = [];
  for (let i = 0; i < board.rows * board.cols; i++) {
    if (!board.committedSymbol(i) && board.strokesOf(i).length) pending.push(i);
  }
  const low = [];
  for (const i of pending) {
    const r = await recognize.recognizeStrokes(board.strokesOf(i), null);
    // 信心不足不硬提交:留筆畫讓學生用文字修正或重寫,避免把辨識垃圾寫進算式
    if (r && r.symbol.ch !== '?' && (r.symbol.conf ?? 1) >= 0.5) board.commitSymbol(i, r.symbol);
    else low.push(i);
  }
  return low;
}

async function showCandidatesFor(idx) {
  const strokes = board.strokesOf(idx);
  if (!strokes.length) { els.candidates.innerHTML = ''; return; }
  const r = await recognize.recognizeStrokes(strokes, null);
  els.candidates.innerHTML = '';
  const cands = r ? r.top3 : [];
  for (const c of cands) {
    if (c.ch === '?') continue;
    const b = document.createElement('button');
    b.className = 'candidate';
    b.dataset.ch = c.ch;
    b.dataset.idx = String(idx);
    b.textContent = `${c.ch} ${(c.conf * 100).toFixed(0)}%`;
    b.onclick = () => { board.commitSymbol(idx, { ch: c.ch, source: 'palette' }); els.candidates.innerHTML = ''; };
    els.candidates.appendChild(b);
  }
}

let recogTimer = null;
function onBoardChange() {
  clearTimeout(recogTimer);
  recogTimer = setTimeout(() => showCandidatesFor(board.activeCell), 250);
}

// 多列判卷: 每列一道算式(可含 = 段), 列與列之間視為等值連續步驟。
// 回傳 {text, segRow: seg索引→列號, blankRow} 或 null(全空)。
function collectRows() {
  const rowsT = board.rowsTexts();
  let first = -1, last = -1;
  for (let r = 0; r < rowsT.length; r++) {
    if (rowsT[r] !== '') { if (first === -1) first = r; last = r; }
  }
  if (first === -1) return null;
  for (let r = first; r <= last; r++) {
    if (rowsT[r] === '') return { blankRow: r };
  }
  const segs = [];
  const segRow = [];
  for (let r = first; r <= last; r++) {
    const parts = rowsT[r].split('=');
    // 列尾寫了等號但沒得數(如 '24×3=') 且下一列有內容: 視為跨列連續步驟
    for (let i = 0; i < parts.length; i++) {
      const isLastSeg = i === parts.length - 1;
      if (isLastSeg && parts[i] === '' && r < last) continue;
      segs.push(parts[i]);
      segRow.push(r + 1);
    }
  }
  return { text: segs.join('='), segRow };
}

async function check() {
  if (!problem) return;
  if (state === 'correct' || state === 'shown') return;
  transition('checking');
  const low = await commitPendingCells();
  if (low.length) {
    els.feedback.textContent = `有 ${low.length} 處筆畫辨識失敗,先沒有批改。請按「文字修正」確認,或點該格清空重寫。`;
    els.feedback.dataset.verdict = 'incomplete';
    transition('writing');
    return;
  }
  const collected = collectRows();
  if (!collected) {
    els.feedback.textContent = '還沒有寫喔,先在格子板寫算式。';
    els.feedback.dataset.verdict = 'incomplete';
    transition('writing');
    return;
  }
  if (collected.blankRow !== undefined) {
    els.feedback.textContent = `第 ${collected.blankRow + 1} 行是空的,中間不要留空行。`;
    els.feedback.dataset.verdict = 'incomplete';
    transition('writing');
    return;
  }
  const result = grade(collected.text, problem.answer);
  if (result.verdict === 'wrong' && result.badStep != null && collected.segRow[result.badStep]) {
    result.badRow = collected.segRow[result.badStep];
  }
  els.feedback.textContent = feedbackText(result);
  els.feedback.dataset.verdict = result.verdict;
  if (result.verdict === 'correct') {
    transition('correct');
    recordAnswer(topic.id, true);
  } else if (result.verdict === 'wrong') {
    transition('wrong');
    recordAnswer(topic.id, false);
  } else {
    transition('writing');
  }
}

function feedbackText(result) {
  if (result.verdict === 'correct') return `答對了!是 ${toDisplay(problem.answer)}${result.note ? `(${result.note})` : ''}`;
  if (result.verdict === 'wrong') {
    if (result.badRow != null) return `第 ${result.badRow} 行的算式不對,其他行再檢查一次。`;
    if (result.reason === 'step_mismatch') return `第 ${result.badStep} 步不對,其他步驟再檢查一次。`;
    return '得數不對,想一想再試。';
  }
  if (result.verdict === 'incomplete') return '還沒有寫完整喔,補上得數再檢查。';
  return `這個算式寫法不對(${reasonLabel(result.reason)}),修正後再試。`;
}

function reasonLabel(code) {
  return { illegal: '有不支援的符號', divzero: '不可以除以 0', negative: '五年級還沒有負數', number: '數字寫法不對',
    paren: '括號沒有成對', unexpected: '符號位置不對', unexpected_end: '算式沒寫完', empty: '是空的',
    empty_segment: '有空的段落', missing_answer: '等號後面沒写得數' }[code] || code;
}

function hint() {
  if (!problem || state !== 'wrong') return;
  hintLevel = Math.min(3, hintLevel + 1);
  const hints = hintsFor(problem);
  els.hint.textContent = hints[hintLevel - 1];
  els.hint.dataset.level = String(hintLevel);
  els.hint.hidden = false;
  if (hintLevel === 3) els.process.hidden = false;
}

function studentJoinedText() {
  const collected = collectRows();
  return collected ? collected.text.replace(/\?/g, '') : '';
}

function showProcess() {
  if (!problem) return;
  const studentText = studentJoinedText();
  const mine = processSteps(studentText || problem.solution);
  els.process.innerHTML = '';
  const ul = document.createElement('ul');
  if (!mine.error) {
    for (const s of mine.steps) {
      const li = document.createElement('li');
      li.textContent = s.text;
      ul.appendChild(li);
    }
    const li = document.createElement('li');
    li.className = 'final';
    li.textContent = `答案:${toDisplay(problem.answer)}`;
    ul.appendChild(li);
  }
  els.process.appendChild(ul);
  els.process.hidden = false;
  transition('shown');
}

function setupPalette() {
  for (const ch of ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '−', '×', '÷', '=', '.', '(', ')']) {
    const b = document.createElement('button');
    b.className = 'symbol-key';
    b.dataset.ch = ch;
    b.textContent = ch;
    b.onclick = () => {
      const idx = board.nextEmptyInRow(board.activeRow);
      if (idx >= 0) board.commitSymbol(idx, { ch, source: 'palette' });
    };
    els.palette.appendChild(b);
  }
}

function setupEdit() {
  els['btn-edit'].onclick = () => {
    els.cellEdit.hidden = false;
    els['btn-edit-ok'].hidden = false;
    els.cellEdit.value = '';
    els.cellEdit.focus();
  };
  els['btn-edit-ok'].onclick = () => {
    const v = els.cellEdit.value.trim();
    els.cellEdit.hidden = true;
    els['btn-edit-ok'].hidden = true;
    if (!v) return;
    let idx = board.nextEmptyInRow(board.activeRow);
    if (idx === -1) {
      idx = board.rows * board.cols - 1;
      for (let i = 0; i < board.rows * board.cols; i++) {
        const s = board.committedSymbol(i);
        if (s && s.source === 'edit') { idx = i; break; }
      }
    }
    board.commitSymbol(idx, { ch: v.slice(-1), source: 'edit' });
    els.board.dispatchEvent(new Event('board:changed'));
  };
}

async function boot() {
  els.practice = $('#practice');
  els.unitGrid = $('#unit-grid');
  els.topicGrid = $('#topic-grid');
  els.problemText = $('#problem-text');
  els.problemAnswerText = $('#problem-answer-text');
  els.problemFigure = $('#problem-figure');
  els.board = $('#board');
  els.candidates = $('#candidates');
  els.palette = $('#palette');
  els.feedback = $('#feedback');
  els.hint = $('#hint');
  els.process = $('#process');
  els.cellEdit = $('#cell-edit');
  for (const id of ['btn-check', 'btn-hint', 'btn-next', 'btn-clear', 'btn-new', 'btn-edit', 'btn-edit-ok',
    'btn-show-answer', 'tab-practice', 'tab-exam', 'tab-visual', 'model-status']) els[id] = $(`#${id}`);
  board = new CellBoard(els.board, { rows: 4, cols: 20, onChange: onBoardChange });

  els['btn-check'].onclick = check;
  els['btn-hint'].onclick = hint;
  els['btn-next'].onclick = newProblem;
  els['btn-clear'].onclick = () => board.clearAll();
  els['btn-new'].onclick = newProblem;
  els['btn-show-answer'].onclick = () => {
    if (!problem) return;
    els.problemAnswerText.textContent = `正解:${toDisplay(problem.answer)}`;
    els.problemAnswerText.hidden = false;
  };
  setupPalette();
  setupEdit();
  renderTopics();

  els['tab-practice'].onclick = () => showPanel('practice');
  els['tab-exam'].onclick = () => showPanel('exam');
  els['tab-visual'].onclick = () => showPanel('visual');

  initExamPanel({
    allUnits, allTopics, makeProblem, makeRng, grade, toDisplay, CellBoard,
    recognizeStrokes: (s) => recognize.recognizeStrokes(s, null),
    loadProgress, recordAnswer,
  });
  initVisual({ makeRng });

  const status = $('#model-status');
  status.dataset.state = 'loading';
  await recognize.loadModel((s) => { status.dataset.state = s; });
  document.body.dataset.ready = '1';
}

function showPanel(name) {
  for (const p of ['practice', 'exam', 'visual']) {
    $(`#panel-${p}`).hidden = p !== name;
  }
}

// 靜態 module script 通常在 DCL 前執行;但 CDN 慢速分塊(如 GitHub Pages)可能讓事件先觸發,
// 故兩種時序都要能啟動。
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
