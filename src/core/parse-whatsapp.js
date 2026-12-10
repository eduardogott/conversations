import { cleanInvisible } from './text.js';

// Header of a new message. Android: "10/12/2026 00:56 - " or "12/10/26, 12:56 AM - ".
// iOS: "[10/12/2026, 00:56:12] ". Spaces are normalized before matching.
const DATE = String.raw`(\d{1,4})([\/.\-])(\d{1,2})\2(\d{1,4})\.?,?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([ap]\.?\s?m\.?)?`;
const ANDROID_RE = new RegExp(`^${DATE}\\s*[-–]\\s+`, 'i');
// Newer exports put a dash before system lines: "[12/3/26, 3:28:28 PM] - [Ligação]".
const IOS_RE = new RegExp(`^\\[${DATE}\\]\\s*(?:[-–]\\s+)?`, 'i');

const SENDER_RE = /^([^:\n]{1,80}?):(?:\s([\s\S]*))?$/;
const SYSTEM_VERB_RE =
  /\s(added|removed|left|joined|created|changed|deleted|turned|pinned|adicionou|removeu|saiu|entrou|criou|mudou|alterou|apagou|fixou|añadió|eliminó|salió|se unió|creó|cambió)\b/i;

// Placeholders WhatsApp writes instead of media: "<Mídia oculta>", "<Media omitted>",
// "image omitted", "‎áudio ocultado", "Mensagem de voz omitida", "<Visualização única omitida>".
const MEDIA_NOUNS = [
  'image', 'photo', 'video', 'audio', 'sticker', 'gif', 'document', 'contact card', 'voice message', 'video note',
  'view once (?:photo|video|message|voice message)', 'media',
  'imagem', 'imagem de produto', 'foto', 'vídeo', 'áudio', 'figurinha', 'documento', 'cartão de contato', 'cartão do contato', 'contato',
  'mensagem de voz', 'mensagem de vídeo', 'recado de vídeo', 'mídia', 'midia',
  '(?:mensagem de )?visualização única', '(?:foto|vídeo|imagem) de visualização única',
  'imagen', 'archivo', 'nota de voz', 'mensaje de voz', 'multimedia', 'stickers?', 'medien',
].join('|');
const OMITTED_WORD = '(?:omitted|omitid[oa]|ocultad[oa]|ocult[oa]|excluíd[oa]|ausgeschlossen)';
// Bare form, the whole message: "image omitted", "Mensagem de voz omitida".
const OMITTED_RE = new RegExp(`^(${MEDIA_NOUNS})\\s+${OMITTED_WORD}$`, 'i');
// Bracketed form, which newer exports follow with the caption: "<imagem ocultada> minha cidade".
const BRACKET_OMITTED_RE = new RegExp(`^<\\s*(${MEDIA_NOUNS})\\s+${OMITTED_WORD}\\s*>\\s*([\\s\\S]*)$`, 'i');
// iPhone puts the caption first, then the placeholder after a direction mark:
// "Janta ‎imagem ocultada", "Notas.pdf • ‎2 páginas ‎documento omitido".
const TRAILING_OMITTED_RE = new RegExp(`^([\\s\\S]*?)\\s*\u200e(${MEDIA_NOUNS})\\s+${OMITTED_WORD}\\s*$`, 'i');
// Marks the start of an album; the photos follow as their own messages.
const ALBUM_RE = /^<(mensagem de [áa]lbum|album message|mensaje de [áa]lbum)>$/i;
const ATTACHED_RE = /<(?:attached|anexado|adjunto):\s*([^>]+)>/i;
const FILE_ATTACHED_RE = /^(\S+\.\w{2,5})\s+\((file attached|arquivo anexado|archivo adjunto)\)/i;
const LOCATION_RE = /^(location|localização|ubicación|localizacao):\s|^(live location shared|localização em tempo real compartilhada|ubicación en tiempo real compartida)\.?$/i;
const POLL_RE = /^(poll|enquete|encuesta):\s*$/i;
const POLL_OPTION_RE = /^\s*(option|opção|opcao|opción):\s/i;
const DELETED_RE =
  /^(this message was deleted|you deleted this message|mensagem apagada|essa mensagem foi apagada|esta mensagem foi apagada|você apagou esta mensagem|voce apagou esta mensagem|você apagou essa mensagem|se eliminó este mensaje|eliminaste este mensaje)(\s+(by|pelo|pela|por)\s.{1,80})?\.?$/i;
