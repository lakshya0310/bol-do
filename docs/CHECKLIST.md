# Submission checklist

Settled on 26 December from the hackathon page: stages are judged from the "Send an update" form, so send it again after each milestone. Reviews take about 3 hours and stop from 12 AM to 8 AM IST. Final submission details come on Discord. Everything closes at 12 AM IST on 30 December.

- [ ] 1. **Repo is public.** Open it in a logged-out browser. If it asks to sign in, it is not public.
- [ ] 2. **README opens with the live link and the demo video link**, above the fold.
- [ ] 3. **Clean-clone test.** `git clone` into `/tmp`, `npm i`, copy `.env.example` to `.env.local`, add a key, `npm run dev`, one recording works. Fix the README until this is true without thinking.
- [ ] 4. **Every claimed language has evidence**: `docs/languages/<id>.md` and `.wav` for all ten.
- [ ] 5. **The live link works in a fresh browser with no `localStorage`**, and on a phone. That is the judge's path, and it is the first-run path with voice setup.
- [ ] 6. **No key in the repo.** `git log -p | grep -i sarvam`, and confirm `.env.local` is ignored. If a key was ever committed, rotate it in the dashboard.
- [ ] 7. **Demo video under three minutes**, public or unlisted but linkable, audible on a phone speaker.
- [ ] 8. **The submission form**: project name, one-line description, track "Post More Online", repo URL, live URL, demo URL, languages claimed, and every Sarvam product used by name.
- [ ] 9. **Mark the progress stage** as Shipped if the platform asks separately. **CHECK** where stages are recorded on the hackathon page: this is the difference between 50 points and 30.
- [ ] 10. **The product feedback form**, once.
- [ ] 11. Submit, then screenshot the confirmation. A submission you cannot prove is a submission that did not happen.
