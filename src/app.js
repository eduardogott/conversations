import '@fontsource/big-shoulders-display/700';
import '@fontsource/big-shoulders-display/800';
import '@fontsource-variable/instrument-sans';
import './styles.css';
import WordCloud from 'wordcloud';
import { dailyChart, monthlyChart, hoursChart, weekdayChart, searchChart, destroyAll } from './ui/charts.js';
import {
  renderOverview, renderTalk, renderRhythm, renderReplies, renderTime, renderWords, renderEmojis, renderGroup,
  renderSearchShell, renderSearchResult, renderOnThisDayShell, renderOnThisDay, renderCardsShell,
} from './ui/render.js';
import { drawCards, downloadAll } from './ui/cards.js';
import { cssVar } from './ui/colors.js';
import { esc, num, dateShort, dateFull, isoDay, parseIsoDay } from './ui/format.js';

const PLATFORMS = {
  whatsapp: { brand: 'WhatsWrapped', path: 'whatsapp' },
  telegram: { brand: 'TeleWrapped', path: 'telegram' },
};
const platform = document.body.dataset.platform;
const P = PLATFORMS[platform];
const $ = (sel) => document.querySelector(sel);

// ---------- worker ----------
const worker = new Worker(new URL('./core/worker.js', import.meta.url), { type: 'module' });
let seq = 0;
const pending = new Map();
worker.onmessage = (e) => {
  const { id, ok, error, ...rest } = e.data;
  const p = pending.get(id);
  if (!p) return;
  pending.delete(id);
  ok ? p.resolve(rest) : p.reject(new Error(error));
};
function ask(type, payload = {}, transfer = []) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, type, ...payload }, transfer);
  });
}

// ---------- state ----------
const state = { meta: null, stats: null, range: {}, mode: 'all', year: null, cards: [], fileName: null };

function setPhase(phase) {
  document.body.dataset.phase = phase;
}
function showError(msg) {
  const el = $('#error');
  el.textContent = msg;
  el.hidden = !msg;
  if (msg) el.focus();
}

// ---------- input ----------
const textarea = $('#paste');
const fileInput = $('#file');
let droppedFile = null;

fileInput.addEventListener('change', () => {
  droppedFile = fileInput.files[0] || null;
  updateFileLabel();
});
const composer = $('#composer');
['dragenter', 'dragover'].forEach((ev) =>
  composer.addEventListener(ev, (e) => {
    e.preventDefault();
    composer.classList.add('is-drag');
  })
);
['dragleave', 'drop'].forEach((ev) => composer.addEventListener(ev, () => composer.classList.remove('is-drag')));
composer.addEventListener('drop', (e) => {
  e.preventDefault();
  droppedFile = e.dataTransfer.files[0] || null;
  updateFileLabel();
});
function updateFileLabel() {
  const el = $('#file-name');
  if (droppedFile) {
    el.innerHTML = `<strong>${esc(droppedFile.name)}</strong> is ready. <button type="button" class="link" id="clear-file">Remove</button>`;
    $('#clear-file').addEventListener('click', () => {
      droppedFile = null;
      fileInput.value = '';
      updateFileLabel();
    });
    textarea.disabled = true;
  } else {
    el.textContent = '';
    textarea.disabled = false;
  }
}

$('#input-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  showError('');
  const text = textarea.value;
  if (!droppedFile && !text.trim()) {
    showError(platform === 'whatsapp' ? 'Paste the chat text or choose the exported file first.' : 'Paste the JSON or choose result.json first.');
    return;
  }
  setPhase('loading');
  try {
    let res;
    if (droppedFile) {
      const buf = await droppedFile.arrayBuffer();
      state.fileName = droppedFile.name;
      res = await ask('load', { platform, bytes: buf, fileName: droppedFile.name }, [buf]);
    } else {
      state.fileName = null;
      res = await ask('load', { platform, text });
    }
    if (res.type === 'chooseChat') return chooseChat(res.chats);
    onReady(res);
  } catch (err) {
    setPhase('start');
    showError(err.message);
  }
});