// A message the phone never managed to decrypt.
const WAITING_RE =
  /^(waiting for this message|aguardando (esta |essa )?mensagem|esperando (este |el )?mensaje)(\.?|\.\s+[^\n]{3,80})$/i;
// Calls show up as messages in iPhone exports: "‎Missed voice call", "‎Ligação de voz. ‎42 segundos",
// "‎Ligação de vídeo perdida", "Ligação de voz perdida. Toque para retornar".
const CALL_TAIL = String.raw`(?:[.,]?\s*(?:\d+\s*(?:segundos?|minutos?|horas?|seconds?|minutes?|hours?|segundos?|s|sec|seg|min|h|hr)\b|não atendida|no answer|toque para retornar|clique para retornar|tap to call back|click to call back|sin respuesta|toca para devolver la llamada))*\.?`;
const CALL_RE = new RegExp(
  String.raw`^(?:(?:missed|silenced)\s+)?(?:group\s+)?(?:voice|video)\s+call${CALL_TAIL}$|` +
    String.raw`^(?:chamada|ligação|llamada)\s+(?:de\s+)?(?:voz|vídeo|video)(?:\s+(?:em|de)\s+grupo|\s+grupal)?(?:\s+(?:perdida|silenciada|não atendida))?${CALL_TAIL}$`,
  'i'
);
const ENCRYPTION_RE = /criptografia de ponta a ponta|end-to-end encrypted|cifrado de extremo a extremo|cifrados de extremo a extremo/i;
const FORWARDED_RE = /^\s*\[(encaminhada|forwarded|reenviado)\]\s*/i;
const EDITED_RE = /\s*<(this message was edited|mensagem editada|esta mensagem foi editada|essa mensagem foi editada|se editó este mensaje)>\s*$/i;

function mediaKindFromName(name) {
  const n = name.toLowerCase();
  if (/sticker|\.webp$/.test(n)) return 'sticker';
  if (/photo|img-|\.(jpe?g|png|heic)$/.test(n)) return 'photo';
  if (/gif/.test(n)) return 'gif';
  if (/video|vid-|\.(mp4|mov|3gp)$/.test(n)) return 'video';
  if (/audio|ptt-|aud-|\.(opus|m4a|mp3|ogg|aac)$/.test(n)) return 'audio';
  if (/\.vcf$/.test(n)) return 'contact';
  return 'document';
}

function mediaKindFromWord(word) {
  const w = word.toLowerCase();
  if (/^(media|mídia|midia|multimedia|medien)$/.test(w)) return 'media';
  if (/voz|voice|ptt/.test(w)) return 'audio';
  if (/visualiza|view once|única|unica/.test(w)) return 'media';
  if (/image|photo|imagem|foto|imagen/.test(w)) return 'photo';
  if (/vídeo|video/.test(w)) return 'video';
  if (/áudio|audio/.test(w)) return 'audio';
  if (/sticker|figurinha/.test(w)) return 'sticker';
  if (/gif/.test(w)) return 'gif';
  if (/contact|contato/.test(w)) return 'contact';
  return 'document';
}

