import { personColor, cssVar } from './colors.js';
import { num, pct, duration, dateFull, hourLabel, WEEKDAYS } from './format.js';

const W = 1080;
const H = 1920;
const DISPLAY = '"Big Shoulders Display", "Arial Narrow", sans-serif';
const BODY = '"Instrument Sans Variable", system-ui, sans-serif';

function fit(ctx, text, maxWidth, size, weight, family, min = 40) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > min) {
    s -= 4;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

function truncate(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > maxWidth) t = t.slice(0, -1);
  return t + '…';
}

function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** A chat bubble with a tail on the bottom left. */
function bubblePath(ctx, x, y, w, h, r = 48) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.lineTo(x + 24, y + h);
  ctx.lineTo(x - 18, y + h + 34);
  ctx.lineTo(x, y + h - 30);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function frame(ctx, theme, kicker, footer) {
  ctx.fillStyle = theme.brand;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = theme.onBrand;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 64px ${DISPLAY}`;
  ctx.fillText(theme.name, 90, 170);
  ctx.font = `500 36px ${BODY}`;
  ctx.globalAlpha = 0.78;
  ctx.fillText(truncate(ctx, kicker, W - 180), 90, 230);
  ctx.globalAlpha = 0.6;
  ctx.font = `500 30px ${BODY}`;
  ctx.fillText(footer, 90, H - 90);
  ctx.globalAlpha = 1;
}

function heading(ctx, theme, text, y) {
  ctx.fillStyle = theme.onBrand;
  const s = fit(ctx, text, W - 180, 120, 800, DISPLAY, 70);
  const lines = wrap(ctx, text, W - 180);
  lines.forEach((l, i) => ctx.fillText(l, 90, y + i * s * 1.06));
  return y + lines.length * s * 1.06;
}

function personRows(ctx, theme, rows, y) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  rows.forEach((r, i) => {
    const top = y + i * 150;
    ctx.fillStyle = theme.onBrand;
    ctx.font = `600 44px ${BODY}`;
    ctx.fillText(truncate(ctx, r.name, 620), 90, top);
    ctx.textAlign = 'right';
    ctx.font = `800 64px ${DISPLAY}`;
    ctx.fillText(r.label, W - 90, top + 4);
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.track;
    roundRect(ctx, 90, top + 30, W - 180, 22, 11);
    ctx.fillStyle = r.color;
    roundRect(ctx, 90, top + 30, Math.max(22, ((W - 180) * r.value) / max), 22, 11);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function bigBubble(ctx, theme, y, h, draw) {
  ctx.fillStyle = theme.bubble;
  bubblePath(ctx, 90, y, W - 180, h);
  ctx.fill();
  ctx.fillStyle = theme.ink;
  draw(y);
}

function cardIntro(ctx, s, theme, ctxInfo) {
  frame(ctx, theme, ctxInfo.chatName, ctxInfo.footer);
  heading(ctx, theme, ctxInfo.wrappedTitle, 520);
  bigBubble(ctx, theme, 760, 560, (y) => {
    const n = num(s.overview.totalMessages);
    const size = fit(ctx, n, W - 300, 300, 800, DISPLAY, 120);
    ctx.fillText(n, 150, y + 80 + size * 0.8);
    ctx.font = `600 52px ${BODY}`;
    ctx.fillText('messages', 150, y + 470);
  });
  ctx.fillStyle = theme.onBrand;
  ctx.font = `500 44px ${BODY}`;
  const line = `${num(s.overview.totalWords)} words over ${num(s.overview.activeDays)} days`;
  wrap(ctx, line, W - 180).forEach((l, i) => ctx.fillText(l, 90, 1500 + i * 60));
}

function cardTalkers(ctx, s, theme, info) {
  frame(ctx, theme, info.chatName, info.footer);
  const y = heading(ctx, theme, s.people.length > 1 ? `${s.people[0].name.split(' ')[0]} talked the most` : 'Who talked', 440);
  personRows(ctx, theme, s.people.slice(0, 6).map((p) => ({ name: p.name, value: p.messages, label: pct(p.share), color: personColor(p.color) })), y + 160);
}

function cardWords(ctx, s, theme, info) {
  frame(ctx, theme, info.chatName, info.footer);
  heading(ctx, theme, 'Your words', 440);
  const list = s.words.slice(0, 5);
  list.forEach(([w, c], i) => {
    const top = 680 + i * 190;
    ctx.fillStyle = theme.onBrand;
    ctx.globalAlpha = 0.55;
    ctx.font = `800 64px ${DISPLAY}`;
    ctx.fillText(String(i + 1), 90, top);
    ctx.globalAlpha = 1;
    fit(ctx, w, 620, 120, 800, DISPLAY, 60);
    ctx.fillText(truncate(ctx, w, 640), 180, top + 6);
    ctx.font = `500 38px ${BODY}`;
    ctx.textAlign = 'right';
    ctx.fillText(num(c), W - 90, top);
    ctx.textAlign = 'left';
  });
  if (s.bigrams[0]) {
    ctx.font = `500 40px ${BODY}`;
    ctx.fillText(truncate(ctx, `Favorite phrase: “${s.bigrams[0][0]}”`, W - 180), 90, 1680);
  }
}

function cardEmojis(ctx, s, theme, info) {
  frame(ctx, theme, info.chatName, info.footer);
  heading(ctx, theme, 'Top emojis', 440);
  const list = s.emojis.slice(0, 5);
  if (!list.length) return;
  bigBubble(ctx, theme, 620, 520, (y) => {
    ctx.font = `300px ${BODY}`;
    ctx.textAlign = 'center';
    ctx.fillText(list[0][0], W / 2, y + 360);
    ctx.font = `600 48px ${BODY}`;
    ctx.fillText(`${num(list[0][1])} times`, W / 2, y + 460);
    ctx.textAlign = 'left';
  });
  list.slice(1).forEach(([e, c], i) => {
    const x = 90 + i * 230;
    ctx.fillStyle = theme.onBrand;
    ctx.font = `130px ${BODY}`;
    ctx.fillText(e, x, 1440);
    ctx.font = `600 40px ${BODY}`;
    ctx.fillText(num(c), x, 1520);
  });
}

function cardTime(ctx, s, theme, info) {
  frame(ctx, theme, info.chatName, info.footer);
  const peakHour = s.hours.indexOf(Math.max(...s.hours));
  const peakDay = s.weekdays.indexOf(Math.max(...s.weekdays));
  const y = heading(ctx, theme, `Peak time: ${WEEKDAYS[peakDay]}s at ${hourLabel(peakHour)}`, 440);
  const facts = [
    [num(s.busiestDay.count), `messages on ${dateFull(s.busiestDay.day)}, the busiest day`],
    [num(s.streak.len), 'days in a row talking'],
  ];
  const owl = [...s.people].filter((p) => p.messages >= 20).sort((a, b) => b.nightPct - a.nightPct)[0];
  if (owl && owl.nightPct > 0) facts.push([pct(owl.nightPct), `of ${owl.name.split(' ')[0]}'s messages are sent after midnight`]);
  facts.forEach(([big, small], i) => {
    const top = y + 220 + i * 330;
    ctx.fillStyle = theme.onBrand;
    ctx.font = `800 170px ${DISPLAY}`;
    ctx.fillText(big, 90, top);
    ctx.font = `500 42px ${BODY}`;
    wrap(ctx, small, W - 180).forEach((l, j) => ctx.fillText(l, 90, top + 70 + j * 54));
  });
}

