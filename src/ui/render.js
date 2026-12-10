import { personColor } from './colors.js';
import {
  num, num1, pct, esc, duration, dateFull, dateShort, dayMonth, weekday, time, hourLabel, WEEKDAYS, plural,
} from './format.js';

const dot = (color) => `<span class="dot" style="--c:${personColor(color)}" aria-hidden="true"></span>`;
const who = (p) => `<span class="who">${dot(p.color)}${esc(p.name)}</span>`;
const first = (name) => esc(String(name).split(/\s+/)[0]);

function section(id, title, lede, body) {
  return `<section class="sec" id="${id}" aria-labelledby="${id}-h">
    <header class="sec-head"><h2 id="${id}-h">${title}</h2>${lede ? `<p class="lede">${lede}</p>` : ''}</header>
    ${body}
  </section>`;
}

/** Horizontal bars with the name and the value written out, so color is never the only label. */
function barList(items, { max, valueLabel, reverse = false } = {}) {
  const m = max ?? Math.max(...items.map((i) => i.value), 0);
  return `<ol class="bars${reverse ? ' bars-rev' : ''}">${items
    .map(
      (i) => `<li>
      <span class="bars-name">${dot(i.color)}${esc(i.name)}</span>
      <span class="bars-track"><span class="bars-fill" style="--w:${m ? (i.value / m) * 100 : 0}%;--c:${personColor(i.color)}"></span></span>
      <span class="bars-val">${valueLabel ? valueLabel(i) : num(i.value)}</span>
    </li>`
    )
    .join('')}</ol>`;
}

function bubble(m, { long = false } = {}) {
  const text = m.text || (m.kind === 'media' ? `[${m.media || 'media'}]` : '');
  const clipped = long && text.length > 900;
  return `<figure class="bubble" style="--c:${personColor(m.color)}">
    <figcaption>${esc(m.sender ?? m.name)}<time>${dateShort(m.ts)}, ${time(m.ts)}</time></figcaption>
    ${clipped
      ? `<details><summary><p>${esc(text.slice(0, 900))}…</p><span class="more">Show the whole message</span></summary><p>${esc(text.slice(900))}</p></details>`
      : `<p>${esc(text)}</p>`}
  </figure>`;
}

function limitRows(rows, n = 12) {
  if (rows.length <= n) return rows.join('');
  return rows.slice(0, n).join('') + `<tr class="more-row"><td colspan="20"><details><summary>Show ${rows.length - n} more people</summary><table class="t"><tbody>${rows.slice(n).join('')}</tbody></table></details></td></tr>`;
}

function stat(value, label) {
  return `<div class="stat"><dt>${label}</dt><dd>${value}</dd></div>`;
}

export function renderOverview(s, ctx) {
  const o = s.overview;
  const names = s.people.slice(0, 3).map((p) => first(p.name));
  const between = s.people.length === 2 ? `${names[0]} and ${names[1]}` : `${num(s.people.length)} people`;
  return `<section class="sec sec-hero" id="overview" aria-labelledby="overview-h">
    <p class="period-line">${esc(ctx.periodLabel)}</p>
    <h2 id="overview-h" class="mega"><span class="mega-num">${num(o.totalMessages)}</span><span class="mega-text">messages between ${between}.</span></h2>
    <dl class="stats">
      ${stat(num(o.totalWords), 'Words')}
      ${stat(num(o.spanDays), 'Days covered')}
      ${stat(`${num(o.activeDays)} <small>(${pct(o.activeDays / o.spanDays)})</small>`, 'Days with messages')}
      ${stat(num(o.conversations), 'Conversations')}
      ${stat(num(o.totalMedia), 'Photos, videos, audios and files')}
      ${stat(num(o.totalEmojis), 'Emojis')}
      ${stat(dateFull(o.firstTs), 'First message')}
      ${stat(dateFull(o.lastTs), 'Last message')}
    </dl>
    <p class="note">A conversation starts after 4 hours or more without messages.</p>
  </section>`;
}

