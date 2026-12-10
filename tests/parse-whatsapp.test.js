import { describe, it, expect } from 'vitest';
import { parseWhatsApp, detectDateOrder, classifyBody } from '../src/core/parse-whatsapp.js';

const utc = (y, mo, d, h, mi, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s);

describe('WhatsApp Android pt-BR', () => {
  const txt = [
    '13/01/2026 21:04 - As mensagens e ligações são protegidas com a criptografia de ponta a ponta.',
    '13/01/2026 21:04 - Ana criou o grupo "Viagem"',
    '13/01/2026 21:05 - Ana adicionou Bruno, Carla e Diego',
    '13/01/2026 21:06 - Ana: Bom dia gente!',
    'segunda linha',
    '13/01/2026 21:07 - Bruno: <Mídia oculta>',
    '13/01/2026 21:08 - Carla: Mensagem apagada',
    '13/01/2026 21:09 - Bruno: oi @⁨Ana⁩ tudo bem? <Mensagem editada>',
    '14/01/2026 08:00 - Diego saiu',
  ].join('\n');
  const chat = parseWhatsApp(txt);

  it('reads day-first dates and multi-line messages', () => {
    expect(chat.dateOrder).toBe('DMY');
    expect(chat.messages).toHaveLength(4);
    expect(chat.messages[0]).toMatchObject({ sender: 'Ana', text: 'Bom dia gente!\nsegunda linha', ts: utc(2026, 1, 13, 21, 6) });
  });
  it('separates system lines, media, deletions and edits', () => {
    expect(chat.events).toHaveLength(4);
    expect(chat.messages[1]).toMatchObject({ kind: 'media', media: 'media' });
    expect(chat.messages[2]).toMatchObject({ kind: 'deleted' });
    expect(chat.messages[3]).toMatchObject({ kind: 'text', edited: true, mentions: ['Ana'] });
    expect(chat.messages[3].text).toBe('oi @Ana tudo bem?');
  });
  it('collects group members from system lines', () => {
    expect(chat.members).toEqual(expect.arrayContaining(['Ana', 'Bruno', 'Carla', 'Diego']));
    expect(chat.left).toEqual(['Diego']);
  });
});

describe('WhatsApp Android en-US (12-hour)', () => {
  const txt = [
    '12/9/26, 11:58 PM - John: hey',
    '12/10/26, 12:01 AM - Mary: IMG-20261210-WA0001.jpg (file attached)',
    'look at this',
    '12/10/26, 1:15 PM - John: lunch?',
  ].join('\n');
  const chat = parseWhatsApp(txt);
  it('reads month-first dates and AM/PM', () => {
    expect(chat.dateOrder).toBe('MDY');
    expect(chat.messages.map((m) => m.ts)).toEqual([utc(2026, 12, 9, 23, 58), utc(2026, 12, 10, 0, 1), utc(2026, 12, 10, 13, 15)]);
    expect(chat.messages[1]).toMatchObject({ kind: 'media', media: 'photo', text: 'look at this' });
  });
});

describe('WhatsApp iOS', () => {
  const txt = [
    '‎[10/12/2026, 00:56:12] Amigos: ‎Messages and calls are end-to-end encrypted.',
    '[10/12/2026, 00:57:01] Paula: ‎image omitted',
    '[10/12/2026, 00:57:30] Paula: ‎<attached: 00000012-AUDIO-2026-12-10-00-57-30.opus>',
    '[10/12/2026, 00:58:00] Rafa: que foto linda 😍😍',
    '[10/12/2026, 00:59:00] Rafa: ‎This message was deleted.',
  ].join('\n');
  const chat = parseWhatsApp(txt);
  it('treats marked group lines as system notices', () => {
    expect(chat.events).toHaveLength(1);
    expect(chat.messages.map((m) => m.sender)).toEqual(['Paula', 'Paula', 'Rafa', 'Rafa']);
  });
  it('reads seconds and media kinds', () => {
    expect(chat.messages[0]).toMatchObject({ kind: 'media', media: 'photo', ts: utc(2026, 12, 10, 0, 57, 1) });
    expect(chat.messages[1]).toMatchObject({ kind: 'media', media: 'audio' });
    expect(chat.messages[3]).toMatchObject({ kind: 'deleted' });
  });
});

describe('date order detection', () => {
  it('uses the order that keeps time moving forward', () => {
    const h = (a, b, c) => ({ a, b, c, h: '10', mi: '00' });
    expect(detectDateOrder([h('01', '02', '2026'), h('01', '03', '2026'), h('02', '01', '2026')])).toBe('MDY');
    expect(detectDateOrder([h('2026', '01', '02')])).toBe('YMD');
  });
});

describe('body classification', () => {
  it('recognizes locations and plain text', () => {
    expect(classifyBody('location: https://maps.google.com/?q=1,2').media).toBe('location');
    expect(classifyBody('just text').kind).toBe('text');
  });
  it('rejects text that is not an export', () => {
    expect(() => parseWhatsApp('hello there')).toThrow(/WhatsApp export/);
  });
});
