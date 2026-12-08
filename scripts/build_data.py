#!/usr/bin/env python3
"""Build data/snapshot.js for Diamond Passport.
Sources: MLB Stats API (LMB + Mexican Pacific League), npb.jp (NPB, English),
eng.koreabaseball.com (KBO, English), Google News RSS (news)."""
import io, json, re, sys, time, datetime as dt
import xml.etree.ElementTree as ET
import requests, pandas as pd

H = {"User-Agent": "Mozilla/5.0 (DiamondPassport data builder)"}
S = "https://statsapi.mlb.com/api/v1"
SEASON = 2026
OUT = {"generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "season": SEASON}
ERR = []

def get(url, **kw):
    for i in range(3):
        try:
            r = requests.get(url, headers=H, timeout=30, **kw)
            r.raise_for_status()
            return r
        except Exception as e:
            if i == 2: raise
            time.sleep(2)

def tables(url):
    r = get(url); r.encoding = "utf-8"
    return pd.read_html(io.StringIO(r.text)), r.text

def clean(v):
    if v is None: return None
    if isinstance(v, float):
        if v != v: return None
        return int(v) if v.is_integer() else round(v, 3)
    return v

def recs(df):
    return [{str(k): clean(v) for k, v in row.items()} for row in df.to_dict("records")]

def flip(name):  # "Abe, Shota" -> "Shota Abe"
    name = name.strip().lstrip("*+")
    if "," in name:
        a, b = [x.strip() for x in name.split(",", 1)]
        return f"{b} {a}"
    return name

def safe(label, fn):
    try:
        return fn()
    except Exception as e:
        ERR.append(f"{label}: {e}")
        print("WARN", label, e, file=sys.stderr)
        return None

# ---------------- NPB ----------------
NPB_TEAMS = {
 "b": ("ORIX Buffaloes", "P"), "h": ("Fukuoka SoftBank Hawks", "P"), "l": ("Saitama Seibu Lions", "P"),
 "f": ("Hokkaido Nippon-Ham Fighters", "P"), "m": ("Chiba Lotte Marines", "P"), "e": ("Tohoku Rakuten Golden Eagles", "P"),
 "t": ("Hanshin Tigers", "C"), "g": ("Yomiuri Giants", "C"), "db": ("YOKOHAMA DeNA BAYSTARS", "C"),
 "c": ("Hiroshima Toyo Carp", "C"), "s": ("Tokyo Yakult Swallows", "C"), "d": ("Chunichi Dragons", "C"),
}

def npb_standings(code):
    ts, _ = tables(f"https://npb.jp/bis/eng/{SEASON}/stats/std_{code}.html")
    df = ts[0].iloc[:, :8]
    df.columns = ["team", "g", "w", "l", "t", "pct", "gb", "home"][: len(df.columns)]
    return recs(df)

def npb_roster(code):
    r = get(f"https://npb.jp/bis/eng/teams/rst_{code}.html"); r.encoding = "utf-8"
    html = r.text
    links = {}
    for href, nm in re.findall(r'href="(/bis/eng/players/\d+\.html)"[^>]*>([^<]+)<', html):
        links[nm.strip()] = "https://npb.jp" + href
    ts = pd.read_html(io.StringIO(html))
    out = []
    for ti, t in enumerate(ts[1:]):
        group = None
        for row in t.values.tolist():
            row = [clean(x) for x in row]
            if str(row[0]) == "No.":
                group = str(row[1]).title(); continue
            if group is None:
                group = "Manager"
            nm = str(row[1])
            if not nm or nm == "None": continue
            out.append({"no": str(row[0]) if row[0] is not None else "", "name": flip(nm), "raw": nm,
                        "group": group, "born": row[2], "ht": row[3] if len(row) > 3 else None,
                        "wt": row[4] if len(row) > 4 else None, "throws": row[5] if len(row) > 5 else None,
                        "bats": row[6] if len(row) > 6 else None, "developmental": ti > 0,
                        "url": links.get(nm)})
    return out

def npb_stats(code, kind):
    ts, _ = tables(f"https://npb.jp/bis/eng/{SEASON}/stats/id{kind}1_{code}.html")
    rows = recs(ts[0])
    key = "Player" if kind == "b" else "Pitcher"
    for r in rows:
        raw = str(r.pop(key, ""))
        r["hand"] = "L" if raw.startswith("*") else ("S" if raw.startswith("+") else "R")
        r["raw"] = raw.lstrip("*+").strip()
        r["name"] = flip(raw)
    return rows

npb = {"standings": {}, "teams": {}}
npb["standings"]["pacific"] = safe("npb pacific", lambda: npb_standings("p"))
npb["standings"]["central"] = safe("npb central", lambda: npb_standings("c"))
for code, (name, lg) in NPB_TEAMS.items():
    npb["teams"][code] = {"name": name, "league": lg,
        "roster": safe(f"npb roster {code}", lambda: npb_roster(code)) or [],
        "batting": safe(f"npb bat {code}", lambda: npb_stats(code, "b")) or [],
        "pitching": safe(f"npb pit {code}", lambda: npb_stats(code, "p")) or []}
OUT["npb"] = npb

# ---------------- KBO ----------------
KBO_TEAMS = {"SS": "SAMSUNG", "KT": "KT", "HT": "KIA", "LG": "LG", "OB": "DOOSAN", "SK": "SSG",
             "LT": "LOTTE", "NC": "NC", "HH": "HANWHA", "WO": "KIWOOM"}
KBO_BASE = "https://eng.koreabaseball.com"

def kbo_table(url, kind):
    r = get(url); html = r.text
    links = {nm.strip(): KBO_BASE + href for href, nm in re.findall(r'href="([^"]*pcode=\d+)"[^>]*>([^<]+)<', html)}
    df = pd.read_html(io.StringIO(html))[0]
    df.columns = [str(c).replace("▼", "").strip() for c in df.columns]
    rows = recs(df)
    for x in rows:
        x["url"] = links.get(str(x.get("PLAYER", "")).strip())
        m = re.search(r"pcode=(\d+)", x["url"] or "")
        x["pcode"] = m.group(1) if m else None
    return rows

def kbo_standings():
    r = get(KBO_BASE + "/Standings/TeamStandings.aspx")
    ts = pd.read_html(io.StringIO(r.text))
    st = recs(ts[0]); stats = recs(ts[1]) if len(ts) > 1 else []
    for t in st: t.pop("RK", None)
    st.sort(key=lambda t: (-(t["PCT"] or 0)))
    lead = st[0]
    for i, t in enumerate(st):
        t["RK"] = i + 1
        t["GB"] = round(((lead["W"] - t["W"]) + (t["L"] - lead["L"])) / 2, 1)
    for t in stats: t.pop("RK", None)
    return {"table": st, "teamStats": stats}

kbo = {"teams": {}}
kbo.update(safe("kbo standings", kbo_standings) or {})
for code, name in KBO_TEAMS.items():
    kbo["teams"][code] = {"name": name,
        "batting": safe(f"kbo bat {code}", lambda: kbo_table(f"{KBO_BASE}/Stats/BattingByTeams.aspx?codeTeam={code}", "b")) or [],
        "pitching": safe(f"kbo pit {code}", lambda: kbo_table(f"{KBO_BASE}/Stats/PitchingByTeams.aspx?codeTeam={code}", "p")) or []}
kbo["battingLeaders"] = safe("kbo bat leaders", lambda: kbo_table(KBO_BASE + "/Stats/BattingLeaders.aspx", "b")) or []
kbo["pitchingLeaders"] = safe("kbo pit leaders", lambda: kbo_table(KBO_BASE + "/Stats/PitchingLeaders.aspx", "p")) or []
OUT["kbo"] = kbo

# ---------------- LMB (MLB Stats API) ----------------
def lmb():
    st = get(f"{S}/standings?leagueId=125&season={SEASON}&standingsTypes=regularSeason&hydrate=team").json()
    divisions = []
    ids = []
    for rec in st["records"]:
        rows = []
        for t in rec["teamRecords"]:
            ids.append(t["team"]["id"])
            rows.append({"id": t["team"]["id"], "name": t["team"]["name"], "short": t["team"].get("teamName"),
                         "w": t["wins"], "l": t["losses"], "pct": t["winningPercentage"], "gb": t["gamesBack"],
                         "streak": t.get("streak", {}).get("streakCode"), "rs": t.get("runsScored"), "ra": t.get("runsAllowed")})
        divisions.append({"id": rec["division"]["id"], "name": "Norte" if rec["division"]["id"] == 222 else "Sur", "teams": rows})
    teams = {}
    for g in ("hitting", "pitching"):
        d = get(f"{S}/stats?stats=season&group={g}&sportId=23&season={SEASON}&playerPool=ALL&limit=4000").json()
        for sp in d["stats"][0]["splits"]:
            tid = sp.get("team", {}).get("id")
            if tid not in ids: continue
            s = sp["stat"]
            row = {"id": sp["player"]["id"], "name": sp["player"]["fullName"], "pos": (sp.get("position") or {}).get("abbreviation"), "team": tid}
            keep = (["gamesPlayed","plateAppearances","atBats","runs","hits","doubles","triples","homeRuns","rbi","baseOnBalls","strikeOuts","stolenBases","avg","obp","slg","ops"]
                    if g == "hitting" else
                    ["gamesPlayed","gamesStarted","wins","losses","saves","holds","inningsPitched","hits","earnedRuns","baseOnBalls","strikeOuts","homeRuns","era","whip"])
            row.update({k: s.get(k) for k in keep})
            teams.setdefault(str(tid), {"hitting": [], "pitching": []})[g].append(row)
    return {"divisions": divisions, "stats": teams}
OUT["lmb"] = safe("lmb", lmb) or {}

def sultanes_winter():
    # Only Sultanes players now on Mexican Pacific League (LMP, leagueId 132) clubs
    lmp = {t["id"] for t in get(f"{S}/teams?sportId=17&leagueIds=132&season={SEASON}").json()["teams"]}
    r = get(f"{S}/teams/562/roster?season={SEASON}&rosterType=fullSeason").json()["roster"]
    out = []
    for p in r:
        pid = p["person"]["id"]
        try:
            pp = get(f"{S}/people/{pid}?hydrate=currentTeam").json()["people"][0]
        except Exception:
            continue
        ct = pp.get("currentTeam") or {}
        if ct.get("id") in lmp:
            out.append({"id": pid, "name": pp["fullName"], "pos": p["position"]["abbreviation"], "teamId": ct["id"], "team": ct.get("name")})
    return out
OUT["sultanesWinter"] = safe("sultanes winter", sultanes_winter) or []

# ---------------- News (Google News RSS) ----------------
FEEDS = {
 "sultanes": [("Sultanes de Monterrey", "es-419", "MX", "MX:es-419"), ("Monterrey Sultanes", "en-US", "US", "US:en")],
 "buffaloes": [("Orix Buffaloes", "en-US", "US", "US:en")],
 "lions": [("Samsung Lions", "en-US", "US", "US:en")],
 "lmb": [("Liga Mexicana de Beisbol LMB", "es-419", "MX", "MX:es-419"), ("Mexican League baseball LMB", "en-US", "US", "US:en")],
 "npb": [("NPB baseball", "en-US", "US", "US:en")],
 "kbo": [("KBO baseball", "en-US", "US", "US:en")],
 "winter": [("Liga Mexicana del Pacifico beisbol", "es-419", "MX", "MX:es-419")],
 "lidom": [("LIDOM beisbol dominicano", "es-419", "US", "US:es-419"), ("Dominican Winter League LIDOM", "en-US", "US", "US:en")],
 "lbprc": [("LBPRC beisbol invernal Puerto Rico", "es-419", "US", "US:es-419"), ("Puerto Rico winter league LBPRC", "en-US", "US", "US:en")],
 "caribe": [("Serie del Caribe 2027 Hermosillo", "es-419", "MX", "MX:es-419"), ("Caribbean Series 2027 baseball", "en-US", "US", "US:en")],
}
def gnews_url(q, hl, gl, ceid):
    from urllib.parse import quote_plus
    return f"https://news.google.com/rss/search?q={quote_plus(q)}+when:30d&hl={hl}&gl={gl}&ceid={ceid}"

SOCIAL = r"wikipedia|facebook|instagram|twitter|tiktok|youtube|reddit|threads\.net|^x$|//x\.com"
def bing_items(q, hl, gl):
    # Bing News RSS carries the publisher URL inside each link, so no decoding is needed.
    from urllib.parse import quote_plus, urlparse, parse_qs
    import html as _h
    mkt = {"es": "es-MX" if gl == "MX" else "es-US", "en": "en-US"}.get(hl[:2], "en-US")
    try:
        r = get(f"https://www.bing.com/news/search?q={quote_plus(q)}&format=rss&mkt={mkt}&setlang={hl[:2]}")
        root = ET.fromstring(r.content)
    except Exception as e:
        ERR.append(f"bing {q}: {e}"); return []
    out, cutoff = [], dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=30)
    for it in root.iter("item"):
        link = parse_qs(urlparse(it.findtext("link") or "").query).get("url", [""])[0]
        if not link.startswith("http"): continue
        source = ""
        for ch in it:
            if ch.tag.lower().endswith("source"): source = _h.unescape(ch.text or "")
        if not source: source = urlparse(link).netloc.replace("www.", "")
        if re.search(SOCIAL, source + " " + link, re.I): continue
        try:
            d = dt.datetime.strptime(it.findtext("pubDate"), "%a, %d %b %Y %H:%M:%S %Z").replace(tzinfo=dt.timezone.utc)
            if d < cutoff: continue
            ts = d.isoformat()
        except Exception:
            ts = None
        out.append({"title": _h.unescape(it.findtext("title") or ""), "link": link, "source": source, "date": ts, "lang": hl[:2]})
    return out

