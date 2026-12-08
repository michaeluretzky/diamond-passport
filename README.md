# Diamond Passport

A sports-style iPhone web app for Latin American and Asian pro baseball. Pick your favorite teams and the app takes on your team's colors. Each league has its own tab, so team names never mix.

## Leagues
| Tab | League | Season |
|---|---|---|
| LMB | Liga Mexicana de Béisbol | Summer |
| NPB | Nippon Professional Baseball | Spring to fall |
| KBO | KBO League | Spring to fall |
| LMP | Liga Mexicana del Pacífico | Winter |
| LIDOM | Liga de Béisbol Profesional de la República Dominicana | Winter |
| LBPRC | Liga de Béisbol Profesional Roberto Clemente (Puerto Rico) | Winter |
| CARIBE | Serie del Caribe | February |

## What's inside
- **My Teams**: pick clubs from any league. Each favorite gets a card with its record, last and next game, and its latest story. Today's games for your teams are shown at the top.
- **Scores**: a scoreboard for each league with a date strip, live bases and outs, and a full game sheet (line score, scoring plays, box score).
- **Watch**: the official stream service for each league, plus a per-game Watch button when a game is listed on MLB.TV.
- **Leagues**: standings, teams, leaders, players and news for each league.
- **News**: headlines for your teams and for each league. Stories open inside the app: the full publisher page loads in the article screen when the publisher allows it; otherwise you get the photo, summary and opening paragraphs, plus a button that opens the rest in a browser sheet (tap Done to come back).
- **Team pages**: games, roster, sortable stats and news, in the team's colors.
- **Player pages**: bio and stats. LMB and winter-league players include career history across the leagues the app covers.

## Data
| Source | Used for | Refresh |
|---|---|---|
| MLB Stats API | LMB, LMP, LIDOM, LBPRC and Serie del Caribe scores, rosters, stats, leaders | Live in the app |
| NPB.jp | NPB standings, rosters, stats, scoreboard | Every 15 minutes |
| eng.koreabaseball.com | KBO standings, stats, scoreboard | Every 15 minutes |
| Google News RSS (Wikipedia and social sites removed) | Headlines | Every 15 minutes |

`scripts/build_teams.py` builds the team catalog (`data/teams.js`) with brand colors and self-hosted logos in `logos/`.
`scripts/build_data.py` builds `data/snapshot.js`. `scripts/build_feeds.py` writes the JSON feeds in `api/v1/` (schema 1.0).
The GitHub Action in `.github/workflows/refresh-data.yml` rebuilds the data and deploys to GitHub Pages every 15 minutes.

### How the 15-minute refresh works
GitHub's `schedule` cron is best-effort: it can be delayed or dropped when Actions is busy, and `*/15` was firing only every 5–9 hours. So the beat now comes from `.github/workflows/refresh-clock.yml`:
- One clock run stays awake for about 5 h 45 min and starts the refresh with `workflow_dispatch` at :01, :16, :31 and :46 UTC.
- After its last tick it starts the next clock run (a hand-off), so the chain keeps going. Dispatches made with the built-in `GITHUB_TOKEN` always create runs, so no personal token or outside service is needed, and Actions minutes are free for this public repo.
- Backups: an hourly cron on the clock and a 2-hourly cron on the refresh. Every refresh run also has a "Keep the clock awake" step that restarts the clock if none is running. Duplicate clocks stop themselves.
- To restart by hand: Actions → Refresh clock → Run workflow (or `gh workflow run refresh-clock.yml`).

## Run locally
```bash
pip install -r requirements.txt
python scripts/build_data.py
python scripts/build_feeds.py
python -m http.server 8000
```

## iPhone app
Open the app link in Safari, tap Share, then Add to Home Screen. It opens full screen with its own icon and works offline from the last saved data.

## Scope
No MLB data. Watch links: LMP and LIDOM games on MLB.TV (per game, when listed), LBPRC on ViX, LMB TV, Pacific League TV and SOOP for the KBO.
