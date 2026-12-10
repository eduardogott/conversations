import { describe, it, expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { loadInput } from '../src/core/load.js';

const chat = '10/12/2026 00:56 - Ana: oi\n10/12/2026 00:57 - Bia: oi!';

describe('loading files', () => {
  it('reads the chat out of a WhatsApp zip', () => {
    const zip = zipSync({ '_chat.txt': strToU8(chat), 'IMG-1.jpg': new Uint8Array([1, 2, 3]) });
    const res = loadInput('whatsapp', { bytes: zip, fileName: 'WhatsApp Chat - Bia.zip' });
    expect(res.chats[0].messages).toHaveLength(2);
  });
  it('reads pasted text', () => {
    expect(loadInput('whatsapp', { text: chat }).chats[0].messages).toHaveLength(2);
  });
  it('points Telegram files to the Telegram page and vice versa', () => {
    expect(() => loadInput('whatsapp', { text: '{"messages": []}' })).toThrow(/Telegram page/);
    expect(() => loadInput('telegram', { text: chat })).toThrow(/Machine-readable JSON/);
  });
});
