# Bol Do

Talk for 90 seconds about something you did. Get a post you can publish, in your own voice.

**Live:** [bol-do-one.vercel.app](https://bol-do-one.vercel.app/) · **Demo video:** _coming 28 December_

Writing about your own work feels like bragging, and doing it in three languages is a second job. Bol Do takes one voice note and returns your post in the language you spoke, in English, and in any of ten Indian languages. It ranks three opening lines, flags what you might regret, and reads the post back in your cloned voice. Every step runs on Sarvam.

![The draft screen: three versions, ranked hooks and the regret check](docs/screenshots/3-draft.png)

## What it does

1. **Record** up to 90 seconds, play it back, record again if you want.
2. **Confirm** the cleaned transcript. "What I changed" lists every correction Dictate made.
3. **Read three versions**: your voice, English, and a third language from a list of ten. Switch between LinkedIn and X lengths.
4. **Pick a hook.** Each of three has a probability from Sarvam Prism. Tapping one puts it on top of every version.
5. **Check for regret.** Prism scores four questions, and a plain regex pass removes phone numbers, emails, links, @handles and addresses. Nothing is blocked.
6. **Hear it** in your cloned voice, then copy it or open it in LinkedIn.

| Open | Record |
|---|---|
| ![Open](docs/screenshots/1-open.png) | ![Record](docs/screenshots/2-record.png) |

## Sarvam APIs used

| Product | Endpoint | Model | What it does | Price |
|---|---|---|---|---|
| Dictate | `POST /v2/dictate/jobs` | `dictate-v1-2026-11-05` | Clean text, corrections and extracted facts from the voice note | ₹0.50 per minute |
| Sarvam 105B | `POST /v2/chat/completions` | `sarvam-105b` | Three versions of the post, three hooks | ₹10 in, ₹25 out per 1M tokens |
| Sarvam Prism | `POST /v2/systemone` | `sarvam-prism` | Ranks the hooks, scores the regret check | ₹4 per 1M input tokens |
| Voice cloning | `POST /voices/create`, `/voices/clone` | | Reads posts back in your voice | ₹2 per 1,000 characters |
| Bulbul | `POST /text-to-speech` | `bulbul:v4-flash` | Reads posts back when there is no clone | ₹2 per 1,000 characters |

## The ten languages

Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi and Odia. One table, [lib/languages.ts](lib/languages.ts), drives all of them.

[docs/languages/](docs/languages/) holds a sample post and a read-back for each, made by `npm run languages:smoke`. The script writes a post in the language, speaks it with Bulbul, then sends that audio back to Dictate and checks that the right language is detected. The voices in these samples are synthetic, so they show the loop runs, not how it copes with every accent.

## How it works

```mermaid
flowchart LR
  mic[Browser recording] --> job[Dictate job]
  job --> confirm[You confirm the text]
  confirm --> write[105B: three versions]
  write --> hooks[105B: three hooks] --> rank[Prism: rank]
  write --> regret[Regex scrub, then Prism: regret]
  write --> speak[Cloned voice or Bulbul]
```

- **Why the job route.** A Dictate clip stops at 30 seconds and a voice note runs to 90. The app creates one job, then checks it every 5 seconds. Checking is free; creating a second job is not, so it never does that on its own.
- **Why server-side.** Every Sarvam call is in a Next.js route handler, so the API key never reaches the browser. [lib/sarvam.ts](lib/sarvam.ts) is the only file that talks to Sarvam.
- **Keeping it honest.** The prompt allows only facts from the note. Code then checks length, script and numbers. A number that is not in your note triggers one rewrite, and a warning if it survives.
- **Saving credits.** Read-backs are cached in the browser, so replays are free. Changing the third language rewrites only that version.

## Run it

You need Node 20.9 or later and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/lakshya0310/bol-do.git
cd bol-do
npm install
cp .env.example .env.local   # then paste your key after SARVAM_API_KEY=
npm run dev
```

Open http://localhost:3000 and allow the microphone.

| Command | What it does |
|---|---|
| `npm test` | Unit tests, no API calls |
| `npm run languages:smoke` | All ten languages, about ₹4 of credits. Add `-- ta or` to run some |

To see error states without waiting for one, add `?fail=402`, `?fail=429`, `?fail=failed`, `?fail=degraded` or `?slow=1` to the URL. `?cheap=1` uses the Bulbul voice instead of the clone.

## What it costs

Estimated from Sarvam's listed prices, before GST. The footer keeps a running total from real usage.

| Step | Cost |
|---|---|
| Dictate, 90 seconds | ₹0.75 |
| Three versions and three hooks on 105B | about ₹0.03 |
| Hooks and regret on Prism | about ₹0.01 |
| One read-back, 650 characters | ₹1.30 |
| **One post, voice included** | **about ₹2.10** |

## Limits

- It does not post for you, and it does not add facts you did not say.
- The regret check is a second opinion, not a guarantee. Read the post before you publish it.
- Read-back stops at 2,200 characters per version.
- Your voice sample is stored on Sarvam as a cloned voice. The app has no button to delete it yet.
- Drafts live in the open tab. Refreshing loses them.
- Not done, on purpose: accounts, a database, streaming speech, live dictation, Saaras, Vision, document translation, payments, a mobile app, a Hindi interface, analytics, anything multi-user.

## Built during

The Sarvam Year-End Hackathon, 26 to 29 December 2026. Track: Post More Online.