function chooseChat(chats) {
  setPhase('choose');
  const list = $('#chat-list');
  list.innerHTML = chats
    .map((c) => `<li><button type="button" data-i="${c.index}"><span>${esc(c.name)}</span><small>${num(c.count)} messages</small></button></li>`)
    .join('');
  list.querySelectorAll('button').forEach((b) =>
    b.addEventListener('click', async () => {
      setPhase('loading');
      try {
        onReady(await ask('chooseChat', { index: +b.dataset.i }));
      } catch (err) {
        setPhase('start');
        showError(err.message);
      }
    })
  );
  list.querySelector('button')?.focus();
}

// ---------- period ----------
function periodLabel() {
  const m = state.meta;
  if (state.mode === 'year') return `${state.year} Wrapped`;
  if (state.mode === 'custom') return `${dateFull(state.range.from)} to ${dateFull(state.range.to)}`;
  return `All history, ${dateShort(m.firstTs)} to ${dateShort(m.lastTs)}`;
}
function wrappedTitle() {
  if (state.mode === 'year') return `${state.year} Wrapped`;
  if (state.mode === 'custom') return `Wrapped: ${dateShort(state.range.from)} to ${dateShort(state.range.to)}`;
  return 'All-time Wrapped';
}

function setupPeriod() {
  const m = state.meta;
  const years = m.years;
  const sel = $('#period-year');
  sel.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join('');
  sel.value = years.at(-1);
  const minIso = isoDay(m.firstTs);
  const maxIso = isoDay(m.lastTs);
  const from = $('#period-from');
  const to = $('#period-to');
  for (const inp of [from, to]) {
    inp.min = minIso;
    inp.max = maxIso;
  }
  from.value = minIso;
  to.value = maxIso;
  setMode('all', false);
}

function setMode(mode, apply = true) {
  state.mode = mode;
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  $('#period-year-wrap').hidden = mode !== 'year';
  $('#period-custom').hidden = mode !== 'custom';
  if (!apply) return;
  if (mode === 'all') applyRange({});
  if (mode === 'year') applyYear();
  if (mode === 'custom') $('#period-from').focus();
}
function applyYear() {
  state.year = +$('#period-year').value;
  applyRange({ from: Date.UTC(state.year, 0, 1), to: Date.UTC(state.year, 11, 31) });
}

document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$('#period-year').addEventListener('change', applyYear);
$('#period-custom').addEventListener('submit', (e) => {
  e.preventDefault();
  let from = parseIsoDay($('#period-from').value);
  let to = parseIsoDay($('#period-to').value);
  if (from == null || to == null) return;
  if (from > to) [from, to] = [to, from];
  applyRange({ from, to });
});

async function applyRange(range) {
  state.range = range;
  $('#results').setAttribute('aria-busy', 'true');
  const res = await ask('range', { range });
  state.stats = res.stats;
  renderAll();
  $('#results').setAttribute('aria-busy', 'false');
  const q = $('#search-q')?.value;
  if (q) runSearch(q);
}

// ---------- results ----------
function onReady(res) {
  state.meta = res.meta;
  state.stats = res.stats;
  state.range = {};
  setupPeriod();
  const title = res.meta.title || chatNameFromPeople(res.meta);
  $('#chat-title').textContent = title;
  $('#static').innerHTML = renderSearchShell() + renderOnThisDayShell(isoDay(todayUtc())) + renderCardsShell();
  bindStatic();
  setPhase('results');
  renderAll();
  runOnThisDay();
  $('#results-top').scrollIntoView();
  $('#chat-title').focus();
}

function chatNameFromPeople(meta) {
  const names = meta.participants.slice(0, 2).map((p) => p.name.split(' ')[0]);
  if (meta.participants.length <= 2) return names.join(' and ');
  return `Chat with ${names.join(', ')} and ${meta.participants.length - 2} more`;
}

function todayUtc() {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
}

