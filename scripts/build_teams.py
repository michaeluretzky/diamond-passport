"""Build data/teams.js: one catalog of every club in every league the app covers.

Each league is kept separate (keyed by league), so teams with the same name in
different leagues (for example Charros de Jalisco in the LMB and the LMP) never mix.
Logos are saved to logos/ so they load offline and never depend on hotlinking.
Run: python3 scripts/build_teams.py
"""
import json, os, re, collections, requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
os.makedirs("logos", exist_ok=True)
S = requests.Session()
S.headers["User-Agent"] = "Mozilla/5.0 (DiamondPassport team catalog)"
SEASON = 2026

LEAGUES = [
    # key, label, full name, country, sportId, leagueId, season label
    ("lmb", "LMB", "Liga Mexicana de Béisbol", "Mexico", 23, 125),
    ("lmp", "LMP", "Liga Mexicana del Pacífico", "Mexico", 17, 132),
    ("lidom", "LIDOM", "Liga de Béisbol Profesional de la República Dominicana", "Dominican Republic", 17, 131),
    ("lbprc", "LBPRC", "Liga de Béisbol Profesional Roberto Clemente", "Puerto Rico", 17, 133),
    ("caribe", "Caribe", "Serie del Caribe", "Caribbean", 17, 162),
]

# Hand-checked brand colors (primary, secondary). Logos supply the rest.
OVERRIDE = {
    # LMB
    562: ("#0b2b5c", "#c8102e"), 532: ("#d0202e", "#111111"), 496: ("#7a1f2b", "#d4a017"), 560: ("#1a1a1a", "#e05a1b"),
    5010: ("#c8102e", "#111111"), 528: ("#5b2a86", "#f2c14e"), 502: ("#0c3a73", "#f2a900"), 569: ("#e35205", "#0b2b5c"),
    520: ("#0a7a3d", "#f2c14e"), 523: ("#c8102e", "#111111"), 442: ("#0b6b3a", "#d4a017"), 5567: ("#c8102e", "#0b2b5c"),
    575: ("#0c2340", "#c99700"), 447: ("#0b5e2e", "#ffffff"), 579: ("#6b1f2a", "#d4a017"), 4444: ("#c8102e", "#f2a900"),
    536: ("#0c3a73", "#c8102e"), 434: ("#0b2b5c", "#f2a900"), 6303: ("#6b1d6f", "#f2c14e"), 6304: ("#0b2b5c", "#c8102e"),
    # LMP
    678: ("#c8102e", "#0a7a3d"), 677: ("#f26b1d", "#111111"), 680: ("#002d72", "#c8102e"), 679: ("#c8102e", "#111111"),
    673: ("#1d1d1b", "#c8102e"), 674: ("#0b2b5c", "#c8102e"), 675: ("#0a7a3d", "#ffffff"), 676: ("#c8102e", "#0b2b5c"),
    5482: ("#0b5e2e", "#f2c14e"), 6483: ("#111111", "#f2a900"),
    # LIDOM
    667: ("#f2c14e", "#111111"), 672: ("#0033a0", "#ffffff"), 671: ("#c8102e", "#111111"), 669: ("#00843d", "#f2c14e"),
    668: ("#f26b1d", "#0b2b5c"), 670: ("#7a1f2b", "#d4a017"),
    # LBPRC
    685: ("#0b2b5c", "#c8102e"), 686: ("#c8102e", "#0b2b5c"), 687: ("#e35205", "#111111"), 688: ("#c8102e", "#ffffff"),
    689: ("#c8102e", "#f2c14e"), 4087: ("#0b2b5c", "#f2c14e"),
    # Serie del Caribe national teams
    1191: ("#002d62", "#ce1126"), 690: ("#ed0a3f", "#0050f0"), 6487: ("#006847", "#ce1126"), 1192: ("#ce1126", "#006847"), 5440: ("#005293", "#d21034"),
}

def svg_colors(svg):
    cs = collections.Counter(c.lower() for c in re.findall(r"#[0-9a-fA-F]{6}\b", svg))
    return [c for c, _ in cs.most_common()]

def mlb_league(key, label, full, country, sport, lid):
    d = S.get(f"https://statsapi.mlb.com/api/v1/teams?sportId={sport}&season={SEASON}", timeout=30).json()
    out = []
    for t in d["teams"]:
        if t.get("league", {}).get("id") != lid: continue
        tid = t["id"]
        path = f"logos/{tid}.svg"
        if os.path.exists(f"logos/{tid}.png"):
            path = f"logos/{tid}.png"
        else:
          try:
            r = S.get(f"https://www.mlbstatic.com/team-logos/{tid}.svg", timeout=20)
            if r.ok and "<svg" in r.text:
                open(path, "w", encoding="utf-8").write(r.text)
          except Exception:
            pass
        cols = svg_colors(open(path, encoding="utf-8").read()) if path.endswith(".svg") and os.path.exists(path) else []
        if path.endswith(".svg") and os.path.exists(path) and os.path.getsize(path) > 60000:  # very detailed vector logos: ship a small PNG instead
            png = f"logos/{tid}.png"
            if os.system(f"convert -background none -density 150 {path} -resize 160x160 -strip -colors 160 PNG8:{png}") == 0 and os.path.exists(png):
                os.remove(path); path = png
        c1, c2 = OVERRIDE.get(tid, (cols[0] if cols else "#1b2b3d", cols[1] if len(cols) > 1 else "#ffffff"))
        div = (t.get("division") or {}).get("name", "")
        div = div.replace("Mexican League ", "Zona ") if div else ""
        short = t.get("teamName") or t["name"]
        if key == "lmb": short = t.get("teamName")
        elif key in ("lmp", "lbprc"):  # MLB API teamName is the city here; use the nickname
            short = t["name"].split(" de ")[0].split(" del ")[0]
        elif key == "lidom":
            short = t["name"].split(" ")[0]
        out.append({
            "id": str(tid), "mlbId": tid, "name": t["name"], "short": short, "abbr": t.get("abbreviation", ""),
            "city": t.get("locationName", ""), "division": div, "c1": c1, "c2": c2,
            "logo": path if os.path.exists(path) else None,
        })
    out.sort(key=lambda x: x["name"])
    return out

