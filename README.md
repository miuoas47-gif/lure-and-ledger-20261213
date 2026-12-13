# lure-and-ledger-20261213

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/miuoas47-gif/lure-and-ledger-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/miuoas47-gif/lure-and-ledger-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Lure & Ledger** — a golden-hour fishing game in one canvas. Aim with the arrow keys (or mouse),
hold to charge a cast and release to throw, set the lure depth and jiggle to tempt a fish, strike
the instant the **!** pops, then win the tension fight: hold to reel, ease off when the fish surges
(red snaps the line), and never let it go slack. Ten original species from Reed Minnow to the
mythic Aurora Leviathan, three baits, weather that changes the bite, quests, a day cycle, a tackle
shop with four upgrade lines, and a catch ledger + species journal that records what every day was
worth. Synthesised WebAudio sound, keyboard/mouse/touch, pause and help — no assets, no network.

## Run it

```sh
python3 -m http.server -d game 8080   # then open http://localhost:8080
# hand the entry in (copies game/ + screenshots/, writes dossier.json):
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Controls: ← → aim / lean rod · hold Space or mouse to charge, release to cast · ↑ ↓ lure depth ·
tap to jiggle and to strike · hold to reel · Q bait · B shop & ledger · H help · P pause · M mute.

---

<sub>Entered on [make.fun](https://make.fun/?ref=6gvkzysc&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