export function renderTalk(s) {
  const top = s.people[0];
  const items = s.people.slice(0, 15).map((p) => ({ ...p, value: p.messages }));
  const rows = s.people.map(
    (p) => `<tr><th scope="row">${who(p)}</th><td>${num(p.messages)}</td><td>${pct(p.share)}</td><td>${num(p.words)}</td><td>${num(p.chars)}</td><td>${num1(p.avgWords)}</td><td>${num1(p.avgChars)}</td></tr>`
  );
  const essayist = [...s.people].filter((p) => p.messages >= 10).sort((a, b) => b.avgWords - a.avgWords)[0];
  const title = s.people.length === 1 ? `${esc(top.name)} did all the talking.` : `${esc(top.name)} sent ${pct(top.share)} of all messages.`;
  return section(
    'talk',
    title,
    essayist && s.people.length > 1 ? `${esc(essayist.name)} writes the longest messages, ${num1(essayist.avgWords)} words on average.` : '',
    `<div class="grid-2">
      <div>
        <h3>Messages sent</h3>
        ${barList(items, { valueLabel: (i) => `${num(i.value)} <small>${pct(i.share)}</small>` })}
        ${s.people.length > 15 ? `<p class="note">Showing the 15 most active people. The table has everyone.</p>` : ''}
      </div>
      <div>
        <h3>Longest message</h3>
        ${s.longest ? bubble({ ...s.longest, sender: s.longest.name, color: s.people.find((p) => p.name === s.longest.name)?.color }, { long: true }) : '<p class="note">No text messages in this period.</p>'}
        ${s.longest ? `<p class="note">${plural(s.longest.words, 'word', 'words')}.</p>` : ''}
      </div>
    </div>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Person</th><th scope="col">Messages</th><th scope="col">Share</th><th scope="col">Words</th><th scope="col">Characters</th><th scope="col">Words per message</th><th scope="col">Characters per message</th></tr></thead>
      <tbody>${limitRows(rows)}</tbody>
    </table></div>`
  );
}

export function renderRhythm(s) {
  const ppl = s.people.slice(0, 12);
  const starter = [...s.people].sort((a, b) => b.starts - a.starts)[0];
  const closer = [...s.people].sort((a, b) => b.lastWords - a.lastWords)[0];
  const ignored = [...s.people].filter((p) => p.bursts >= 5).sort((a, b) => b.ignoredPct - a.ignoredPct)[0];
  const rows = s.people.map(
    (p) => `<tr><th scope="row">${who(p)}</th><td>${num(p.starts)}</td><td>${num(p.lastWords)}</td><td>${num(p.maxBurst)}</td><td>${num1(p.avgBurst)}</td><td>${num(p.ignored)} <small>${pct(p.ignoredPct)}</small></td></tr>`
  );
  return section(
    'rhythm',
    `${esc(starter.name)} starts most conversations.`,
    `${esc(closer.name)} usually has the last word${ignored && ignored.ignored ? (ignored.name === closer.name ? ', and is also the one most often left on read' : `, and ${esc(ignored.name)} is most often left on read`) : ''}.`,
    `<div class="grid-3">
      <div><h3>Starts the conversation</h3>${barList(ppl.map((p) => ({ ...p, value: p.startsPct })), { valueLabel: (i) => pct(i.value) })}</div>
      <div><h3>Gets the last word</h3>${barList(ppl.map((p) => ({ ...p, value: p.lastWordsPct })), { valueLabel: (i) => pct(i.value) })}</div>
      <div><h3>Left on read</h3>${barList(ppl.map((p) => ({ ...p, value: p.ignoredPct })), { valueLabel: (i) => pct(i.value) })}
        <p class="note">Share of each person's runs of messages that got no answer for a day or more.</p></div>
    </div>
    <p class="callout">The longest run of messages in a row: <strong>${esc(s.maxBurst.name)}</strong> sent <strong>${num(s.maxBurst.len)}</strong> without anyone answering, on ${dateFull(s.maxBurst.ts)}.</p>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Person</th><th scope="col">Conversations started</th><th scope="col">Last word</th><th scope="col">Most messages in a row</th><th scope="col">Messages per run</th><th scope="col">Left on read</th></tr></thead>
      <tbody>${limitRows(rows)}</tbody>
    </table></div>`
  );
}

function balanceBlock(b) {
  const fmt = (row, v) => (row.format === 'duration' ? duration(v) : row.format === 'avg' ? num1(v) : num(v));
  return `<div class="balance">
    <div class="balance-head"><span>${dot(b.colors[0])}${esc(b.a)}</span><span>${esc(b.b)}${dot(b.colors[1])}</span></div>
    ${b.rows
      .map(
        (r) => `<div class="balance-row">
        <div class="balance-label">${r.label}</div>
        <div class="balance-bar" role="img" aria-label="${esc(b.a)} ${fmt(r, r.a)}, ${esc(b.b)} ${fmt(r, r.b)}">
          <span style="--w:${r.share * 100}%;--c:${personColor(b.colors[0])}"></span><span style="--w:${(1 - r.share) * 100}%;--c:${personColor(b.colors[1])}"></span>
        </div>
        <div class="balance-vals"><span>${fmt(r, r.a)}</span><span>${fmt(r, r.b)}</span></div>
      </div>`
      )
      .join('')}
    <p class="note">"Messages per run" is how many messages someone sends before the other person answers. Above 1 means double texting.</p>
  </div>`;
}