/** Classify the body of a message: plain text, media, deleted, or edited text. */
export function classifyBody(body) {
  let text = body;
  let edited = false;
  // Newer exports mark forwarded messages: "[Encaminhada] <áudio omitido>".
  text = text.replace(FORWARDED_RE, '');
  if (EDITED_RE.test(text)) {
    edited = true;
    text = text.replace(EDITED_RE, '');
  }
  const t = text.trim();
  const first = t.split('\n')[0];
  if (DELETED_RE.test(t)) return { kind: 'deleted', text: '', edited };
  if (WAITING_RE.test(t)) return { kind: 'unavailable', text: '', edited };
  if (ALBUM_RE.test(t)) return { kind: 'album', text: '', edited };
  const bracketed = t.match(BRACKET_OMITTED_RE);
  if (bracketed) return { kind: 'media', media: mediaKindFromWord(bracketed[1]), text: bracketed[2].trim(), edited };
  const omitted = t.match(OMITTED_RE);
  if (omitted) return { kind: 'media', media: mediaKindFromWord(omitted[1]), text: '', edited };
  if (CALL_RE.test(t)) return { kind: 'media', media: 'call', text: '', edited };
  const att = t.match(ATTACHED_RE);
  if (att) {
    const caption = t.replace(ATTACHED_RE, '').trim();
    return { kind: 'media', media: mediaKindFromName(att[1]), text: caption, edited };
  }
  const fa = t.match(FILE_ATTACHED_RE);
  if (fa) {
    const caption = t.slice(fa[0].length).trim();
    return { kind: 'media', media: mediaKindFromName(fa[1]), text: caption, edited };
  }
  if (LOCATION_RE.test(first)) return { kind: 'media', media: 'location', text: '', edited };
  if (POLL_RE.test(first)) {
    // Keep the question, not the options and their vote counts.
    const question = t.split('\n').slice(1).filter((l) => !POLL_OPTION_RE.test(l)).join('\n').trim();
    return { kind: 'media', media: 'poll', text: question, edited };
  }
  if (t === 'null') return { kind: 'media', media: 'media', text: '', edited };
  return { kind: 'text', text, edited };
}

