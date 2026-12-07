# TathirQuran MCP Server

Free, read-only [Model Context Protocol](https://modelcontextprotocol.io) access to the
Holy Quran with **Shia scholarly translations** — built by
[TathirQuran](https://tathirquran.com), the free one-verse-a-day app (no ads, no
accounts, no payments).

Connect any MCP client to the hosted endpoint (no auth):

```
https://tathirquran-mcp.autocraftpro1.workers.dev/mcp
```

## Tools

| Tool | What it returns |
|---|---|
| `get_todays_ayah` | The verse of the day — Arabic, transliteration, translation, Hijri date |
| `get_ayah` | Any verse by surah/ayah, in any of 5 translations |
| `search_quran` | Full-text search across the Arabic text and all translations |
| `get_tafsir` | Majma' al-Bayan commentary by Shaykh al-Tabarsi (Arabic) |
| `get_prayer_times` | Prayer times by the Ja'fari (Tehran) calculation |
| `get_hijri_occasions` | Wiladat & Shahadat calendar of the Prophet (PBUH) and Ahlul Bayt (AS) |
| `get_saying_of_the_day` | The daily Nahjul Balagha saying of Imam Ali (AS) |

## Translations served (verbatim)

- **English** — M.H. Shakir; Muhammad Sarwar
- **Persian** — Mahdi Ilahi Ghomshei
- **Urdu** — Syed Zeeshan Haider Jawadi; Syed Abu Muhammad Naqvi

All text is served **verbatim** from the published sources held by TathirQuran.
Nothing is generated or paraphrased. Tafsir-e-Namoona (Urdu) is deliberately
**not** served until its publisher's permission scope for AI redistribution is
confirmed in writing.

## Licences & attribution

- Quran Arabic text and the listed translations are served with the
  translator attribution recorded in TathirQuran's database.
- Majma' al-Bayan text: OpenITI release, **CC BY-NC-SA 4.0** — attribution and
  licence are included in every tafsir response.
- Nahjul Balagha sayings: Al-Islam.org / ShiaVault edition, as displayed in the
  TathirQuran app.

## Run it yourself

```bash
npm install
cp .env.example .env   # add the project's public Supabase anon key
npm start              # Node server on :8787, POST /mcp
```

Deploy to Cloudflare Workers (free tier):

```bash
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler deploy
```

## Privacy

No accounts, no tracking, no logging of message content. Requests pass through
to TathirQuran's public data sources only.
