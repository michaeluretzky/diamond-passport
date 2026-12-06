#!/usr/bin/env python3
"""Diamond Passport data engine: Mexican, Caribbean, Korean and Japanese feeds in the app's fixed JSON schema.

Leagues: lmb (Liga Mexicana), lmp (Mexican Pacific), lidom (Dominican), lbprc (Puerto Rico),
caribe (Serie del Caribe), kbo, npb.

Writes, for each league L:
  api/v1/L/scoreboard.json         games + standings, game_detail = null
  api/v1/L/games/<game_id>.json    one game summary + full game_detail
  api/v1/index.json                list of feeds and when they were built

Sources (official only):
  LMB, LMP, LIDOM, LBPRC, Serie del Caribe  MLB Stats API (official stats provider for these leagues)
  KBO  koreabaseball.com (scores, box scores) + eng.koreabaseball.com (standings, English names)
  NPB  npb.jp English pages (scores, box scores, standings, rosters)

Usage:  python3 scripts/build_feeds.py [--date YYYY-MM-DD]
Without --date, "today" is the league's local date (Mexico City, Seoul, Tokyo).
"""
import argparse, datetime as dt, io, json, os, re, sys, time
from zoneinfo import ZoneInfo
import requests, pandas as pd
from lxml import html as LH

UA = {"User-Agent": "Mozilla/5.0 (DiamondPassport data engine; +https://github.com/michaeluretzky/diamond-passport)"}
S = "https://statsapi.mlb.com/api/v1"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "api", "v1")
NOW = dt.datetime.now(dt.timezone.utc)
ERR = []

# Verified, authorized broadcasters. jonron.tv now redirects to lmb.tv (LMB's official OTT).
# KBO: SOOP holds international rights through the 2026 season (KBO announcement, June 2024).
# NPB: Pacific League TV streams every game hosted by a Pacific League club.
# LIDOM, LMP and Serie del Caribe: MLB.TV, linked per game only when the game's broadcast list includes MLB.TV.
# LBPRC: ViX holds the US streaming rights 2026-27 through 2028-29 (TelevisaUnivision, Oct 21, 2026).
STREAMS = {
    "LMB": "https://www.lmb.tv/",
    "LBPRC": "https://www.vix.com/",
    "KBO": {2026: "https://kbo.sooplive.com/"},
    "NPB_PACIFIC": "https://pacificleague.com/en/ptv",
}


def get(url, **kw):
    for i in range(3):
        try:
            r = requests.get(url, headers=UA, timeout=30, **kw)
            r.raise_for_status()
            return r
        except Exception as e:
            if i == 2:
                raise
            time.sleep(2 * (i + 1))


def post(url, data, referer):
    h = {**UA, "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
         "X-Requested-With": "XMLHttpRequest", "Referer": referer}
    for i in range(3):
        try:
            r = requests.post(url, data=data, headers=h, timeout=30)
            r.raise_for_status()
            return json.loads(r.content.decode("utf-8-sig"))
        except Exception:
            if i == 2:
                raise
            time.sleep(2 * (i + 1))


def clip(s, n):
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def iint(v, d=-1):
    try:
        if v is None or (isinstance(v, float) and v != v):
            return d
        return int(float(str(v).replace(",", "")))
    except Exception:
        return d


def ordinal(n):
    n = int(n)
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def avg3(v):
    try:
        f = float(v)
        return f"{f:.3f}"[1:] if f < 1 else f"{f:.3f}"
    except Exception:
        return ".000"


def era2(v):
    try:
        return f"{float(v):.2f}"
    except Exception:
        return "--"


def utc_iso(d):
    return d.astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def team_obj(code="TBD", name="TBD", score=-1, hits=-1, errors=-1, sp="TBD", era="--"):
    return {"code": code or "TBD", "name": name or "TBD", "score": score, "hits": hits, "errors": errors,
            "starter_name": sp or "TBD", "starter_era": era or "--"}


def game_obj(gid, status, start, inning_display, away, home, short_title, summary, stream, outs=-1, bases=None):
    return {"id": str(gid), "status": status, "start_time_utc": start or "TBD", "inning_display": inning_display or "TBD",
            "outs": outs, "bases": bases if bases is not None else [False, False, False],
            "away": away, "home": home, "short_title": clip(short_title, 28), "card_summary": clip(summary, 95),
            "official_stream_url": stream}


def titles(away, home, status, inning_display):
    a, h = away["code"], home["code"]
    if status in ("live", "final") and away["score"] >= 0:
        st = f"{a} {away['score']}-{home['score']} {h}"
        st = f"{st} {'Final' if status == 'final' else inning_display.replace('Top ', 'T').replace('Bot ', 'B')}"
    else:
        st = f"{a} @ {h} {inning_display}"
    if status == "final":
        w, l = (away, home) if away["score"] > home["score"] else (home, away)
        summ = (f"{away['name']} and {home['name']} tie {away['score']}-{home['score']}." if away["score"] == home["score"]
                else f"{w['name']} beat {l['name']} {w['score']}-{l['score']}.")
    elif status == "live":
        summ = f"{inning_display}: {away['name']} {away['score']}, {home['name']} {home['score']}."
    elif status == "postponed":
        summ = f"{away['name']} at {home['name']} is postponed."
    else:
        summ = f"{away['name']} at {home['name']}. Starters: {away['starter_name']} vs {home['starter_name']}."
    return st, summ


def scoring_from_linescore(innings, away_name, home_name, notes=None):
    """Scoring plays built from the official linescore, one row per scoring half-inning."""
    plays, a, h = [], 0, 0
    for row in innings:
        for side in ("away", "home"):
            r = row[side]
            if r is None or r <= 0:
                continue
            if side == "away":
                a += r
            else:
                h += r
            half = "Top" if side == "away" else "Bot"
            who = away_name if side == "away" else home_name
            extra = ""
            for n in (notes or {}).get((side, row["inning"]), []):
                extra += f" · {n}"
            plays.append({"inning": f"{half} {ordinal(row['inning'])}", "away_score": a, "home_score": h,
                          "summary": clip(f"{who} score {r}{extra}", 85)})
    return plays


def detail_obj(gid, innings, totals, lineups, pitchers, plays):
    return {"game_id": str(gid), "linescore": {"innings": innings, "totals": totals},
            "lineups": lineups, "pitchers": pitchers, "scoring_plays": plays}


def empty_totals():
    return {"away": {"r": -1, "h": -1, "e": -1}, "home": {"r": -1, "h": -1, "e": -1}}


