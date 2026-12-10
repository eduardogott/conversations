import { loadInput, parseTelegramChat } from './load.js';
import { prepareChat, analyze, search, onThisDay } from './analyze.js';

let chat = null;
let telegramChats = null;

function meta(c) {
  return {
    platform: c.platform,
    title: c.title,
    isGroup: c.isGroup,
    years: c.years,
    firstTs: c.firstTs,
    lastTs: c.lastTs,
    participants: c.allParticipants.map((n) => ({ name: n, color: c.colorIndex.get(n) })),
    messageCount: c.messages.length,
  };
}

function ready(c, range) {
  chat = prepareChat(c);
  if (!chat.messages.length) throw new Error('No messages were found in this export.');
  return { type: 'ready', meta: meta(chat), stats: analyze(chat, range) };
}

const handlers = {
  load({ platform, text, bytes, fileName, range }) {
    chat = null;
    telegramChats = null;
    const res = loadInput(platform, { text, bytes: bytes ? new Uint8Array(bytes) : null, fileName });
    if (res.chats) return ready(res.chats[0], range);
    if (res.telegramChats.length === 1) return ready(parseTelegramChat(res.telegramChats[0]), range);
    telegramChats = res.telegramChats;
    return {
      type: 'chooseChat',
      chats: telegramChats
        .map((c, i) => ({ index: i, name: c.name || 'Saved messages', count: c.messages.length, type: c.type }))
        .sort((a, b) => b.count - a.count),
    };
  },
  chooseChat({ index, range }) {
    return ready(parseTelegramChat(telegramChats[index]), range);
  },
  range({ range }) {
    return { type: 'stats', stats: analyze(chat, range) };
  },
  search({ query, range }) {
    return { type: 'search', result: search(chat, query, range) };
  },
  onThisDay({ month, day }) {
    return { type: 'onThisDay', result: onThisDay(chat, month, day) };
  },
};

self.onmessage = (e) => {
  const { id, type, ...args } = e.data;
  try {
    self.postMessage({ id, ok: true, ...handlers[type](args) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err?.message || String(err) });
  }
};