function cardReplies(ctx, s, theme, info) {
  frame(ctx, theme, info.chatName, info.footer);
  const fast = s.fastest;
  const starter = [...s.people].sort((a, b) => b.starts - a.starts)[0];
  const y = heading(ctx, theme, fast ? `${fast.name.split(' ')[0]} replies fastest` : 'Conversation habits', 440);
  const facts = [];
  if (fast) facts.push([duration(fast.replyMedian), `typical reply time for ${fast.name}`]);
  if (starter && s.people.length > 1) facts.push([pct(starter.startsPct), `of conversations are started by ${starter.name}`]);
  facts.push([num(s.maxBurst.len), `messages in a row from ${s.maxBurst.name}, the record`]);
  facts.forEach(([big, small], i) => {
    const top = y + 220 + i * 330;
    ctx.fillStyle = theme.onBrand;
    fit(ctx, big, W - 180, 170, 800, DISPLAY, 90);
    ctx.fillText(big, 90, top);
    ctx.font = `500 42px ${BODY}`;
    wrap(ctx, small, W - 180).forEach((l, j) => ctx.fillText(l, 90, top + 70 + j * 54));
  });
}

const CARDS = [
  ['intro', 'Overview', cardIntro],
  ['talkers', 'Who talked most', cardTalkers],
  ['words', 'Top words', cardWords],
  ['emojis', 'Top emojis', cardEmojis],
  ['time', 'Peak time', cardTime],
  ['replies', 'Replies', cardReplies],
];

export async function drawCards(container, stats, info) {
  await Promise.all([
    document.fonts.load(`800 64px "Big Shoulders Display"`),
    document.fonts.load(`500 36px "Instrument Sans Variable"`),
  ]).catch(() => {});
  const theme = {
    name: info.brandName,
    brand: cssVar('--card-bg'),
    onBrand: cssVar('--card-ink'),
    bubble: cssVar('--bubble-out'),
    ink: cssVar('--ink'),
    track: 'rgba(255,255,255,0.18)',
  };
  container.innerHTML = '';
  const out = [];
  for (const [key, label, draw] of CARDS) {
    if (key === 'emojis' && !stats.emojis.length) continue;
    if (key === 'words' && !stats.words.length) continue;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    draw(ctx, stats, theme, info);
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${label} card`);
    const fig = document.createElement('figure');
    fig.className = 'card';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = navigator.canShare ? 'Share' : 'Download';
    btn.addEventListener('click', () => shareCanvas(canvas, `${info.fileBase}-${key}.png`));
    const cap = document.createElement('figcaption');
    cap.textContent = label;
    cap.append(btn);
    fig.append(canvas, cap);
    container.append(fig);
    out.push({ canvas, name: `${info.fileBase}-${key}.png` });
  }
  return out;
}

const toBlob = (canvas) => new Promise((r) => canvas.toBlob(r, 'image/png'));

export async function shareCanvas(canvas, name) {
  const blob = await toBlob(canvas);
  const file = new File([blob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e?.name === 'AbortError') return;
    }
  }
  download(blob, name);
}

export async function downloadAll(cards) {
  for (const c of cards) {
    download(await toBlob(c.canvas), c.name);
    await new Promise((r) => setTimeout(r, 250));
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
