import { tokenize, isStopword, extractEmojis } from './text.js';

export const CONVO_GAP = 4 * 3600e3; // silence that starts a new conversation
export const REPLY_CAP = 24 * 3600e3; // slower than this is not counted as a reply
export const IGNORED_GAP = 24 * 3600e3; // a burst with no answer for this long was "left on read"
const DAY = 86400e3;
const MAX_COLORED = 8;
const PASTE_MIN_WORDS = 12;

export const dayKey = (ts) => Math.floor(ts / DAY) * DAY;
const monthKey = (ts) => {
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Tokenize every message once, so changing the period is quick. */
export function prepareChat(chat) {
  for (const m of chat.messages) {
    m.tokens = m.text ? tokenize(m.text) : [];
    m.emojis = m.text ? extractEmojis(m.text) : [];
  }
  const counts = new Map();
  for (const m of chat.messages) counts.set(m.sender, (counts.get(m.sender) || 0) + 1);
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
  // Colors follow the person, not their rank in a filtered period.
  chat.colorIndex = new Map(ranked.map((n, i) => [n, i < MAX_COLORED ? i : -1]));
  chat.allParticipants = ranked;
  chat.isGroup = chat.isGroupHint != null ? chat.isGroupHint : ranked.length > 2;
  const years = new Set(chat.messages.map((m) => new Date(m.ts).getUTCFullYear()));
  chat.years = [...years].sort();
  chat.firstTs = chat.messages[0]?.ts ?? null;
  chat.lastTs = chat.messages.at(-1)?.ts ?? null;
  return chat;
}

function inc(map, key, by = 1) {
  map.set(key, (map.get(key) || 0) + by);
}
function top(map, n) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
}
function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Words or emojis that one person uses much more than everyone else (weighted log-odds). */
function signature(personCounts, totalCounts, personTotal, grandTotal, { min = 3, n = 5 } = {}) {
  const a = 0.5;
  const V = Math.max(totalCounts.size, 1);
  const restTotal = grandTotal - personTotal;
  if (restTotal <= 0) return [];
  const scored = [];
  for (const [w, c] of personCounts) {
    if (c < min) continue;
    const rest = (totalCounts.get(w) || 0) - c;
    const lp = Math.log((c + a) / (personTotal + a * V));
    const lr = Math.log((rest + a) / (restTotal + a * V));
    const z = (lp - lr) / Math.sqrt(1 / (c + a) + 1 / (rest + a));
    if (z > 1.5) scored.push([w, c, z]);
  }
  return scored.sort((x, y) => y[2] - x[2]).slice(0, n).map(([w, c]) => [w, c]);
}

function ngramOk(gram) {
  const stops = gram.map(isStopword);
  if (stops.every(Boolean)) return false;
  if (gram.every((g) => g === gram[0])) return false;
  if (gram.length === 3 && stops[0] && stops[2]) return false;
  if (gram.some((g) => g.length < 2 && !/^[\p{L}]$/u.test(g))) return false;
  return true;
}

function normDigits(s) {
  return s.replace(/\D/g, '');
}

function resolveMention(token, participants) {
  const t = token.replace(/^@/, '').trim().toLowerCase();
  if (!t) return null;
  const exact = participants.find((p) => p.toLowerCase() === t);
  if (exact) return exact;
  const digits = normDigits(t);
  if (digits.length >= 7) {
    const byNum = participants.find((p) => {
      const pd = normDigits(p);
      return pd.length >= 7 && (pd.endsWith(digits.slice(-9)) || digits.endsWith(pd.slice(-9)));
    });
    return byNum || '+' + digits;
  }
  const starts = participants.filter((p) => p.toLowerCase().split(/\s+/)[0] === t || p.toLowerCase().startsWith(t + ' '));
  if (starts.length === 1) return starts[0];
  return '@' + token.replace(/^@/, '');
}

/**
 * Compute every statistic for one period.
 * range: { from, to } as UTC-ms day starts (inclusive); either may be null for open ends.
 */
