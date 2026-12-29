# Bol Do

**Talk for 90 seconds about something you did. Get a post you can publish, where every line is something you really said.**

**[Try it live](https://bol-do-one.vercel.app/)** · **[Demo video, 52 s](https://bol-do-one.vercel.app/demo.mp4)** · **[Project deck](docs/bol-do-deck.pdf)**

Sarvam Year-End Hackathon 2026 · Track: Post More Online · Ten Sarvam products · Ten Indian languages, spoken and written

[![Watch the film](docs/screenshots/film.jpg)](https://bol-do-one.vercel.app/demo.mp4)

## Try it in one minute

No login and no microphone needed.

1. Open [bol-do-one.vercel.app](https://bol-do-one.vercel.app/) on a phone or laptop.
2. Tap a sample note: हिन्दी, தமிழ் or English. It is an audio file and takes the same path as your own voice.
3. Tap **Looks right, write it**. Three versions of the post appear.
4. Tap **Show where I said it**. Each line now sits beside the words it came from. This is the heart of Bol Do.
5. Tap **Say a change** and say "make it shorter", if you have a microphone.

## Why it exists

"Post more online" is an easy resolution to make and a hard one to keep. Writing about your own work feels like bragging, doing it in your own language and in English is a second job, and an AI writer makes you sound like someone else and invents things you never did.

Talking is easy. So Bol Do starts from your voice and holds the AI to it:

- **Your words, with proof.** Tap "Show where I said it" and each line of the post appears beside the sentence of your note it came from. Lines with no source are marked. The model answers with sentence numbers only, and code looks the words up, so it cannot make up a quote.
- **Your language first.** You get the post in the language you spoke, in English, and in any of ten Indian languages. It can read each one back to you, in your own cloned voice if you want.
- **Your resolution, kept.** Pick how many times a week you want to post. Bol Do counts the posts you send and the weeks in a row you made it.
- **Stuck? Get interviewed.** A Sarvam voice agent asks up to four short questions in your language. Only your answers become the note, never its questions.

Ten Sarvam products do the work, and every AI call goes through Sarvam.

![The draft screen: three versions, ranked hooks, and each line beside the sentence it came from](docs/screenshots/3-draft.png)

## What it does

1. **Record** up to 90 seconds, play it back, record again if you want.
2. **Confirm** the cleaned transcript. "What I changed" lists every correction Dictate made.
3. **Add a photo or PDF** if you like, such as a slide or poster. It is used only to spell names and get numbers right.
4. **Read three versions**: your voice, English, and a third language from a list of ten. Switch between LinkedIn and X lengths.
5. **Say a change.** "Make it shorter and leave out the name", in any language. Every version is rewritten, and you can undo it.
6. **Pick a hook.** Each of three has a probability from Sarvam Prism. Tapping one puts it on top of every version. Ask for three new ones and the button tells you what that costs.
7. **See where you said it.** Every line of the post beside your own words, and anything you said that was left out.
8. **Check before posting.** Prism scores four questions about regret. A second model compares the post with your note and quotes anything you did not say. A plain regex pass removes phone numbers, emails, links, @handles and addresses. Nothing is blocked.
9. **Hear it** in your cloned voice, which you can record again or delete at any time, then copy it or post it: X opens with the text already filled in, and so does LinkedIn on a computer; on a phone, LinkedIn goes through the share menu. A long post can go to X as a numbered thread, split only at sentence ends.
10. **Come back to it.** Your last ten posts stay in your browser, with their read-backs. Remove one and its audio goes too.

On a phone: open it, confirm what it heard, and see where you said each line.

![Three phone screens: the opening screen, the transcript to confirm, and each line of the post beside the sentence it came from](docs/screenshots/4-phone.png)

## Sarvam APIs used

| Product | Endpoint | Model | What it does | Price |
|---|---|---|---|---|
| Dictate | `POST /v2/dictate/jobs` | `dictate-v1-2026-11-05` | Clean text, corrections and extracted facts from the voice note | ₹0.50 per minute |
| Sarvam 105B | `POST /v2/chat/completions` | `sarvam-105b` | Three versions of the post, three hooks | ₹10 in, ₹25 out per 1M tokens |
| Sarvam Prism | `POST /v2/systemone` | `sarvam-prism` | Ranks the hooks, scores the regret check, and picks which sentences stay when you ask for a shorter post | ₹4 per 1M input tokens |
| Saaras | `POST /speech-to-text` | `saaras:v4`, translate mode | Hears a spoken change in any language and returns it in English | ₹0.49 per minute |
| Token Factory | `POST /v2/chat/completions` | `deepseekv4.1-flash-1214` | Finds the sentence of your note behind each line of the post, and checks every version and hook against the note before you see it, so the writer does not mark its own work. Unsupported lines are rewritten or cut | ₹14 in, ₹55 out per 1M tokens |
| Voice Agents | `GET /api/app-runtime/…/url` on `apps.sarvam.ai`, then a WebSocket | your agent | Interviews you when you do not know what to say. The server asks for a one-time call link, so the key stays off the browser | ₹3.50 per minute |
| Document AI | `POST /doc-ai/v1/job/parse` | | Reads an attached photo or PDF | ₹0.50 per page |
| Sarvam Translate | `POST /translate` | `sarvam-translate:v1` | Twelve more languages, text only | ₹2 per 1,000 characters |
| Voice cloning | `POST /voices/create`, `/voices/clone`, `DELETE /voices/delete/{id}` | | Reads posts back in your voice, and deletes it when you ask | ₹2 per 1,000 characters |
| Bulbul | `POST /text-to-speech` | `bulbul:v4-flash` | Reads posts back when there is no clone | ₹2 per 1,000 characters |

Outside the app, [Sarvam Cowork](https://indus.sarvam.ai/indus) made the [six-slide project deck](docs/bol-do-deck.pdf) from this README. The app does not call Cowork, so it is not one of the ten above.

## The ten languages

Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi and Odia. One table, [lib/languages.ts](lib/languages.ts), drives all of them.

[docs/languages/](docs/languages/) holds a sample post and a read-back for each, made by `npm run languages:smoke`. The script writes a post in the language, speaks it with Bulbul, then sends that audio back to Dictate and checks that the right language is detected. The voices in these samples are synthetic, so they show the loop runs, not how it copes with every accent.

### Twelve more, as text only

Assamese, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Nepali, Sanskrit, Santali, Sindhi and Urdu. Bulbul does not speak these, so they have no read-back and are not part of the claim above. [Samples](docs/languages/text-only.md).

## How it works

```mermaid
flowchart LR
  mic[Browser recording] --> job[Dictate job]
  job --> confirm[You confirm the text]
  doc[Photo or PDF: Document AI] -.-> confirm
  confirm --> write[105B: three versions]
  write --> hooks[105B: three hooks] --> rank[Prism: rank]
  write --> regret[Regex scrub, then Prism: regret]
  write --> facts[Token Factory: was this said, and where?]
  change[Spoken change: Saaras] -.-> write
  write --> speak[Cloned voice or Bulbul]
```

- **Why the job route.** A Dictate clip stops at 30 seconds and a voice note runs to 90. The app creates one job, then checks it every 5 seconds. Checking is free; creating a second job is not, so it never does that on its own.
- **Why server-side.** Every Sarvam call is in a Next.js route handler, so the API key never reaches the browser. [lib/sarvam.ts](lib/sarvam.ts) is the only file that talks to Sarvam.
- **Keeping it honest.** The prompt allows only facts from the note, then code and other models check the result. A number that is not in your note triggers one rewrite, and a warning if it survives. A friend is "they" in English unless the note shows otherwise, as "बहन" or "रही थी" does.
- **Saving credits.** Read-backs are cached in the browser, so replays are free. Changing the third language rewrites only that version.

## What testing changed

| Problem found | Before | Fix | After |
|---|---|---|---|
| The writer added lessons nobody had said | 9 of 18 runs | A second model checks every version against the note | 0 of 17 runs |
| Hindi's "वो" does not say he or she, but English said "he" for a friend or teammate | 12 of 12 posts | Prism looks for what in the note shows it, and a guess is sent back | 0 of 36 posts |

These are small tests on short notes, run by hand during the build. Most used typed notes or synthetic speech, not real recordings.

## Run it

You need Node 20.9 or later and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/lakshya0310/bol-do.git
cd bol-do
npm install
cp .env.example .env.local   # then paste your key after SARVAM_API_KEY= (the other key is optional and turns on the interview)
npm run dev
```

Open http://localhost:3000 and allow the microphone.

| Command | What it does |
|---|---|
| `npm test` | 32 unit tests, no API calls |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Production build |
| `npm run languages:smoke` | All ten languages, about ₹4 of credits. Add `-- ta or` to run some |

To see error states without waiting for one, add `?fail=402`, `?fail=429`, `?fail=failed`, `?fail=degraded` or `?slow=1` to the URL. `?cheap=1` uses the Bulbul voice instead of the clone.

### Find your way around

| Folder | What is in it |
|---|---|
| [app/page.tsx](app/page.tsx), [app/components/](app/components/) | The single screen and its parts |
| [app/api/](app/api/) | One server route per step |
| [lib/](lib/) | Prompts, checks, languages, costs and the Sarvam client |
| [tests/](tests/) | Unit tests |
| [docs/languages/](docs/languages/) | A sample post and audio for each language |
| [docs/PROGRESS.md](docs/PROGRESS.md) | The build log, including where the live API differed from what I expected |

Built with Next.js 15, React 19, TypeScript and Tailwind 4, hosted on Vercel. There are no other runtime dependencies.

## What it costs

Estimated from Sarvam's listed prices, before GST. The footer keeps a running total from real usage.

| Step | Cost |
|---|---|
| Dictate, 90 seconds | ₹0.75 |
| Three versions and three hooks on 105B | about ₹0.03 |
| Hooks and regret on Prism, fact check on Token Factory | about ₹0.02 |
| One read-back, 650 characters | ₹1.30 |
| **One post, voice included** | **about ₹2.10** |

## Limits

- It does not post for you, and it does not add facts you did not say.
- The regret and fact checks are second opinions, not guarantees. Read the post before you publish it.
- Read-back stops at 2,200 characters per version.
- Your voice sample is stored on Sarvam as a cloned voice until you tap "Delete my voice". That removes it from Sarvam's voice library and makes this browser forget its id. In my test, Sarvam still accepted the old id a minute later and refused it after five.
- Your last ten posts are kept in this browser only. They do not follow you to another device, and clearing site data removes them.
- Not done, on purpose: accounts, a database, streaming speech, live dictation, document translation, payments, a mobile app, a Hindi interface, analytics, anything multi-user.

## Built during

The Sarvam Year-End Hackathon, 26 to 29 December 2026. Track: Post More Online.