function matrixBlock(m, people) {
  const colorOf = new Map(people.map((p) => [p.name, p.color]));
  const max = Math.max(1, ...m.values.flat());
  return `<div class="table-wrap"><table class="t matrix">
    <caption>Each cell counts how often the person in the column answered the person in the row.</caption>
    <thead><tr><th scope="col">Message from ↓ / answered by →</th>${m.names.map((n) => `<th scope="col">${dot(colorOf.get(n))}${first(n)}</th>`).join('')}</tr></thead>
    <tbody>${m.names
      .map(
        (a, i) => `<tr><th scope="row">${dot(colorOf.get(a))}${esc(a)}</th>${m.values[i]
          .map((v, j) => (i === j ? '<td class="na">–</td>' : `<td style="--a:${v / max}" title="${esc(m.names[j])} answered ${esc(a)} ${num(v)} times">${num(v)}</td>`))
          .join('')}</tr>`
      )
      .join('')}</tbody>
  </table></div>`;
}

export function renderReplies(s) {
  const fast = s.fastest;
  const slow = s.slowest;
  const replied = s.people.filter((p) => p.replyCount >= 5).sort((a, b) => a.replyMedian - b.replyMedian);
  if (!replied.length) {
    return section('replies', 'Not enough replies to time.', '', '<p class="note">Reply times need at least five answers from someone in this period.</p>');
  }
  const max = Math.max(...replied.map((p) => p.replyMedian));
  const rows = replied.map(
    (p) => `<tr><th scope="row">${who(p)}</th><td>${duration(p.replyMedian)}</td><td>${duration(p.replyAvg)}</td><td>${num(p.replyCount)}</td></tr>`
  );
  return section(
    'replies',
    `${esc(fast.name)} replies fastest, usually within ${duration(fast.replyMedian)}.`,
    slow && slow !== fast ? `${esc(slow.name)} takes the longest, ${duration(slow.replyMedian)} on a typical reply.` : '',
    `<div class="grid-2">
      <div>
        <h3>Typical reply time</h3>
        ${barList(replied.slice(0, 15).map((p) => ({ ...p, value: p.replyMedian })), { max, valueLabel: (i) => duration(i.value) })}
        <p class="note">Median time to answer someone else, counting answers within 24 hours.</p>
      </div>
      <div>
        ${s.balance ? `<h3>Who puts in more</h3>${balanceBlock(s.balance)}` : `<h3>Reply times in detail</h3><div class="table-wrap"><table class="t"><thead><tr><th scope="col">Person</th><th scope="col">Median</th><th scope="col">Average</th><th scope="col">Replies</th></tr></thead><tbody>${limitRows(rows, 10)}</tbody></table></div>`}
      </div>
    </div>
    ${s.isGroup && s.replyMatrix.names.length > 2 ? `<h3>Who answers whom</h3>${matrixBlock(s.replyMatrix, s.people)}` : ''}`
  );
}

function heatmapBlock(heat) {
  const max = Math.max(1, ...heat.flat());
  return `<div class="heat" role="table" aria-label="Messages by weekday and hour">
    <div class="heat-row heat-hours" role="row"><span role="columnheader"></span>${Array.from({ length: 24 }, (_, h) => `<span role="columnheader">${h % 3 === 0 ? h : ''}</span>`).join('')}</div>
    ${heat
      .map(
        (row, d) => `<div class="heat-row" role="row"><span role="rowheader">${WEEKDAYS[d].slice(0, 3)}</span>${row
          .map((v, h) => `<span role="cell" class="heat-cell" style="--a:${v / max}" title="${WEEKDAYS[d]} ${hourLabel(h)}: ${num(v)} messages"><span class="sr">${num(v)}</span></span>`)
          .join('')}</div>`
      )
      .join('')}
  </div>`;
}

