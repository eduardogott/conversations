# WhatsWrapped and TeleWrapped

Chat statistics for WhatsApp and Telegram exports, served from `wrapped.gttr.com.br`:

- `/` is a page for picking WhatsApp or Telegram
- `/whatsapp/` is WhatsWrapped (pasted text, `.txt` or `.zip` exports from Android and iPhone)
- `/telegram/` is TeleWrapped (`result.json` from Telegram Desktop, a single chat or a whole-account export)

Everything runs in the browser. The chat is parsed in a Web Worker and never sent anywhere. The `_headers` file sets `connect-src 'self'` so the page can't upload it.

## Metrics

Every metric follows the period picked at the top: all history, one year (a "2026 Wrapped") or a custom date range.

| Area | What it shows |
|---|---|
| Who talks | Messages, share, words, characters, words and characters per message, longest message |
| Rhythm | Most messages in a row, conversation starters, last word, left on read |
| Replies | Median and average reply time, fastest and slowest, who answers whom (groups), balance between the two people (one-to-one chats) |
| When | Messages per day, weekday by hour heat map, by hour, by weekday, busiest day, night owls and early birds, longest streak, longest silence, month by month with trend, chat age |
| Words | Top words, two-word and three-word phrases, word cloud, signature words per person, variety |
| Emojis | Top emojis, favorites and signature emoji per person |
| Groups | Quiet members, @mentions |
| Tools | Word search, on this day, story cards (1080 × 1920 PNG) to share or download |

Rules worth knowing:

- A new conversation starts after 4 hours without messages (`CONVO_GAP` in `src/core/analyze.js`).
- Reply times only count answers within 24 hours.
- "Left on read" is a run of messages that got no message from anyone for 24 hours.
- Common Portuguese, English and Spanish words are left out of word rankings (`src/core/stopwords.js`).
- A phrase counts once per message, and a long text (12 words or more) pasted again counts only the first time (`PASTE_MIN_WORDS`).
- WhatsApp placeholders such as "Mensagem de voz omitida" or "Aguardando mensagem" count as media or empty messages, never as words (`src/core/parse-whatsapp.js`).

## Versions

Changes are listed in [CHANGELOG.md](CHANGELOG.md). The version number lives in `package.json`.

## Develop

Needs Node 20.19 or newer.

```sh
npm install
npm run sample   # writes made-up chats to samples/
npm run dev      # http://localhost:5173/whatsapp/
npm test
npm run build    # output in dist/
```

## Deploy with GitHub Actions

`.github/workflows/deploy.yml` runs the tests and the build on every push and pull request. Then it deploys `dist/` to Cloudflare Pages with Wrangler:

- Pushes to `main` go to production.
- Pull requests get a preview deployment, and the workflow comments the preview link on the PR.
- The first run creates the Pages project if it doesn't exist yet.

One-time setup:

1. **API token.** In Cloudflare, go to My Profile, API Tokens, Create Token, and use the "Edit Cloudflare Workers" template or a custom token with *Account → Cloudflare Pages → Edit*.
2. **GitHub secrets.** In the repo, go to Settings, Secrets and variables, Actions, and add:
   - `CLOUDFLARE_API_TOKEN`: the token from step 1
   - `CLOUDFLARE_ACCOUNT_ID`: shown in the Cloudflare dashboard sidebar on the account home page
   - Optional repository variable `CLOUDFLARE_PROJECT_NAME`, if you want a project name other than `chat-wrapped`
3. **Push to `main`.** The first run creates the project and deploys it to `chat-wrapped.pages.dev`.
4. **Custom domain.** In Cloudflare, open Workers & Pages, then the `chat-wrapped` project, then Custom domains, and add `wrapped.gttr.com.br`. Since `gttr.com.br` is on Cloudflare, the DNS record is created for you.

Don't also connect the repo through the Cloudflare dashboard's Git integration, or every push will deploy twice.
