import { describe, it, expect } from 'vitest';
import { parseWhatsApp } from '../src/core/parse-whatsapp.js';
import { prepareChat, analyze, search, onThisDay } from '../src/core/analyze.js';
import { tokenize, extractEmojis } from '../src/core/text.js';

const txt = [
  '01/01/2025 10:00 - Ana: bom dia! 😂😂',
  '01/01/2025 10:01 - Ana: acordou?',
  '01/01/2025 10:05 - Beto: bom dia kkkkkk 😂',
  '01/01/2025 10:06 - Ana: bora praia hoje',
  '02/01/2025 23:30 - Beto: bom dia atrasado kkk',
  '02/01/2025 23:31 - Beto: praia amanhã?',
  '05/01/2025 09:00 - Ana: desculpa sumi, praia sim 👍🏽',
  '01/01/2026 10:00 - Ana: feliz ano novo! bom dia',
  '01/01/2026 10:02 - Beto: feliz ano novo 🎉',
].join('\n');

const chat = prepareChat(parseWhatsApp(txt));

describe('text helpers', () => {
  it('folds laughter and drops links', () => {
    expect(tokenize('KKKKK kkk https://x.com hahaha')).toEqual(['kkkk', 'kkkk', 'haha']);
  });
  it('counts emojis without skin tones', () => {
    expect(extractEmojis('ok 👍🏽👍 © ❤️ ❤')).toEqual(['👍', '👍', '❤\uFE0F', '❤\uFE0F']);
    expect(tokenize('8pm 2x ok')).toEqual(['ok']);
  });
});

describe('analyze', () => {
  const s = analyze(chat);
  it('counts messages and shares', () => {
    expect(s.overview.totalMessages).toBe(9);
    expect(s.people[0]).toMatchObject({ name: 'Ana', messages: 5 });
    expect(s.people[1].share).toBeCloseTo(4 / 9);
    expect(s.isGroup).toBe(false);
  });
  it('finds bursts, starters, streaks and silences', () => {
    expect(s.maxBurst).toMatchObject({ len: 2 });
    const ana = s.people.find((p) => p.name === 'Ana');
    expect(ana.starts).toBe(3); // first message, 5 Jan, 1 Jan 2026
    expect(s.streak.len).toBe(2);
    expect(s.silence.from).toBe(Date.UTC(2025, 0, 5, 9, 0));
  });
  it('measures reply times and the left-on-read count', () => {
    const beto = s.people.find((p) => p.name === 'Beto');
    expect(beto.replyTimes).toBeUndefined();
    expect(beto.replyMedian).toBe(3 * 60e3); // replies of 4 min and 2 min
    expect(beto.ignored).toBe(1); // "praia amanhã?" waited 2+ days
  });
  it('ranks words, phrases and emojis', () => {
    expect(s.words[0][0]).toBe('bom');
    expect(s.bigrams[0]).toEqual(['bom dia', 4]);
    expect(s.emojis[0]).toEqual(['😂', 3]);
  });
  it('filters by period', () => {
    const y = analyze(chat, { from: Date.UTC(2026, 0, 1), to: Date.UTC(2026, 11, 31) });
    expect(y.overview.totalMessages).toBe(2);
    expect(analyze(chat, { from: Date.UTC(2024, 0, 1), to: Date.UTC(2024, 0, 2) }).empty).toBe(true);
  });
  it('builds the response balance for a one-to-one chat', () => {
    expect(s.balance.rows[0]).toMatchObject({ a: 5, b: 4 });
  });
});

describe('search and on this day', () => {
  it('finds a word, ignoring accents and case', () => {
    const r = search(chat, 'PRAIA');
    expect(r.total).toBe(3);
    expect(r.byPerson[0]).toMatchObject({ name: 'Ana', count: 2 });
    expect(search(chat, 'amanha').total).toBe(1);
  });
  it('returns messages from the same day in other years', () => {
    const r = onThisDay(chat, 1, 1);
    expect(r.map((x) => x.year)).toEqual([2026, 2025]);
    expect(r[1].count).toBe(4);
  });
});

describe('phrase rankings ignore pasted lists', () => {
  const list = 'Beijar: você parceiro(a) não se aplica\nAbraçar: você parceiro(a) não se aplica\nDançar: você parceiro(a) não se aplica';
  const lines = [];
  for (let i = 0; i < 5; i++) lines.push(`0${i + 1}/03/2025 10:00 - Ana: ${list}`);
  lines.push('06/03/2025 10:00 - Beto: Mensagem de voz omitida');
  lines.push('06/03/2025 10:01 - Beto: Aguardando mensagem. Essa ação pode levar alguns instantes.');
  lines.push('06/03/2025 10:02 - Ana: mais ou menos');
  lines.push('06/03/2025 10:03 - Beto: mais ou menos');
  const r = analyze(prepareChat(parseWhatsApp(lines.join('\n'))));
  const phrases = [...r.bigrams, ...r.trigrams].map(([g]) => g);
  it('counts a repeated paste once and keeps "(a)" with its word', () => {
    expect(phrases.filter((g) => g.split(' ').includes('a'))).toEqual([]);
    expect(r.words.find(([w]) => w === 'parceiro')?.[1]).toBe(3);
    // Once per message, and the four copies of the list don't count: one use is below the cut-off of two.
    expect(phrases).not.toContain('você parceiro');
  });
  it('drops WhatsApp placeholders from word rankings', () => {
    expect(phrases.join(' | ')).not.toMatch(/omitida|aguardando|instantes/);
    expect(Object.fromEntries(r.trigrams)['mais ou menos']).toBe(2);
  });
});