export function renderTime(s) {
  const peakHour = s.hours.indexOf(Math.max(...s.hours));
  const peakDay = s.weekdays.indexOf(Math.max(...s.weekdays));
  const owl = [...s.people].filter((p) => p.messages >= 20).sort((a, b) => b.nightPct - a.nightPct)[0];
  const bird = [...s.people].filter((p) => p.messages >= 20).sort((a, b) => b.earlyPct - a.earlyPct)[0];
  const b = s.busiestDay;
  const trend =
    s.trend == null ? '' : s.trend >= 0.05 ? `The chat is growing: the last 3 months had ${pct(s.trend)} more messages than the 3 before.` : s.trend <= -0.05 ? `The chat is slowing down: the last 3 months had ${pct(-s.trend)} fewer messages than the 3 before.` : 'Activity over the last 3 months is about the same as the 3 before.';
  const owlRows = s.people.slice(0, 12).map(
    (p) => `<tr><th scope="row">${who(p)}</th><td><span class="mini" style="--w:${p.nightPct * 100}%"></span>${pct(p.nightPct)}</td><td><span class="mini" style="--w:${p.earlyPct * 100}%"></span>${pct(p.earlyPct)}</td></tr>`
  );
  return section(
    'time',
    `${WEEKDAYS[peakDay]}s around ${hourLabel(peakHour)} are your busiest time.`,
    owl && owl.nightPct > 0 ? `${esc(owl.name)} is the night owl, with ${pct(owl.nightPct)} of messages sent between midnight and 5h.` : '',
    `<h3>Messages per day</h3>
    <div class="chart chart-wide"><canvas id="c-daily" role="img" aria-label="Messages per day over the period"></canvas></div>
    <p class="note">The thin line is each day. The thick line is the 7-day average.</p>
    <div class="facts">
      <div class="fact"><span class="fact-num">${num(b.count)}</span><p>messages on <strong>${weekday(b.day)}, ${dateFull(b.day)}</strong>, the busiest day.${b.topWords.length ? ` People were talking about ${b.topWords.slice(0, 3).map(([w]) => `“${esc(w)}”`).join(', ')}.` : ''}</p></div>
      <div class="fact"><span class="fact-num">${num(s.streak.len)}</span><p>days in a row with messages, from ${dateShort(s.streak.start)} to ${dateShort(s.streak.end)}.</p></div>
      <div class="fact"><span class="fact-num">${duration(s.silence.ms).replace(/ (\d+) h$/, '')}</span><p>of silence, the longest gap: from ${dateShort(s.silence.from)} to ${dateShort(s.silence.to)}.</p></div>
    </div>
    <h3>When messages are sent</h3>
    ${heatmapBlock(s.heatmap)}
    <div class="grid-2">
      <div><h3>By hour</h3><div class="chart"><canvas id="c-hours" role="img" aria-label="Messages by hour of day"></canvas></div></div>
      <div><h3>By weekday</h3><div class="chart"><canvas id="c-week" role="img" aria-label="Messages by weekday"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div>
        <h3>Night owls and early birds</h3>
        <div class="table-wrap"><table class="t"><thead><tr><th scope="col">Person</th><th scope="col">Midnight to 5h</th><th scope="col">5h to 9h</th></tr></thead><tbody>${owlRows.join('')}</tbody></table></div>
        ${bird && bird.earlyPct > 0 ? `<p class="note">${esc(bird.name)} is the early bird, with ${pct(bird.earlyPct)} of messages before 9h.</p>` : ''}
      </div>
      <div>
        <h3>Month by month</h3>
        <div class="chart"><canvas id="c-month" role="img" aria-label="Messages per month by person"></canvas></div>
        ${trend ? `<p class="note">${trend}</p>` : ''}
      </div>
    </div>`
  );
}

function rankList(list, label) {
  if (!list.length) return `<p class="note">Not enough repeated ${label} in this period.</p>`;
  const max = list[0][1];
  return `<ol class="rank">${list
    .slice(0, 25)
    .map(([w, c]) => `<li><span class="rank-w">${esc(w)}</span><span class="rank-track"><span style="--w:${(c / max) * 100}%"></span></span><span class="rank-c">${num(c)}</span></li>`)
    .join('')}</ol>`;
}