/** Pull @mentions out of the raw text (WhatsApp wraps names in U+2068…U+2069). */
export function extractRawMentions(raw) {
  const out = [];
  for (const m of raw.matchAll(/@⁨([^⁩]{1,60})⁩/g)) out.push(cleanInvisible(m[1]).trim());
  const rest = raw.replace(/@⁨[^⁩]*⁩/g, ' ');
  for (const m of rest.matchAll(/@(\+?\d[\d ]{6,18}\d)/g)) out.push(m[1].replace(/\s/g, ''));
  for (const m of rest.matchAll(/(?:^|\s)@([\p{L}][\p{L}\p{M}'’.-]{1,30})/gu)) out.push(m[1]);
  return out;
}

function splitNames(s) {
  return s
    .split(/,\s*|\s+(?:and|e|y)\s+/i)
    .map((x) => cleanInvisible(x).replace(/^[“"']|[”"'.]$/g, '').trim())
    .filter((x) => x && !/^(you|você|voce|tú|tu)$/i.test(x));
}

/** Names mentioned in system lines such as "Ana added Bia" or "Caio saiu". */
export function membersFromSystem(text) {
  const t = cleanInvisible(text).trim();
  const found = { joined: [], left: [] };
  let m;
  if ((m = t.match(/^(.+?)\s(?:added|adicionou|añadió a?)\s(.+)$/i))) {
    found.joined.push(...splitNames(m[2]), ...splitNames(m[1]));
  } else if ((m = t.match(/^(.+?)\s(?:joined using|entrou usando|se unió usando|joined)/i))) {
    found.joined.push(...splitNames(m[1]));
  } else if ((m = t.match(/^(.+?)\s(?:created (?:the )?group|criou o grupo|creó el grupo)/i))) {
    found.joined.push(...splitNames(m[1]));
  } else if ((m = t.match(/^(.+?)\s(?:removed|removeu|eliminó a?)\s(.+)$/i))) {
    found.left.push(...splitNames(m[2]));
    found.joined.push(...splitNames(m[1]));
  } else if ((m = t.match(/^(.+?)\s(?:left|saiu|salió)\.?$/i))) {
    found.left.push(...splitNames(m[1]));
  }
  return found;
}

function to24h(h, ampm) {
  if (!ampm) return h;
  const pm = /^p/i.test(ampm);
  if (h === 12) return pm ? 12 : 0;
  return pm ? h + 12 : h;
}

/**
 * Decide whether dates are day-first, month-first or year-first.
 * Uses impossible values first, then picks the order that keeps time moving forward.
 */
export function detectDateOrder(headers) {
  if (!headers.length) return 'DMY';
  if (headers.some((h) => h.a.length === 4)) return 'YMD';
  if (headers.some((h) => +h.a > 12)) return 'DMY';
  if (headers.some((h) => +h.b > 12)) return 'MDY';
  const score = (order) => {
    let back = 0;
    let prev = -Infinity;
    for (const h of headers) {
      const ts = buildTs(h, order);
      if (ts < prev) back++;
      prev = ts;
    }
    return back;
  };
  const dmy = score('DMY');
  const mdy = score('MDY');
  if (dmy !== mdy) return dmy < mdy ? 'DMY' : 'MDY';
  return headers.some((h) => h.ampm) ? 'MDY' : 'DMY';
}

function buildTs(h, order) {
  let y, mo, d;
  if (order === 'YMD') [y, mo, d] = [+h.a, +h.b, +h.c];
  else if (order === 'MDY') [mo, d, y] = [+h.a, +h.b, +h.c];
  else [d, mo, y] = [+h.a, +h.b, +h.c];
  if (y < 100) y += 2000;
  return Date.UTC(y, mo - 1, d, to24h(+h.h, h.ampm), +h.mi, +(h.s || 0));
}

function matchHeader(line) {
  const m = line.match(IOS_RE) || line.match(ANDROID_RE);
  if (!m) return null;
  return {
    a: m[1], b: m[3], c: m[4], h: m[5], mi: m[6], s: m[7], ampm: m[8],
    rest: line.slice(m[0].length),
  };
}

/**
 * Parse a WhatsApp "Export chat" text file.
 * Returns { platform, title, messages, events, members, dateOrder }.
 * Timestamps are wall-clock times stored as UTC milliseconds (read them with getUTC*).
 */
export function parseWhatsApp(input, { dateOrder: forcedOrder } = {}) {
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const raw = [];
  for (const original of lines) {
    const line = original.replace(/^[‎‏﻿]+/, '').replace(/[  ]/g, ' ');
    const h = matchHeader(line);
    if (h) raw.push({ header: h, body: h.rest });
    else if (raw.length) raw[raw.length - 1].body += '\n' + original;
  }
  if (!raw.length) {
    throw new Error(
      "This doesn't look like a WhatsApp export. Open the chat, tap the menu, choose Export chat, and paste the whole text file here."
    );
  }

  const order = forcedOrder || detectDateOrder(raw.map((r) => r.header));
  const messages = [];
  const events = [];
  const members = new Set();
  const left = new Set();
  let title = null;

  for (const { header, body } of raw) {
    const ts = buildTs(header, order);
    if (Number.isNaN(ts)) continue;
    const sm = body.match(SENDER_RE);
    const senderCandidate = sm ? cleanInvisible(sm[1]).trim() : null;
    const isSystemLine = !sm || SYSTEM_VERB_RE.test(' ' + senderCandidate);
    if (isSystemLine) {
      const text = cleanInvisible(body).trim();
      events.push({ ts, text });
      const f = membersFromSystem(text);
      f.joined.forEach((n) => members.add(n));
      f.left.forEach((n) => left.add(n));
      continue;
    }
    const rawMsg = sm[2] || '';
    const startsWithMark = /^[‎‏]/.test(rawMsg);
    const mentions = extractRawMentions(rawMsg);
    const msgText = cleanInvisible(rawMsg);
    if (!msgText.trim()) continue; // an empty line opens an album on iPhone
    const c = classifyBody(msgText);
    const trailing = c.kind === 'text' && rawMsg.match(TRAILING_OMITTED_RE);
    if (trailing) {
      const media = mediaKindFromWord(trailing[2]);
      c.kind = 'media';
      c.media = media;
      // A document's "caption" is its file name and page count.
      c.text = media === 'document' ? '' : cleanInvisible(trailing[1]).trim();
    }
    if (c.kind === 'album') continue;
    // iOS writes system notices as "Group name: ‎notice". Media and deletions also carry the mark.
    if (startsWithMark && c.kind === 'text') {
      // iPhone names the chat as the sender of the encryption notice.
      if (!title && ENCRYPTION_RE.test(msgText)) title = senderCandidate;
      events.push({ ts, text: msgText.trim() });
      const f = membersFromSystem(msgText);
      f.joined.forEach((n) => members.add(n));
      f.left.forEach((n) => left.add(n));
      continue;
    }
    messages.push({
      ts,
      sender: senderCandidate,
      kind: c.kind,
      media: c.media || null,
      text: c.text,
      edited: c.edited,
      mentions,
      replyTo: null,
    });
  }

  messages.sort((x, y) => x.ts - y.ts);
  return { platform: 'whatsapp', title, messages, events, members: [...members], left: [...left], dateOrder: order };
}