def news():
    out = {}
    for key, feeds in FEEDS.items():
        items = []
        for q, hl, gl, ceid in feeds:
            items += bing_items(q, hl, gl)
            try:
                root = ET.fromstring(get(gnews_url(q, hl, gl, ceid)).content)
            except Exception as e:
                ERR.append(f"news {key}: {e}"); continue
            for it in root.iter("item"):
                title = it.findtext("title") or ""
                src = it.find("source")
                source = src.text if src is not None else ""
                if source and title.endswith(" - " + source): title = title[: -len(source) - 3]
                if re.search(SOCIAL, source or "", re.I): continue  # no Wikipedia/social
                try:
                    ts = dt.datetime.strptime(it.findtext("pubDate"), "%a, %d %b %Y %H:%M:%S %Z").replace(tzinfo=dt.timezone.utc).isoformat()
                except Exception:
                    ts = None
                items.append({"title": title, "link": it.findtext("link"), "source": source, "date": ts, "lang": hl[:2]})
        seen, uniq = set(), []
        for i in sorted(items, key=lambda x: x["date"] or "", reverse=True):
            k = re.sub(r"\W+", "", i["title"].lower())[:60]
            if k in seen: continue
            seen.add(k); uniq.append(i)
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(3) as ex:
            out[key] = [i for i in ex.map(resolve, uniq[:40]) if i][:30]
    return out

