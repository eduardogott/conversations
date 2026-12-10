# Histórico de versões

O WhatsWrapped e o TeleWrapped seguem o [versionamento semântico](https://semver.org/lang/pt-BR/), como o Atalaia e o awb-rs: `MAIOR.MENOR.CORREÇÃO`, no esquema `0.MENOR.CORREÇÃO` até a versão 1.0. Uma função nova sobe o MENOR; uma correção sobe a CORREÇÃO.

O número da versão fica no `package.json`.

## 0.2.1 — 10/12/2026

Correções conferidas com um export real do iPhone (pt-BR, 2023 a 2026, 300 mil mensagens).

- **Exports do iPhone voltaram a abrir**: o arquivo começa com `[13/10/2023, 21:08:36]`, e o WhatsWrapped achava que o `[` era o começo de um JSON do Telegram e mandava usar o TeleWrapped. Agora só recusa o que de fato parece JSON.
- **Legenda antes do aviso**: no iPhone a legenda vem primeiro (`Janta ‎imagem ocultada`). A mensagem conta como foto, e só a legenda como texto, em vez de "imagem ocultada" ir parar entre as palavras mais usadas. Em documentos (`Notas.pdf • ‎2 páginas ‎documento omitido`), o nome do arquivo não conta como texto. Sem a marca invisível que o WhatsApp põe antes do aviso, é alguém escrevendo, e continua sendo texto.
- **Chamadas no formato do iPhone** ("Ligação de voz. ‎42 segundos", "Ligação de voz. ‎Não atendida", "Ligação de vídeo perdida") contam como mídia, em vez de aviso do sistema.
- "Cartão do contato omitido" e "imagem de produto omitida" contam como mídia.
- A linha vazia que o iPhone põe antes de um álbum (`[03/12/2026, 17:16:16] Edu:`) não conta como mensagem nem como aviso.
- **Nome da conversa**: no iPhone, o texto se chama `_chat.txt`, então o nome vem do zip (`WhatsApp Chat - Nome.zip`) ou, no `.txt` solto, do remetente do aviso de criptografia, que é o nome da conversa. Antes aparecia "_chat".

## 0.2.0 — 10/12/2026

- **Visual do gttr.com.br**: o cabeçalho é o do site (◆ gttr.com.br, com o nome da ferramenta ao lado e o link para a outra), e as páginas usam as mesmas cores neutras, títulos com serifa, cantos e rodapé em fonte mono. Cada ferramenta continua com a sua cor (verde no WhatsWrapped, azul no TeleWrapped). Na página inicial, as duas ferramentas viraram blocos como os da página inicial do gttr.com.br.
- **Modo escuro**, com o botão ☾/☀ do gttr.com.br. Sem escolha salva, segue o sistema. Os gráficos e a nuvem de palavras são redesenhados ao trocar.
- **Sem lixo do WhatsApp nas palavras e frases**, conferido com um export real (iPhone, pt-BR, dezembro de 2026). O que o WhatsApp escreve no lugar de mensagens não entra mais nas contagens:
  - `<mensagem de voz omitida>`, `<figurinha omitida>`, `<imagem ocultada>`, `<vídeo omitido>`, `<áudio omitido>`, `<documento omitido>` e os demais avisos de mídia, com ou sem `< >`, em português, inglês e espanhol, contam como mídia. Quando o aviso vem seguido de legenda (`<imagem ocultada> minha cidade`), a legenda conta como texto da foto.
  - `<Mensagem de album>` não conta como mensagem; as fotos do álbum vêm logo depois, cada uma na sua linha.
  - `[Encaminhada]` sai do começo das mensagens encaminhadas, então um áudio encaminhado conta como áudio.
  - "Aguardando mensagem. Essa ação pode levar alguns instantes." (mensagem que o celular não conseguiu abrir) conta como mensagem, mas sem texto.
  - Avisos do sistema no formato novo (`[12/3/26, 3:28:28 PM] - [Ligação]`) não levam mais o "- " junto.
  - Chamadas que o iPhone exporta como mensagem ("Chamada de vídeo perdida", "Missed voice call") contam como mídia.
  - "Esta mensagem foi apagada pelo administrador" conta como mensagem apagada.
  - Nas enquetes, só a pergunta conta, sem as opções e os votos.
- **Risadas de teclado** ("kakakakak", "kaksksks", "kajskajsj") contam como "kkkk", como as de só "k".
- Emojis com gênero ou profissão (🤦‍♀️) aparecem certos; antes perdiam o seletor de emoji e podiam aparecer separados.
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