NPB = [
    ("b", "ORIX Buffaloes", "Buffaloes", "ORX", "Osaka", "Pacific", "#0a1a3a", "#b49759"),
    ("h", "Fukuoka SoftBank Hawks", "Hawks", "SBH", "Fukuoka", "Pacific", "#f5c700", "#111111"),
    ("f", "Hokkaido Nippon-Ham Fighters", "Fighters", "NHF", "Kitahiroshima", "Pacific", "#00447c", "#a5835a"),
    ("m", "Chiba Lotte Marines", "Marines", "CLM", "Chiba", "Pacific", "#111111", "#c0c0c0"),
    ("e", "Tohoku Rakuten Golden Eagles", "Eagles", "RAK", "Sendai", "Pacific", "#860010", "#c9a24b"),
    ("l", "Saitama Seibu Lions", "Lions", "SEI", "Tokorozawa", "Pacific", "#1f366a", "#c8102e"),
    ("t", "Hanshin Tigers", "Tigers", "HAN", "Nishinomiya", "Central", "#ffe100", "#111111"),
    ("g", "Yomiuri Giants", "Giants", "YOM", "Tokyo", "Central", "#f97709", "#111111"),
    ("db", "Yokohama DeNA BayStars", "BayStars", "DB", "Yokohama", "Central", "#0055a5", "#ffffff"),
    ("c", "Hiroshima Toyo Carp", "Carp", "HIR", "Hiroshima", "Central", "#c8102e", "#ffffff"),
    ("s", "Tokyo Yakult Swallows", "Swallows", "YAK", "Tokyo", "Central", "#0f5fa8", "#7ac143"),
    ("d", "Chunichi Dragons", "Dragons", "CHU", "Nagoya", "Central", "#002569", "#ffffff"),
]
KBO = [
    ("SS", "Samsung Lions", "Lions", "SS", "Daegu", "#074ca1", "#ffffff"),
    ("HT", "KIA Tigers", "Tigers", "KIA", "Gwangju", "#c30037", "#111111"),
    ("LG", "LG Twins", "Twins", "LG", "Seoul", "#c30452", "#111111"),
    ("OB", "Doosan Bears", "Bears", "DOO", "Seoul", "#131230", "#ed1c24"),
    ("KT", "KT Wiz", "Wiz", "KT", "Suwon", "#111111", "#ed1c24"),
    ("SK", "SSG Landers", "Landers", "SSG", "Incheon", "#ce0e2d", "#ffb81c"),
    ("LT", "Lotte Giants", "Giants", "LOT", "Busan", "#041e42", "#d00f31"),
    ("NC", "NC Dinos", "Dinos", "NC", "Changwon", "#315288", "#c7a079"),
    ("HH", "Hanwha Eagles", "Eagles", "HAN", "Daejeon", "#f26522", "#111111"),
    ("WO", "Kiwoom Heroes", "Heroes", "KIW", "Seoul", "#820024", "#ffffff"),
]

def save(url, path):
    try:
        r = S.get(url, timeout=20)
        if r.ok and len(r.content) > 500:
            open(path, "wb").write(r.content); return path
    except Exception:
        pass
    return path if os.path.exists(path) else None

cat = {"generatedAt": None, "leagues": []}
for key, label, full, country, sport, lid in LEAGUES:
    cat["leagues"].append({"key": key, "label": label, "name": full, "country": country, "source": "mlb", "leagueId": lid, "sportId": sport,
                           "teams": mlb_league(key, label, full, country, sport, lid)})
npb_teams = []
for code, name, short, abbr, city, lg, c1, c2 in NPB:
    logo = save(f"https://p.npb.jp/img/common/logo/{SEASON}/logo_{code}_m.gif", f"logos/npb_{code}.gif")
    npb_teams.append({"id": code, "name": name, "short": short, "abbr": abbr, "city": city, "division": lg + " League", "c1": c1, "c2": c2, "logo": logo})
kbo_teams = []
for code, name, short, abbr, city, c1, c2 in KBO:
    logo = save(f"https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/emblem/regular/{SEASON}/emblem_{code}.png", f"logos/kbo_{code}.png")
    kbo_teams.append({"id": code, "name": name, "short": short, "abbr": abbr, "city": city, "division": "", "c1": c1, "c2": c2, "logo": logo})
cat["leagues"].insert(1, {"key": "npb", "label": "NPB", "name": "Nippon Professional Baseball", "country": "Japan", "source": "feed", "teams": npb_teams})
cat["leagues"].insert(2, {"key": "kbo", "label": "KBO", "name": "KBO League", "country": "South Korea", "source": "feed", "teams": kbo_teams})
import datetime
cat["generatedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
open("data/teams.js", "w", encoding="utf-8").write("window.TEAMS = " + json.dumps(cat, ensure_ascii=False, separators=(",", ":")) + ";\n")
for L in cat["leagues"]:
    print(L["key"], len(L["teams"]), [t["short"] for t in L["teams"]][:12], sum(1 for t in L["teams"] if t["logo"]), "logos")