# Google News RSS links are redirect pages that often fail on iPhone.
# Resolve each one to the publisher's real article URL; drop any that can't be resolved.
_PREV = {}
try:
    _old = open("data/snapshot.js", encoding="utf-8").read()
    for _items in json.loads(_old[_old.index("{"):_old.rindex("}") + 1]).get("news", {}).values():
        for _i in _items:
            if _i.get("gnews") and _i.get("link"): _PREV[_i["gnews"]] = _i["link"]
except Exception:
    pass
_T0 = time.time()
DECODE_BUDGET = 300  # seconds; keeps each run well inside the 15-minute schedule
def resolve(i):
    from googlenewsdecoder import gnewsdecoder
    g = i["link"]
    if "news.google.com" not in g:
        return i
    if g in _PREV:
        return {**i, "link": _PREV[g], "gnews": g}
    for attempt in range(2):
        if time.time() - _T0 > DECODE_BUDGET: return None  # left for the next run
        try:
            r = gnewsdecoder(g, interval=0.3)
            if r.get("success") and r.get("decoded_url", "").startswith("http"):
                return {**i, "link": r["decoded_url"], "gnews": g}
        except Exception:
            pass
        time.sleep(1.0)
    return None
OUT["news"] = news()

# ---------------- In-app article view ----------------
# For each story, read the publisher page once: lead photo, summary, the first few
# paragraphs (a short preview, not the full text), and whether the publisher lets the page
# load inside another site (X-Frame-Options / CSP frame-ancestors). The app shows the full
# page inside its article screen when allowed, and the preview otherwise.
_PREV_ART = {}
try:
    for _items in json.loads(_old[_old.index("{"):_old.rindex("}") + 1]).get("news", {}).values():
        for _i in _items:
            if "embed" in _i: _PREV_ART[_i["link"]] = {k: _i[k] for k in ("img", "sum", "ex", "embed") if k in _i}
