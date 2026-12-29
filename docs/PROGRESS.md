# Progress

Read this first in a new session, then continue from the first unticked box.
A box is ticked only when its "done when" was seen working.

## Day 1, 26 Dec: it hears you

- [x] **Block A**: scaffold, Sarvam client, clip call, public repo, live at https://bol-do-one.vercel.app/ (full journey checked there on desktop and mobile sizes)
- [ ] **Block B**: recorder, job route, polling and transcript card work with an 18-second synthetic note in Chrome. Still to try: a real 90-second recording with a real microphone, and Safari.
- [x] **Block C**: vocabulary, context, output rules, corrections, language chip, usage meter

## Day 2, 27 Dec: it writes you

- [ ] **Block A**: the rewrite, panes, copy and LinkedIn / X toggle work. Still to do: three real recordings that produce posts the developer would publish unedited.
- [x] **Block B**: ten languages, switcher, target-only rewrite, smoke script
- [x] **Block C**: hooks with probabilities, regret check, scrub

## Day 3, 28 Dec: it sounds like you

- [ ] **Block A**: voice create, clone, cache and persona fallback work with a synthetic sample. Still to do: the developer's own voice.
- [ ] **Block B**: error banners, waits that name the step, mobile layout, share and dev flags work. Still to do: a stranger uses it without help.
- [ ] **Block C**: `docs/languages/` and README v1 are done. Still to do: demo take 1 and its fix list.

## Day 4, 29 Dec: it ships

- [x] **Block A**: final README, clean clone installs, tests and builds, project form submitted (29 Dec). The launch film is the demo video
- [ ] **Block B**: translate for twelve more languages is done early. Hook refresh, the X thread splitter and the last ten posts are done on 27 Dec, feedback form sent. Left: share card

## Added on 26 Dec, beyond the brief

- [x] Sarvam Translate: twelve text-only languages
- [x] Token Factory: fact check of the post against the note
- [x] Saaras: "Say a change", with undo. "Make it shorter" is cut in code: Prism scores each sentence, because 105B hands the text back whole
- [x] Document AI: photo or PDF for spelling and numbers
- [x] Post on LinkedIn and X, with the right length for each. Both open on the developer's PC and X on their phone. On phones LinkedIn goes through the share sheet, which opens; not yet confirmed that LinkedIn fills in the text
- [x] Louder look, asked for on 26 Dec: orange opening screen, language buttons in ten scripts, wide waveform, big hook scores
- [x] Nothing you did not say: a second model checks every version, and the third one is written from the finished English. Short test notes went from 9 flagged versions in 18 runs to 0 in 17
- [x] Sample notes in three languages, so the whole journey works without a microphone (27 Dec)
- [x] "Where I said it": each line of the post beside the sentence of the note it came from (27 Dec)
- [x] Resolution tracker: posts a week, and weeks in a row (27 Dec)
- [x] Voice Agents: a live interview for anyone stuck at the blank microphone. Only the answers become the note (27 Dec)
- [x] Launch film, 52 seconds, cut from captures of the real app (27 Dec)
- [x] Voice controls on the draft: add your voice after skipping, record it again, delete it (28 Dec)
- [x] English no longer guesses "he" for a friend or teammate: 12 of 12 test posts before, 0 of 36 after, and a sister is still "she" (28 Dec)
- [ ] **Block C**: phone check on mobile data, repo check, language evidence check

## Where the live API differs from the brief

Checked on 26 December against docs.sarvam.ai or a real call.

| Brief | Actual | What the code does |
|---|---|---|
| `reasoning_effort: null` turns thinking off | On V2 it stays on and used all 1,200 tokens | Sends `"none"` |
| Ask for JSON in the prompt | `json_object` mode echoed the input back | Uses a strict `json_schema` |
| `/voices/clone` takes JSON, 2,500 characters | Multipart only, 1,000 characters | Sends a form, splits on sentences |
| `/voices/create` takes the recording | WebM and MP4 are not on its list | Converts the sample to WAV in the browser |
| `voice_id` at the top level | It is in `data.voice_id` | Reads it there |
| | On Token Factory, `gemma4` fills strict JSON with endless whitespace | Uses `deepseekv4.1-flash-1214` |
| | Saaras rejects the type `audio/webm;codecs=opus` | Sends `audio/webm` |
| | Translate joins paragraphs into one | Sends one paragraph at a time |
| Clip-slice fallback for `Content-Length` | The job route worked first time from Node | No fallback needed |
| "Four `noul` questions", three given | | Added `leaks_work`: confidential work details |

## Open questions

- Real credit balance (Dashboard, Billing): 1,000 credits per the hackathon page, 100 rupees per the pricing page.
- What `POST /voices/create` costs. Check Billing.
- Whether the hackathon has a track named "Post More Online". The page names nine tracks but the seven resolution tracks could not be read.
- The build window is 25 to 29 December. No commit was made on the 25th, so the five-day bonus is out of reach. A commit on the 30th does not count.

## Known risk

The live link has no login, so anyone who opens it spends these credits. The browser's 800 rupee stop does not protect against a stranger. Watch Billing once the link is public.
