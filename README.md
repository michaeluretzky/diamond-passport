# Diamond Passport

One home for the **Sultanes de Monterrey**, **ORIX Buffaloes** and **Samsung Lions**, plus LMB, NPB, KBO and live winter-league baseball.

## What's inside
- **Home** – club cards, live winter-ball scores, Opening Day countdowns, top stories, Sultanes players in winter ball
- **Scores** – live scoreboard and box scores for the LMP and other winter leagues (LMB games appear in-season)
- **News** – Sultanes, Buffaloes, Lions, LMB, NPB, KBO and winter-ball headlines
- **Standings** – LMB (Norte/Sur), NPB (Pacific/Central), KBO, LMP live
- **Players** – search 2,300+ players, league leaders, player pages (LMB pages include full career history)
- **Team hubs** – roster, sortable stats, schedule, news for every LMB, NPB and KBO club

## Data
| Source | Used for | Refresh |
|---|---|---|
| MLB Stats API | LMB and winter-league scores, box scores, player careers | Live in the app |
| NPB.jp (English) | NPB standings, rosters, stats | `scripts/build_data.py` |
| eng.koreabaseball.com | KBO standings and stats | `scripts/build_data.py` |
| Google News RSS | Headlines | Live for the three clubs, snapshot for leagues |

The GitHub Action in `.github/workflows/refresh-data.yml` rebuilds `data/snapshot.js` every 6 hours.

## Run locally
```bash
pip install requests pandas lxml
python scripts/build_data.py
python -m http.server 8000
```

## iPhone app
Diamond Passport is an installable web app. On iPhone, open the app link in Safari, tap Share, then Add to Home Screen. It opens full screen with its own icon and works offline from the last saved data.

## Scope
Mexican (LMB, LMP), Japanese (NPB) and Korean (KBO) baseball only. Watch links: LMP games on MLB.TV (per-game broadcast listing), LMB TV, Pacific League TV, and SOOP KBO Global.