# ============================================================ LMB (MLB Stats API, sportId 23)
# MLB Stats API leagues. home: country used for import flags (None = use the team's country name).
STATS_LEAGUES = {
    "lmb":   {"code": "LMB", "sport": 23, "league": 125, "tz": "America/Mexico_City", "home": "Mexico",
              "groups": {222: "Zona Norte", 223: "Zona Sur"}, "stream": "LMB"},
    "lmp":   {"code": "LMP", "sport": 17, "league": 132, "tz": "America/Mazatlan", "home": "Mexico", "groups": {}, "stream": "MLBTV"},
    "lidom": {"code": "LIDOM", "sport": 17, "league": 131, "tz": "America/Santo_Domingo", "home": "Dominican Republic", "groups": {}, "stream": "MLBTV"},
    "lbprc": {"code": "LBPRC", "sport": 17, "league": 133, "tz": "America/Puerto_Rico", "home": "Puerto Rico", "groups": {}, "stream": "LBPRC"},
    "caribe": {"code": "CARIBE", "sport": 17, "league": 162, "tz": "America/Hermosillo", "home": None, "groups": {}, "stream": "MLBTV"},
}
COUNTRIES = ["Dominican Republic", "Puerto Rico", "Venezuela", "Mexico", "Panama", "Cuba", "Colombia", "Nicaragua", "Japan", "Curacao", "Aruba"]
_LEAGUE_INFO = {}


def league_dates(lid):
    if lid not in _LEAGUE_INFO:
        try:
            _LEAGUE_INFO[lid] = get(f"{S}/leagues/{lid}").json()["leagues"][0].get("seasonDateInfo", {})
        except Exception:
            _LEAGUE_INFO[lid] = {}
    return _LEAGUE_INFO[lid]


def stats_phase(types, day, cfg):
    if types:
        return phase_from_types(types, day, cfg["code"]) if cfg["code"] in WINDOWS else (
            "Postseason" if types & {"F", "D", "L", "W", "C", "P"} else "Regular" if "R" in types else "Preseason")
    d = league_dates(cfg["league"]); x = day.isoformat()
    rs, re_, ps, pe = (d.get(k, "") for k in ("regularSeasonStartDate", "regularSeasonEndDate", "postSeasonStartDate", "postSeasonEndDate"))
    if rs and rs <= x <= (re_ or rs):
        return "Regular"
    if ps and ps <= x <= (pe or ps):
        return "Postseason"
    if re_ and pe and re_ < x < ps:
        return "Postseason"
    if rs and x < rs and (dt.date.fromisoformat(rs) - day).days <= 30:
        return "Preseason"
    return "Offseason" if cfg["code"] not in WINDOWS else season_window(day, cfg["code"])


def country_of(team_name):
    return next((c for c in COUNTRIES if c.lower() in str(team_name).lower()), None)


def stats_league(day, key):
    cfg = STATS_LEAGUES[key]
    season = day.year
    sched = get(f"{S}/schedule?sportId={cfg['sport']}&leagueId={cfg['league']}&date={day.isoformat()}"
                f"&hydrate=linescore,team,probablePitcher,decisions,broadcasts(all)").json()
    raw = [g for d in sched.get("dates", []) for g in d["games"]
           if (g["teams"]["home"]["team"].get("league") or {}).get("id") == cfg["league"]]
    era_cache = {}

    def sp(p):
        if not p:
            return "TBD", "--"
        pid = p["id"]
        if pid not in era_cache:
            try:
                st = get(f"{S}/people/{pid}/stats?stats=season&group=pitching&sportId={cfg['sport']}&season={season}").json()
                sp_ = [x for x in st["stats"][0]["splits"] if (x.get("league") or {}).get("id") in (cfg["league"], None)]
                era_cache[pid] = sp_[-1]["stat"].get("era", "--") if sp_ else "--"
            except Exception:
                era_cache[pid] = "--"
        return p.get("fullName", "TBD"), era_cache[pid]

    def stream(g):
        if cfg["stream"] == "MLBTV":
            return f"https://www.mlb.com/tv/g{g['gamePk']}" if any("MLB.TV" in (b.get("name") or "") for b in g.get("broadcasts", [])) else None
        return STREAMS[cfg["stream"]]

    games, details = [], {}
    types = set()
    for g in raw:
        types.add(g.get("gameType"))
        ab = g["status"]["abstractGameState"]
        det = g["status"]["detailedState"]
        status = ("postponed" if re.search(r"Postponed|Cancel|Suspended", det) else
                  "live" if ab == "Live" else "final" if ab == "Final" else "scheduled")
        ls = g.get("linescore") or {}
        if status == "live":
            idisp = f"{'Top' if ls.get('isTopInning') else 'Bot'} {ls.get('currentInningOrdinal', '')}".strip()
        elif status == "final":
            n = ls.get("currentInning") or 9
            idisp = "Final" if n == 9 else f"Final/{n}"
        elif status == "postponed":
            idisp = "Postponed"
        else:
            idisp = dt.datetime.fromisoformat(g["gameDate"].replace("Z", "+00:00")).astimezone(ZoneInfo(cfg["tz"])).strftime("%H:%M")
        def side(k):
            t = g["teams"][k]; tm = t["team"]
            lt = (ls.get("teams") or {}).get(k, {})
            n, e = sp(t.get("probablePitcher"))
            return team_obj(tm.get("abbreviation") or tm.get("teamCode", "TBD").upper(), tm.get("name"),
                            iint(t.get("score"), -1) if status in ("live", "final") else -1,
                            iint(lt.get("hits"), -1), iint(lt.get("errors"), -1), n, e)
        away, home = side("away"), side("home")
        st, summ = titles(away, home, status, idisp)
        off = ls.get("offense") or {}
        bases = [bool(off.get("first")), bool(off.get("second")), bool(off.get("third"))] if status == "live" else [False, False, False]
        games.append(game_obj(g["gamePk"], status, g["gameDate"].replace(".000", ""), idisp, away, home, st, summ,
                              stream(g), iint(ls.get("outs"), -1) if status == "live" else -1, bases))
        homes = {"away": cfg["home"] or country_of(away["name"]), "home": cfg["home"] or country_of(home["name"])}
        try:
            details[str(g["gamePk"])] = lmb_detail(g["gamePk"], status, homes)
            for k in ("away", "home"):
                pl = details[str(g["gamePk"])]["pitchers"][k]
                if games[-1][k]["starter_name"] == "TBD" and pl:
                    games[-1][k]["starter_name"], games[-1][k]["starter_era"] = pl[0]["name"], pl[0]["era"]
        except Exception as e:
            ERR.append(f"{key} detail {g['gamePk']}: {e}")
            details[str(g["gamePk"])] = lmb_detail(g["gamePk"], "scheduled", homes)

    standings = []
    try:
        stj = get(f"{S}/standings?leagueId={cfg['league']}&season={season}&standingsTypes=regularSeason&hydrate=team").json()
        recs = stj.get("records", [])
        if not recs and cfg["sport"] == 17:   # winter seasons are labeled by their start year
            stj = get(f"{S}/standings?leagueId={cfg['league']}&season={season - 1}&standingsTypes=regularSeason&hydrate=team").json()
            recs = stj.get("records", [])
        for rec in recs:
            grp = cfg["groups"].get((rec.get("division") or {}).get("id"), cfg["code"])
            rows = sorted(rec["teamRecords"], key=lambda t: -(t["wins"] / max(1, t["wins"] + t["losses"])))
            top = rows[0] if rows else None
            for i, t in enumerate(rows):
                gb = ((top["wins"] - t["wins"]) + (t["losses"] - top["losses"])) / 2
                standings.append({"group": grp, "rank": i + 1,
                                  "code": t["team"].get("abbreviation", "TBD"), "w": t["wins"], "l": t["losses"],
                                  "t": iint(t.get("ties"), 0), "pct": t.get("winningPercentage", ".000"),
                                  "gb": "-" if gb <= 0 else f"{gb:.1f}".rstrip("0").rstrip(".")})
    except Exception as e:
        ERR.append(f"{key} standings: {e}")
    phase = stats_phase(types - {"E", "A"}, day, cfg)   # exhibitions/All-Star games don't change the phase
    if key == "caribe" and phase == "Offseason":
        standings = []   # last year's series; the new one has not started
    return games, standings, details, phase