export function analyze(chat, range = {}) {
  const from = range.from ?? -Infinity;
  const to = range.to != null ? range.to + DAY - 1 : Infinity;
  const all = chat.messages;
  const idx = [];
  for (let i = 0; i < all.length; i++) if (all[i].ts >= from && all[i].ts <= to) idx.push(i);
  const msgs = idx.map((i) => all[i]);
  if (!msgs.length) return { empty: true };

  const people = new Map();
  const person = (name) => {
    if (!people.has(name)) {
      people.set(name, {
        name,
        color: chat.colorIndex.get(name) ?? -1,
        messages: 0, words: 0, chars: 0, textMessages: 0,
        longest: null,
        maxBurst: 0, maxBurstTs: null, bursts: 0, burstMsgs: 0, ignored: 0,
        starts: 0, lastWords: 0,
        replyTimes: [],
        night: 0, early: 0,
        wordCounts: new Map(), emojiCounts: new Map(), emojiTotal: 0, wordTotal: 0,
        media: {}, mediaTotal: 0, deleted: 0,
        mentionsMade: 0, mentioned: 0,
        sttrChunks: [], chunkSet: new Set(), chunkLen: 0,
      });
    }
    return people.get(name);
  };

  const wordCounts = new Map();
  const bi = new Map();
  const tri = new Map();
  // Long texts pasted or forwarded again (a list, a chain message) count once in word rankings.
  const seenLong = new Set();
  const emojiCounts = new Map();
  const daily = new Map();
  const monthly = new Map();
  const heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const hours = new Array(24).fill(0);
  const weekdays = new Array(7).fill(0);
  const replyPairs = new Map(); // "from\u0000to" → count
  const mentionPairs = new Map();
  const participantsAll = chat.allParticipants;
  const dayTokens = new Map();

  let totalWords = 0;
  let totalChars = 0;
  let totalMedia = 0;
  let longest = null;
  let maxSilence = { ms: 0, from: null, to: null };
  let maxBurst = { len: 0, name: null, ts: null };

  let burstName = null;
  let burstLen = 0;
  let burstStartTs = null;

  const closeBurst = (nextMsg) => {
    if (!burstName) return;
    const p = person(burstName);
    p.bursts++;
    p.burstMsgs += burstLen;
    if (burstLen > p.maxBurst) {
      p.maxBurst = burstLen;
      p.maxBurstTs = burstStartTs;
    }
    if (burstLen > maxBurst.len) maxBurst = { len: burstLen, name: burstName, ts: burstStartTs };
    // No message from anyone for a day after this burst: nobody answered it
    if (nextMsg && nextMsg.ts - lastTsOfBurst > IGNORED_GAP) p.ignored++;
  };
  let lastTsOfBurst = 0;

  for (let k = 0; k < msgs.length; k++) {
    const m = msgs[k];
    const prev = k > 0 ? msgs[k - 1] : null;
    const next = k < msgs.length - 1 ? msgs[k + 1] : null;
    const p = person(m.sender);
    const d = new Date(m.ts);
    const hour = d.getUTCHours();
    const wd = (d.getUTCDay() + 6) % 7; // Monday = 0

    p.messages++;
    hours[hour]++;
    weekdays[wd]++;
    heat[wd][hour]++;
    if (hour < 5) p.night++;
    else if (hour < 9) p.early++;
    const dk = dayKey(m.ts);
    inc(daily, dk);
    const mk = monthKey(m.ts);
    if (!monthly.has(mk)) monthly.set(mk, new Map());
    inc(monthly.get(mk), m.sender);

    // Conversations, silences and replies
    const gap = prev ? m.ts - prev.ts : Infinity;
    if (!prev || gap >= CONVO_GAP) p.starts++;
    if (!next || next.ts - m.ts >= CONVO_GAP) p.lastWords++;
    if (prev && gap > maxSilence.ms) maxSilence = { ms: gap, from: prev.ts, to: m.ts };

    let repliedTo = null;
    if (m.replyTo != null && all[m.replyTo] && all[m.replyTo].sender !== m.sender) repliedTo = all[m.replyTo].sender;
    else if (prev && prev.sender !== m.sender && gap < CONVO_GAP) repliedTo = prev.sender;
    if (repliedTo) inc(replyPairs, repliedTo + '\u0000' + m.sender);
    if (prev && prev.sender !== m.sender && gap <= REPLY_CAP) p.replyTimes.push(gap);

    // Bursts: messages in a row from one person, inside one conversation
    if (m.sender === burstName && gap < CONVO_GAP) {
      burstLen++;
    } else {
      closeBurst(m);
      burstName = m.sender;
      burstLen = 1;
      burstStartTs = m.ts;
    }
    lastTsOfBurst = m.ts;

    // Media and deletions
    if (m.kind === 'media') {
      p.media[m.media] = (p.media[m.media] || 0) + 1;
      p.mediaTotal++;
      totalMedia++;
    } else if (m.kind === 'deleted') p.deleted++;

    // Words
    const toks = m.tokens;
    if (m.text) {
      const chars = m.text.length;
      p.chars += chars;
      totalChars += chars;
      p.textMessages++;
      p.words += toks.length;
      totalWords += toks.length;
      if (!p.longest || toks.length > p.longest.words) p.longest = { ts: m.ts, text: m.text, words: toks.length };
      if (!longest || toks.length > longest.words) longest = { ts: m.ts, text: m.text, words: toks.length, name: m.sender };
    }
    let dt = dayTokens.get(dk);
    let rank = true;
    if (toks.length >= PASTE_MIN_WORDS) {
      const key = toks.join(' ');
      if (seenLong.has(key)) rank = false;
      else seenLong.add(key);
    }
    // A phrase counts once per message, so one long list can't fill the ranking on its own.
    const grams = rank ? new Set() : null;
    for (let t = 0; t < toks.length; t++) {
      const w = toks[t];
      // vocabulary richness: distinct words per 500-word chunk
      p.chunkSet.add(w);
      if (++p.chunkLen === 500) {
        p.sttrChunks.push(p.chunkSet.size);
        p.chunkSet = new Set();
        p.chunkLen = 0;
      }
      if (!rank) continue;
      if (!isStopword(w)) {
        inc(wordCounts, w);
        inc(p.wordCounts, w);
        p.wordTotal++;
        if (!dt) dayTokens.set(dk, (dt = new Map()));
        inc(dt, w);
      }
      if (t + 1 < toks.length) {
        const g2 = [w, toks[t + 1]];
        if (ngramOk(g2)) grams.add(g2.join(' '));
      }
      if (t + 2 < toks.length) {
        const g3 = [w, toks[t + 1], toks[t + 2]];
        if (ngramOk(g3)) grams.add(g3.join(' '));
      }
    }
    if (grams) for (const g of grams) inc(g.indexOf(' ') === g.lastIndexOf(' ') ? bi : tri, g);
    for (const e of m.emojis) {
      inc(emojiCounts, e);
      inc(p.emojiCounts, e);
      p.emojiTotal++;
    }
    for (const raw of m.mentions) {
      const target = resolveMention(raw, participantsAll);
      if (!target || target === m.sender) continue;
      p.mentionsMade++;
      inc(mentionPairs, m.sender + '\u0000' + target);
    }
  }
  closeBurst(null);

  // Mentions received
  const mentionedTotals = new Map();
  for (const [key, c] of mentionPairs) inc(mentionedTotals, key.split('\u0000')[1], c);
  for (const [name, c] of mentionedTotals) if (people.has(name)) people.get(name).mentioned = c;

  const totalMessages = msgs.length;
  const grandWordTotal = [...people.values()].reduce((s, p) => s + p.wordTotal, 0);
  const grandEmojiTotal = [...people.values()].reduce((s, p) => s + p.emojiTotal, 0);

  const peopleOut = [...people.values()]
    .sort((a, b) => b.messages - a.messages)
    .map((p) => {
      const uniqueWords = p.wordCounts.size;
      const richness = p.sttrChunks.length ? p.sttrChunks.reduce((s, x) => s + x, 0) / p.sttrChunks.length / 5 : null;
      return {
        name: p.name,
        color: p.color,
        messages: p.messages,
        share: p.messages / totalMessages,
        words: p.words,
        chars: p.chars,
        avgWords: p.textMessages ? p.words / p.textMessages : 0,
        avgChars: p.textMessages ? p.chars / p.textMessages : 0,
        longest: p.longest,
        maxBurst: p.maxBurst,
        maxBurstTs: p.maxBurstTs,
        avgBurst: p.bursts ? p.burstMsgs / p.bursts : 0,
        starts: p.starts,
        lastWords: p.lastWords,
        bursts: p.bursts,
        ignored: p.ignored,
        ignoredPct: p.bursts ? p.ignored / p.bursts : 0,
        replyCount: p.replyTimes.length,
        replyMedian: median(p.replyTimes),
        replyAvg: p.replyTimes.length ? p.replyTimes.reduce((s, x) => s + x, 0) / p.replyTimes.length : null,
        nightPct: p.night / p.messages,
        earlyPct: p.early / p.messages,
        uniqueWords,
        richness,
        topWords: top(p.wordCounts, 10),
        signatureWords: signature(p.wordCounts, wordCounts, p.wordTotal, grandWordTotal),
        topEmojis: top(p.emojiCounts, 8),
        signatureEmoji: signature(p.emojiCounts, emojiCounts, p.emojiTotal, grandEmojiTotal, { min: 2, n: 3 }),
        emojiTotal: p.emojiTotal,
        media: p.media,
        mediaTotal: p.mediaTotal,
        deleted: p.deleted,
        mentionsMade: p.mentionsMade,
        mentioned: p.mentioned,
      };
    });

  const totalStarts = peopleOut.reduce((s, p) => s + p.starts, 0);
  const totalLast = peopleOut.reduce((s, p) => s + p.lastWords, 0);
  for (const p of peopleOut) {
    p.startsPct = totalStarts ? p.starts / totalStarts : 0;
    p.lastWordsPct = totalLast ? p.lastWords / totalLast : 0;
  }

  // Fastest and slowest repliers need a few replies to be fair
  const replied = peopleOut.filter((p) => p.replyCount >= 5);
  const byMedian = [...replied].sort((a, b) => a.replyMedian - b.replyMedian);

  // Daily series with empty days filled in, plus streaks
  const firstDay = dayKey(msgs[0].ts);
  const lastDay = dayKey(msgs.at(-1).ts);
  const dailySeries = [];
  let streak = { len: 0, start: null, end: null };
  let run = 0;
  let runStart = null;
  for (let day = firstDay; day <= lastDay; day += DAY) {
    const c = daily.get(day) || 0;
    dailySeries.push([day, c]);
    if (c > 0) {
      if (run === 0) runStart = day;
      run++;
      if (run > streak.len) streak = { len: run, start: runStart, end: day };
    } else run = 0;
  }
  let busiest = [firstDay, 0];
  for (const [day, c] of daily) if (c > busiest[1]) busiest = [day, c];
  const busiestDay = {
    day: busiest[0],
    count: busiest[1],
    topWords: top(dayTokens.get(busiest[0]) || new Map(), 5),
    byPerson: top(
      msgs.reduce((mp, m) => (dayKey(m.ts) === busiest[0] && inc(mp, m.sender), mp), new Map()),
      5
    ),
  };

  const months = [...monthly.keys()].sort();
  const monthlyOut = months.map((mk) => {
    const by = monthly.get(mk);
    let total = 0;
    for (const v of by.values()) total += v;
    return { month: mk, total, byPerson: Object.fromEntries(by) };
  });
  let trend = null;
  if (monthlyOut.length >= 6) {
    const last3 = monthlyOut.slice(-3).reduce((s, x) => s + x.total, 0);
    const prev3 = monthlyOut.slice(-6, -3).reduce((s, x) => s + x.total, 0);
    trend = prev3 ? (last3 - prev3) / prev3 : null;
  }

  // Who replies to whom (top 10 people)
  const matrixNames = peopleOut.slice(0, 10).map((p) => p.name);
  const replyMatrix = matrixNames.map((a) => matrixNames.map((b) => replyPairs.get(a + '\u0000' + b) || 0));

  // Mentions
  const mentions = top(mentionPairs, 15).map(([key, count]) => {
    const [fromName, toName] = key.split('\u0000');
    return { from: fromName, to: toName, count };
  });
  const mostMentioned = top(mentionedTotals, 10);

  // Lurkers: known members who barely speak in this period
  let lurkers = null;
  if (chat.isGroup) {
    const left = new Set(chat.left || []);
    const known = new Set([...participantsAll, ...(chat.members || [])].filter((n) => n && !left.has(n)));
    const threshold = Math.max(3, Math.round(totalMessages * 0.01));
    lurkers = {
      threshold,
      list: [...known]
        .map((n) => ({ name: n, messages: people.get(n)?.messages || 0, color: chat.colorIndex.get(n) ?? -1 }))
        .filter((x) => x.messages < threshold)
        .sort((a, b) => a.messages - b.messages || a.name.localeCompare(b.name)),
      knownCount: known.size,
    };
  }

  // Response balance for one-to-one chats
  let balance = null;
  if (!chat.isGroup && peopleOut.length === 2) {
    const [a, b] = peopleOut;
    const pair = (x, y) => (x + y ? x / (x + y) : 0.5);
    balance = {
      a: a.name, b: b.name, colors: [a.color, b.color],
      rows: [
        { label: 'Messages sent', a: a.messages, b: b.messages, share: pair(a.messages, b.messages) },
        { label: 'Words written', a: a.words, b: b.words, share: pair(a.words, b.words) },
        { label: 'Conversations started', a: a.starts, b: b.starts, share: pair(a.starts, b.starts) },
        { label: 'Double texts (2+ in a row)', a: a.bursts ? Math.round(a.avgBurst * 100) / 100 : 0, b: b.bursts ? Math.round(b.avgBurst * 100) / 100 : 0, share: pair(a.avgBurst - 1, b.avgBurst - 1), format: 'avg' },
        { label: 'Left on read', a: a.ignored, b: b.ignored, share: pair(a.ignored, b.ignored) },
        { label: 'Median reply time', a: a.replyMedian, b: b.replyMedian, share: pair(a.replyMedian || 0, b.replyMedian || 0), format: 'duration' },
      ],
    };
  }

  return {
    empty: false,
    isGroup: chat.isGroup,
    range: { from: firstDay, to: lastDay },
    overview: {
      totalMessages,
      totalWords,
      totalChars,
      totalMedia,
      totalEmojis: grandEmojiTotal,
      firstTs: msgs[0].ts,
      lastTs: msgs.at(-1).ts,
      spanDays: Math.round((lastDay - firstDay) / DAY) + 1,
      activeDays: daily.size,
      participants: peopleOut.length,
      conversations: totalStarts,
    },
    people: peopleOut,
    longest,
    maxBurst,
    fastest: byMedian[0] || null,
    slowest: byMedian.length > 1 ? byMedian.at(-1) : null,
    replyMatrix: { names: matrixNames, values: replyMatrix },
    balance,
    daily: dailySeries,
    heatmap: heat,
    hours,
    weekdays,
    busiestDay,
    streak,
    silence: maxSilence,
    monthly: monthlyOut,
    trend,
    words: top(wordCounts, 60),
    bigrams: top(bi, 30).filter(([, c]) => c >= 2),
    trigrams: top(tri, 30).filter(([, c]) => c >= 2),
    cloud: top(wordCounts, 150),
    emojis: top(emojiCounts, 40),
    lurkers,
    mentions,
    mostMentioned,
  };
}

