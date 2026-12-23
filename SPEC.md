# Draw Night — SPEC

Live: https://718labs.github.io/draw-night/ (repo `718labs/draw-night`, local source `~/workspace/lotto-app/`)

## Purpose / audience
Powerball + Mega Millions picker and checker. Audience: casual lottery players. The habit-utility shape: broad audience, reason to check back on draw nights, live data, zero learning curve.

## Feature set (as built)
- Quick-pick or hand-pick combos; saved combos editable, duplicate-proof.
- Auto-check against latest draw with prize tiers; jackpots with live countdowns (ET); upcoming draws; full draw history; odds; 1-800-GAMBLER footer.
- PWA, installable, offline shell.
- Pending-draw rule (Akito, explicit): do not advance to the next draw until the expected draw has happened and its data is available.
- Notifications are in-app only. True push is NOT built (needs backend; static chosen deliberately) — never claim push works.

## Design / UX rules (718labs family)
- Responsive, modern, clean design; phone-first.
- Dark Grid family look where applicable; PNG favicon/apple-touch-icon (Safari ignores SVG-only favicons).
- No horizontal scrolling for code/content on a 360px phone; short code lines (<=41 chars) where code is shown.
- Content voice: plain, specific, no AI tells. Banned: "wearing a costume", "wearing [x]'s clothes", "in disguise" and that cute-metaphor family; verbal tics ("here's the thing", "the whole ___", "sit with that"); em-dash overuse; antithesis as a default move.

## Tech constraints
- Static site, vanilla JS, no build step, zero external requests.
- Deploy: GitHub Pages from `main` root under 718labs; relative paths only.
- Asset cache-busting: `index.html` loads `style.css` and `app.js` with a shared `?v=YYYYMMDD-<short-sha>` query (currently `?v=20261223-0382b94`). **Bump that version in `index.html` whenever `style.css` or `app.js` changes**, and bump the `sw.js` CACHE name and its precached asset URLs to match, so browsers and the service worker never serve stale CSS/JS.

## Data
- GitHub Actions cron fetches NY Lottery API server-side (every 15 min on draw nights, every 6 hours otherwise) and commits `data/latest.json`. History from NY State open data (Socrata `d6yy-54nr` Powerball, `5xaw-6ayf` Mega Millions) in the browser.
- Unofficial fan tool; official lottery records always prevail — keep that disclaimer.

## Storage
localStorage keys `drawnight.picks`, `drawnight.seen`. No account.

## Monetization stance
Free. Ads/affiliate territory (the one property where ads don't hurt focus). Not built.

## Open / next
- TinyURL `tinyurl.com/draw-night` still points at the dead flushingledger URL; Akito to repoint to the 718labs URL.