def lmb_detail(pk, status, homes=None):
    homes = homes or {"away": "Mexico", "home": "Mexico"}
    if status in ("scheduled", "postponed"):
        return detail_obj(pk, [], empty_totals(), {"away": [], "home": []}, {"away": [], "home": []}, [])
    f = get(f"https://statsapi.mlb.com/api/v1.1/game/{pk}/feed/live").json()
    gd, ld = f["gameData"], f["liveData"]
    people = gd.get("players", {})
    def imp(pid, side):
        c = (people.get(f"ID{pid}") or {}).get("birthCountry")
        return bool(c) and bool(homes.get(side)) and c != homes[side]
    ls = ld.get("linescore", {})
    innings = [{"inning": i["num"], "away": iint(i.get("away", {}).get("runs"), 0), "home": iint(i.get("home", {}).get("runs"), -1)}
               for i in ls.get("innings", [])]
    tt = ls.get("teams", {})
    totals = {k: {"r": iint(tt.get(k, {}).get("runs"), -1), "h": iint(tt.get(k, {}).get("hits"), -1),
                  "e": iint(tt.get(k, {}).get("errors"), -1)} for k in ("away", "home")}
    box = ld.get("boxscore", {}).get("teams", {})
    lineups, pitchers = {}, {}
    for k in ("away", "home"):
        tm = box.get(k, {}); pl = tm.get("players", {})
        rows = []
        for pid in tm.get("batters", []):
            p = pl.get(f"ID{pid}") or {}
            b = (p.get("stats") or {}).get("batting") or {}
            if not b:
                continue
            bo = iint(p.get("battingOrder"), -1)
            per = people.get(f"ID{pid}") or {}
            rows.append({"order": bo // 100 if bo > 0 else -1, "name": p.get("person", {}).get("fullName", "TBD"),
                         "pos": (p.get("position") or {}).get("abbreviation", "TBD"),
                         "bats": (per.get("batSide") or {}).get("code", "TBD"), "is_import": imp(pid, k),
                         "ab": iint(b.get("atBats"), 0), "r": iint(b.get("runs"), 0), "h": iint(b.get("hits"), 0),
                         "rbi": iint(b.get("rbi"), 0), "avg": (p.get("seasonStats") or {}).get("batting", {}).get("avg", ".000")})
        lineups[k] = rows
        prow = []
        dec = ld.get("decisions", {})
        for pid in tm.get("pitchers", []):
            p = pl.get(f"ID{pid}") or {}
            s = (p.get("stats") or {}).get("pitching") or {}
            per = people.get(f"ID{pid}") or {}
            d = ("W" if dec.get("winner", {}).get("id") == pid else "L" if dec.get("loser", {}).get("id") == pid
                 else "S" if dec.get("save", {}).get("id") == pid else "")
            prow.append({"name": p.get("person", {}).get("fullName", "TBD"), "throws_hand": (per.get("pitchHand") or {}).get("code", "TBD"),
                         "is_import": imp(pid, k), "ip": s.get("inningsPitched", "0.0"), "h": iint(s.get("hits"), 0),
                         "er": iint(s.get("earnedRuns"), 0), "bb": iint(s.get("baseOnBalls"), 0), "so": iint(s.get("strikeOuts"), 0),
                         "era": (p.get("seasonStats") or {}).get("pitching", {}).get("era", "--"), "decision": d})
        pitchers[k] = prow
    plays = []
    allp = ld.get("plays", {}).get("allPlays", [])
    for i in ld.get("plays", {}).get("scoringPlays", []):
        p = allp[i]; a = p["about"]
        plays.append({"inning": f"{'Top' if a['isTopInning'] else 'Bot'} {ordinal(a['inning'])}",
                      "away_score": iint(p["result"].get("awayScore"), 0), "home_score": iint(p["result"].get("homeScore"), 0),
                      "summary": clip(p["result"].get("description", "TBD"), 85)})
    return detail_obj(pk, innings, totals, lineups, pitchers, plays)


def phase_from_types(types, day, league):
    if types & {"F", "D", "L", "W", "C", "P"}:
        return "Postseason"
    if "R" in types:
        return "Regular"
    if types & {"S", "E"}:
        return "Preseason"
    return season_window(day, league)


# Season windows for days without games. Dates: NPB 2027 opener March 26 (NPB schedule),
# LMB 2027 opener April 15 (LMB 2027 calendar). KBO 2027 schedule not yet published.
WINDOWS = {
    "LMB": {2026: ("2026-04-17", "2026-08-31"), 2027: ("2027-04-15", "2027-08-31")},
    "NPB": {2026: ("2026-03-27", "2026-11-05"), 2027: ("2027-03-26", "2027-11-05")},
    "KBO": {2026: ("2026-03-28", "2026-11-15")},
}


def season_window(day, league):
    w = WINDOWS[league].get(day.year)
    if w and w[0] <= day.isoformat() <= w[1]:
        return "Regular"
    if w and day.isoformat() < w[0] and (dt.date.fromisoformat(w[0]) - day).days <= 30:
        return "Preseason"
    return "Offseason"


