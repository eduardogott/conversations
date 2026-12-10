// Writes made-up chats to samples/ for trying the site locally:
//   samples/whatsapp-group.txt   (Android, pt-BR dates)
//   samples/whatsapp-dm.txt      (iPhone, US dates)
//   samples/telegram.json        (Telegram Desktop JSON)
import { mkdirSync, writeFileSync } from 'node:fs';

let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const LINES = [
  'bom dia gente', 'kkkkkkk', 'alguém vai no churrasco sábado?', 'eu vou!', 'bora', 'que horas?', 'umas 15h',
  'tô chegando', 'saudade de vcs', 'olha isso 😂😂', 'mds', 'não acredito', 'boa noite', 'alguém viu meu carregador?',
  'pizza hoje?', 'partiu praia', 'que calor', 'vou dormir', 'bom dia, café?', 'hahaha', 'sério??', 'te amo amiga ❤️',
  'parabéns!!! 🎉🎉', 'feliz aniversário 🎂', 'cadê vocês', 'tô no trânsito', 'chego em 10 min', 'pode deixar',
  'combinado então', 'show', 'vamos marcar a viagem', 'Floripa ou Paraty?', 'Paraty com certeza', 'fechou 👍',
  'alguém tem o pix da casa?', 'mandei aqui', 'valeu!', 'que fome', 'açaí?', 'sim sim', 'jogo hoje às 21h ⚽',
  'gooool', 'que jogo', 'ninguém responde nesse grupo', 'oi?', 'desculpa sumi, semana corrida',
];
const PEOPLE = ['Ana Souza', 'Bruno', 'Carla Lima', 'Diego', 'Elisa', 'Fábio', 'Gabi', 'Henrique'];
const WEIGHTS = [30, 22, 15, 12, 8, 6, 5, 2];

function weighted() {
  const total = WEIGHTS.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < PEOPLE.length; i++) if ((r -= WEIGHTS[i]) < 0) return PEOPLE[i];
  return PEOPLE[0];
}

function timeline(start, days, perDay) {
  const out = [];
  for (let d = 0; d < days; d++) {
    if (rand() < 0.25) continue;
    const n = Math.floor(rand() * perDay * 2);
    let t = start + d * 86400e3 + (7 + rand() * 4) * 3600e3;
    for (let i = 0; i < n; i++) {
      t += rand() < 0.1 ? rand() * 5 * 3600e3 : rand() * 6 * 60e3;
      out.push(t);
    }
  }
  return out;
}
const pad = (n) => String(n).padStart(2, '0');
mkdirSync('samples', { recursive: true });
// Placeholders a real Android pt-BR export has in place of media and undecrypted messages.
const PLACEHOLDERS = ['<Mídia oculta>', '<mensagem de voz omitida>', '<figurinha omitida>', '<imagem ocultada> olha isso', 'Aguardando mensagem. Essa ação pode levar alguns instantes.', 'Mensagem apagada'];

// Android pt-BR group
{
  const ts = timeline(Date.UTC(2024, 9, 1), 800, 12);
  const lines = ['01/10/2024 09:00 - As mensagens e ligações são protegidas com a criptografia de ponta a ponta.', '01/10/2024 09:00 - Ana Souza criou o grupo "Amigos da praia"', '01/10/2024 09:01 - Ana Souza adicionou Bruno, Carla Lima, Diego, Elisa, Fábio, Gabi, Henrique e Igor'];
  let prev = null;
  for (const t of ts) {
    const d = new Date(t);
    const head = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
    let who = weighted();
    if (rand() < 0.3 && prev) who = prev;
    prev = who;
    const r = rand();
    const body = r < 0.08 ? pick(PLACEHOLDERS) : r < 0.09 ? `@⁨${pick(PEOPLE).split(' ')[0]}⁩ ${pick(LINES)}` : pick(LINES);
    lines.push(`${head} - ${who}: ${body}`);
  }
  writeFileSync('samples/whatsapp-group.txt', lines.join('\n'));
}

// iPhone US DM
{
  const ts = timeline(Date.UTC(2025, 0, 3), 340, 18);
  const lines = ['‎[1/3/25, 9:00:00 AM] Maya: ‎Messages and calls are end-to-end encrypted.'];
  const EN = ['good morning!', 'hahaha', 'lol', 'did you see that?', 'coffee later?', 'yes!!', 'omw', 'love you ❤️', 'miss you', 'what time?', '8pm', 'perfect', 'sorry, crazy day', 'call me when you can', 'dinner tonight? 🍝', 'sure', 'ok 👍', 'that movie was so good', 'I can’t stop laughing 😂', 'good night 😴'];
  for (const t of ts) {
    const d = new Date(t);
    let h = d.getUTCHours();
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    const who = rand() < 0.56 ? 'Maya' : 'Leo';
    const body = rand() < 0.05 ? '‎image omitted' : pick(EN);
    lines.push(`[${d.getUTCMonth() + 1}/${d.getUTCDate()}/${String(d.getUTCFullYear()).slice(2)}, ${h}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${ap}] ${who}: ${body}`);
  }
  writeFileSync('samples/whatsapp-dm.txt', lines.join('\n'));
}

// Telegram group
{
  const ts = timeline(Date.UTC(2025, 2, 1), 500, 10);
  const messages = [{ id: 1, type: 'service', date: '2025-03-01T10:00:00', actor: 'Ana Souza', action: 'create_group', members: ['Bruno', 'Carla Lima', 'Diego'] }];
  ts.forEach((t, i) => {
    const d = new Date(t).toISOString().slice(0, 19);
    const who = weighted();
    const m = { id: i + 2, type: 'message', date: d, from: who, from_id: 'user' + PEOPLE.indexOf(who), text: pick(LINES) };
    if (rand() < 0.08) Object.assign(m, { media_type: 'sticker', text: '' });
    if (rand() < 0.1 && i > 0) m.reply_to_message_id = i + 1;
    messages.push(m);
  });
  writeFileSync('samples/telegram.json', JSON.stringify({ name: 'Amigos', type: 'private_group', id: 1, messages }, null, 1));
}
console.log('Wrote samples/whatsapp-group.txt, samples/whatsapp-dm.txt and samples/telegram.json');
