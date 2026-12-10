# Histórico de versões

O WhatsWrapped e o TeleWrapped seguem o [versionamento semântico](https://semver.org/lang/pt-BR/), como o Atalaia e o awb-rs: `MAIOR.MENOR.CORREÇÃO`, no esquema `0.MENOR.CORREÇÃO` até a versão 1.0. Uma função nova sobe o MENOR; uma correção sobe a CORREÇÃO.

O número da versão fica no `package.json`.

## 0.2.0 — 10/12/2026

- **Visual do gttr.com.br**: o cabeçalho é o do site (◆ gttr.com.br, com o nome da ferramenta ao lado e o link para a outra), e as páginas usam as mesmas cores neutras, títulos com serifa, cantos e rodapé em fonte mono. Cada ferramenta continua com a sua cor (verde no WhatsWrapped, azul no TeleWrapped). Na página inicial, as duas ferramentas viraram blocos como os da página inicial do gttr.com.br.
- **Modo escuro**, com o botão ☾/☀ do gttr.com.br. Sem escolha salva, segue o sistema. Os gráficos e a nuvem de palavras são redesenhados ao trocar.
- **Sem lixo do WhatsApp nas palavras e frases**: o que o WhatsApp escreve no lugar de mensagens não entra mais nas contagens de palavras e frases:
  - "Mensagem de voz omitida" e os outros avisos de mídia (com ou sem `< >`), como "áudio ocultado", "figurinha omitida", "GIF omitido", "Cartão de contato omitido" e "Visualização única omitida", em português, inglês e espanhol, contam como mídia.
  - "Aguardando mensagem. Essa ação pode levar alguns instantes." (mensagem que o celular não conseguiu abrir) conta como mensagem, mas sem texto.
  - Chamadas que o iPhone exporta como mensagem ("Chamada de vídeo perdida", "Missed voice call") contam como mídia.
  - "Esta mensagem foi apagada pelo administrador" conta como mensagem apagada.
  - Nas enquetes, só a pergunta conta, sem as opções e os votos.
- **Frases contam uma vez por mensagem**, e um texto longo colado de novo (uma lista, uma corrente) só conta da primeira vez. Antes, uma lista colada algumas vezes enchia o ranking de frases sozinha.
- Terminações como "parceiro(a)" e "amigos(as)" ficam junto da palavra, em vez de virar um "a" solto nas frases.
- Correção: o exemplo no campo de texto do TeleWrapped tinha aspas sem escape, o que quebrava o HTML da página.
- Correção: `npm run sample` cria a pasta `samples/` se ela não existir. A conversa de exemplo do WhatsApp agora tem os avisos de um export real (mídia oculta, mensagem de voz, mensagem aguardando, mensagem apagada).

## 0.1.0 — 10/12/2026

Primeira versão.

- **WhatsWrapped** (`/whatsapp/`): estatísticas de conversas e grupos do WhatsApp, a partir do texto colado ou do `.txt` ou `.zip` exportado no Android ou no iPhone.
- **TeleWrapped** (`/telegram/`): o mesmo para o `result.json` do Telegram Desktop, de uma conversa ou da conta inteira.
- Tudo roda no navegador, num Web Worker; a conversa não é enviada a lugar nenhum (`connect-src 'self'`).
- Período: todo o histórico, um ano ou datas escolhidas.
- Quem fala, ritmo, respostas, horários, palavras, frases, emojis, grupo (calados e menções), busca de palavras, "neste dia" e cards para compartilhar (1080 × 1920).
- Deploy no Cloudflare Pages pelo GitHub Actions.