# ============================================================ KBO (koreabaseball.com)
KBO_CODES = {"SK": "SSG", "LG": "LG", "HH": "HAN", "SS": "SAM", "OB": "DOO", "HT": "KIA", "LT": "LOT", "NC": "NC", "KT": "KT", "WO": "KIW"}
KBO_NAMES = {"SK": "SSG Landers", "LG": "LG Twins", "HH": "Hanwha Eagles", "SS": "Samsung Lions", "OB": "Doosan Bears",
             "HT": "KIA Tigers", "LT": "Lotte Giants", "NC": "NC Dinos", "KT": "KT Wiz", "WO": "Kiwoom Heroes"}
KBO_UPPER = {"SSG": "SK", "LG": "LG", "HANWHA": "HH", "SAMSUNG": "SS", "DOOSAN": "OB", "KIA": "HT", "LOTTE": "LT", "NC": "NC", "KT": "KT", "KIWOOM": "WO"}
KR_SURNAMES = set("AN GWON KWEON NO SIM SHIM HAM WANG YONG IN YE KYEONG GYEONG SA SEOP PI HEO HUH GANG JEONG CHOE KOH GUK YEON EUN JOUNG KIM LEE PARK CHOI JUNG JEONG KANG CHO JO YOON YUN JANG LIM IM HAN OH SEO SHIN KWON HWANG AHN SONG JEON HONG YOO YU KO GO MOON MUN YANG SON BAE BAEK HEO NAM NOH ROH HA KWAK GWAK SUNG SEONG CHA JOO JU WOO KOO GU MIN RYU NA JIN JI UM EOM CHAE WON CHUN BANG GONG HYUN PYO BYUN BYEON YEOM YEO CHOO CHU DO MA WI OK TAK KI BONG SEOL MYUNG MYEONG KYUNG GYEONG JEE PYEON SEOK SUK CHEON KOOK GUK LA RA YOOK".split())
KR_POS = {"투": "P", "포": "C", "一": "1B", "二": "2B", "三": "3B", "유": "SS", "좌": "LF", "중": "CF", "우": "RF", "지": "DH", "타": "PH", "주": "PR"}
KBO_REF = "https://www.koreabaseball.com/Schedule/GameCenter/Main.aspx"


def kbo_english(raw):
    parts = str(raw).split()
    caps = [w for w in parts if len(w) > 1 and w == w.upper()]
    if caps and caps[0] not in KR_SURNAMES:
        fam = " ".join(w.capitalize() for w in caps)
        given = " ".join(w for w in parts if w not in caps)
        return (f"{given} {fam}" if given else fam), True
    if len(parts) >= 2 and parts[0] == parts[0].upper():
        fam = parts[0].capitalize()
        return (f"{fam} {parts[1]}-{parts[2].lower()}" if len(parts) == 3 else f"{fam} {' '.join(parts[1:])}"), False
    return " ".join(w.capitalize() for w in parts), False


def kbo_players():
    """pcode -> {en, imp, team, era, avg, kr}. English names from eng.koreabaseball.com via the
    snapshot; Korean names from koreabaseball.com, cached in data/kbo_names.json."""
    snap = load_snapshot()
    cache_p = os.path.join(ROOT, "data", "kbo_names.json")
    cache = json.load(open(cache_p, encoding="utf-8")) if os.path.exists(cache_p) else {}
    out = {}
    for code, t in (snap.get("kbo", {}).get("teams") or {}).items():
        for kind in ("batting", "pitching"):
            for r in t.get(kind, []):
                pc = r.get("pcode")
                if not pc:
                    continue
                en, imp = kbo_english(r.get("PLAYER", ""))
                o = out.setdefault(pc, {"en": en, "imp": imp, "team": code, "era": "--", "avg": ".000"})
                if kind == "pitching":
                    o["era"] = era2(r.get("ERA"))
                else:
                    o["avg"] = avg3(r.get("AVG"))
                if pc not in cache:
                    kind_url = "PitcherDetail" if kind == "pitching" else "HitterDetail"
                    try:
                        h = get(f"https://www.koreabaseball.com/Record/Player/{kind_url}/Basic.aspx?playerId={pc}").text
                        m = re.search(r'playerProfile_lblName">([^<]+)<', h)
                        if m:
                            cache[pc] = m.group(1).strip()
                    except Exception as e:
                        ERR.append(f"kbo name {pc}: {e}")
                o["kr"] = cache.get(pc)
    json.dump(cache, open(cache_p, "w", encoding="utf-8"), ensure_ascii=False, indent=0, sort_keys=True)
    by_kr = {}
    for pc, o in out.items():
        if o.get("kr"):
            by_kr[(o["team"], o["kr"])] = pc
    return out, by_kr


# Fallback for players missing from the English stats tables (few at-bats/innings):
# Revised Romanization of the Korean-site name; non-Korean surnames => import player.
_L = ["g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"]
_V = ["a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"]
_T = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"]
KR_SUR_EN = {"김": "Kim", "이": "Lee", "박": "Park", "최": "Choi", "정": "Jung", "강": "Kang", "조": "Cho", "윤": "Yoon", "장": "Jang",
             "임": "Lim", "한": "Han", "오": "Oh", "서": "Seo", "신": "Shin", "권": "Kwon", "황": "Hwang", "안": "Ahn", "송": "Song",
             "전": "Jeon", "홍": "Hong", "유": "Yoo", "고": "Ko", "문": "Moon", "양": "Yang", "손": "Son", "배": "Bae", "백": "Baek",
             "허": "Heo", "남": "Nam", "노": "Noh", "하": "Ha", "곽": "Kwak", "성": "Sung", "차": "Cha", "주": "Joo", "우": "Woo",
             "구": "Koo", "민": "Min", "류": "Ryu", "나": "Na", "진": "Jin", "지": "Ji", "엄": "Um", "채": "Chae", "원": "Won",
             "천": "Chun", "방": "Bang", "공": "Gong", "현": "Hyun", "표": "Pyo", "변": "Byun", "염": "Yeom", "여": "Yeo", "추": "Choo",
             "도": "Do", "마": "Ma", "위": "Wi", "옥": "Ok", "탁": "Tak", "기": "Ki", "설": "Seol", "명": "Myung", "석": "Seok",
             "국": "Kook", "라": "Ra", "육": "Yook", "심": "Sim", "함": "Ham", "왕": "Wang", "용": "Yong", "인": "In", "예": "Ye", "경": "Kyung"}