export function renderWords(s) {
  const topWord = s.words[0];
  const rows = s.people.map(
    (p) => `<tr><th scope="row">${who(p)}</th>
      <td class="l">${p.topWords.slice(0, 5).map(([w]) => esc(w)).join(', ') || '–'}</td>
      <td class="l">${p.signatureWords.map(([w]) => `<span class="chip">${esc(w)}</span>`).join(' ') || '–'}</td>
      <td>${num(p.uniqueWords)}</td>
      <td>${p.richness != null ? num1(p.richness) : '<span title="Needs at least 500 words">–</span>'}</td></tr>`
  );
  return section(
    'words',
    topWord ? `“${esc(topWord[0])}” is the word you use most.` : 'Not many words in this period.',
    topWord ? `It shows up ${plural(topWord[1], 'time', 'times')}. Common words like “the”, “que” and “de” are left out.` : '',
    `<div class="tabs" data-tabs>
      <div role="tablist" aria-label="Word lists">
        <button role="tab" aria-selected="true" aria-controls="tab-1w" id="t-1w">Words</button>
        <button role="tab" aria-selected="false" aria-controls="tab-2w" id="t-2w" tabindex="-1">Two-word phrases</button>
        <button role="tab" aria-selected="false" aria-controls="tab-3w" id="t-3w" tabindex="-1">Three-word phrases</button>
      </div>
      <div role="tabpanel" id="tab-1w" aria-labelledby="t-1w">${rankList(s.words, 'words')}</div>
      <div role="tabpanel" id="tab-2w" aria-labelledby="t-2w" hidden>${rankList(s.bigrams, 'phrases')}</div>
      <div role="tabpanel" id="tab-3w" aria-labelledby="t-3w" hidden>${rankList(s.trigrams, 'phrases')}</div>
    </div>
    <h3>Word cloud</h3>
    <div class="cloud"><canvas id="c-cloud" role="img" aria-label="Word cloud of the most used words"></canvas></div>
    <h3>Each person's words</h3>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Person</th><th scope="col" class="l">Most used</th><th scope="col" class="l">Signature words</th><th scope="col">Different words</th><th scope="col">Variety</th></tr></thead>
      <tbody>${limitRows(rows)}</tbody>
    </table></div>
    <p class="note">Signature words are the ones a person uses far more than everyone else. Variety is how many different words someone uses per 100 words, measured in blocks of 500 words so long and short talkers compare fairly.</p>`
  );
}

export function renderEmojis(s) {
  if (!s.emojis.length) return section('emojis', 'No emojis in this period.', '', '');
  const [e, c] = s.emojis[0];
  const rows = s.people.filter((p) => p.emojiTotal).map(
    (p) => `<tr><th scope="row">${who(p)}</th>
      <td class="emo">${p.topEmojis.slice(0, 5).map(([x]) => esc(x)).join(' ')}</td>
      <td class="emo">${esc((p.signatureEmoji[0] || p.topEmojis[0] || [''])[0])}</td>
      <td>${num(p.emojiTotal)}</td>
      <td>${num1(p.emojiTotal / p.messages)}</td></tr>`
  );
  return section(
    'emojis',
    `<span class="emo">${esc(e)}</span> is the favorite emoji, used ${plural(c, 'time', 'times')}.`,
    '',
    `<ol class="emoji-grid">${s.emojis
      .slice(0, 24)
      .map(([x, n], i) => `<li class="${i < 3 ? 'big' : ''}"><span class="emo">${esc(x)}</span><span>${num(n)}</span></li>`)
      .join('')}</ol>
    <div class="table-wrap"><table class="t">
      <thead><tr><th scope="col">Person</th><th scope="col" class="l">Favorites</th><th scope="col" class="l">Signature emoji</th><th scope="col">Emojis sent</th><th scope="col">Per message</th></tr></thead>
      <tbody>${limitRows(rows)}</tbody>
    </table></div>
    <p class="note">The signature emoji is the one a person uses much more than everyone else. If nobody stands out, it is their most used.</p>`
  );
}

export function renderGroup(s) {
  if (!s.isGroup) return '';
  const l = s.lurkers;
  const lurkHtml = l && l.list.length
    ? `<ul class="lurkers">${l.list.slice(0, 40).map((x) => `<li>${dot(x.color)}${esc(x.name)} <small>${x.messages ? plural(x.messages, 'message', 'messages') : 'never wrote'}</small></li>`).join('')}</ul>
       <p class="note">Members with fewer than ${num(l.threshold)} messages in this period. People who never wrote only show up if the export records them joining or being added.</p>`
    : '<p class="note">Everyone talks here. Nobody sent fewer than 1% of the messages.</p>';
  const mm = s.mostMentioned;
  const colorOf = new Map(s.people.map((p) => [p.name, p.color]));
  const mentionsHtml = mm.length
    ? `${barList(mm.slice(0, 10).map(([name, value]) => ({ name, value, color: colorOf.get(name) ?? -1 })), { valueLabel: (i) => plural(i.value, 'mention', 'mentions') })}
       <h3>Who mentions whom</h3>
       <ol class="pairs">${s.mentions.slice(0, 10).map((m) => `<li>${dot(colorOf.get(m.from) ?? -1)}${esc(m.from)} <span aria-label="mentioned">→</span> ${dot(colorOf.get(m.to) ?? -1)}${esc(m.to)} <small>${plural(m.count, 'time', 'times')}</small></li>`).join('')}</ol>`
    : '<p class="note">Nobody used @mentions in this period.</p>';
  const count = l ? l.list.length : 0;
  return section(
    'group',
    count ? `${plural(count, 'person mostly watches', 'people mostly watch')}.` : 'Everyone in this group talks.',
    mm.length ? `${esc(mm[0][0])} gets mentioned the most.` : '',
    `<div class="grid-2">
      <div><h3>Quiet members</h3>${lurkHtml}</div>
      <div><h3>Most mentioned</h3>${mentionsHtml}</div>
    </div>`
  );
}

