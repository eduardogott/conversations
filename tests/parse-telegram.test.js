import { describe, it, expect } from 'vitest';
import { listTelegramChats, parseTelegramChat } from '../src/core/parse-telegram.js';

const chat = {
  name: 'Família',
  type: 'private_group',
  id: 1,
  messages: [
    { id: 1, type: 'service', date: '2026-01-01T10:00:00', actor: 'Mãe', action: 'create_group', members: ['Pai', 'Lia'] },
    { id: 2, type: 'message', date: '2026-01-01T10:01:00', from: 'Mãe', from_id: 'user1', text: 'Feliz ano novo! 🎉' },
    {
      id: 3, type: 'message', date: '2026-01-01T10:02:30', from: 'Lia', from_id: 'user2', reply_to_message_id: 2,
      text: ['obrigada ', { type: 'mention_name', text: 'Mãe', user_id: 1 }],
      text_entities: [{ type: 'plain', text: 'obrigada ' }, { type: 'mention_name', text: 'Mãe', user_id: 1 }],
    },
    { id: 4, type: 'message', date: '2026-01-01T10:03:00', from: 'Pai', from_id: 'user3', media_type: 'voice_message', text: '' },
    { id: 5, type: 'message', date: '2026-01-01T10:04:00', from: 'Pai', from_id: 'user3', photo: 'photos/1.jpg', text: 'olha', edited: '2026-01-01T10:05:00' },
  ],
};

describe('Telegram JSON', () => {
  it('accepts a single chat or a whole-account export', () => {
    expect(listTelegramChats(chat)).toHaveLength(1);
    expect(listTelegramChats({ chats: { list: [chat, { name: 'x', messages: [] }] } })).toHaveLength(2);
    expect(() => listTelegramChats({ foo: 1 })).toThrow(/Telegram/);
  });
  it('parses messages, replies, mentions, media and members', () => {
    const c = parseTelegramChat(chat);
    expect(c.isGroupHint).toBe(true);
    expect(c.messages).toHaveLength(4);
    expect(c.messages[1]).toMatchObject({ sender: 'Lia', text: 'obrigada Mãe', replyTo: 0, mentions: ['Mãe'] });
    expect(c.messages[2]).toMatchObject({ kind: 'media', media: 'audio' });
    expect(c.messages[3]).toMatchObject({ kind: 'media', media: 'photo', text: 'olha', edited: true });
    expect(c.members).toEqual(expect.arrayContaining(['Mãe', 'Pai', 'Lia']));
    expect(c.messages[0].ts).toBe(Date.UTC(2026, 0, 1, 10, 1));
  });
});