except Exception:
    pass
ART_KEYS = ("img", "sum", "ex", "embed")
MOBILE_UA = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
             "Accept-Language": "en-US,en;q=0.8,es;q=0.6"}
ART_BUDGET = 150  # seconds for new articles per run; the rest wait for the next run

def frame_ok(url, headers):
    if not url.startswith("https://"): return False  # http pages cannot load inside an https app
    if headers.get("x-frame-options"): return False
    for csp in [headers.get("content-security-policy", "")]:
        m = re.search(r"frame-ancestors([^;]*)", csp, re.I)
        if m and not re.search(r"(^|\s)(\*|https:|https://michaeluretzky\.github\.io)(\s|$)", m.group(1)): return False
    return True

def _txt(el):
    return re.sub(r"\s+", " ", el.text_content() if el is not None else "").strip()

def article_meta(url):
    import lxml.html
    from urllib.parse import urljoin
    r = requests.get(url, headers=MOBILE_UA, timeout=12, allow_redirects=True)
    out = {"embed": r.ok and frame_ok(r.url, {k.lower(): v for k, v in r.headers.items()})}
    if not r.ok or "html" not in r.headers.get("content-type", "html"): return out
    r.encoding = r.apparent_encoding if not r.encoding or r.encoding.lower() == "iso-8859-1" else r.encoding
    doc = lxml.html.fromstring(r.text)
    def meta(*names):
        for n in names:
            v = doc.xpath(f'//meta[@property="{n}" or @name="{n}"]/@content')
            if v and v[0].strip(): return v[0].strip()
        return None
    img = meta("og:image", "og:image:url", "twitter:image", "twitter:image:src")
    if img:
        img = urljoin(r.url, img)
        if img.startswith("https://"): out["img"] = img[:500]
    desc = meta("og:description", "description", "twitter:description")
    if desc: out["sum"] = _h_unescape(desc)[:400]
    # Opening paragraphs from the story body (a preview only, capped at about 120 words).
    for bad in doc.xpath("//script|//style|//nav|//header|//footer|//aside|//form|//figure|//noscript"):
        bad.drop_tree()
    root = (doc.xpath("//article") or doc.xpath('//*[@itemprop="articleBody"]') or doc.xpath("//main") or [doc])[0]
    paras, words = [], 0
    for p_ in root.iter("p"):
        t = _txt(p_)
        if len(t) < 70 or re.search(r"cookie|suscr[ií]b|subscribe|newsletter|derechos reservados|all rights reserved|©", t, re.I): continue
        if out.get("sum") and t[:60] == out["sum"][:60]: continue
        w = t.split()
        if words + len(w) > 120:
            if not paras: paras.append(" ".join(w[:120]) + "…")
            break
        paras.append(t); words += len(w)
        if len(paras) == 3: break
    if paras: out["ex"] = paras
    return out