export function renderSearchShell() {
  return section(
    'search',
    'Look up any word.',
    'See who says it, how often, and when it was first and last used.',
    `<form class="search" id="search-form" role="search">
      <label for="search-q" class="sr">Word or phrase</label>
      <input id="search-q" type="search" placeholder="Try “saudade”, “pizza” or a nickname" autocomplete="off" spellcheck="false">
      <button type="submit">Search</button>
    </form>
    <div id="search-out" aria-live="polite"></div>`
  );
}

export function renderSearchResult(r) {
  if (!r) return '';
  if (!r.total) return `<p class="empty">Nobody wrote “${esc(r.query)}” in this period. Check the spelling, or pick a wider period at the top.</p>`;
  const max = r.byPerson[0].count;
  return `<p class="search-sum"><strong>“${esc(r.query)}”</strong> appears ${plural(r.total, 'time', 'times')} in ${plural(r.messages, 'message', 'messages')}.</p>
    <div class="grid-2">
      <div><h3>Who says it</h3>${barList(r.byPerson.slice(0, 12).map((p) => ({ ...p, value: p.count })), { max })}</div>
      <div><h3>When</h3><div class="chart"><canvas id="c-search" role="img" aria-label="Times used per month"></canvas></div></div>
    </div>
    <div class="grid-2">
      <div><h3>First time</h3>${bubble({ ...r.first, color: r.byPerson.find((p) => p.name === r.first.sender)?.color })}</div>
      <div><h3>Last time</h3>${bubble({ ...r.last, color: r.byPerson.find((p) => p.name === r.last.sender)?.color })}</div>
    </div>
    <details class="samples"><summary>Show the ${num(r.samples.length)} most recent messages</summary>${r.samples.map((m) => bubble(m)).join('')}</details>`;
}

export function renderOnThisDayShell(todayIso) {
  return section(
    'onthisday',
    'On this day.',
    'Messages from the same date in earlier years. Pick another date to travel around.',
    `<form class="search" id="otd-form">
      <label for="otd-date">Date</label>
      <input id="otd-date" type="date" value="${todayIso}">
      <button type="submit">Show messages</button>
    </form>
    <div id="otd-out" aria-live="polite"></div>`
  );
}

export function renderOnThisDay(list, month, day) {
  if (!list.length) {
    return `<p class="empty">No messages within three days of ${dayMonth(Date.UTC(2000, month - 1, day))} in any year. Try another date.</p>`;
  }
  return list
    .map(
      (y) => `<div class="otd-year">
      <h3><span class="otd-y">${y.year}</span> ${weekday(y.day)}, ${dateFull(y.day)}${y.exact ? '' : ' <small>(nearest day with messages)</small>'}</h3>
      <div class="thread">${y.messages.slice(0, 12).map((m) => bubble(m)).join('')}</div>
      ${y.messages.length > 12 ? `<details class="samples"><summary>Show ${num(y.messages.length - 12)} more from that day</summary><div class="thread">${y.messages.slice(12).map((m) => bubble(m)).join('')}</div></details>` : ''}
      ${y.count > y.messages.length ? `<p class="note">${num(y.count - y.messages.length)} more messages that day.</p>` : ''}
    </div>`
    )
    .join('');
}

export function renderCardsShell() {
  return section(
    'share',
    'Your Wrapped, ready to share.',
    'Story-sized images for Instagram, WhatsApp status or anywhere else. They show names, so check them before posting.',
    `<div class="cards" id="cards"></div>
    <div class="cards-actions"><button type="button" id="cards-all">Download all images</button></div>`
  );
}
