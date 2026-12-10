import { unzipSync, strFromU8 } from 'fflate';
import { parseWhatsApp } from './parse-whatsapp.js';
import { listTelegramChats, parseTelegramChat } from './parse-telegram.js';

/** Pick the chat text out of a WhatsApp "Export chat" zip. */
export function textFromWhatsAppZip(bytes) {
  const files = unzipSync(bytes, { filter: (f) => /\.txt$/i.test(f.name) });
  const names = Object.keys(files);
  if (!names.length) throw new Error('No chat text file was found in this zip. Export the chat again and drop the .zip or the .txt file.');
  const best = names.find((n) => /_chat\.txt$/i.test(n)) || names.find((n) => /whatsapp/i.test(n)) || names[0];
  return strFromU8(files[best]);
}

/**
 * Turn whatever the person gave us (pasted text, .txt, .zip, .json) into chat candidates.
 * Returns { chats: [parsed] } for WhatsApp, or { telegramChats: [raw chat objects] } for Telegram.
 */
export function loadInput(platform, { text, bytes, fileName }) {
  if (platform === 'whatsapp') {
    let content = text;
    if (bytes) {
      const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
      content = isZip ? textFromWhatsAppZip(bytes) : new TextDecoder('utf-8').decode(bytes);
    }
    // iPhone exports start with "[13/10/2023, 21:08:36]", so a leading "[" alone doesn't mean JSON.
    if (content && /^[\s\uFEFF\u200E]*(\{|\[\s*[{\]])/.test(content)) {
      throw new Error('This looks like a Telegram export. Use the Telegram page for JSON files.');
    }
    const chat = parseWhatsApp(content || '');
    // Android names the file after the chat; iPhone names the zip after it and the text "_chat.txt".
    const fromFile = fileName && fileName.replace(/\.(txt|zip)$/i, '').replace(/^WhatsApp Chat\s*(?:with|com|con|-|–)\s*/i, '').trim();
    if (fromFile && !/^_?chat$/i.test(fromFile)) chat.title = fromFile;
    return { chats: [chat] };
  }
  let content = text;
  if (bytes) content = new TextDecoder('utf-8').decode(bytes);
  let json;
  try {
    json = JSON.parse(content);
  } catch {
    throw new Error(
      'This is not a JSON file. In Telegram Desktop, choose Export chat history and set the format to "Machine-readable JSON", then use result.json.'
    );
  }
  const list = listTelegramChats(json);
  if (!list.length) throw new Error('This export has no chats with messages in it.');
  return { telegramChats: list };
}

export { parseTelegramChat };