def _rr(syl):
    out = []
    for ch in syl:
        c = ord(ch) - 0xAC00
        if 0 <= c < 11172:
            out.append(_L[c // 588] + _V[(c % 588) // 28] + _T[c % 28])
        else:
            out.append(ch)
    return out


def kr_fallback(kr):
    kr = (kr or "").strip()
    if not kr or not re.search(r"[\uAC00-\uD7A3]", kr):
        return (kr or "TBD"), False
    if len(kr) == 3 and kr[0] in KR_SUR_EN:
        g = _rr(kr[1:])
        return f"{KR_SUR_EN[kr[0]]} {g[0].capitalize()}-{g[1]}", False
    if len(kr) == 2 and kr[0] in KR_SUR_EN:
        return f"{KR_SUR_EN[kr[0]]} {_rr(kr[1])[0].capitalize()}", False
    return "".join(_rr(kr)).capitalize(), True


def kbo_table(s):
    t = json.loads(s)
    return ([[c["Text"] for c in r["row"]] for r in t.get("headers", [])],
            [[c["Text"] for c in r["row"]] for r in t.get("rows", [])])


def kbo(day):
    players, by_kr = kbo_players()
    d = post("https://www.koreabaseball.com/ws/Main.asmx/GetKboGameList",
             {"leId": "1", "srId": "0,1,3,4,5,7,8,9", "date": day.strftime("%Y%m%d")}, KBO_REF)
    games, details, series = [], {}, set()
    kst = ZoneInfo("Asia/Seoul")
    for g in d.get("game", []):
        series.add(g.get("SR_ID"))
        aid, hid = g["AWAY_ID"], g["HOME_ID"]
        state = str(g.get("GAME_STATE_SC"))
        status = ("postponed" if str(g.get("CANCEL_SC_ID", "0")) != "0" else
                  "final" if state == "3" else "live" if state == "2" else "scheduled")
        start = dt.datetime.strptime(g["G_DT"] + g.get("G_TM", "18:30"), "%Y%m%d%H:%M").replace(tzinfo=kst)
        inn = iint(g.get("GAME_INN_NO"), 0)
        idisp = ("Postponed" if status == "postponed" else
                 (f"Final/{inn}" if inn > 9 else "Final") if status == "final" else
                 f"{'Top' if g.get('GAME_TB_SC') == 'T' else 'Bot'} {ordinal(inn or 1)}" if status == "live" else
                 g.get("G_TM", "TBD"))
        def name_of(pid, kr, team):
            p = players.get(str(pid)) if pid else None
            if p:
                return p["en"], p["era"]
            pc = by_kr.get((team, (kr or "").strip()))
            if pc:
                return players[pc]["en"], players[pc]["era"]
            return ((kr or "").strip() or "TBD"), "--"
        an, ae = name_of(g.get("T_PIT_P_ID"), g.get("T_PIT_P_NM"), aid)
        hn, he = name_of(g.get("B_PIT_P_ID"), g.get("B_PIT_P_NM"), hid)
        live_or_final = status in ("live", "final")
        sc = None
        if live_or_final:
            try:
                sc = post("https://www.koreabaseball.com/ws/Schedule.asmx/GetScoreBoardScroll",
                          {"leId": "1", "srId": str(g["SR_ID"]), "seasonId": str(g["SEASON_ID"]), "gameId": g["G_ID"]}, KBO_REF)
            except Exception as e:
                ERR.append(f"kbo scoreboard {g['G_ID']}: {e}")
        rhe = kbo_table(sc["table3"])[1] if sc else [["-1", "-1", "-1"], ["-1", "-1", "-1"]]
        away = team_obj(KBO_CODES.get(aid, aid), KBO_NAMES.get(aid, aid), iint(g.get("T_SCORE_CN"), -1) if live_or_final else -1,
                        iint(rhe[0][1]), iint(rhe[0][2]), an, ae)
        home = team_obj(KBO_CODES.get(hid, hid), KBO_NAMES.get(hid, hid), iint(g.get("B_SCORE_CN"), -1) if live_or_final else -1,
                        iint(rhe[1][1]), iint(rhe[1][2]), hn, he)
        st, summ = titles(away, home, status, idisp)
        stream = STREAMS["KBO"].get(iint(g.get("SEASON_ID")))
        bases = [bool(g.get("B1_BAT_ORDER_NO")), bool(g.get("B2_BAT_ORDER_NO")), bool(g.get("B3_BAT_ORDER_NO"))] if status == "live" else [False, False, False]
        games.append(game_obj(g["G_ID"], status, utc_iso(start), idisp, away, home, st, summ, stream,
                              iint(g.get("OUT_CN"), -1) if status == "live" else -1, bases))
        details[g["G_ID"]] = kbo_detail(g, sc, status, players, by_kr, away, home)

    standings = []
    rows = []
    for r in (load_snapshot().get("kbo", {}).get("table") or []):   # eng.koreabaseball.com standings
        code = KBO_UPPER.get(str(r.get("TEAM", "")).upper())
        if code:
            rows.append({"code": KBO_CODES[code], "w": iint(r.get("W"), 0), "l": iint(r.get("L"), 0), "t": iint(r.get("D"), 0),
                         "pctf": float(r.get("PCT") or 0)})
    rows.sort(key=lambda x: -x["pctf"])
    for i, r in enumerate(rows):
        gb = ((rows[0]["w"] - r["w"]) + (r["l"] - rows[0]["l"])) / 2
        standings.append({"group": "KBO League", "rank": i + 1, "code": r["code"], "w": r["w"], "l": r["l"], "t": r["t"],
                          "pct": avg3(r["pctf"]), "gb": "-" if gb == 0 else f"{gb:.1f}".rstrip("0").rstrip(".")})
    if not standings:
        ERR.append("kbo standings: snapshot empty")
    if series & {3, 4, 5, 7}:
        phase = "Postseason"
    elif 0 in series:
        phase = "Regular"
    elif 1 in series:
        phase = "Preseason"
    else:
        phase = season_window(day, "KBO")
    return games, standings, details, phase


def kbo_detail(g, sc, status, players, by_kr, away, home):
    gid = g["G_ID"]
    if status not in ("live", "final") or not sc:
        return detail_obj(gid, [], empty_totals(), {"away": [], "home": []}, {"away": [], "home": []}, [])
    hdr, ln = kbo_table(sc["table2"])
    n = max(9, iint(g.get("GAME_INN_NO"), 9))
    innings = []
    for i in range(n):
        av = ln[0][i] if i < len(ln[0]) else "-"
        hv = ln[1][i] if i < len(ln[1]) else "-"
        if av == "-" and hv == "-":
            continue
        innings.append({"inning": i + 1, "away": iint(av, 0), "home": iint(hv, -1)})
    rhe = kbo_table(sc["table3"])[1]
    totals = {"away": {"r": iint(rhe[0][0]), "h": iint(rhe[0][1]), "e": iint(rhe[0][2])},
              "home": {"r": iint(rhe[1][0]), "h": iint(rhe[1][1]), "e": iint(rhe[1][2])}}
    lineups, pitchers, notes = {"away": [], "home": []}, {"away": [], "home": []}, {}
    try:
        bs = post("https://www.koreabaseball.com/ws/Schedule.asmx/GetBoxScoreScroll",
                  {"leId": "1", "srId": str(g["SR_ID"]), "seasonId": str(g["SEASON_ID"]), "gameId": gid}, KBO_REF)
        for idx, side in enumerate(("away", "home")):
            team = g["AWAY_ID"] if side == "away" else g["HOME_ID"]
            _, names = kbo_table(bs["arrHitter"][idx]["table1"])
            _, stats = kbo_table(bs["arrHitter"][idx]["table3"])
            for nm, stt in zip(names, stats):
                kr = nm[2].strip()
                pc = by_kr.get((team, kr))
                p = players.get(pc) if pc else None
                pos = "".join(KR_POS.get(ch, "") + "-" for ch in nm[1]).strip("-") or "TBD"
                fb = kr_fallback(kr)
                lineups[side].append({"order": iint(nm[0]), "name": p["en"] if p else fb[0], "pos": pos, "bats": "TBD",
                                      "is_import": bool(p["imp"]) if p else fb[1], "ab": iint(stt[0], 0), "h": iint(stt[1], 0),
                                      "rbi": iint(stt[2], 0), "r": iint(stt[3], 0), "avg": avg3(stt[4])})
            hd, prow = kbo_table(bs["arrPitcher"][idx]["table"])
            cols = hd[0] if hd else []
            ci = {c: i for i, c in enumerate(cols)}
            for r in prow:
                kr = r[ci.get("선수명", 0)].strip()
                pc = by_kr.get((team, kr))
                p = players.get(pc) if pc else None
                res = r[ci.get("결과", 2)].replace("&nbsp;", "").strip()
                ip = r[ci.get("이닝", 6)].strip()
                m = re.match(r"(\d+)?\s*(\d)/3", ip)
                ip = f"{m.group(1) or 0}.{m.group(2)}" if m else (f"{iint(ip, 0)}.0")
                fb = kr_fallback(kr)
                pitchers[side].append({"name": p["en"] if p else fb[0], "throws_hand": "TBD", "is_import": bool(p["imp"]) if p else fb[1],
                                       "ip": ip, "h": iint(r[ci.get("피안타", 10)], 0), "er": iint(r[ci.get("자책", 15)], 0),
                                       "bb": iint(r[ci.get("4사구", 12)], 0), "so": iint(r[ci.get("삼진", 13)], 0),
                                       "era": era2(r[ci.get("평균자책점", 16)]),
                                       "decision": {"승": "W", "패": "L", "세": "S", "홀": "H"}.get(res, "")})
        # Home runs: "구자욱13호(1회2점 박준영)" -> note on that half-inning
        _, etc = kbo_table(bs["tableEtc"])
        for row in etc:
            if row[0] == "홈런":
                for m in re.finditer(r"(\S+?)(\d+)호\((\d+)회(\d)점", row[1]):
                    kr, inn, runs = m.group(1), int(m.group(3)), int(m.group(4))
                    pc = by_kr.get((g["AWAY_ID"], kr)) or by_kr.get((g["HOME_ID"], kr))
                    nm = players[pc]["en"] if pc else kr_fallback(kr)[0]
                    side = "away" if by_kr.get((g["AWAY_ID"], kr)) or any(x["name"] == nm for x in lineups["away"]) else "home"
                    notes.setdefault((side, inn), []).append(f"{nm} {'grand slam' if runs == 4 else 'solo HR' if runs == 1 else f'{runs}-run HR'}")
    except Exception as e:
        ERR.append(f"kbo box {gid}: {e}")
    plays = scoring_from_linescore(innings, away["name"], home["name"], notes)
    return detail_obj(gid, innings, totals, lineups, pitchers, plays)


# ============================================================ NPB (npb.jp English)
NPB_CODES = {"b": "ORX", "h": "SBH", "l": "SEI", "f": "NHF", "m": "CLM", "e": "RAK",
             "t": "HAN", "g": "YOM", "db": "DB", "c": "HIR", "s": "YAK", "d": "CHU"}
NPB_NAMES = {"b": "ORIX Buffaloes", "h": "Fukuoka SoftBank Hawks", "l": "Saitama Seibu Lions", "f": "Hokkaido Nippon-Ham Fighters",
             "m": "Chiba Lotte Marines", "e": "Tohoku Rakuten Golden Eagles", "t": "Hanshin Tigers", "g": "Yomiuri Giants",
             "db": "Yokohama DeNA BayStars", "c": "Hiroshima Toyo Carp", "s": "Tokyo Yakult Swallows", "d": "Chunichi Dragons"}
PACIFIC = {"b", "h", "l", "f", "m", "e"}
NPB_SHORT = {"ORIX": "b", "SoftBank": "h", "Seibu": "l", "Nippon-Ham": "f", "Lotte": "m", "Rakuten": "e",
             "Hanshin": "t", "Yomiuri": "g", "DeNA": "db", "Hiroshima": "c", "Yakult": "s", "Chunichi": "d"}
KATAKANA = re.compile(r"^[\u30A0-\u30FF・ー\s]+$")


def npb_rosters():
    """Per team: list of {id, surname, given, bats, throws, imp}. Import = name registered in katakana on
    the Japanese roster (NPB registers foreign players in katakana)."""
    snap = load_snapshot()
    teams = {}
    for code in NPB_CODES:
        imp_ids = set()
        try:
            jp = get(f"https://npb.jp/bis/teams/rst_{code}.html").content.decode("utf-8", "ignore")
            for pid, nm in re.findall(r'<a href="/bis/players/(\d+)\.html">([^<]+)</a>', jp):
                if KATAKANA.match(nm.replace("\u3000", " ")):
                    imp_ids.add(pid)
        except Exception as e:
            ERR.append(f"npb jp roster {code}: {e}")
        rows = []
        try:
            en = get(f"https://npb.jp/bis/eng/teams/rst_{code}.html").content.decode("utf-8", "ignore")
            ros = {r.get("raw"): r for r in (snap.get("npb", {}).get("teams", {}).get(code, {}).get("roster") or [])}
            for pid, nm in re.findall(r'<a href="/bis/eng/players/(\d+)\.html">([^<]+)</a>', en):
                sur, _, giv = nm.partition(",")
                r = ros.get(nm.strip(), {})
                rows.append({"id": pid, "surname": sur.strip(), "given": giv.strip(), "bats": r.get("bats") or "TBD",
                             "throws": r.get("throws") or "TBD", "imp": pid in imp_ids})
        except Exception as e:
            ERR.append(f"npb en roster {code}: {e}")
        teams[code] = rows
    return teams


def npb_match(rows, box_name):
    nm = box_name.strip()
    ini = None
    m = re.match(r"^([A-Z])\.\s*(.+)$", nm)
    if m:
        ini, nm = m.group(1), m.group(2)
    c = [r for r in rows if r["surname"].lower() == nm.lower()]
    if ini:
        c = [r for r in c if r["given"][:1].upper() == ini] or c
    if not c:
        c = [r for r in rows if f"{r['given']} {r['surname']}".lower() == nm.lower() or r["given"].lower() == nm.lower()]
    return c[0] if len(c) == 1 or (c and ini) else None


def npb_full(r, box_name):
    return f"{r['given']} {r['surname']}".strip() if r else box_name


def npb(day):
    rosters = None
    url = f"https://npb.jp/bis/eng/{day.year}/games/gm{day.strftime('%Y%m%d')}.html"
    try:
        page = get(url).content.decode("utf-8", "ignore")
    except Exception:
        page = ""
    games, details = [], {}
    phase_hint = None
    if page:
        doc = LH.fromstring(page)
        h3 = " ".join(doc.xpath("//h3//text()"))
        if re.search(r"Climax|Japan Series|Postseason", h3, re.I):
            phase_hint = "Postseason"
        elif re.search(r"Preseason|Exhibition|Spring", h3, re.I):
            phase_hint = "Preseason"
        elif re.search(r"Regular Season|Interleague", h3, re.I):
            phase_hint = "Regular"
        boxes = doc.xpath("//a[contains(@class,'link_box')]")
        if boxes:
            rosters = npb_rosters()
        for a in boxes:
            href = a.get("href")
            gid = re.search(r"s(\d+)\.html", href).group(1)
            logos = [re.search(r"logo_([a-z]+)_l", s).group(1) for s in a.xpath(".//img/@src") if re.search(r"logo_([a-z]+)_l", s)]
            if len(logos) < 2:
                continue
            home_c, away_c = logos[0], logos[1]   # left team is the home team on npb.jp
            try:
                g, d = npb_game(gid, f"https://npb.jp{href}" if href.startswith("/") else href, home_c, away_c, rosters, day)
                games.append(g); details[gid] = d
            except Exception as e:
                ERR.append(f"npb game {gid}: {e}")
    standings = []
    by_name = {v.lower(): k for k, v in NPB_NAMES.items()}
    for grp, key in (("Central League", "central"), ("Pacific League", "pacific")):   # npb.jp standings
        for rank, r in enumerate(load_snapshot().get("npb", {}).get("standings", {}).get(key) or [], 1):
            code = by_name.get(str(r.get("team", "")).lower())
            if not code:
                continue
            standings.append({"group": grp, "rank": rank, "code": NPB_CODES[code], "w": iint(r.get("w"), 0), "l": iint(r.get("l"), 0),
                              "t": iint(r.get("t"), 0), "pct": avg3(r.get("pct")), "gb": "-" if str(r.get("gb")) in ("--", "-", "", "0") else str(r.get("gb"))})
    if not standings:
        ERR.append("npb standings: snapshot empty")
    phase = phase_hint or season_window(day, "NPB")
    return games, standings, details, phase


def npb_game(gid, url, home_c, away_c, rosters, day):
    h = get(url).content.decode("utf-8", "ignore")
    doc = LH.fromstring(h)
    text = " ".join(doc.itertext())
    jst = ZoneInfo("Asia/Tokyo")
    m = re.search(r"\(\s*(\d{1,2}):(\d{2})\s*-", text) or re.search(r"(\d{1,2}):(\d{2})", text)
    start = dt.datetime(day.year, day.month, day.day, int(m.group(1)), int(m.group(2)), tzinfo=jst) if m else None
    # linescore table: first row away, second row home
    ls_rows = []
    for tr in doc.xpath("//div[@id='gmdivresult']//tr[td[contains(@class,'gmscoreteam')]]"):
        tds = [" ".join(td.itertext()).strip() for td in tr.xpath("./td[contains(@class,'gmscoreteam') or @class='gmscore' or contains(@class,'gmscore ')]")]
        if len(tds) >= 4:
            ls_rows.append(tds)
    status = "scheduled"
    if re.search(r"Postponed|Cancel", text, re.I):
        status = "postponed"
    elif len(ls_rows) >= 2 and re.search(r"\bWP\s*:", text):
        status = "final"
    elif len(ls_rows) >= 2 and any(re.match(r"^\d+$", x) for x in ls_rows[0][1:-3]):
        status = "live"
    innings = []
    totals = empty_totals()
    if len(ls_rows) >= 2:
        a, hm = ls_rows[0], ls_rows[1]
        av, hv = [x for x in a[1:-3] if x != "-"], [x for x in hm[1:-3] if x != "-"]
        for i in range(max(len(av), len(hv))):
            innings.append({"inning": i + 1, "away": iint(av[i] if i < len(av) else "", 0),
                            "home": -1 if i >= len(hv) or hv[i].upper() == "X" else iint(hv[i].rstrip("Xx"), 0)})
        totals = {"away": {"r": iint(a[-3]), "h": iint(a[-2]), "e": iint(a[-1])},
                  "home": {"r": iint(hm[-3]), "h": iint(hm[-2]), "e": iint(hm[-1])}}
    # lineups
    lineups, pitchers = {"away": [], "home": []}, {"away": [], "home": []}
    bat_tables = [t for t in doc.xpath("//table[.//td[contains(@class,'gmbatter')]]") if not t.xpath(".//table[.//td[contains(@class,'gmbatter')]]")]
    for side, t in zip(("away", "home"), bat_tables[:2]):
        code = away_c if side == "away" else home_c
        order = 0
        for tr in t.xpath(".//tr[td[contains(@class,'gmbatter') or contains(@class,'gmnxtbatter')]]"):
            cell = tr.xpath("./td")[0]
            starter = "gmbatter" in cell.get("class", "")
            nm, _, pos = " ".join(cell.itertext()).strip().rpartition(", ")
            nums = [iint(" ".join(td.itertext()), 0) for td in tr.xpath("./td")[1:]]
            if starter:
                order += 1
            r = npb_match(rosters.get(code, []), nm) if rosters else None
            lineups[side].append({"order": order or -1, "name": npb_full(r, nm), "pos": pos or "TBD", "bats": (r or {}).get("bats", "TBD"),
                                  "is_import": bool(r and r["imp"]), "ab": nums[0] if nums else 0, "r": -1,
                                  "h": nums[1] if len(nums) > 1 else 0, "rbi": nums[2] if len(nums) > 2 else 0, "avg": "TBD"})
    pit_tables = [t for t in doc.xpath("//table[.//th[normalize-space()='IP'] and .//th[normalize-space()='ER']]") if not t.xpath(".//table[.//th[normalize-space()='IP']]")]
    for side, t in zip(("away", "home"), pit_tables[:2]):
        code = away_c if side == "away" else home_c
        for tr in t.xpath(".//tr[td]"):
            tds = [" ".join(td.itertext()).strip() for td in tr.xpath("./td")]
            if len(tds) < 9 or not tds[0]:
                continue
            nm = tds[0]; dec = ""
            md = re.search(r",\s*\((W|L|S|H)\)", nm)
            if md:
                dec = md.group(1)
            nm = re.sub(r",\s*\([A-Z]\)", "", nm).strip()
            frac = tds[2].replace("&nbsp;", "").strip()
            ip = f"{iint(tds[1], 0)}.{frac[-1]}" if frac and frac[-1] in "12" else f"{iint(tds[1], 0)}.0"
            r = npb_match(rosters.get(code, []), nm) if rosters else None
            pitchers[side].append({"name": npb_full(r, nm), "throws_hand": (r or {}).get("throws", "TBD"), "is_import": bool(r and r["imp"]),
                                   "ip": ip, "h": iint(tds[4], 0), "er": iint(tds[8], 0), "bb": iint(tds[5], 0), "so": iint(tds[7], 0),
                                   "era": "TBD", "decision": dec})
    # home-run notes: "[DB] Tsutsugoh ( 14, 1st inn. off Masui, 2 on )"
    notes = {}
    for mm in re.finditer(r"\[([a-z]+)\]\s*([^\[(]+?)\s*\(\s*\d+,\s*(\d+)\w*\s*inn\.[^,)]*(?:,\s*(\d|bases loaded)[^)]*)?\)", text):
        tc, who, inn, on = mm.group(1), mm.group(2).strip(), int(mm.group(3)), mm.group(4)
        side = "away" if tc == away_c else "home"
        runs = 4 if on == "bases loaded" else (int(on) + 1 if on and on.isdigit() else 1)
        r = npb_match(rosters.get(tc, []), who) if rosters else None
        notes.setdefault((side, inn), []).append(f"{npb_full(r, who)} {'grand slam' if runs == 4 else 'solo HR' if runs == 1 else f'{runs}-run HR'}")
    # probable starters on preview pages
    sp = {"away": ("TBD", "--"), "home": ("TBD", "--")}
    if status in ("final", "live"):
        for side in ("away", "home"):
            if pitchers[side]:
                sp[side] = (pitchers[side][0]["name"], "TBD")
    away = team_obj(NPB_CODES[away_c], NPB_NAMES[away_c], totals["away"]["r"] if status in ("live", "final") else -1,
                    totals["away"]["h"], totals["away"]["e"], *sp["away"])
    home = team_obj(NPB_CODES[home_c], NPB_NAMES[home_c], totals["home"]["r"] if status in ("live", "final") else -1,
                    totals["home"]["h"], totals["home"]["e"], *sp["home"])
    n = len(innings)
    idisp = ("Postponed" if status == "postponed" else ("Final" if n <= 9 else f"Final/{n}") if status == "final" else
             f"{'Bot' if innings and innings[-1]['home'] >= 0 else 'Top'} {ordinal(max(n, 1))}" if status == "live" else
             (start.strftime("%H:%M") if start else "TBD"))
    st, summ = titles(away, home, status, idisp)
    stream = STREAMS["NPB_PACIFIC"] if home_c in PACIFIC else None
    g = game_obj(gid, status, utc_iso(start) if start else "TBD", idisp, away, home, st, summ, stream)
    plays = scoring_from_linescore(innings, away["name"], home["name"], notes) if status in ("live", "final") else []
    return g, detail_obj(gid, innings, totals, lineups, pitchers, plays)


# ============================================================ output
_SNAP = None


def load_snapshot():
    global _SNAP
    if _SNAP is None:
        try:
            s = open(os.path.join(ROOT, "data", "snapshot.js"), encoding="utf-8").read()
            _SNAP = json.loads(s[s.index("{"): s.rindex("}") + 1])
        except Exception:
            _SNAP = {}
    return _SNAP


def write(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", help="YYYY-MM-DD (default: league-local today)")
    ap.add_argument("--leagues", default="lmb,lmp,lidom,lbprc,caribe,kbo,npb")
    a = ap.parse_args()
    tz = {**{k: v["tz"] for k, v in STATS_LEAGUES.items()}, "kbo": "Asia/Seoul", "npb": "Asia/Tokyo"}
    fn = {**{k: (lambda d, k=k: stats_league(d, k)) for k in STATS_LEAGUES}, "kbo": kbo, "npb": npb}
    code = {**{k: v["code"] for k, v in STATS_LEAGUES.items()}, "kbo": "KBO", "npb": "NPB"}
    index = {"schema_version": "1.0", "generated_at_utc": utc_iso(NOW), "feeds": []}
    for lg in a.leagues.split(","):
        day = dt.date.fromisoformat(a.date) if a.date else NOW.astimezone(ZoneInfo(tz[lg])).date()
        try:
            games, standings, details, phase = fn[lg](day)
        except Exception as e:
            ERR.append(f"{lg}: {e}")
            prev = os.path.join(OUT, lg, "scoreboard.json")
            if os.path.exists(prev):
                index["feeds"].append({"league": code[lg], "scoreboard": f"api/v1/{lg}/scoreboard.json", "stale": True})
                continue
            games, standings, details, phase = [], [], {}, (season_window(day, code[lg]) if code[lg] in WINDOWS else "Offseason")
        live = any(g["status"] == "live" for g in games)
        ttl = 30 if live else 300 if any(g["status"] == "scheduled" for g in games) else 900
        board = {"schema_version": "1.0", "league": code[lg], "season_phase": phase, "ttl_seconds": ttl,
                 "games": games, "standings": standings, "game_detail": None}
        write(os.path.join(OUT, lg, "scoreboard.json"), board)
        for g in games:
            write(os.path.join(OUT, lg, "games", f"{g['id']}.json"),
                  {**board, "games": [g], "standings": [], "game_detail": details.get(g["id"])})
        index["feeds"].append({"league": code[lg], "date": day.isoformat(), "season_phase": phase, "games": len(games),
                               "scoreboard": f"api/v1/{lg}/scoreboard.json", "game_detail": f"api/v1/{lg}/games/{{id}}.json"})
        print(f"{lg}: {day} {phase} games={len(games)} standings={len(standings)}")
    index["errors"] = ERR
    write(os.path.join(OUT, "index.json"), index)
    for e in ERR:
        print(" -", e)


if __name__ == "__main__":
    main()