def _h_unescape(x):
    import html as _hh
    return re.sub(r"\s+", " ", _hh.unescape(x)).strip()

def add_article_meta(news_by_key):
    from concurrent.futures import ThreadPoolExecutor
    links = list(dict.fromkeys(i["link"] for v in news_by_key.values() for i in v if i.get("link")))
    todo = [u for u in links if u not in _PREV_ART]
    got, t0 = dict((u, _PREV_ART[u]) for u in links if u in _PREV_ART), time.time()
    def one(u):
        if time.time() - t0 > ART_BUDGET: return u, None
        try: return u, article_meta(u)
        except Exception: return u, {"embed": False}
    with ThreadPoolExecutor(8) as ex:
        for u, m in ex.map(one, todo):
            if m is not None: got[u] = m
    for v in news_by_key.values():
        for i in v:
            m = got.get(i["link"])
            if m: i.update({k: m[k] for k in ART_KEYS if k in m})
    print(f"article details: {len(todo)} new, {sum(1 for m in got.values() if m.get('embed'))}/{len(got)} open in full in the app")

try:
    add_article_meta(OUT["news"])
except Exception as e:
    ERR.append(f"article details: {e}")
OUT["feeds"] = {k: [gnews_url(*f) for f in v] for k, v in FEEDS.items()}
OUT["errors"] = ERR

js = "window.SNAPSHOT = " + json.dumps(OUT, ensure_ascii=False, separators=(",", ":")) + ";\n"
open("data/snapshot.js", "w", encoding="utf-8").write(js)
print("wrote data/snapshot.js", len(js) // 1024, "KB; errors:", len(ERR))
for e in ERR: print(" -", e)
