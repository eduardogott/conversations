const MEDIA_TYPES = {
  sticker: 'sticker',
  voice_message: 'audio',
  audio_file: 'audio',
  video_message: 'video',
  video_file: 'video',
  animation: 'gif',
};

function flattenText(text) {
  if (typeof text === 'string') return text;
  if (!Array.isArray(text)) return '';
  return text.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('');
}

function entitiesOf(msg) {
  if (Array.isArray(msg.text_entities)) return msg.text_entities;
  if (Array.isArray(msg.text)) return msg.text.filter((p) => typeof p === 'object');
  return [];
}

/** "2026-12-10T00:56:12" → wall-clock time stored as UTC milliseconds. */
export function telegramTs(date) {
  const m = String(date).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}

/** The chats in a Telegram Desktop JSON export: one chat, or a whole-account export. */
export function listTelegramChats(json) {
  if (Array.isArray(json?.messages)) return [json];
  if (Array.isArray(json?.chats?.list)) return json.chats.list.filter((c) => Array.isArray(c.messages));
  throw new Error(
    'This file is not a Telegram chat export. In Telegram Desktop, open the chat, choose Export chat history, and pick the "Machine-readable JSON" format.'
  );
}

/**
 * Parse one chat object from a Telegram Desktop JSON export.
 * Returns the same shape as parseWhatsApp.
 */
export function parseTelegramChat(chat) {
  const messages = [];
  const events = [];
  const members = new Set();
  const left = new Set();
  const idToIndex = new Map();
  const pendingReplies = [];

  for (const m of chat.messages || []) {
    const ts = telegramTs(m.date);
    if (Number.isNaN(ts)) continue;

    if (m.type === 'service') {
      const actor = m.actor || '';
      const list = Array.isArray(m.members) ? m.members.filter(Boolean) : [];
      if (actor) members.add(actor);
      if (m.action === 'invite_members' || m.action === 'create_group') list.forEach((n) => members.add(n));
      if (m.action === 'remove_members') list.forEach((n) => left.add(n));
      if (m.action === 'join_group_by_link' && actor) members.add(actor);
      events.push({ ts, text: `${actor} ${String(m.action || '').replace(/_/g, ' ')} ${list.join(', ')}`.trim() });
      continue;
    }
    if (m.type !== 'message') continue;

    const sender = m.from || (m.from_id ? `Deleted account` : 'Unknown');
    let text = flattenText(m.text);
    let kind = 'text';
    let media = null;

    if (m.media_type && MEDIA_TYPES[m.media_type]) media = MEDIA_TYPES[m.media_type];
    else if (m.photo) media = 'photo';
    else if (m.file) media = 'document';
    else if (m.location_information) media = 'location';
    else if (m.poll) media = 'poll';
    else if (m.contact_information) media = 'contact';
    if (media) kind = 'media';
    if (m.media_type === 'sticker') text = '';

    const mentions = [];
    for (const e of entitiesOf(m)) {
      if (e.type === 'mention' && e.text) mentions.push(e.text.replace(/^@/, '@'));
      if (e.type === 'mention_name' && e.text) mentions.push(e.text);
    }

    if (m.from) members.add(m.from);
    idToIndex.set(m.id, messages.length);
    if (m.reply_to_message_id != null) pendingReplies.push([messages.length, m.reply_to_message_id]);
    messages.push({
      ts,
      sender,
      kind,
      media,
      text,
      edited: Boolean(m.edited),
      mentions,
      replyTo: null,
    });
  }

  for (const [idx, target] of pendingReplies) {
    const t = idToIndex.get(target);
    if (t != null) messages[idx].replyTo = t;
  }

  const type = chat.type || '';
  return {
    platform: 'telegram',
    title: chat.name || null,
    chatType: type,
    isGroupHint: type ? type !== 'personal_chat' && type !== 'bot_chat' && type !== 'saved_messages' : null,
    messages,
    events,
    members: [...members],
    left: [...left],
  };
}
