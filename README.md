# Draw Night — Powerball & Mega Millions

Static PWA: quick-pick or hand-pick combos (saved in local storage, editable,
duplicate-proof), auto-checked against the latest draw with prize tiers,
jackpots with live countdowns, upcoming draws, and full draw history.

Data: a GitHub Actions job fetches the NY Lottery API server-side every
15 minutes on draw nights (and every 6 hours otherwise) and commits
`data/latest.json`. History comes straight from NY State open data
(data.ny.gov) in the browser. No server, no API keys.

Unofficial fan tool. Official lottery records always prevail.