const strip = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Find a word or phrase: who says it, how often, when, and examples. */
export function search(chat, query, range = {}) {
  const q = strip(query.trim());
  if (!q) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(q)}(?![\\p{L}\\p{N}])`, 'gu');
  const from = range.from ?? -Infinity;
  const to = range.to != null ? range.to + DAY - 1 : Infinity;
  const byPerson = new Map();
  const byMonth = new Map();
  const hits = [];
  let total = 0;
  for (const m of chat.messages) {
    if (m.ts < from || m.ts > to || !m.text) continue;
    const matches = strip(m.text).match(re);
    if (!matches) continue;
    total += matches.length;
    inc(byPerson, m.sender, matches.length);
    inc(byMonth, monthKey(m.ts), matches.length);
    hits.push(m);
  }
  return {
    query: query.trim(),
    total,
    messages: hits.length,
    byPerson: top(byPerson, 20).map(([name, count]) => ({ name, count, color: chat.colorIndex.get(name) ?? -1 })),
    byMonth: [...byMonth.entries()].sort(),
    first: hits[0] ? { ts: hits[0].ts, sender: hits[0].sender, text: hits[0].text } : null,
    last: hits.at(-1) ? { ts: hits.at(-1).ts, sender: hits.at(-1).sender, text: hits.at(-1).text } : null,
    samples: hits.slice(-12).reverse().map((m) => ({ ts: m.ts, sender: m.sender, text: m.text, color: chat.colorIndex.get(m.sender) ?? -1 })),
  };
}

/**
 * Messages from the same calendar day in earlier years.
 * If that exact day is empty, uses the nearest day within ±3 days that has messages.
 */
export function onThisDay(chat, month, day) {
  const years = new Map();
  for (const m of chat.messages) {
    const d = new Date(m.ts);
    const y = d.getUTCFullYear();
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(m);
  }
  const out = [];
  for (const [y, list] of years) {
    const target = Date.UTC(y, month - 1, day);
    let chosen = null;
    for (const off of [0, -1, 1, -2, 2, -3, 3]) {
      const dk = target + off * DAY;
      const ms = list.filter((m) => dayKey(m.ts) === dk && (m.text || m.kind === 'media'));
      if (ms.length) {
        chosen = { day: dk, exact: off === 0, messages: ms };
        break;
      }
    }
    if (!chosen) continue;
    out.push({
      year: y,
      day: chosen.day,
      exact: chosen.exact,
      count: chosen.messages.length,
      messages: chosen.messages.slice(0, 40).map((m) => ({
        ts: m.ts, sender: m.sender, text: m.text, kind: m.kind, media: m.media,
        color: chat.colorIndex.get(m.sender) ?? -1,
      })),
    });
  }
  return out.sort((a, b) => b.year - a.year);
}