function renderAll() {
  const s = state.stats;
  destroyAll();
  $('#period-label').textContent = periodLabel();
  if (s.empty) {
    $('#dyn').innerHTML = `<section class="sec"><p class="empty">No messages between these dates. The chat runs from ${dateFull(state.meta.firstTs)} to ${dateFull(state.meta.lastTs)}.</p></section>`;
    $('#cards').innerHTML = '';
    return;
  }
  const ctx = { periodLabel: periodLabel() };
  $('#dyn').innerHTML = [
    renderOverview(s, ctx), renderTalk(s), renderRhythm(s), renderReplies(s), renderTime(s), renderWords(s), renderEmojis(s), renderGroup(s),
  ].join('');
  $('#nav-group').hidden = !s.isGroup;
  dailyChart('c-daily', s.daily);
  hoursChart('c-hours', s.hours);
  weekdayChart('c-week', s.weekdays);
  monthlyChart('c-month', s.monthly, s.people);
  drawCloud(s.cloud);
  bindTabs($('#dyn'));
  drawCards($('#cards'), s, {
    brandName: P.brand,
    chatName: $('#chat-title').textContent,
    wrappedTitle: wrappedTitle(),
    footer: `wrapped.gttr.com.br/${P.path}`,
    fileBase: `${P.path}-wrapped`,
  }).then((cards) => (state.cards = cards));
}

function drawCloud(words) {
  const canvas = $('#c-cloud');
  if (!canvas || !words.length || !WordCloud.isSupported) return;
  const box = canvas.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = box.clientWidth;
  const h = Math.max(280, Math.min(460, w * 0.55));
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  const max = words[0][1];
  const colors = [cssVar('--brand'), cssVar('--ink'), cssVar('--ink-2')];
  WordCloud(canvas, {
    list: words.map(([t, c]) => [t, c]),
    weightFactor: (c) => (8 + 52 * Math.sqrt(c / max)) * dpr * (w < 500 ? 0.65 : 1),
    fontFamily: getComputedStyle(document.body).fontFamily,
    fontWeight: 600,
    color: (word, weight, fontSize) => colors[fontSize > 34 * dpr ? 0 : word.length % 2 ? 1 : 2],
    backgroundColor: 'transparent',
    rotateRatio: 0,
    gridSize: Math.round(6 * dpr),
    shuffle: false,
    drawOutOfBound: false,
    shrinkToFit: true,
  });
}

function bindTabs(root) {
  root.querySelectorAll('[data-tabs]').forEach((wrap) => {
    const tabs = [...wrap.querySelectorAll('[role=tab]')];
    const select = (t) => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute('aria-selected', String(on));
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
      });
      t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') select(tabs[(i + 1) % tabs.length]);
        if (e.key === 'ArrowLeft') select(tabs[(i - 1 + tabs.length) % tabs.length]);
      });
    });
  });
}

async function runSearch(q) {
  const res = await ask('search', { query: q, range: state.range });
  const out = $('#search-out');
  out.innerHTML = renderSearchResult(res.result);
  if (res.result?.total) searchChart('c-search', res.result.byMonth);
}

async function runOnThisDay() {
  const d = parseIsoDay($('#otd-date').value) ?? todayUtc();
  const dt = new Date(d);
  const month = dt.getUTCMonth() + 1;
  const day = dt.getUTCDate();
  const res = await ask('onThisDay', { month, day });
  $('#otd-out').innerHTML = renderOnThisDay(res.result, month, day);
}

function bindStatic() {
  $('#search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('#search-q').value.trim();
    if (q) runSearch(q);
  });
  $('#otd-form').addEventListener('submit', (e) => {
    e.preventDefault();
    runOnThisDay();
  });
  $('#cards-all').addEventListener('click', () => downloadAll(state.cards));
}

$('#restart').addEventListener('click', () => {
  destroyAll();
  textarea.value = '';
  droppedFile = null;
  fileInput.value = '';
  updateFileLabel();
  $('#dyn').innerHTML = '';
  $('#static').innerHTML = '';
  state.meta = null;
  setPhase('start');
  window.scrollTo(0, 0);
  textarea.focus();
});

// Charts and the word cloud read colors when drawn, so draw them again in the new theme.
document.addEventListener('themechange', () => {
  if (!state.stats) return;
  renderAll();
  const q = $('#search-q')?.value;
  if (q) runSearch(q);
});

setPhase('start');
