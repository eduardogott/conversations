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

describe('WhatsApp placeholders (real pt-BR and en exports)', () => {
  const cases = [
    ['Mensagem de voz omitida', 'media', 'audio'],
    ['<Mensagem de voz omitida>', 'media', 'audio'],
    ['‎áudio ocultado', 'media', 'audio'],
    ['‎imagem ocultada', 'media', 'photo'],
    ['‎figurinha omitida', 'media', 'sticker'],
    ['‎GIF omitido', 'media', 'gif'],
    ['‎Cartão de contato omitido', 'media', 'contact'],
    ['<Visualização única omitida>', 'media', 'media'],
    ['<Mídia oculta>', 'media', 'media'],
    ['voice message omitted', 'media', 'audio'],
    ['Aguardando mensagem. Essa ação pode levar alguns instantes.', 'unavailable', undefined],
    ['Waiting for this message. This may take a while.', 'unavailable', undefined],
    ['‎Missed voice call', 'media', 'call'],
    ['‎Chamada de vídeo perdida', 'media', 'call'],
    ['‎Ligação de voz, 12 min', 'media', 'call'],
    ['Esta mensagem foi apagada pelo administrador Ana', 'deleted', undefined],
  ];
  for (const [body, kind, media] of cases) {
    it(`reads "${body}"`, () => {
      const c = classifyBody(body.replace(/[‎]/g, ''));
      expect(c.kind).toBe(kind);
      if (media) expect(c.media).toBe(media);
      expect(c.text).toBe('');
    });
  }
  it('leaves ordinary sentences alone', () => {
    expect(classifyBody('chamada de vídeo amanhã?').kind).toBe('text');
    expect(classifyBody('isso tá oculto').kind).toBe('text');
    expect(classifyBody('aguardando mensagem dela kkk').kind).toBe('text');
  });
  it('keeps a poll question but not its options', () => {
    const c = classifyBody('ENQUETE:\nPizza ou hambúrguer?\nOPÇÃO: Pizza (3 votos)\nOPÇÃO: Hambúrguer (1 voto)');
    expect(c).toMatchObject({ kind: 'media', media: 'poll', text: 'Pizza ou hambúrguer?' });
  });
});

describe('WhatsApp export with dashes, captions and forwards (format of late 2026)', () => {
  const txt = [
    'As mensagens e as ligações são protegidas com a criptografia de ponta a ponta.',
    '[11/27/26, 2:29:20 PM] Ana: oiie',
    '[11/27/26, 2:29:23 PM] Você: <figurinha omitida>',
    '[11/27/26, 11:28:21 PM] - Você recebeu uma mensagem no seu celular, mas ela não é compatível com sua versão do WhatsApp Web.',
    '[12/3/26, 3:28:28 PM] - [Ligação]',
    '[12/3/26, 4:22:03 PM] Você: <Mensagem de album>',
    '[12/3/26, 4:22:07 PM] Você: <imagem ocultada> minha cidade',
    '[12/3/26, 4:22:08 PM] Você: <imagem ocultada>',
    '[12/3/26, 4:23:00 PM] Ana: [Encaminhada] <áudio omitido>',
    '[12/3/26, 4:24:00 PM] Ana: [Encaminhada] olha isso',
    '[12/3/26, 4:25:00 PM] Ana: <mensagem de voz omitida>',
    '[12/3/26, 4:26:00 PM] Ana: Aguardando mensagem. Essa ação pode levar alguns instantes.',
  ].join('\n');
  const chat = parseWhatsApp(txt);
  it('reads system lines without the dash and skips album markers', () => {
    expect(chat.events.map((e) => e.text)).toEqual([
      'Você recebeu uma mensagem no seu celular, mas ela não é compatível com sua versão do WhatsApp Web.',
      '[Ligação]',
    ]);
    expect(chat.messages).toHaveLength(8);
  });
  it('keeps photo captions and reads forwarded media', () => {
    const [, sticker, cap, photo, fwdAudio, fwdText, voice, waiting] = chat.messages;
    expect(sticker).toMatchObject({ kind: 'media', media: 'sticker' });
    expect(cap).toMatchObject({ kind: 'media', media: 'photo', text: 'minha cidade' });
    expect(photo).toMatchObject({ kind: 'media', media: 'photo', text: '' });
    expect(fwdAudio).toMatchObject({ kind: 'media', media: 'audio' });
    expect(fwdText).toMatchObject({ kind: 'text', text: 'olha isso' });
    expect(voice).toMatchObject({ kind: 'media', media: 'audio' });
    expect(waiting.kind).toBe('unavailable');
  });
});

describe('WhatsApp iPhone export, pt-BR (captions before placeholders)', () => {
  const L = '‎';
  const txt = [
    `[13/10/2023, 21:08:36] Bia ❤️‍🩹: ${L}As mensagens e ligações são protegidas com a criptografia de ponta a ponta.`,
    `${L}[13/10/2023, 21:13:04] Bia ❤️‍🩹: ${L}figurinha omitida`,
    `${L}[01/01/2024, 20:51:26] Bia ❤️‍🩹: Janta ${L}imagem ocultada`,
    `${L}[19/02/2024, 16:19:25] Edu: Notas.pdf • ${L}2 páginas ${L}documento omitido`,
    `${L}[14/10/2023, 21:35:41] Edu: ${L}Cartão do contato omitido`,
    `[20/11/2026, 00:41:25] Edu: ${L}Ligação de voz. ${L}Não atendida`,
    `[20/11/2026, 00:41:29] Edu: ${L}Ligação de voz. ${L}42 segundos`,
    `[10/11/2023, 02:23:32] Bia ❤️‍🩹: ${L}Ligação de vídeo perdida`,
    '[03/12/2026, 17:16:16] Edu:',
    `${L}[03/12/2026, 17:16:16] Edu: ${L}imagem ocultada`,
    '[03/12/2026, 17:17:00] Edu: comprei uma imagem ocultada',
  ].join('\r\n');
  const chat = parseWhatsApp(txt);
  it('names the chat after the sender of the encryption notice', () => {
    expect(chat.title).toBe('Bia ❤️‍🩹');
    expect(chat.events).toHaveLength(1);
  });
  it('reads captions, documents, contacts and calls', () => {
    const m = chat.messages;
    expect(m).toHaveLength(9);
    const at = (d) => m.find((x) => x.ts === d);
    expect(at(Date.UTC(2023, 9, 13, 21, 13, 4))).toMatchObject({ kind: 'media', media: 'sticker' });
    expect(at(Date.UTC(2024, 0, 1, 20, 51, 26))).toMatchObject({ kind: 'media', media: 'photo', text: 'Janta' });
    expect(at(Date.UTC(2024, 1, 19, 16, 19, 25))).toMatchObject({ kind: 'media', media: 'document', text: '' });
    expect(at(Date.UTC(2023, 9, 14, 21, 35, 41))).toMatchObject({ kind: 'media', media: 'contact' });
    expect(m.filter((x) => x.media === 'call')).toHaveLength(3);
    expect(at(Date.UTC(2026, 11, 3, 17, 16, 16))).toMatchObject({ kind: 'media', media: 'photo', text: '' });
    // Without the direction mark it's someone typing, not a placeholder.
    expect(m.at(-1)).toMatchObject({ kind: 'text', text: 'comprei uma imagem ocultada' });
  });
});
