/* Diamond Passport — pick your teams; every league in its own tab */
(function () {
'use strict';
const SNAP = window.SNAPSHOT || {};
const CAT = window.TEAMS || { leagues: [] };
const API = 'https://statsapi.mlb.com/api/v1';
const $main = document.getElementById('main');
const SEASON = SNAP.season || 2026;

/* ---------- leagues + teams catalog ---------- */
const ORDER = ['lmb', 'npb', 'kbo', 'lmp', 'lidom', 'lbprc', 'caribe'];
const LG = Object.fromEntries(CAT.leagues.map(l => [l.key, l]));
const LEAGUES = ORDER.map(k => LG[k]).filter(Boolean);
const TEAM = {};
LEAGUES.forEach(l => l.teams.forEach(t => {
  if (l.key === 'caribe') t.short = t.name;
  TEAM[l.key + ':' + t.id] = { ...t, lg: l.key, key: l.key + ':' + t.id };
}));
const teamsOf = lg => (LG[lg]?.teams || []).map(t => TEAM[lg + ':' + t.id]);
const isMlbSrc = lg => LG[lg]?.source === 'mlb';

const STREAM = {
  lmbtv: { name: 'LMB TV', url: 'https://www.lmb.tv/', what: 'The LMB’s official streaming service. Every game live and on demand.', cost: 'Paid subscription' },
  mlbtv: { name: 'MLB.TV', url: 'https://www.mlb.com/live-stream-games/subscribe', what: 'Streams winter-league games outside the host country. Each game gets its own Watch button when it lists MLB.TV.', cost: 'Paid subscription' },
  pltv: { name: 'Pacific League TV', url: 'https://pacificleague.com/en/ptv', what: 'Official English stream for all six Pacific League clubs, live and replay. Central League home games are not included.', cost: 'About $11 a month' },
  soop: { name: 'SOOP · KBO Global', url: 'https://kbo.sooplive.com/', what: 'The KBO’s official international stream. Every game live and on replay.', cost: 'Free outside Korea' },
  vix: { name: 'ViX', url: 'https://www.vix.com/', what: 'Every LBPRC game in the mainland US through the 2028–29 season, in Spanish.', cost: 'Free tier and paid plans' },
};
const LMETA = {
  lmb: { flag: 'Mexico', opener: '2027-04-15', season: 'Summer · Apr–Sep', stream: 'lmbtv', news: ['lmb', 'sultanes'], src: 'https://www.lmb.tv/' },
  npb: { flag: 'Japan', opener: '2027-03-26', season: 'Spring–Fall · Mar–Oct', stream: 'pltv', news: ['npb', 'buffaloes'], src: 'https://pacificleague.com/en/ptv' },
  kbo: { flag: 'Korea', opener: null, season: 'Spring–Fall · Mar–Oct', stream: 'soop', news: ['kbo', 'lions'], src: 'https://www.kcurrent.net/2026/09/how-to-watch-kbo-baseball-in-us-legal.html' },
  lmp: { flag: 'Mexico', season: 'Winter · Oct–Jan', stream: 'mlbtv', news: ['winter'], src: 'https://www.debate.com.mx/deportes/lmp-donde-y-a-que-hora-ver-en-vivo-el-duelo-entre-algodoneros-y-jaguares-20261112-0145.html' },
  lidom: { flag: 'Dominican Rep.', season: 'Winter · Oct–Jan', stream: 'mlbtv', news: ['lidom'], src: 'https://lidomhoy.com/donde-ver/' },
  lbprc: { flag: 'Puerto Rico', season: 'Winter · Nov–Jan', stream: 'vix', news: ['lbprc'], src: 'https://corporate.televisaunivision.com/press/2026/10/21/roberto-clemente-professional-baseball-league-and-televisaunivision-announce-three-year-partnership-to-stream-games-on-vix-in-the-u-s/' },
  caribe: { flag: 'Feb 1–7, 2027', opener: '2027-02-01', season: 'Hermosillo, Mexico · Feb 1–7, 2027', stream: 'mlbtv', news: ['caribe'], src: 'https://www.carteldeportivo.com/serie-del-caribe-2027-se-jugara-en-hermosillo-del-1-7-de-febrero' },
};
const NEWS_FOR_TEAM = { 'lmb:562': 'sultanes', 'npb:b': 'buffaloes', 'kbo:SS': 'lions' };

/* ---------- preferences ---------- */
const PREF_KEY = 'dp.prefs.v2';
const DEFAULT_FAVS = ['lmb:562', 'npb:b', 'kbo:SS'];
let P = (() => { try { return JSON.parse(localStorage.getItem(PREF_KEY)) || {}; } catch { return {}; } })();
P.favs = (P.favs || []).filter(k => TEAM[k]);
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(P)); } catch {} };
const isFav = k => P.favs.includes(k);
const primary = () => (TEAM[P.theme] && isFav(P.theme) ? P.theme : P.favs[0]) || 'lmb:562';
const lastLg = () => (LG[P.lg] ? P.lg : TEAM[primary()]?.lg || 'lmb');

/* ---------- color theming ---------- */
const hex = h => { const m = String(h).replace('#', ''); const f = m.length === 3 ? m.split('').map(c => c + c).join('') : m; return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)); };
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lum = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
const BG = '#0a0d12';
function accentFor(t) {
  // A team color that reads clearly on the dark background
  for (const c of [t.c1, t.c2]) { if (c && contrast(c, BG) >= 3 && lum(c) < .85) return c; }
  let c = t.c1; for (let i = 1; i <= 10 && contrast(c, BG) < 3.2; i++) c = mix(t.c1, '#ffffff', i * .08);
  return c;
}
const onColor = c => (lum(c) > .42 ? '#0a0d12' : '#ffffff');
const deepOf = c => mix(c, '#000000', lum(c) > .42 ? .2 : .5);
function themeVars(key) {
  const t = TEAM[key] || TEAM['lmb:562'];
  const a = accentFor(t);
  let c2 = t.c2; if (contrast(c2, t.c1) < 1.4) c2 = onColor(t.c1);
  return { '--tc1': t.c1, '--tc2': c2, '--tc-on': onColor(t.c1), '--tc-deep': deepOf(t.c1), '--accent': a, '--accent-on': onColor(a) };
}
function applyTheme(key) {
  const v = themeVars(key); const s = document.documentElement.style;
  Object.entries(v).forEach(([k, x]) => s.setProperty(k, x));
  document.querySelector('meta[name=theme-color]').setAttribute('content', TEAM[key]?.c1 || '#0a0d12');
}

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt3 = v => { if (v == null || v === '' || v === '-') return '—'; const n = Number(v); if (isNaN(n)) return esc(v); return n.toFixed(3).replace(/^0/, ''); };
const fmt2 = v => { if (v == null || v === '') return '—'; const n = Number(v); return isNaN(n) ? esc(v) : n.toFixed(2); };
const localISO = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const todayISO = () => localISO(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return localISO(d); };
const fmtDate = (iso, o = { month: 'short', day: 'numeric' }) => new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString(undefined, o);
const fmtTime = iso => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const daysUntil = d => Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 86400000);
const ordinal = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const ago = iso => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago';
  if (s < 86400 * 7) return Math.round(s / 86400) + 'd ago';
  return fmtDate(iso);
};
const cache = new Map();
async function getJSON(url, ttl = 60000) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < ttl) return hit.v;
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.status);
  const v = await r.json();
  cache.set(url, { t: Date.now(), v });
  return v;
}
const feedURL = (lg, path) => `api/v1/${lg}/${path}?t=${Math.floor(Date.now() / 60000)}`;
const alive = el => el && document.body.contains(el);
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
};

/* ---------- logos ---------- */
function logo(key, size = '') {
  const t = TEAM[key];
  if (!t) return `<span class="logo ${size}" style="background:#26313f"><span class="mono">?</span></span>`;
  const m = `<span class=mono>${esc(t.abbr || t.short.slice(0, 3))}</span>`;
  if (!t.logo) return `<span class="logo ${size}" style="background:${t.c1}">${m}</span>`;
  return `<span class="logo ${size}"><img src="${esc(t.logo)}" alt="" loading="lazy" onerror="this.parentNode.style.background='${t.c1}';this.parentNode.innerHTML='${m.replace(/'/g, '')}'"></span>`;
}
function mlbTeamKey(lg, team) { // team object from MLB API -> catalog key (same league only)
  const k = lg + ':' + team.id; if (TEAM[k]) return k;
  return null;
}
function logoAny(lg, team, size) { // falls back to MLB logo for clubs not in the catalog
  const k = mlbTeamKey(lg, team); if (k) return logo(k, size);
  return `<span class="logo ${size}"><img src="https://www.mlbstatic.com/team-logos/${team.id}.svg" alt="" loading="lazy"></span>`;
}
const tShort = (lg, team) => { const k = mlbTeamKey(lg, team); return k ? TEAM[k].short : (team.teamName || team.name); };
const headshot = id => `https://img.mlbstatic.com/mlb-photos/image/upload/w_168,d_people:generic:headshot:silo:current.png,q_auto:best,f_auto/v1/people/${id}/headshot/milb/current`;

/* ---------- snapshot records (2026 final for summer leagues) ---------- */
let _lmb;
function lmbRows() {
  if (_lmb) return _lmb; _lmb = {};
  (SNAP.lmb?.divisions || []).forEach(d => d.teams.forEach((t, i) => { _lmb[t.id] = { ...t, division: d.name, rank: i + 1 }; }));
  return _lmb;
}
const NPB_BY_NAME = Object.fromEntries(Object.entries(SNAP.npb?.teams || {}).map(([c, t]) => [t.name, c]));
const KBO_BY_NAME = Object.fromEntries(Object.entries(SNAP.kbo?.teams || {}).map(([c, t]) => [t.name, c]));
function summerRecord(key) {
  const [lg, id] = key.split(':');
  if (lg === 'lmb') { const t = lmbRows()[id]; return t && { w: t.w, l: t.l, pct: t.pct, gb: t.gb, rank: t.rank, group: 'Zona ' + t.division, streak: t.streak }; }
  if (lg === 'npb') {
    const name = SNAP.npb?.teams?.[id]?.name;
    for (const g of ['pacific', 'central']) { const rows = SNAP.npb?.standings?.[g] || []; const i = rows.findIndex(r => r.team === name); if (i >= 0) return { ...rows[i], rank: i + 1, group: g === 'pacific' ? 'Pacific League' : 'Central League' }; }
  }
  if (lg === 'kbo') { const nm = SNAP.kbo?.teams?.[id]?.name; const r = (SNAP.kbo?.table || []).find(x => x.TEAM === nm); return r && { w: r.W, l: r.L, t: r.D, pct: r.PCT, gb: r.GB, rank: r.RK, group: 'KBO', streak: r.STREAK }; }
  return null;
}
// winter standings (live)
async function winterStandings(lg) {
  const L = LG[lg];
  const d = await getJSON(`${API}/standings?leagueId=${L.leagueId}&season=${SEASON}&standingsTypes=regularSeason&hydrate=team`, 120000);
  const rows = d.records.flatMap(r => r.teamRecords).sort((x, y) => Number(y.winningPercentage) - Number(x.winningPercentage) || y.wins - x.wins);
  const top = rows[0];
  return rows.map((r, i) => ({ key: lg + ':' + r.team.id, team: r.team, w: r.wins, l: r.losses, pct: r.winningPercentage, rank: i + 1, streak: r.streak?.streakCode || '', rs: r.runsScored, ra: r.runsAllowed, gb: (() => { const v = ((top.wins - r.wins) + (r.losses - top.losses)) / 2; return v <= 0 ? '—' : String(v); })(), l10: (r.records?.splitRecords || []).find(s => s.type === 'lastTen') }));
}
async function recordFor(key) {
  const lg = key.split(':')[0];
  if (['lmb', 'npb', 'kbo'].includes(lg)) return summerRecord(key);
  try { const rows = await winterStandings(lg); const r = rows.find(x => x.key === key); return r ? { ...r, group: LG[lg].label } : null; } catch { return null; }
}
const recText = r => r ? `${r.w}-${r.l}${r.t ? '-' + r.t : ''}` : '—';

/* ---------- players (snapshot: LMB, NPB, KBO) ---------- */
const KR_SURNAMES = new Set('KIM LEE PARK CHOI JUNG JEONG KANG CHO JO YOON YUN JANG LIM IM HAN OH SEO SHIN KWON HWANG AHN SONG JEON HONG YOO YU KO GO MOON MUN YANG SON BAE BAEK HEO NAM NOH ROH HA KWAK GWAK SUNG SEONG CHA JOO JU WOO KOO GU MIN RYU NA JIN JI UM EOM CHAE WON CHUN BANG GONG HYUN PYO BYUN BYEON YEOM YEO CHOO CHU DO MA WI OK TAK KI BONG SEOL MYUNG MYEONG KYUNG GYEONG JEE PYEON SEOK SUK CHEON KOOK GUK LA RA YOOK'.split(' '));
function kboName(s) {
  const parts = String(s).trim().split(/\s+/);
  const caps = parts.filter(w => w.length > 1 && w === w.toUpperCase());
  if (caps.length && !KR_SURNAMES.has(caps[0])) {
    const fam = caps.map(w => w[0] + w.slice(1).toLowerCase()).join(' ');
    const given = parts.filter(w => !caps.includes(w)).join(' ');
    return given ? `${given} ${fam}` : fam;
  }
  if (parts.length >= 2 && parts[0] === parts[0].toUpperCase() && parts[1] !== parts[1].toUpperCase()) {
    const fam = parts[0][0] + parts[0].slice(1).toLowerCase();
    if (parts.length === 3) return `${fam} ${parts[1]}-${parts[2].toLowerCase()}`;
    return `${fam} ${parts.slice(1).join(' ')}`;
  }
  return parts.map(w => w[0] + w.slice(1).toLowerCase()).join(' ');
}
let _players;
function players() {
  if (_players) return _players;
  const out = [];
  const byId = {};
  Object.entries(SNAP.lmb?.stats || {}).forEach(([tid, g]) => {
    g.hitting.forEach(h => { (byId[h.id] ||= { league: 'lmb', id: String(h.id), name: h.name, team: 'lmb:' + tid, pos: h.pos }).bat = h; });
    g.pitching.forEach(p => { const o = (byId[p.id] ||= { league: 'lmb', id: String(p.id), name: p.name, team: 'lmb:' + tid, pos: 'P' }); o.pit = p; if (!o.bat || (o.bat.plateAppearances || 0) < 10) o.pos = 'P'; });
  });
  Object.values(byId).forEach(p => out.push(p));
  Object.entries(SNAP.npb?.teams || {}).forEach(([code, t]) => {
    const bat = Object.fromEntries(t.batting.map(r => [r.raw, r]));
    const pit = Object.fromEntries(t.pitching.map(r => [r.raw, r]));
    t.roster.filter(r => r.group !== 'Manager').forEach(r => {
      const pos = { Pitchers: 'P', Catchers: 'C', Infielders: 'IF', Outfielders: 'OF' }[r.group] || '';
      out.push({ league: 'npb', id: code + '~' + r.raw, name: r.name, team: 'npb:' + code, pos, no: r.no, roster: r, bat: bat[r.raw], pit: pit[r.raw] });
    });
  });
  const kb = {};
  Object.entries(SNAP.kbo?.teams || {}).forEach(([code, t]) => {
    t.batting.forEach(r => { if (!r.pcode) return; (kb[r.pcode] ||= { league: 'kbo', id: r.pcode, name: kboName(r.PLAYER), team: 'kbo:' + code, pos: '' }).bat = r; });
    t.pitching.forEach(r => { if (!r.pcode) return; const o = (kb[r.pcode] ||= { league: 'kbo', id: r.pcode, name: kboName(r.PLAYER), team: 'kbo:' + code, pos: 'P' }); o.pit = r; o.pos = 'P'; });
  });
  [...(SNAP.kbo?.battingLeaders || []), ...(SNAP.kbo?.pitchingLeaders || [])].forEach(r => {
    if (!r.pcode || kb[r.pcode]) return;
    const code = KBO_BY_NAME[r.TEAM]; if (!code) return;
    const isP = r.ERA != null;
    kb[r.pcode] = { league: 'kbo', id: r.pcode, name: kboName(r.PLAYER), team: 'kbo:' + code, pos: isP ? 'P' : '', [isP ? 'pit' : 'bat']: r };
  });
  Object.values(kb).forEach(p => out.push(p));
  out.forEach(p => { p.q = (p.name + ' ' + (TEAM[p.team]?.name || '')).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); });
  return (_players = out);
}
function statSummary(p) {
  if (p.league === 'lmb') {
    if (p.pit && p.pos === 'P') return `${p.pit.wins}-${p.pit.losses}, ${p.pit.era} ERA`;
    if (p.bat) return `${p.bat.avg} · ${p.bat.homeRuns} HR · ${p.bat.rbi} RBI`;
  } else {
    if (p.pit && p.pos === 'P') return `${p.pit.W}-${p.pit.L}, ${fmt2(p.pit.ERA)} ERA`;
    if (p.bat && (p.league !== 'npb' || p.bat.PA > 0)) return `${fmt3(p.bat.AVG)} · ${p.bat.HR} HR · ${p.bat.RBI} RBI`;
    if (p.league === 'npb') return 'No ichi-gun stats';
  }
  return '';
}
const pHref = p => `#/player/${p.league}/${encodeURIComponent(p.id)}`;
function playerRow(p) {
  const badge = p.league === 'lmb' ? `<span class="num"><img src="${headshot(p.id)}" alt="" loading="lazy"></span>` : `<span class="num">${esc(p.no || p.pos || '·')}</span>`;
  return `<a class="prow" href="${pHref(p)}">${badge}<span style="min-width:0"><div class="pn">${esc(p.name)}</div><div class="pm">${esc(p.pos)} · ${esc(TEAM[p.team]?.short || '')}</div></span><span class="pline">${esc(statSummary(p))}</span></a>`;
}

/* ---------- news ---------- */
const cleanTitle = t => {
  let x = String(t || '').replace(/\s*\|\s*(Pacific League|パ・リーグ)[^|]*(\|.*)?$/i, '').replace(/\s*\|\s*(Professional bas|Pr\b).*$/i, '').replace(/\s*\|\s*\w{0,3}$/, '').trim();
  // Some feeds cut long headlines mid-word; end them at a clean phrase instead.
  if (x.length > 150 || /\s\S{1,3}$/.test(x) && x.length > 120) {
    const head = x.slice(0, 150); let cut = -1;
    for (const m of ['; ', ': ', ' — ', ' – ', ', ']) { const i = head.lastIndexOf(m); if (i > 60) { cut = i; break; } }
    if (cut < 0) cut = head.lastIndexOf(' ');
    x = head.slice(0, cut).replace(/[\s,;:—–-]+$/, '') + '…';
  }
  return x;
};
let _news;
function allNews() {
  if (_news) return _news;
  const seen = new Set(); _news = [];
  Object.entries(SNAP.news || {}).forEach(([k, arr]) => arr.forEach(i => _news.push({ ...i, key: k })));
  _news.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  _news = _news.filter(i => { const id = i.link || i.title; if (seen.has(id)) return false; seen.add(id); return true; });
  return _news;
}
const leagueNews = lg => allNews().filter(i => (LMETA[lg]?.news || []).includes(i.key));
const STOP = new Set(['de', 'del', 'los', 'las', 'la', 'el', 'y']);
function teamTokens(key) {
  const t = TEAM[key]; const toks = new Set([t.short.toLowerCase()]);
  t.name.split(/\s+/).forEach(w => { const x = w.toLowerCase(); if (x.length >= 5 && !STOP.has(x)) toks.add(x); });
  if (key === 'npb:b') toks.add('orix'); if (key === 'kbo:SS') toks.add('samsung');
  if (t.lg === 'caribe') { toks.clear(); toks.add(t.name.toLowerCase()); }
  return [...toks].map(x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
}
function teamNews(key) {
  const lg = key.split(':')[0]; const ded = NEWS_FOR_TEAM[key];
  const toks = teamTokens(key);
  return leagueNews(lg).filter(i => i.key === ded || toks.some(w => cleanTitle(i.title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(w)));
}
function newsItem(i, tag) {
  const lg = ORDER.find(k => (LMETA[k].news || []).includes(i.key));
  const c = LG[lg] ? accentFor(TEAM[primaryIn(lg)] || TEAM['lmb:562']) : 'var(--accent)';
  return `<a class="ni" href="#/article/${aid(i.link)}" style="--c:${c}"><span class="bar"></span><span><div class="t">${esc(cleanTitle(i.title))}</div>
    <div class="m">${tag ? `<span class="tag">${esc(tag)}</span>` : ''}<span>${esc(i.source)}</span><span>${ago(i.date)}</span>${i.lang === 'es' ? '<span class="es">ES</span>' : ''}</div></span></a>`;
}
/* ---------- in-app article screen ---------- */
// Every story opens inside the app. When the publisher allows it (checked by the data
// build), the full page loads in the article screen; otherwise the screen shows the photo,
// summary and opening paragraphs, with a button for the rest of the story.
const aid = link => { let h = 5381; const x = String(link || ''); for (let k = 0; k < x.length; k++) h = (h * 33 + x.charCodeAt(k)) >>> 0; return h.toString(36); };
const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
// In a Home Screen web app, iOS opens other sites in an in-app Safari sheet (tap Done to come back).
const openOutside = url => { if (isStandalone()) location.href = url; else window.open(url, '_blank', 'noopener'); };
const hostOf = u => { try { return new URL(u).hostname.replace(/^(www|amp|m)\./, ''); } catch { return ''; } };
function viewArticle(params, parts) {
  const i = allNews().find(x => aid(x.link) === parts[0]);
  const back = () => (history.length > 1 ? history.back() : (location.hash = '#/news'));
  if (!i) {
    $main.innerHTML = `<div class="art-bar"><button class="back" data-back>‹ Back</button></div><div class="card empty" style="margin:16px"><b>Story no longer listed</b>It has dropped out of the latest news. <a class="link" href="#/news">See all news</a></div>`;
    $main.querySelector('[data-back]').onclick = back; return;
  }
  const lg = ORDER.find(k => (LMETA[k].news || []).includes(i.key));
  const tag = lg && LG[lg] ? LG[lg].label : 'News';
  const full = !!i.embed && params.v !== 'preview';
  const head = `<div class="art-k">${esc(tag)}</div><h1 class="art-t" id="art-title">${esc(cleanTitle(i.title))}</h1>
    <div class="art-m"><b>${esc(i.source || hostOf(i.link))}</b><span>${ago(i.date)}</span>${i.lang === 'es' ? '<span class="es">ES</span>' : ''}</div>`;
  const bar = `<div class="art-bar"><button class="back" data-back>‹ Back</button>
    <div class="art-src"><b>${esc(i.source || hostOf(i.link))}</b><span>${esc(hostOf(i.link))}</span></div>
    <button class="art-open" data-open aria-label="Open the publisher's page">${ICON.ext}</button></div>`;
  document.body.classList.toggle('art-full', full);
  if (full) {
    $main.innerHTML = `${bar}<div class="art-frame">
      <iframe src="${esc(i.link)}" title="${esc(cleanTitle(i.title))}" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation" allow="fullscreen; autoplay; encrypted-media; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin"></iframe>
      <div class="art-wait" aria-live="polite">${i.img ? `<img class="art-img" src="${esc(i.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<div class="art-pad">${head}<div class="art-spin" role="status"><span></span>Loading the full story…</div></div></div></div>`;
    const f = $main.querySelector('iframe'), w = $main.querySelector('.art-wait');
    const done = () => w && w.classList.add('gone');
    f.addEventListener('load', done); setTimeout(done, 9000);
  } else {
    const ex = (i.ex || []).map(p => `<p>${esc(p)}</p>`).join('');
    $main.innerHTML = `${bar}<article class="art-read">
      ${i.img ? `<img class="art-img" src="${esc(i.img)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}
      <div class="art-pad">${head}
        ${i.sum ? `<p class="art-dek">${esc(i.sum)}</p>` : ''}
        ${ex ? `<div class="art-body">${ex}</div>` : ''}
        ${!i.sum && !ex ? '<p class="art-dek muted">No preview is available for this story.</p>' : ''}
        <button class="btn art-cta" data-open>Read the full story</button>
        <p class="note art-note">${i.embed ? 'This is a short preview. ' : esc(i.source || 'This publisher') + ' doesn’t let its pages load inside other apps, so the rest of the story opens in a browser sheet. '}${isStandalone() ? 'Tap Done to come back.' : ''}</p>
      </div></article>`;
  }
  $main.querySelector('[data-back]').onclick = back;
  $main.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => openOutside(i.link); });
}
const primaryIn = lg => P.favs.find(k => k.startsWith(lg + ':')) || (teamsOf(lg)[0]?.key);
function newsLead(i, tag, color) {
  return `<a class="news-lead" href="#/article/${aid(i.link)}" style="--c:${color && lum(color) > .42 ? mix(color, '#000000', .55) : color}"><div class="k">${esc(tag)}</div><div class="t">${esc(cleanTitle(i.title))}</div><div class="m">${esc(i.source)} · ${ago(i.date)}</div></a>`;
}

/* ---------- games: normalized cards ---------- */
const schedCache = {};
async function mlbGames(lg, date, ttl) {
  const L = LG[lg];
  const d = await getJSON(`${API}/schedule?sportId=${L.sportId}&date=${date}&hydrate=linescore,team,decisions,probablePitcher,broadcasts(all)`, ttl ?? (date === todayISO() ? 25000 : 300000));
  return (d.dates?.[0]?.games || []).filter(g => g.teams.home.team.league?.id === L.leagueId || g.teams.away.team.league?.id === L.leagueId).filter(g => g.gameType !== 'E');
}
function mlbStream(lg, g) {
  if ((g.broadcasts || []).some(x => /MLB\.TV/i.test(x.name || ''))) return { url: `https://www.mlb.com/tv/g${g.gamePk}`, name: 'MLB.TV' };
  if (lg === 'lmb') return { url: STREAM.lmbtv.url, name: 'LMB TV' };
  if (lg === 'lbprc') return { url: STREAM.vix.url, name: 'ViX' };
  return null;
}
const lastName = p => { if (!p?.fullName) return '—'; const n = p.fullName.trim().split(/\s+/); return n.length > 1 ? n.slice(1).join(' ') : n[0]; };
function normMlb(lg, g) {
  const s = g.status, ls = g.linescore || {};
  let status = 'pre', label = s.startTimeTBD ? 'TBD' : fmtTime(g.gameDate);
  if (s.abstractGameState === 'Live' && !/Warmup|Delayed Start/.test(s.detailedState)) { status = 'live'; label = ls.currentInning ? `${ls.isTopInning ? 'Top' : 'Bot'} ${ls.currentInningOrdinal}` : 'Live'; }
  else if (s.abstractGameState === 'Final') { status = 'final'; label = /Postponed|Cancel/.test(s.detailedState) ? s.detailedState : 'Final' + ((ls.currentInning || 9) !== 9 ? '/' + ls.currentInning : ''); if (/Postponed|Cancel/.test(s.detailedState)) status = 'ppd'; }
  else if (/Postponed|Suspended|Cancel/.test(s.detailedState)) { status = 'ppd'; label = s.detailedState; }
  const side = x => { const t = g.teams[x]; return { key: mlbTeamKey(lg, t.team), team: t.team, name: tShort(lg, t.team), score: t.score, rec: t.leagueRecord ? `${t.leagueRecord.wins}-${t.leagueRecord.losses}` : '', starter: t.probablePitcher?.fullName, win: t.isWinner }; };
  let foot = '';
  if (status === 'final' && g.decisions) foot = `W: ${lastName(g.decisions.winner)} · L: ${lastName(g.decisions.loser)}${g.decisions.save ? ' · SV: ' + lastName(g.decisions.save) : ''}`;
  else if (status === 'pre') foot = (g.teams.away.probablePitcher || g.teams.home.probablePitcher) ? `${g.teams.away.probablePitcher?.fullName || 'TBD'} vs ${g.teams.home.probablePitcher?.fullName || 'TBD'}` : (g.venue?.name || '');
  else foot = g.venue?.name || '';
  return { src: 'mlb', lg, id: g.gamePk, status, label, away: side('away'), home: side('home'), outs: ls.outs, bases: [!!ls.offense?.first, !!ls.offense?.second, !!ls.offense?.third], foot, stream: mlbStream(lg, g), date: g.gameDate };
}
function feedKey(lg, t) {
  if (TEAM[lg + ':' + t.code]) return lg + ':' + t.code;
  const n = (t.name || '').toLowerCase();
  const hit = teamsOf(lg).find(x => n.includes(x.short.toLowerCase()) || x.name.toLowerCase() === n);
  return hit?.key || null;
}
function normFeed(lg, g) {
  const status = g.status === 'scheduled' ? 'pre' : g.status === 'postponed' ? 'ppd' : g.status;
  const label = status === 'pre' ? fmtTime(g.start_time_utc) : status === 'ppd' ? 'Postponed' : g.inning_display;
  const side = x => { const t = g[x]; const k = feedKey(lg, t); return { key: k, name: k ? TEAM[k].short : t.name, score: t.score >= 0 ? t.score : null, starter: t.starter_name !== 'TBD' ? t.starter_name : null, win: g.status === 'final' && t.score > g[x === 'away' ? 'home' : 'away'].score }; };
  const s = g.official_stream_url ? { url: g.official_stream_url, name: lg === 'kbo' ? 'SOOP' : 'Pacific League TV' } : null;
  return { src: 'feed', lg, id: g.id, status, label, away: side('away'), home: side('home'), outs: g.outs, bases: g.bases, foot: status === 'pre' ? `${g.away.starter_name} vs ${g.home.starter_name}` : g.card_summary, stream: s, date: g.start_time_utc };
}
async function gamesFor(lg, date, ttl) {
  if (isMlbSrc(lg)) return (await mlbGames(lg, date, ttl)).map(g => normMlb(lg, g));
  const d = await getJSON(feedURL(lg, 'scoreboard.json'), 60000);
  return { phase: d.season_phase, list: (d.games || []).map(g => normFeed(lg, g)) };
}
const favGame = g => isFav(g.away.key) || isFav(g.home.key);
const rank = g => (favGame(g) ? 1000 : 0) + ({ live: 300, pre: 200, final: 100, ppd: 0 }[g.status] || 0) - (new Date(g.date).getTime() / 1e12);
function diamond(g) {
  if (g.status !== 'live' || !g.bases) return '';
  const b = i => g.bases[i] ? 'b on' : 'b';
  return `<div class="diamond" aria-label="${g.outs >= 0 ? g.outs + ' out' : ''}"><svg viewBox="0 0 30 24" aria-hidden="true"><rect class="${b(1)}" x="11" y="2" width="8" height="8" transform="rotate(45 15 6)"/><rect class="${b(2)}" x="3" y="10" width="8" height="8" transform="rotate(45 7 14)"/><rect class="${b(0)}" x="19" y="10" width="8" height="8" transform="rotate(45 23 14)"/></svg>${g.outs >= 0 ? `<span class="outs">${[0, 1, 2].map(i => `<i class="${i < g.outs ? 'on' : ''}"></i>`).join('')}</span>` : ''}</div>`;
}
function watchBtn(g, big) {
  if (!g.stream || g.status === 'ppd') return '';
  const label = g.status === 'live' ? 'Watch live' : g.status === 'final' ? 'Replay' : 'Watch';
  return `<a class="watch-btn ${g.status === 'live' ? 'on' : ''} ${big ? 'big' : ''}" href="${esc(g.stream.url)}" target="_blank" rel="noopener">${ICON.play}${label}${big ? ' · ' + esc(g.stream.name) : ''}</a>`;
}
function gameCard(g) {
  const started = g.status === 'live' || g.status === 'final';
  const row = x => { const t = g[x]; const lose = g.status === 'final' && !t.win; return `<div class="g-row ${lose ? 'lose' : ''}">${t.key ? logo(t.key, 'sm') : '<span class="logo sm" style="background:#26313f"></span>'}<span class="nm">${esc(t.name)}${t.rec ? `<span class="rec">${esc(t.rec)}</span>` : ''}</span>${isFav(t.key) ? `<svg class="star" viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6L12 16.3 6.6 19.3l1.3-6L3.3 9.2l6.1-.6z"/></svg>` : ''}<span class="sc">${started && t.score != null ? t.score : ''}</span></div>`; };
  const status = g.status === 'pre' ? `<span class="g-status"><span class="tm">${esc(g.label)}</span></span>` : `<span class="g-status ${g.status === 'live' ? 'live' : ''}">${esc(g.label)}</span>`;
  return `<div class="g ${favGame(g) ? 'fav' : ''}"><button class="g-main" data-game="${g.src}|${g.lg}|${esc(g.id)}" aria-label="${esc(g.away.name)} at ${esc(g.home.name)}, ${esc(g.label)}">
    <div class="g-teams">${row('away')}${row('home')}</div><div class="g-side">${status}${diamond(g)}</div></button>
    <div class="g-foot"><span class="pp">${esc(g.foot || '')}</span>${watchBtn(g)}</div></div>`;
}

/* ---------- game sheet ---------- */
const sheet = document.getElementById('sheet');
let lastFocus;
function openSheet(html, soft) {
  if (soft && sheet.hidden) return;
  if (sheet.hidden) lastFocus = document.activeElement;
  const panel = sheet.querySelector('.sheet-panel'); const y = panel ? panel.scrollTop : 0;
  document.getElementById('sheet-body').innerHTML = html;
  if (soft) { if (panel) panel.scrollTop = y; return; }
  sheet.hidden = false; document.body.style.overflow = 'hidden';
  sheet.querySelector('.sheet-close').focus({ preventScroll: true });
}
function closeSheet() { sheet.hidden = true; document.body.style.overflow = ''; lastFocus?.focus?.(); }
sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

function sheetHead(lg, g, away, home, state, live, extra) {
  const t = (s, k, rec) => `<div class="gs-team">${k ? logo(k, 'lg') : ''}<div class="nm">${esc(s)}</div>${rec ? `<div class="rec">${esc(rec)}</div>` : ''}</div>`;
  const as = away.score, hs = home.score, done = g === 'final';
  return `<div class="gs-head"><div class="lg">${esc(LG[lg].label)}${extra ? ' · ' + esc(extra) : ''}</div>
    <div class="gs-score">${t(away.name, away.key, away.rec)}
      <div class="gs-mid">${as != null && as >= 0 ? `<span class="${done && as < hs ? 'lose' : ''}">${as}</span><span class="dash">–</span><span class="${done && hs < as ? 'lose' : ''}">${hs}</span>` : '<span class="dash">vs</span>'}</div>
      ${t(home.name, home.key, home.rec)}</div>
    <div class="gs-state ${live ? 'live' : ''}" id="sheet-title">${esc(state)}</div></div>`;
}
async function openMlbGame(lg, pk, soft) {
  if (!soft) { openSheet('<div class="skel" style="height:260px;margin:12px 16px"></div>'); sheet.dataset.game = `mlb|${lg}|${pk}`; }
  else if (sheet.hidden || sheet.dataset.game !== `mlb|${lg}|${pk}`) return;
  const ttl = soft ? 0 : 20000;
  try {
    const [ls, box, sch] = await Promise.all([getJSON(`${API}/game/${pk}/linescore`, ttl), getJSON(`${API}/game/${pk}/boxscore`, ttl), getJSON(`${API}/schedule?gamePk=${pk}&hydrate=broadcasts(all),team,linescore,decisions`, ttl)]);
    const sg = sch.dates[0].games[0]; const n = normMlb(lg, sg);
    const inn = ls.innings || []; const cnt = Math.max(9, inn.length); const T = ls.teams || {};
    const lsTbl = `<div class="tbl-wrap"><table class="tbl ls"><thead><tr><th></th>${Array.from({ length: cnt }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
      ${['away', 'home'].map(s => `<tr><td><span class="tcell">${logoAny(lg, box.teams[s].team, 'xs')}${esc(n[s].key ? TEAM[n[s].key].abbr : box.teams[s].team.abbreviation || '')}</span></td>${Array.from({ length: cnt }, (_, i) => `<td>${inn[i]?.[s]?.runs ?? (inn[i] && s === 'home' && n.status === 'final' ? 'x' : '')}</td>`).join('')}<td class="tot">${T[s]?.runs ?? ''}</td><td>${T[s]?.hits ?? ''}</td><td>${T[s]?.errors ?? ''}</td></tr>`).join('')}</tbody></table></div>`;
    const bat = s => {
      const tm = box.teams[s]; const rows = (tm.batters || []).map(id => tm.players['ID' + id]).filter(p => p && p.stats?.batting && Object.keys(p.stats.batting).length);
      if (!rows.length) return '';
      return `<div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>${esc(n[s].name)}</th><th>AB</th><th>R</th><th>H</th><th>RBI</th><th>BB</th><th>K</th><th>AVG</th></tr></thead><tbody>
        ${rows.map(p => { const b = p.stats.batting; return `<tr class="click" data-href="#/player/mlb/${p.person.id}?t=${encodeURIComponent(n[s].key || '')}"><td>${esc(p.person.fullName)} <span class="muted tiny">${esc(p.position?.abbreviation || '')}</span></td><td>${b.atBats}</td><td>${b.runs}</td><td>${b.hits}</td><td>${b.rbi}</td><td>${b.baseOnBalls}</td><td>${b.strikeOuts}</td><td>${esc(p.seasonStats?.batting?.avg || '')}</td></tr>`; }).join('')}</tbody></table></div>`;
    };
    const pit = s => {
      const tm = box.teams[s]; const rows = (tm.pitchers || []).map(id => tm.players['ID' + id]).filter(Boolean);
      if (!rows.length) return '';
      return `<div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>Pitching</th><th>IP</th><th>H</th><th>R</th><th>ER</th><th>BB</th><th>K</th><th>ERA</th></tr></thead><tbody>
        ${rows.map(p => { const x = p.stats.pitching || {}; return `<tr class="click" data-href="#/player/mlb/${p.person.id}?t=${encodeURIComponent(n[s].key || '')}"><td>${esc(p.person.fullName)}</td><td>${x.inningsPitched ?? ''}</td><td>${x.hits ?? ''}</td><td>${x.runs ?? ''}</td><td>${x.earnedRuns ?? ''}</td><td>${x.baseOnBalls ?? ''}</td><td>${x.strikeOuts ?? ''}</td><td>${esc(p.seasonStats?.pitching?.era || '')}</td></tr>`; }).join('')}</tbody></table></div>`;
    };
    let plays = '', lastPlay = '';
    if (n.status === 'live' || n.status === 'final') {
      try {
        const pbp = await getJSON(`${API}/game/${pk}/playByPlay`, ttl);
        const done = (pbp.allPlays || []).filter(p => p.result?.description); lastPlay = done.length ? done[done.length - 1].result.description : '';
        const sp = (pbp.scoringPlays || []).map(i => pbp.allPlays[i]).filter(Boolean);
        if (sp.length) plays = `<div class="gs-sec"><h3>Scoring plays</h3><div class="plays">${sp.map(p => `<div class="play"><span class="in">${p.about.isTopInning ? 'Top' : 'Bot'} ${p.about.inning}</span><span>${esc(p.result.description)}</span><span class="sc">${p.result.awayScore}-${p.result.homeScore}</span></div>`).join('')}</div></div>`;
      } catch {}
    }
    const state = n.status === 'pre' ? `${fmtDate(sg.gameDate, { weekday: 'short', month: 'short', day: 'numeric' })} · ${n.label}` : n.label;
    const boxHtml = bat('away') || bat('home') ? `<div class="gs-sec"><h3>Box score</h3>${bat('away')}${pit('away')}<div style="height:10px"></div>${bat('home')}${pit('home')}</div>` : `<div class="gs-sec"><h3>Probable pitchers</h3><div class="plays"><div class="play" style="grid-template-columns:1fr 1fr"><span>${esc(n.away.name)}: <b>${esc(n.away.starter || 'TBD')}</b></span><span>${esc(n.home.name)}: <b>${esc(n.home.starter || 'TBD')}</b></span></div></div></div>`;
    const of = ls.offense || {}, df = ls.defense || {};
    const person = (role, p) => p?.id ? `<div><img src="${headshot(p.id)}" alt="" loading="lazy"><p class="pr"><span>${role}</span><b>${esc(p.fullName)}</b></p></div>` : '';
    const matchup = n.status === 'live' && (of.batter || df.pitcher) ? `<div class="gs-sec"><h3>At bat</h3><div class="mu"><div class="who">${person('Pitching', df.pitcher)}${person('Batting', of.batter)}</div>
      <div class="cnt"><span class="bs">${ls.balls ?? 0}-${ls.strikes ?? 0}</span><span class="lbl">${ls.outs ?? 0} out</span>${diamond(n)}</div>${lastPlay ? `<div class="last">${esc(lastPlay)}</div>` : ''}</div></div>` : '';
    openSheet(`${sheetHead(lg, n.status, n.away, n.home, state, n.status === 'live', sg.venue?.name)}
      ${n.stream ? `<div class="gs-watch">${watchBtn(n, true)}</div>` : ''}
      ${matchup}<div class="gs-sec">${lsTbl}</div>${plays}${boxHtml}
      <p class="note">${n.status === 'live' ? 'Updates every 20 seconds. ' : ''}Live from the league’s official data feed. Tap a player for his page.</p>`, soft);
  } catch { if (!soft) openSheet('<div class="empty" id="sheet-title"><b>Game unavailable</b>The box score could not load. Try again in a minute.</div>'); }
}
async function openFeedGame(lg, id) {
  openSheet('<div class="skel" style="height:260px;margin:12px 16px"></div>'); sheet.dataset.game = `feed|${lg}|${id}`;
  try {
    const d = await getJSON(feedURL(lg, `games/${id}.json`), 60000);
    const g = d.games[0], x = d.game_detail; const n = normFeed(lg, g);
    const inn = x.linescore.innings, cnt = Math.max(9, inn.length), T = x.linescore.totals;
    const cell = (i, s) => { const v = inn[i]?.[s]; return v == null ? '' : v < 0 ? 'x' : v; };
    const ls = `<div class="tbl-wrap"><table class="tbl ls"><thead><tr><th></th>${Array.from({ length: cnt }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
      ${['away', 'home'].map(s => `<tr><td><span class="tcell">${n[s].key ? logo(n[s].key, 'xs') : ''}${esc(g[s].code)}</span></td>${Array.from({ length: cnt }, (_, i) => `<td>${cell(i, s)}</td>`).join('')}<td class="tot">${T[s].r < 0 ? '' : T[s].r}</td><td>${T[s].h < 0 ? '' : T[s].h}</td><td>${T[s].e < 0 ? '' : T[s].e}</td></tr>`).join('')}</tbody></table></div>`;
    const imp = p => p.is_import ? '<span class="imp">IMPORT</span>' : '';
    const bat = s => x.lineups[s].length ? `<div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>${esc(n[s].name)}</th><th>AB</th><th>R</th><th>H</th><th>RBI</th><th>AVG</th></tr></thead><tbody>${x.lineups[s].map(p => `<tr><td>${esc(p.name)} <span class="muted tiny">${esc(p.pos)}</span>${imp(p)}</td><td>${p.ab}</td><td>${p.r < 0 ? '–' : p.r}</td><td>${p.h}</td><td>${p.rbi < 0 ? '–' : p.rbi}</td><td>${esc(p.avg)}</td></tr>`).join('')}</tbody></table></div>` : '';
    const pit = s => x.pitchers[s].length ? `<div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><thead><tr><th>Pitching</th><th>IP</th><th>H</th><th>ER</th><th>BB</th><th>K</th><th>ERA</th></tr></thead><tbody>${x.pitchers[s].map(p => `<tr><td>${esc(p.name)}${p.decision ? ` <b class="tiny">(${esc(p.decision)})</b>` : ''}${imp(p)}</td><td>${esc(p.ip)}</td><td>${p.h}</td><td>${p.er}</td><td>${p.bb}</td><td>${p.so}</td><td>${esc(p.era)}</td></tr>`).join('')}</tbody></table></div>` : '';
    const plays = x.scoring_plays.length ? `<div class="gs-sec"><h3>Scoring plays</h3><div class="plays">${x.scoring_plays.map(p => `<div class="play"><span class="in">${esc(p.inning)}</span><span>${esc(p.summary)}</span><span class="sc">${p.away_score}-${p.home_score}</span></div>`).join('')}</div></div>` : '';
    openSheet(`${sheetHead(lg, n.status, n.away, n.home, n.label, n.status === 'live')}
      ${n.stream ? `<div class="gs-watch">${watchBtn(n, true)}</div>` : ''}
      <div class="gs-sec">${ls}</div>${plays}
      ${bat('away') || bat('home') ? `<div class="gs-sec"><h3>Box score</h3>${bat('away')}${pit('away')}<div style="height:10px"></div>${bat('home')}${pit('home')}</div>` : '<p class="note">The box score appears once the game starts.</p>'}
      <p class="note">Source: ${lg === 'kbo' ? 'koreabaseball.com' : 'npb.jp'}, refreshed about every 15 minutes. Import players are flagged.</p>`);
  } catch { openSheet('<div class="empty" id="sheet-title"><b>Game unavailable</b>Try again in a minute.</div>'); }
}

/* ---------- global clicks ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('[data-game]');
  if (g) { const [src, lg, id] = g.dataset.game.split('|'); src === 'mlb' ? openMlbGame(lg, id) : openFeedGame(lg, id); return; }
  const tr = e.target.closest('[data-href]');
  if (tr && !e.target.closest('a')) { if (!sheet.hidden) closeSheet(); location.hash = tr.dataset.href; }
});

/* ---------- shared UI pieces ---------- */
function leagueBar(cur, base, extra = []) {
  const favLgs = new Set(P.favs.map(k => k.split(':')[0]));
  return `<nav class="lgbar" aria-label="Leagues"><div class="lgbar-in" role="tablist">
    ${extra.map(([k, l, aria]) => `<button role="tab" aria-selected="${k === cur}" class="${k === cur ? 'on' : ''}" data-lg="${k}"${aria ? ` aria-label="${esc(aria)}"` : ''}>${aria ? l : esc(l)}</button>`).join('')}
    ${LEAGUES.map(l => `<button role="tab" aria-selected="${l.key === cur}" class="${l.key === cur ? 'on' : ''}" data-lg="${l.key}"><span class="lbl">${esc(l.label)}${favLgs.has(l.key) ? '<span class="fav-pip" title="Your team plays here"></span>' : ''}</span></button>`).join('')}
  </div></nav>`;
}
function bindLeagueBar(fn) {
  const bar = $main.querySelector('.lgbar');
  bar.addEventListener('click', e => { const b = e.target.closest('[data-lg]'); if (!b) return; if (LG[b.dataset.lg]) { P.lg = b.dataset.lg; savePrefs(); } fn(b.dataset.lg); });
  const on = bar.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function leagueHead(lg, right = '') {
  const L = LG[lg], M = LMETA[lg];
  return `<div class="lg-head"><div><div class="lg-name">${esc(L.name)}</div><div class="lg-meta">${esc(M.flag)} · ${esc(M.season)}</div></div>${right}</div>`;
}
function offseasonCard(lg) {
  const M = LMETA[lg]; const o = M.opener;
  const d = o ? daysUntil(o) : null;
  return `<div class="card empty" style="margin:12px 16px 0"><b>${o ? (d > 0 ? `${d} days to Opening Day` : 'Season under way') : 'Opening Day TBA'}</b>${o ? fmtDate(o, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : 'The schedule is usually published in late December.'}<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><a class="btn ghost" href="#/league/${lg}/standings">${SEASON} standings</a><a class="btn ghost" href="#/league/${lg}/teams">Teams</a></div></div>`;
}

/* ---------- onboarding: pick your teams ---------- */
function viewOnboard(params) {
  document.body.classList.add('onboarding');
  let sel = P.favs.length ? P.favs.slice() : DEFAULT_FAVS.slice();
  let lg = params.lg && LG[params.lg] ? params.lg : 'lmb';
  const draw = () => {
    $main.innerHTML = `<div class="onb"><div class="onb-head"><h1>Pick your teams</h1><p>Choose clubs from any league. The app takes on your first team’s colors, and each league stays in its own tab.</p></div>
      ${leagueBar(lg)}
      ${leagueHead(lg)}
      <div class="tgrid">${teamsOf(lg).map(t => { const i = sel.indexOf(t.key); return `<button class="ttile ${i >= 0 ? 'sel' : ''}" data-pick="${t.key}" aria-pressed="${i >= 0}" style="--c1:${t.c1};--c1h:${accentFor(t)}">${i === 0 ? '<span class="ord">Primary</span>' : ''}<span class="check">${ICON.check}</span>${logo(t.key, 'lg')}<span class="nm">${esc(t.short)}</span><span class="ct">${esc(t.lg === 'caribe' ? 'National team' : t.city)}</span></button>`; }).join('')}</div>
      <div class="onb-foot"><div class="picked">${sel.slice(0, 8).map(k => logo(k, 'sm')).join('')}<span class="cnt">${sel.length} team${sel.length === 1 ? '' : 's'} picked</span></div><button class="btn" id="onb-done" ${sel.length ? '' : 'disabled'}>Done</button></div></div>`;
    applyTheme(sel[0] || 'lmb:562');
    bindLeagueBar(k => { lg = k; draw(); window.scrollTo(0, 0); });
    $main.querySelector('.tgrid').onclick = e => { const b = e.target.closest('[data-pick]'); if (!b) return; const k = b.dataset.pick; const i = sel.indexOf(k); i >= 0 ? sel.splice(i, 1) : sel.push(k); const y = window.scrollY; draw(); window.scrollTo(0, y); };
    document.getElementById('onb-done').onclick = () => { P.favs = sel; if (!isFav(P.theme)) P.theme = sel[0]; P.done = true; savePrefs(); document.body.classList.remove('onboarding'); location.hash = '#/home'; };
  };
  draw();
}

/* ---------- home: my teams ---------- */
async function teamSnapshot(key) {
  // returns {last, next, live} for a team
  const [lg, id] = key.split(':');
  const out = {};
  if (isMlbSrc(lg)) {
    const L = LG[lg]; const t = todayISO();
    try {
      const d = await getJSON(`${API}/schedule?sportId=${L.sportId}&teamId=${id}&startDate=${addDays(t, -45)}&endDate=${addDays(t, 160)}&hydrate=team,linescore`, 120000);
      const games = d.dates.flatMap(x => x.games).filter(g => g.gameType !== 'E').map(g => normMlb(lg, g));
      out.live = games.find(g => g.status === 'live');
      out.last = games.filter(g => g.status === 'final').pop();
      out.next = games.find(g => g.status === 'pre' && new Date(g.date) > Date.now() - 3 * 3600e3);
    } catch {}
  } else {
    try { const r = await gamesFor(lg, todayISO()); const g = r.list.find(x => x.away.key === key || x.home.key === key); if (g) out[g.status === 'live' ? 'live' : g.status === 'final' ? 'last' : 'next'] = g; } catch {}
  }
  return out;
}
function gameLine(key, g) {
  if (!g) return '';
  const home = g.home.key === key; const me = home ? g.home : g.away, op = home ? g.away : g.home;
  const vs = `${home ? 'vs' : '@'} ${esc(op.name)}`;
  if (g.status === 'live') return `<span style="color:var(--live);font-weight:700">LIVE</span> ${esc(g.label)} · ${me.score ?? 0}-${op.score ?? 0} ${vs}`;
  if (g.status === 'final') return `<b style="color:${me.win ? 'var(--ok)' : 'var(--live)'}">${me.win ? 'W' : 'L'}</b> ${me.score}-${op.score} ${vs} <span class="muted">· ${fmtDate(g.date)}</span>`;
  return `${vs} <span class="muted">· ${fmtDate(g.date, { weekday: 'short', month: 'short', day: 'numeric' })}, ${esc(g.label)}</span>`;
}
function teamCard(key) {
  const t = TEAM[key];
  const news = teamNews(key)[0];
  return `<a class="tcard" href="#/team/${t.lg}/${t.id}" data-tcard="${key}" style="--c1:${t.c1};--c2:${t.c2};--c1d:${deepOf(t.c1)};--on:${onColor(t.c1)}">
    <div class="tcard-top">${logo(key, 'md')}<div style="min-width:0"><div class="nm">${esc(t.short)}</div><div class="meta">${esc(t.lg === 'caribe' ? 'Serie del Caribe' : t.city)}${t.division ? ' · ' + esc(t.division) : ''}</div></div><div class="rec"><b data-f="rec">—</b><span data-f="recl">&nbsp;</span></div></div>
    <div class="tcard-body"><div><div class="lbl" data-f="g1l">Last game</div><div class="val" data-f="g1">—</div></div><div><div class="lbl" data-f="g2l">Next game</div><div class="val" data-f="g2">—</div></div></div>
    ${news ? `<div class="tcard-news"><span style="min-width:0"><div>${esc(cleanTitle(news.title))}</div><div class="src">${esc(news.source)} · ${ago(news.date)}</div></span></div>` : ''}
  </a>`;
}
async function fillTeamCard(key) {
  const el = $main.querySelector(`[data-tcard="${key}"]`); if (!el) return;
  const lg = key.split(':')[0];
  const set = (f, v) => { const x = el.querySelector(`[data-f="${f}"]`); if (x) x.innerHTML = v; };
  recordFor(key).then(r => { if (!r) return; set('rec', recText(r)); set('recl', `${ordinal(r.rank)} · ${['lmb', 'npb', 'kbo'].includes(lg) ? SEASON + ' final' : esc(r.group)}`); });
  const s = await teamSnapshot(key);
  if (!alive(el)) return;
  if (s.live) { set('g1l', 'Now'); set('g1', gameLine(key, s.live)); }
  else set('g1', s.last ? gameLine(key, s.last) : `<span class="muted">${['lmb', 'npb', 'kbo'].includes(lg) ? SEASON + ' season complete' : 'No recent games'}</span>`);
  if (s.next) set('g2', gameLine(key, s.next));
  else { const o = LMETA[lg].opener; set('g2l', o ? 'Opening Day' : 'Next game'); set('g2', o ? `${fmtDate(o, { month: 'short', day: 'numeric', year: 'numeric' })} <span class="muted">· ${Math.max(0, daysUntil(o))} days</span>` : `<span class="muted">${lg === 'kbo' ? '2027 schedule TBA' : 'Not scheduled yet'}</span>`); }
}
function viewHome() {
  const favs = P.favs;
  const groups = []; favs.forEach(k => { const lg = k.split(':')[0]; let g = groups.find(x => x.lg === lg); if (!g) groups.push(g = { lg, keys: [] }); g.keys.push(k); });
  const now = new Date();
  const openers = ['npb', 'lmb', 'caribe'].filter(lg => favs.some(k => k.startsWith(lg + ':')) || lg === 'caribe').map(lg => ({ lg, d: LMETA[lg].opener })).filter(x => x.d && daysUntil(x.d) > 0);
  $main.innerHTML = `<section class="hero"><div class="hero-head"><h1>My Teams</h1><span class="hero-date">${now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span></div>
      <div class="favstrip">${favs.map(k => `<a href="#/team/${TEAM[k].lg}/${TEAM[k].id}">${logo(k, 'md')}<span>${esc(TEAM[k].short)}</span><span class="lgtag">${esc(LG[TEAM[k].lg].label)}</span></a>`).join('')}
        <a href="#/onboard" class="add"><span class="logo md">${ICON.plus}</span><span>Add team</span></a></div></section>
    <div class="section" style="margin-top:4px"><div id="home-live"></div></div>
    ${groups.map(g => `<div class="lg-group"><div class="lg-group-h"><span class="chip">${esc(LG[g.lg].label)}</span><h2>${esc(LG[g.lg].name)}</h2><a class="link" href="#/scores/${g.lg}">Scores</a></div><div class="home-grid">${g.keys.map(teamCard).join('')}</div></div>`).join('')}
    ${openers.length ? `<div class="section"><div class="sec-head"><h2>Countdown</h2></div><div class="countdown-row">${openers.map(o => `<div class="cd"><b>${daysUntil(o.d)}</b><span>days to ${o.lg === 'caribe' ? 'the Serie del Caribe' : esc(LG[o.lg].label) + ' Opening Day'} · ${fmtDate(o.d)}</span></div>`).join('')}</div></div>` : ''}
    <div class="section"><div class="sec-head"><h2>Top stories</h2><a href="#/news/mine">All news</a></div><div class="news" id="home-news">${(() => { const seen = new Set(); return favs.flatMap(k => teamNews(k).slice(0, 4).map(i => ({ i, k }))).sort((a, b) => (b.i.date || '').localeCompare(a.i.date || '')).filter(x => !seen.has(x.i.link) && seen.add(x.i.link)).slice(0, 8).map(x => newsItem(x.i, TEAM[x.k].short)).join('') || '<div class="empty">No recent stories for your teams.</div>'; })()}</div></div>
    <p class="updated">Stats and news updated ${SNAP.generatedAt ? new Date(SNAP.generatedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}</p>`;
  favs.forEach(fillTeamCard);
  homeLive(groups.map(g => g.lg));
}
async function homeLive(lgs) {
  const box = document.getElementById('home-live'); if (!box) return;
  const res = await Promise.all(lgs.map(lg => gamesFor(lg, todayISO()).then(r => (Array.isArray(r) ? r : r.list)).catch(() => [])));
  if (!alive(box)) return;
  const mine = res.flat().filter(favGame).sort((a, b) => rank(b) - rank(a));
  if (!mine.length) return;
  box.innerHTML = `<div class="sec-head" style="margin-top:14px"><h2>Today</h2><a href="#/scores/${mine[0].lg}">All scores</a></div><div class="games" style="padding-top:0">${mine.map(gameCard).join('')}</div>`;
}

/* ---------- scores ---------- */
async function viewScores(params, parts) {
  const lg = LG[parts[0]] ? parts[0] : lastLg();
  if (parts[0] !== lg) { history.replaceState(null, '', `#/scores/${lg}`); }
  const date = params.date || todayISO();
  const mlb = isMlbSrc(lg);
  const strip = mlb ? `<div class="dates" role="tablist" aria-label="Dates">${Array.from({ length: 15 }, (_, i) => addDays(date, i - 7)).map(d => { const dt = new Date(d + 'T12:00:00'); return `<button data-date="${d}" class="${d === date ? 'on' : ''} ${d === todayISO() ? 'today' : ''}" aria-selected="${d === date}"><span class="dw">${d === todayISO() ? 'Today' : dt.toLocaleDateString(undefined, { weekday: 'short' })}</span><span class="dd">${dt.getDate()}</span></button>`; }).join('')}<span class="cal"><span class="sr">Pick a date</span>${ICON.cal}<input type="date" value="${date}" aria-label="Pick a date"></span></div>` : '';
  $main.innerHTML = `${leagueBar(lg)}${leagueHead(lg, `<a class="link" style="margin-left:auto" href="#/league/${lg}/standings">Standings</a>`)}${strip}
    <div class="sec-head" style="margin-top:10px"><span class="small muted" id="s-label">${mlb ? fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Today'}</span></div>
    <div id="games"><div class="games">${'<div class="skel" style="height:118px"></div>'.repeat(4)}</div></div>
    <p class="note">${mlb ? 'Live from the league’s official data feed. Your teams are listed first.' : `Today’s ${LG[lg].label} games from ${lg === 'kbo' ? 'koreabaseball.com' : 'npb.jp'}, refreshed about every 15 minutes.`}</p>`;
  bindLeagueBar(k => { location.hash = `#/scores/${k}`; });
  const go = d => { location.hash = `#/scores/${lg}?date=${d}`; };
  $main.querySelectorAll('[data-date]').forEach(b => b.onclick = () => go(b.dataset.date));
  const inp = $main.querySelector('.cal input'); if (inp) inp.onchange = e => e.target.value && go(e.target.value);
  const on = $main.querySelector('.dates .on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  const box = document.getElementById('games');
  try {
    let list, phase;
    if (mlb) list = await gamesFor(lg, date); else { const r = await gamesFor(lg, date); list = r.list; phase = r.phase; }
    if (!alive(box)) return;
    if (!list.length) {
      if (!mlb && phase === 'Offseason') { box.innerHTML = offseasonCard(lg); return; }
      box.innerHTML = `<div class="card empty" style="margin:10px 16px 0"><b>No games</b>${mlb ? 'Nothing scheduled on this date.' : 'No games today.'}</div>`;
      if (mlb) nextGameDay(lg, date, box);
      return;
    }
    list.sort((a, b) => rank(b) - rank(a));
    box.innerHTML = `<div class="games">${list.map(gameCard).join('')}</div>`;
    if (date === todayISO() && list.some(g => g.status === 'live' || g.status === 'pre')) {
      /* live cards update in place via liveTick */
    }
  } catch { if (alive(box)) box.innerHTML = '<div class="card empty" style="margin:10px 16px 0"><b>Scores unavailable</b>Check your connection and try again.</div>'; }
}
async function nextGameDay(lg, date, box) {
  const L = LG[lg];
  try {
    const d = await getJSON(`${API}/schedule?sportId=${L.sportId}&startDate=${addDays(date, 1)}&endDate=${addDays(date, 120)}&hydrate=team`, 600000);
    const day = d.dates.find(x => x.games.some(g => g.teams.home.team.league?.id === L.leagueId && g.gameType !== 'E'));
    if (!alive(box)) return;
    if (day) box.querySelector('.empty').insertAdjacentHTML('beforeend', `<div style="margin-top:14px"><a class="btn ghost" href="#/scores/${lg}?date=${day.date}">Next games: ${fmtDate(day.date, { weekday: 'short', month: 'short', day: 'numeric' })}</a></div>`);
    else if (LMETA[lg].opener) box.innerHTML = offseasonCard(lg);
  } catch {}
}

/* ---------- watch ---------- */
async function viewWatch(params, parts) {
  const lg = LG[parts[0]] ? parts[0] : lastLg();
  if (parts[0] !== lg) history.replaceState(null, '', `#/watch/${lg}`);
  const S = STREAM[LMETA[lg].stream];
  $main.innerHTML = `${leagueBar(lg)}${leagueHead(lg)}
    <div class="svc"><span class="ic">${ICON.play}</span><div style="min-width:0"><div class="nm">${esc(S.name)}</div><div class="ds">${esc(S.what)}</div><div class="ct">${esc(S.cost)}</div></div><a class="btn" href="${esc(S.url)}" target="_blank" rel="noopener">Open</a></div>
    <div class="section"><div class="sec-head"><h2>Today’s games</h2><a href="#/scores/${lg}">Scores</a></div><div id="wg"><div class="games"><div class="skel" style="height:118px"></div></div></div></div>
    <p class="note">How to watch: <a href="${esc(LMETA[lg].src)}" target="_blank" rel="noopener">${esc(new URL(LMETA[lg].src).hostname.replace('www.', ''))}</a>. Game buttons use each game’s broadcast listing and open the official stream.</p>`;
  bindLeagueBar(k => { location.hash = `#/watch/${k}`; });
  const box = document.getElementById('wg');
  try {
    const r = await gamesFor(lg, todayISO()); const list = Array.isArray(r) ? r : r.list;
    if (!alive(box)) return;
    if (!list.length) { box.innerHTML = (!Array.isArray(r) && r.phase === 'Offseason') || (lg === 'caribe') ? offseasonCard(lg) : `<div class="card empty" style="margin:0 16px"><b>No games today</b>Check the schedule for the next game day.</div>`; if (Array.isArray(r) && lg !== 'caribe') nextGameDay(lg, todayISO(), box); return; }
    list.sort((a, b) => rank(b) - rank(a));
    box.innerHTML = `<div class="games" style="padding-top:0">${list.map(gameCard).join('')}</div>`;
  } catch { if (alive(box)) box.innerHTML = '<div class="card empty" style="margin:0 16px"><b>Games unavailable</b>Try again in a minute.</div>'; }
}

/* ---------- leagues: standings / teams / leaders / players ---------- */
function stTable(rows, cols, cut) {
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols.map(c => `<th${c[2] ? ' class="opt"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((r, i) => `<tr class="click ${isFav(r.key) ? 'fav' : ''} ${cut && i === cut - 1 ? 'cut' : ''}" data-href="#/team/${r.key.replace(':', '/')}">${cols.map((c, j) => `<td${c[2] ? ' class="opt"' : ''}>${j === 0 ? `<span class="tcell"><span class="rk">${i + 1}</span>${logo(r.key, 'xs')}${esc(TEAM[r.key]?.short || c[1](r))}</span>` : c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
async function standingsHTML(lg) {
  if (lg === 'lmb') return (SNAP.lmb?.divisions || []).map(d => `<div class="section"><div class="sec-head"><h3>Zona ${esc(d.name)}</h3></div>${stTable(d.teams.map(t => ({ ...t, key: 'lmb:' + t.id })), [['Team', r => r.short], ['W', r => r.w], ['L', r => r.l], ['PCT', r => fmt3(r.pct)], ['GB', r => esc(r.gb)], ['STRK', r => esc(r.streak || '')], ['RS', r => r.rs, 1], ['RA', r => r.ra, 1]], 4)}</div>`).join('') + `<p class="note">${SEASON} final regular season. Top 4 in each zone made the playoffs.</p>`;
  if (lg === 'npb') return [['pacific', 'Pacific League'], ['central', 'Central League']].map(([k, l]) => `<div class="section"><div class="sec-head"><h3>${l}</h3></div>${stTable((SNAP.npb?.standings?.[k] || []).map(r => ({ ...r, key: 'npb:' + NPB_BY_NAME[r.team] })), [['Team', r => r.team], ['W', r => r.w], ['L', r => r.l], ['T', r => r.t], ['PCT', r => fmt3(r.pct)], ['GB', r => esc(r.gb)]], 3)}</div>`).join('') + `<p class="note">${SEASON} final. Ties (T) don’t count toward winning percentage. Top 3 in each league reach the Climax Series.</p>`;
  if (lg === 'kbo') { const ts = Object.fromEntries((SNAP.kbo?.teamStats || []).map(r => [r.TEAM, r])); return `<div class="section">${stTable((SNAP.kbo?.table || []).map(r => ({ ...r, key: 'kbo:' + KBO_BY_NAME[r.TEAM] })), [['Team', r => r.TEAM], ['W', r => r.W], ['L', r => r.L], ['T', r => r.D], ['PCT', r => fmt3(r.PCT)], ['GB', r => (r.GB === 0 || r.GB === '0' ? '—' : esc(r.GB))], ['STRK', r => esc(r.STREAK)], ['AVG', r => fmt3(ts[r.TEAM]?.AVG), 1], ['ERA', r => fmt2(ts[r.TEAM]?.ERA), 1]], 5)}</div><p class="note">${SEASON} final. Ties (T) don’t count toward winning percentage. Top 5 reach the postseason.</p>`; }
  const rows = await winterStandings(lg);
  if (!rows.length) return lg === 'caribe' ? offseasonCard('caribe') + `<p class="note">The 2027 Serie del Caribe brings together the champions of Mexico (LMP), the Dominican Republic (LIDOM), Puerto Rico (LBPRC), Venezuela and guest countries. Source: <a href="${LMETA.caribe.src}" target="_blank" rel="noopener">Cartel Deportivo</a>.</p>` : '<div class="card empty" style="margin:12px 16px"><b>No standings yet</b>The season has not started.</div>';
  return `<div class="section">${stTable(rows, [['Team', r => r.team.name], ['W', r => r.w], ['L', r => r.l], ['PCT', r => esc(r.pct)], ['GB', r => r.gb], ['L10', r => r.l10 ? `${r.l10.wins}-${r.l10.losses}` : '—'], ['STRK', r => esc(r.streak)], ['RS', r => r.rs ?? '', 1], ['RA', r => r.ra ?? '', 1]])}</div><p class="note">${SEASON}–${String(SEASON + 1).slice(2)} regular season, live.</p>`;
}
function lbBox(title, list, val) {
  if (!list.length) return '';
  const [f, ...rest] = list;
  return `<div class="lb"><h3>${esc(title)}</h3><a class="lb-top" href="${f.href}">${f.head ? `<span class="num" style="width:44px;height:44px;border-radius:50%;overflow:hidden;background:var(--surface-3)"><img src="${f.head}" alt="" loading="lazy"></span>` : logo(f.team, 'md')}<span style="min-width:0"><div class="n">${esc(f.name)}</div><div class="t">${esc(TEAM[f.team]?.short || f.teamName || '')}</div></span><span class="v">${esc(val(f))}</span></a>
    <ol>${rest.map((p, i) => `<li><span class="r">${i + 2}</span>${logo(p.team, 'xs')}<a class="nm" href="${p.href}">${esc(p.name)}</a><span class="v">${esc(val(p))}</span></li>`).join('')}</ol></div>`;
}
function snapLeaders(lg) {
  const ps = players().filter(p => p.league === lg).map(p => ({ ...p, href: pHref(p), head: lg === 'lmb' ? headshot(p.id) : null }));
  const top = (f, asc, filter = () => true) => ps.filter(filter).filter(p => f(p) != null && !isNaN(f(p))).sort((a, b) => asc ? f(a) - f(b) : f(b) - f(a)).slice(0, 5);
  if (lg === 'lmb') {
    const B = p => p.bat, Pi = p => p.pit;
    return [lbBox('Batting average', top(p => p.bat && +p.bat.avg, false, p => p.bat && p.bat.plateAppearances >= 250), p => p.bat.avg), lbBox('Home runs', top(p => p.bat?.homeRuns, false, B), p => p.bat.homeRuns), lbBox('RBI', top(p => p.bat?.rbi, false, B), p => p.bat.rbi), lbBox('ERA', top(p => p.pit && +p.pit.era, true, p => p.pit && parseFloat(p.pit.inningsPitched) >= 75), p => p.pit.era), lbBox('Strikeouts', top(p => p.pit?.strikeOuts, false, Pi), p => p.pit.strikeOuts), lbBox('Saves', top(p => p.pit?.saves, false, Pi), p => p.pit.saves)].join('');
  }
  if (lg === 'npb') return [lbBox('Batting average', top(p => p.bat?.AVG, false, p => p.bat && p.bat.PA >= 443), p => fmt3(p.bat.AVG)), lbBox('Home runs', top(p => p.bat?.HR, false, p => p.bat), p => p.bat.HR), lbBox('RBI', top(p => p.bat?.RBI, false, p => p.bat), p => p.bat.RBI), lbBox('ERA', top(p => p.pit?.ERA, true, p => p.pit && parseFloat(p.pit.IP) >= 143), p => fmt2(p.pit.ERA)), lbBox('Strikeouts', top(p => p.pit?.SO, false, p => p.pit), p => p.pit.SO), lbBox('Saves', top(p => p.pit?.SV, false, p => p.pit), p => p.pit.SV)].join('');
  const byCode = c => ps.find(p => p.id === c);
  const BL = (SNAP.kbo?.battingLeaders || []).map(r => byCode(r.pcode)).filter(p => p?.bat).slice(0, 5);
  const PL = (SNAP.kbo?.pitchingLeaders || []).map(r => byCode(r.pcode)).filter(p => p?.pit).slice(0, 5);
  return [lbBox('Batting average', BL, p => fmt3(p.bat.AVG)), lbBox('Home runs', top(p => p.bat?.HR, false, p => p.bat), p => p.bat.HR), lbBox('RBI', top(p => p.bat?.RBI, false, p => p.bat), p => p.bat.RBI), lbBox('ERA', PL, p => fmt2(p.pit.ERA)), lbBox('Wins', top(p => p.pit?.W, false, p => p.pit), p => p.pit.W), lbBox('Saves', top(p => p.pit?.SV, false, p => p.pit), p => p.pit.SV)].join('');
}
async function apiLeaders(lg) {
  const L = LG[lg];
  const cats = [['hitting', 'battingAverage', 'Batting average'], ['hitting', 'homeRuns', 'Home runs'], ['hitting', 'runsBattedIn', 'RBI'], ['pitching', 'earnedRunAverage', 'ERA'], ['pitching', 'strikeouts', 'Strikeouts'], ['pitching', 'saves', 'Saves']];
  const res = await Promise.all(cats.map(([g, c]) => getJSON(`${API}/stats/leaders?leaderCategories=${c}&statGroup=${g}&leagueId=${L.leagueId}&sportId=${L.sportId}&season=${SEASON}&limit=5`, 600000).catch(() => null)));
  return res.map((d, i) => { const ll = d?.leagueLeaders?.[0]?.leaders || []; return lbBox(cats[i][2], ll.map(x => ({ name: x.person.fullName, team: lg + ':' + x.team.id, teamName: x.team.name, href: `#/player/mlb/${x.person.id}?t=${lg}:${x.team.id}`, head: headshot(x.person.id), v: x.value })), p => p.v); }).join('');
}
async function viewLeague(params, parts) {
  const lg = LG[parts[0]] ? parts[0] : lastLg();
  const summer = ['lmb', 'npb', 'kbo'].includes(lg);
  const tabs = [['standings', 'Standings'], ['teams', 'Teams'], ['leaders', 'Leaders'], ...(summer ? [['players', 'Players']] : []), ['news', 'News']];
  const tab = tabs.some(t => t[0] === parts[1]) ? parts[1] : 'standings';
  if (parts[0] !== lg || parts[1] !== tab) history.replaceState(null, '', `#/league/${lg}/${tab}`);
  $main.innerHTML = `${leagueBar(lg)}${leagueHead(lg)}<div class="seg" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div><div id="lgc"><div class="skel" style="height:320px;margin:12px 16px"></div></div>`;
  bindLeagueBar(k => { location.hash = `#/league/${k}/${tab === 'players' && !['lmb', 'npb', 'kbo'].includes(k) ? 'standings' : tab}`; });
  $main.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/league/${lg}/${b.dataset.t}`; };
  const box = document.getElementById('lgc');
  try {
    if (tab === 'standings') box.innerHTML = await standingsHTML(lg);
    else if (tab === 'teams') box.innerHTML = `<div class="tgrid">${teamsOf(lg).map(t => `<a class="ttile ${isFav(t.key) ? 'sel' : ''}" href="#/team/${lg}/${t.id}" style="--c1:${t.c1};--c1h:${accentFor(t)}">${logo(t.key, 'lg')}<span class="nm">${esc(t.short)}</span><span class="ct">${esc(lg === 'caribe' ? 'National team' : t.city)}${t.division ? ' · ' + esc(t.division.replace('Zona ', '')) : ''}</span></a>`).join('')}</div>`;
    else if (tab === 'leaders') { box.innerHTML = `<div class="leaders">${summer ? snapLeaders(lg) : await apiLeaders(lg)}</div><p class="note">${summer ? SEASON + ' regular season. Rate stats use qualified players.' : `${SEASON}–${String(SEASON + 1).slice(2)} season, live.`}</p>`; if (!box.querySelector('.lb')) box.innerHTML = '<div class="card empty" style="margin:12px 16px"><b>No leaders yet</b>Stats appear once games are played.</div>'; }
    else if (tab === 'players') {
      const all = players().filter(p => p.league === lg);
      box.innerHTML = `<div class="search"><input type="search" placeholder="Search ${all.length.toLocaleString()} ${esc(LG[lg].label)} players" value="${esc(params.q || '')}" aria-label="Search players" autocomplete="off"></div><div id="pres" style="margin-top:10px"></div>`;
      const inp = box.querySelector('input');
      const draw = () => {
        const q = inp.value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const res = (q ? all.filter(p => q.split(/\s+/).every(w => p.q.includes(w))) : all.filter(p => P.favs.includes(p.team))).slice(0, 60);
        document.getElementById('pres').innerHTML = res.length ? `${q ? '' : '<div class="grp-h">Your teams</div>'}<div class="plist">${res.map(playerRow).join('')}</div>` : `<div class="card empty" style="margin:0 16px">${q ? 'No players match that search.' : 'Type a name or team to search.'}</div>`;
      };
      inp.oninput = () => { draw(); history.replaceState(null, '', `#/league/${lg}/players?q=${encodeURIComponent(inp.value)}`); };
      draw();
    } else if (tab === 'news') {
      const items = leagueNews(lg);
      box.innerHTML = items.length ? `${newsLead(items[0], LG[lg].label, TEAM[primaryIn(lg)]?.c1 || '#1b2430')}<div class="news">${items.slice(1, 50).map(i => newsItem(i)).join('')}</div>` : '<div class="card empty" style="margin:12px 16px"><b>No recent stories</b></div>';
    }
  } catch { if (alive(box)) box.innerHTML = '<div class="card empty" style="margin:12px 16px"><b>Unavailable</b>Check your connection and try again.</div>'; }
}

/* ---------- news tab ---------- */
function viewNews(params, parts) {
  const sel = parts[0] === 'mine' || LG[parts[0]] ? parts[0] : 'mine';
  if (parts[0] !== sel) history.replaceState(null, '', `#/news/${sel}`);
  let items, tagOf;
  if (sel === 'mine') {
    const map = new Map();
    P.favs.forEach(k => teamNews(k).forEach(i => { if (!map.has(i.link)) map.set(i.link, { ...i, _t: TEAM[k].short }); }));
    items = [...map.values()].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    tagOf = i => i._t;
  } else { items = leagueNews(sel); tagOf = () => ''; }
  $main.innerHTML = `${leagueBar(sel, '', [['mine', ICON.star, 'My teams']])}
    ${sel === 'mine' ? '<div class="page-title"><div><h1>Your news</h1><div class="sub">Headlines about your teams, newest first</div></div></div>' : leagueHead(sel)}
    ${items.length ? newsLead(items[0], sel === 'mine' ? items[0]._t : LG[sel].label, sel === 'mine' ? 'var(--tc1)' : (TEAM[primaryIn(sel)]?.c1 || '#1b2430')) + `<div class="news">${items.slice(1, 60).map(i => newsItem(i, tagOf(i))).join('')}</div>` : '<div class="card empty" style="margin:12px 16px"><b>No recent stories</b>Check back later.</div>'}
    <p class="note">Headlines refresh about every 15 minutes. Tap one to read it on the publisher’s site. Spanish-language stories are marked ES.</p>`;
  bindLeagueBar(k => { location.hash = `#/news/${k}`; });
}

/* ---------- team page ---------- */
function sortable(id, cols, rows, def) {
  const st = { k: def, desc: true };
  const render = () => {
    const c = cols.find(c => c.k === st.k);
    const s = rows.slice().sort((a, b) => { const va = c.v(a), vb = c.v(b); const na = parseFloat(va), nb = parseFloat(vb); const r = (isNaN(na) || isNaN(nb)) ? String(va ?? '').localeCompare(String(vb ?? '')) : na - nb; return st.desc ? -r : r; });
    return `<table class="tbl"><thead><tr>${cols.map(c => `<th class="sortable ${c.k === st.k ? 'sorted' : ''} ${c.o ? 'opt' : ''}" data-k="${c.k}" scope="col">${c.l}</th>`).join('')}</tr></thead><tbody>${s.map(r => `<tr class="click" data-href="${r._href}">${cols.map(c => `<td${c.o ? ' class="opt"' : ''}>${c.f ? c.f(r) : esc(c.v(r) ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  };
  setTimeout(() => { const el = document.getElementById(id); if (!el) return; el.innerHTML = render(); el.addEventListener('click', e => { const th = e.target.closest('th[data-k]'); if (!th) return; e.stopPropagation(); st.desc = st.k === th.dataset.k ? !st.desc : th.dataset.k !== 'name'; st.k = th.dataset.k; el.innerHTML = render(); }); });
  return `<div class="tbl-wrap" id="${id}"></div>`;
}
function snapStats(key) {
  const lg = key.split(':')[0];
  const ps = players().filter(p => p.team === key);
  const B = ps.filter(p => p.bat && (lg !== 'npb' || p.bat.PA > 0)).map(p => ({ ...p, _href: pHref(p) }));
  const Pi = ps.filter(p => p.pit).map(p => ({ ...p, _href: pHref(p) }));
  const nm = { k: 'name', l: 'Player', v: r => r.name, f: r => esc(r.name) };
  let bc, pc;
  if (lg === 'lmb') {
    bc = [nm, { k: 'g', l: 'G', v: r => r.bat.gamesPlayed }, { k: 'pa', l: 'PA', v: r => r.bat.plateAppearances }, { k: 'avg', l: 'AVG', v: r => r.bat.avg }, { k: 'hr', l: 'HR', v: r => r.bat.homeRuns }, { k: 'rbi', l: 'RBI', v: r => r.bat.rbi }, { o: 1, k: 'sb', l: 'SB', v: r => r.bat.stolenBases }, { o: 1, k: 'obp', l: 'OBP', v: r => r.bat.obp }, { k: 'ops', l: 'OPS', v: r => r.bat.ops }];
    pc = [nm, { k: 'g', l: 'G', v: r => r.pit.gamesPlayed }, { o: 1, k: 'gs', l: 'GS', v: r => r.pit.gamesStarted }, { k: 'w', l: 'W', v: r => r.pit.wins }, { k: 'l', l: 'L', v: r => r.pit.losses }, { k: 'sv', l: 'SV', v: r => r.pit.saves }, { k: 'ip', l: 'IP', v: r => r.pit.inningsPitched }, { k: 'so', l: 'SO', v: r => r.pit.strikeOuts }, { k: 'era', l: 'ERA', v: r => r.pit.era }, { o: 1, k: 'whip', l: 'WHIP', v: r => r.pit.whip }];
  } else {
    bc = [nm, { k: 'g', l: 'G', v: r => r.bat.G }, { k: 'pa', l: 'PA', v: r => r.bat.PA }, { k: 'avg', l: 'AVG', v: r => r.bat.AVG, f: r => fmt3(r.bat.AVG) }, { o: 1, k: 'h', l: 'H', v: r => r.bat.H }, { k: 'hr', l: 'HR', v: r => r.bat.HR }, { k: 'rbi', l: 'RBI', v: r => r.bat.RBI }, { o: 1, k: 'sb', l: 'SB', v: r => r.bat.SB }];
    pc = [nm, { k: 'g', l: 'G', v: r => r.pit.G }, { k: 'w', l: 'W', v: r => r.pit.W }, { k: 'l', l: 'L', v: r => r.pit.L }, { k: 'sv', l: 'SV', v: r => r.pit.SV }, { o: 1, k: 'hld', l: 'HLD', v: r => r.pit.HLD }, { k: 'ip', l: 'IP', v: r => r.pit.IP }, { k: 'era', l: 'ERA', v: r => r.pit.ERA, f: r => fmt2(r.pit.ERA) }];
  }
  return `<div class="grp-h">Batting · ${SEASON}</div>${sortable('tb-bat', bc, B, 'pa')}<div class="grp-h">Pitching · ${SEASON}</div>${sortable('tb-pit', pc, Pi, 'ip')}<p class="note">Tap a column to sort.${lg === 'kbo' ? ' The KBO’s English site lists up to 20 batters and 20 pitchers per team.' : lg === 'npb' ? ' First-team (ichi-gun) stats.' : ''}</p>`;
}
function snapRoster(key) {
  const lg = key.split(':')[0];
  const ps = players().filter(p => p.team === key);
  if (lg === 'npb') {
    const t = SNAP.npb.teams[key.split(':')[1]]; const mgr = t.roster.find(r => r.group === 'Manager');
    return (mgr ? `<p class="note" style="margin-top:14px">Manager: <b style="color:var(--text)">${esc(mgr.name)}</b></p>` : '') + ['Pitchers', 'Catchers', 'Infielders', 'Outfielders'].map(g => { const l = ps.filter(p => p.roster.group === g); return l.length ? `<div class="grp-h">${g} · ${l.length}</div><div class="plist">${l.map(playerRow).join('')}</div>` : ''; }).join('');
  }
  const Pi = ps.filter(p => p.pos === 'P'), H = ps.filter(p => p.pos !== 'P');
  return `<div class="grp-h">Position players · ${H.length}</div><div class="plist">${H.map(playerRow).join('')}</div><div class="grp-h">Pitchers · ${Pi.length}</div><div class="plist">${Pi.map(playerRow).join('')}</div><p class="note">Players who appeared for the club in ${SEASON}.</p>`;
}
async function apiRoster(key) {
  const [lg, id] = key.split(':'); const L = LG[lg];
  const d = await getJSON(`${API}/teams/${id}/roster?rosterType=active&season=${SEASON}&hydrate=person(stats(type=season,season=${SEASON},sportId=${L.sportId}))`, 600000);
  return (d.roster || []).map(r => {
    const st = {}; (r.person.stats || []).forEach(s => { const sp = s.splits?.find(x => x.league?.id === L.leagueId) || s.splits?.[0]; if (sp) st[s.group.displayName] = sp.stat; });
    return { id: r.person.id, name: r.person.fullName, no: r.jerseyNumber, pos: r.position.abbreviation, isP: r.position.code === '1', bat: st.hitting, pit: st.pitching, _href: `#/player/mlb/${r.person.id}?t=${key}` };
  });
}
function apiRow(p) {
  const line = p.isP ? (p.pit ? `${p.pit.wins}-${p.pit.losses}, ${p.pit.era} ERA` : '') : (p.bat ? `${p.bat.avg} · ${p.bat.homeRuns} HR · ${p.bat.rbi} RBI` : '');
  return `<a class="prow" href="${p._href}"><span class="num"><img src="${headshot(p.id)}" alt="" loading="lazy"></span><span style="min-width:0"><div class="pn">${esc(p.name)}</div><div class="pm">${p.no ? '#' + esc(p.no) + ' · ' : ''}${esc(p.pos)}</div></span><span class="pline">${esc(line)}</span></a>`;
}
async function teamGames(key, box) {
  const [lg, id] = key.split(':');
  if (!isMlbSrc(lg)) {
    let today = [];
    try { const r = await gamesFor(lg, todayISO()); today = r.list.filter(g => g.away.key === key || g.home.key === key); } catch {}
    const o = LMETA[lg].opener;
    box.innerHTML = (today.length ? `<div class="grp-h">Today</div><div class="games" style="padding-top:0">${today.map(gameCard).join('')}</div>` : '') + `<div class="card empty" style="margin:12px 16px 0"><b>${o ? 'Opening Day ' + fmtDate(o, { month: 'long', day: 'numeric', year: 'numeric' }) : '2027 schedule TBA'}</b>${o ? Math.max(0, daysUntil(o)) + ' days to go. ' : ''}Full schedule: <a class="link" href="${lg === 'npb' ? 'https://npb.jp/bis/eng/2027/games/' : 'https://www.koreabaseball.com/Schedule/Schedule.aspx'}" target="_blank" rel="noopener">${lg === 'npb' ? 'npb.jp' : 'koreabaseball.com'}</a></div>`;
    return;
  }
  const L = LG[lg];
  let d = await getJSON(`${API}/schedule?sportId=${L.sportId}&teamId=${id}&season=${lg === 'lmb' ? SEASON + 1 : SEASON}&hydrate=team,linescore`, 300000);
  let games = d.dates.flatMap(x => x.games).filter(g => g.gameType !== 'E');
  let note = '';
  if (!games.length && lg === 'lmb') { d = await getJSON(`${API}/schedule?sportId=${L.sportId}&teamId=${id}&season=${SEASON}&hydrate=team,linescore`, 600000); games = d.dates.flatMap(x => x.games).slice(-25); note = `The ${SEASON + 1} schedule isn’t in the league feed yet. Showing the end of ${SEASON}.`; }
  const n = games.map(g => normMlb(lg, g));
  const done = n.filter(g => g.status === 'final' || g.status === 'ppd').reverse(), up = n.filter(g => g.status === 'pre' || g.status === 'live');
  const row = g => { const home = g.home.key === key; const me = home ? g.home : g.away, op = home ? g.away : g.home; const fin = g.status === 'final';
    return `<button class="srow" data-game="mlb|${lg}|${g.id}"><span class="dt"><b>${fmtDate(g.date, { month: 'short', day: 'numeric' })}</b>${new Date(g.date).toLocaleDateString(undefined, { weekday: 'short' })}</span><span class="op">${home ? 'vs' : '@'} ${op.key ? logo(op.key, 'xs') : ''}<span>${esc(op.name)}</span></span><span class="res">${fin ? `<span class="${me.win ? 'W' : 'L'}">${me.win ? 'W' : 'L'}</span> ${me.score}-${op.score}` : g.status === 'live' ? `<span style="color:var(--live)">${esc(g.label)}</span>` : g.status === 'ppd' ? 'PPD' : esc(g.label)}</span></button>`; };
  box.innerHTML = (note ? `<p class="note" style="margin-top:14px">${note}</p>` : '') + (up.length ? `<div class="grp-h">Upcoming</div><div class="sched">${up.slice(0, 12).map(row).join('')}</div>` : '') + (done.length ? `<div class="grp-h">Results</div><div class="sched">${done.slice(0, 30).map(row).join('')}</div>` : '') + (!up.length && !done.length ? '<div class="card empty" style="margin:12px 16px"><b>No games scheduled</b></div>' : '');
}
async function viewTeam(params, parts) {
  const [lg, id, tab0] = parts; const key = lg + ':' + id; const t = TEAM[key];
  if (!t) { $main.innerHTML = '<div class="card empty" style="margin:16px"><b>Team not found</b></div>'; return; }
  applyTheme(key);
  const summer = ['lmb', 'npb', 'kbo'].includes(lg);
  const tabs = [['games', 'Games'], ['roster', 'Roster'], ['stats', 'Stats'], ...(key === 'lmb:562' && (SNAP.sultanesWinter || []).length ? [['winter', 'Winter']] : []), ['news', 'News']];
  const tab = tabs.some(x => x[0] === tab0) ? tab0 : 'games';
  const draw = rec => `<section class="thero"><div class="thero-top"><button class="back" data-back>‹ Back</button><button class="star-btn ${isFav(key) ? 'on' : ''}" data-star aria-pressed="${isFav(key)}">${ICON.star}${isFav(key) ? 'Following' : 'Follow'}</button></div>
      <div class="thero-main">${logo(key, 'xl')}<div style="min-width:0"><h1>${esc(t.short)}</h1><div class="sub">${esc(t.name)} · ${esc(LG[lg].label)}${t.division ? ' · ' + esc(t.division) : ''}</div></div></div>
      <div class="thero-stats"><div><b>${recText(rec)}</b><span>${summer ? SEASON + ' record' : 'Record'}</span></div><div><b>${rec ? ordinal(rec.rank) : '—'}</b><span>${esc(rec?.group || LG[lg].label)}</span></div><div><b>${rec ? fmt3(rec.pct) : '—'}</b><span>Win pct</span></div><div><b>${rec && rec.gb && !['-', '--', '—', 0, '0'].includes(rec.gb) ? esc(rec.gb) : '—'}</b><span>Games back</span></div>${rec?.streak ? `<div><b>${esc(rec.streak)}</b><span>Streak</span></div>` : ''}</div>
      <div class="ttabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div></section><div id="tc"><div class="skel" style="height:280px;margin:14px 16px"></div></div>`;
  $main.innerHTML = draw(summerRecord(key));
  const bind = () => {
    $main.querySelector('[data-back]').onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/home'));
    $main.querySelector('.ttabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/team/${lg}/${id}/${b.dataset.t}`; };
    $main.querySelector('[data-star]').onclick = e => { const b = e.currentTarget; if (isFav(key)) P.favs = P.favs.filter(k => k !== key); else P.favs.push(key); if (!isFav(P.theme)) P.theme = P.favs[0]; savePrefs(); b.classList.toggle('on', isFav(key)); b.setAttribute('aria-pressed', isFav(key)); b.innerHTML = ICON.star + (isFav(key) ? 'Following' : 'Follow'); favDots(); };
  };
  bind();
  const box = document.getElementById('tc');
  let rebind = () => {};
  if (!summer) recordFor(key).then(r => { const h = $main.querySelector('.thero'); if (!r || !h || !alive(box)) return; const tmp = document.createElement('div'); tmp.innerHTML = draw(r); h.replaceWith(tmp.querySelector('.thero')); bind(); }).catch(() => {});
  try {
    if (tab === 'games') await teamGames(key, box);
    else if (tab === 'roster') {
      if (summer) box.innerHTML = snapRoster(key);
      else { const r = await apiRoster(key); const Pi = r.filter(p => p.isP), H = r.filter(p => !p.isP); box.innerHTML = r.length ? `<div class="grp-h">Position players · ${H.length}</div><div class="plist">${H.map(apiRow).join('')}</div><div class="grp-h">Pitchers · ${Pi.length}</div><div class="plist">${Pi.map(apiRow).join('')}</div><p class="note">Active roster, live.</p>` : '<div class="card empty" style="margin:12px 16px"><b>Roster not posted yet</b></div>'; }
    } else if (tab === 'stats') {
      if (summer) box.innerHTML = snapStats(key);
      else {
        const r = await apiRoster(key); const nm = { k: 'name', l: 'Player', v: x => x.name, f: x => esc(x.name) };
        const B = r.filter(x => x.bat && x.bat.plateAppearances > 0), Pi = r.filter(x => x.pit && x.pit.gamesPlayed > 0);
        const html = () => `<div class="grp-h">Batting</div>${sortable('tb-bat', [nm, { k: 'g', l: 'G', v: x => x.bat.gamesPlayed }, { k: 'pa', l: 'PA', v: x => x.bat.plateAppearances }, { k: 'avg', l: 'AVG', v: x => x.bat.avg }, { k: 'hr', l: 'HR', v: x => x.bat.homeRuns }, { k: 'rbi', l: 'RBI', v: x => x.bat.rbi }, { o: 1, k: 'sb', l: 'SB', v: x => x.bat.stolenBases }, { k: 'ops', l: 'OPS', v: x => x.bat.ops }], B, 'pa')}<div class="grp-h">Pitching</div>${sortable('tb-pit', [nm, { k: 'g', l: 'G', v: x => x.pit.gamesPlayed }, { o: 1, k: 'gs', l: 'GS', v: x => x.pit.gamesStarted }, { k: 'w', l: 'W', v: x => x.pit.wins }, { k: 'l', l: 'L', v: x => x.pit.losses }, { k: 'sv', l: 'SV', v: x => x.pit.saves }, { k: 'ip', l: 'IP', v: x => x.pit.inningsPitched }, { k: 'so', l: 'SO', v: x => x.pit.strikeOuts }, { k: 'era', l: 'ERA', v: x => x.pit.era }], Pi, 'ip')}<p class="note">${SEASON}–${String(SEASON + 1).slice(2)} season, active roster. Tap a column to sort.</p>`;
        box.innerHTML = B.length || Pi.length ? html() : '<div class="card empty" style="margin:12px 16px"><b>No stats yet</b></div>';
        rebind = () => { const b2 = document.getElementById('tc'); if (b2 && (B.length || Pi.length)) b2.innerHTML = html(); };
      }
    } else if (tab === 'winter') {
      const list = (SNAP.sultanesWinter || []).slice().sort((a, b) => a.team.localeCompare(b.team));
      box.innerHTML = `<div class="grp-h">Sultanes now in the LMP · ${list.length}</div><div class="plist">${list.map(p => `<a class="prow" href="#/player/mlb/${p.id}?t=lmp:${p.teamId}"><span class="num"><img src="${headshot(p.id)}" alt="" loading="lazy"></span><span style="min-width:0"><div class="pn">${esc(p.name)}</div><div class="pm">${esc(p.pos)}</div></span><span class="pline tcell">${logo('lmp:' + p.teamId, 'xs')}${esc(TEAM['lmp:' + p.teamId]?.short || p.team)}</span></a>`).join('')}</div>`;
    } else if (tab === 'news') {
      const items = teamNews(key);
      box.innerHTML = items.length ? `<div class="news" style="margin-top:14px">${items.slice(0, 40).map(i => newsItem(i)).join('')}</div>` : `<div class="card empty" style="margin:14px 16px 0"><b>No recent stories</b>See all <a class="link" href="#/league/${lg}/news">${esc(LG[lg].label)} news</a>.</div>`;
    }
  } catch { if (alive(box)) box.innerHTML = '<div class="card empty" style="margin:14px 16px"><b>Unavailable</b>Check your connection and try again.</div>'; }
}

/* ---------- player pages ---------- */
const cmToFt = cm => { const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)}′${i % 12}″`; };
function heroWrap(teamKey, inner) { return `<section class="thero phero"><div class="thero-top"><button class="back" data-back>‹ Back</button></div>${inner}</section>`; }
function bindBack() { const b = $main.querySelector('[data-back]'); if (b) b.onclick = () => (history.length > 1 ? history.back() : (location.hash = '#/home')); }
async function viewPlayer(params, parts) {
  const [lg, rawId] = parts; const id = decodeURIComponent(rawId || '');
  if (lg === 'mlb' || lg === 'lmb') return viewMlbPlayer(id, params.t || (lg === 'lmb' ? players().find(p => p.league === 'lmb' && p.id === id)?.team : ''));
  const p = players().find(x => x.league === lg && x.id === id);
  if (!p) { $main.innerHTML = '<div class="card empty" style="margin:16px"><b>Player not found</b></div>'; return; }
  applyTheme(p.team);
  const r = p.roster || {};
  const bio = lg === 'npb' ? `<div class="bio">${[['Number', r.no], ['Position', ({ P: 'Pitcher', C: 'Catcher', IF: 'Infielder', OF: 'Outfielder' })[p.pos]], ['Born', r.born], ['Bats / Throws', `${r.bats || '—'} / ${r.throws || '—'}`], ['Height', r.ht ? r.ht + ' cm (' + cmToFt(r.ht) + ')' : ''], ['Weight', r.wt ? r.wt + ' kg (' + Math.round(r.wt * 2.2046) + ' lb)' : '']].map(([k, v]) => `<div><span>${k}</span><b>${esc(v || '—')}</b></div>`).join('')}</div>` : '';
  const ext = lg === 'npb' ? r.url : (p.bat || p.pit)?.url;
  const tiles = []; if (p.bat && (lg !== 'npb' || p.bat.PA > 0)) { const b = p.bat; tiles.push(['AVG', fmt3(b.AVG)], ['HR', b.HR], ['RBI', b.RBI], ['H', b.H], ['SB', b.SB], ['G', b.G]); }
  const pt = []; if (p.pit) { const s = p.pit; pt.push(['ERA', fmt2(s.ERA)], ['W-L', `${s.W}-${s.L}`], ['IP', s.IP], ['SO', s.SO ?? '—'], ['SV', s.SV], ['HLD', s.HLD]); }
  const tl = a => `<div class="statline">${a.map(([k, v]) => `<div><b>${esc(v ?? '—')}</b><span>${k}</span></div>`).join('')}</div>`;
  const blocks = (p.pos === 'P' ? [['pitching', pt], ['batting', tiles]] : [['batting', tiles], ['pitching', pt]]).filter(x => x[1].length);
  $main.innerHTML = heroWrap(p.team, `<div class="thero-main">${logo(p.team, 'lg')}<div style="min-width:0"><h1>${esc(p.name)}</h1><div class="sub">${esc(TEAM[p.team].name)}${p.pos ? ' · ' + esc(p.pos) : ''}</div></div></div>${bio}`)
    + (blocks.map(([n, a]) => `<div class="grp-h">${SEASON} ${n}</div>${tl(a)}`).join('') || `<div class="card empty" style="margin:14px 16px"><b>No ${SEASON} first-team stats</b></div>`)
    + `<div style="display:flex;gap:8px;flex-wrap:wrap;padding:16px">${ext ? `<a class="btn" href="${esc(ext)}" target="_blank" rel="noopener">Official profile</a>` : ''}<a class="btn ghost" href="#/team/${p.team.replace(':', '/')}/roster">Team roster</a></div>
    <p class="note">${lg === 'npb' ? 'Bio and stats from NPB.jp.' : 'Stats from the KBO’s official English site.'}</p>`;
  bindBack();
}
async function viewMlbPlayer(id, teamKey) {
  if (TEAM[teamKey]) applyTheme(teamKey);
  $main.innerHTML = '<div class="skel" style="height:220px;margin:16px"></div>';
  try {
    const pp = (await getJSON(`${API}/people/${id}?hydrate=currentTeam`, 600000)).people[0];
    const isP = pp.primaryPosition?.code === '1';
    const groups = isP ? ['pitching', 'hitting'] : ['hitting', 'pitching'];
    const res = await Promise.all(groups.flatMap(g => ['sportId=23', 'leagueListId=win_all'].map(s => getJSON(`${API}/people/${id}/stats?stats=yearByYear&group=${g}&${s}`, 600000).then(d => ({ g, splits: d.stats?.[0]?.splits || [] })).catch(() => ({ g, splits: [] })))));
    const COVER = new Set(LEAGUES.filter(l => l.leagueId).map(l => l.leagueId));
    const by = { hitting: [], pitching: [] };
    res.forEach(r => by[r.g].push(...r.splits.filter(s => s.team && COVER.has(s.league?.id))));
    Object.values(by).forEach(a => a.sort((x, y) => (y.season - x.season)));
    const lgOf = lid => LEAGUES.find(l => l.leagueId === lid);
    const ybt = g => { const rows = by[g]; if (!rows.length) return ''; const cols = g === 'hitting' ? [['G', 'gamesPlayed'], ['AVG', 'avg'], ['HR', 'homeRuns'], ['RBI', 'rbi'], ['SB', 'stolenBases', 1], ['OPS', 'ops']] : [['G', 'gamesPlayed'], ['W', 'wins'], ['L', 'losses'], ['SV', 'saves', 1], ['IP', 'inningsPitched'], ['SO', 'strikeOuts'], ['ERA', 'era']];
      return `<div class="grp-h">Career ${g === 'hitting' ? 'batting' : 'pitching'}</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Season</th><th style="text-align:left">Team</th>${cols.map(c => `<th${c[2] ? ' class="opt"' : ''}>${c[0]}</th>`).join('')}</tr></thead><tbody>${rows.map(s => { const L = lgOf(s.league.id); const k = L ? L.key + ':' + s.team.id : null; return `<tr><td>${s.season} <span class="muted tiny">${esc(L?.label || '')}</span></td><td style="text-align:left"><span class="tcell">${k && TEAM[k] ? logo(k, 'xs') + esc(TEAM[k].short) : esc(s.team.name)}</span></td>${cols.map(c => `<td${c[2] ? ' class="opt"' : ''}>${esc(s.stat[c[1]] ?? '—')}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`; };
    const latest = by[groups[0]][0];
    const tiles = latest ? (isP ? [['ERA', latest.stat.era], ['W-L', latest.stat.wins + '-' + latest.stat.losses], ['IP', latest.stat.inningsPitched], ['SO', latest.stat.strikeOuts], ['WHIP', latest.stat.whip], ['SV', latest.stat.saves]] : [['AVG', latest.stat.avg], ['HR', latest.stat.homeRuns], ['RBI', latest.stat.rbi], ['OPS', latest.stat.ops], ['SB', latest.stat.stolenBases], ['G', latest.stat.gamesPlayed]]) : [];
    const latestL = latest && lgOf(latest.league.id);
    if (!TEAM[teamKey] && latestL) { teamKey = latestL.key + ':' + latest.team.id; if (TEAM[teamKey]) applyTheme(teamKey); }
    $main.innerHTML = heroWrap(teamKey, `<div class="thero-main"><img class="headshot" src="${headshot(id)}" alt=""><div style="min-width:0"><h1>${esc(pp.fullName)}</h1><div class="sub">${pp.primaryNumber ? '#' + esc(pp.primaryNumber) + ' · ' : ''}${esc(pp.primaryPosition?.name || '')}${TEAM[teamKey] ? ' · ' + esc(TEAM[teamKey].short) : ''}</div></div></div>
      <div class="bio">${[['Age', pp.currentAge], ['Born', pp.birthDate ? fmtDate(pp.birthDate, { month: 'short', day: 'numeric', year: 'numeric' }) : ''], ['From', [pp.birthCity, pp.birthCountry].filter(Boolean).join(', ')], ['Bats / Throws', `${pp.batSide?.code || '—'} / ${pp.pitchHand?.code || '—'}`], ['Height', pp.height], ['Weight', pp.weight ? pp.weight + ' lb' : '']].map(([k, v]) => `<div><span>${k}</span><b>${esc(v || '—')}</b></div>`).join('')}</div>`)
      + (tiles.length ? `<div class="grp-h">${latest.season} ${esc(latestL?.label || '')} ${isP ? 'pitching' : 'batting'}</div><div class="statline">${tiles.map(([k, v]) => `<div><b>${esc(v ?? '—')}</b><span>${k}</span></div>`).join('')}</div>` : '')
      + (groups.map(ybt).join('') || '<div class="card empty" style="margin:14px 16px"><b>No stats yet</b></div>')
      + '<p class="note">Career in the leagues this app covers: LMB, LMP, LIDOM, LBPRC and the Serie del Caribe.</p>';
    bindBack();
  } catch { $main.innerHTML = '<div class="card empty" style="margin:16px"><b>Player unavailable</b>Check your connection and try again.</div>'; }
}

/* ---------- settings ---------- */
function viewSettings() {
  const th = primary();
  $main.innerHTML = `<div class="page-title"><div><h1>Settings</h1><div class="sub">Your teams and app colors</div></div></div>
    <div class="grp-h">App colors follow</div><div class="set-list">${P.favs.map(k => `<button class="set-row ${k === th ? 'on' : ''}" data-theme="${k}">${logo(k, 'sm')}<span class="nm">${esc(TEAM[k].short)}<small>${esc(LG[TEAM[k].lg].label)}</small></span><span class="radio" aria-hidden="true"></span></button>`).join('')}</div>
    <div class="grp-h">Following · ${P.favs.length}</div><div class="set-list">${P.favs.map(k => `<div class="set-row">${logo(k, 'sm')}<a class="nm" href="#/team/${TEAM[k].lg}/${TEAM[k].id}">${esc(TEAM[k].name)}<small>${esc(LG[TEAM[k].lg].name)}</small></a><button class="rm" data-rm="${k}">Remove</button></div>`).join('')}</div>
    <div style="padding:14px 16px;display:flex;gap:8px;flex-wrap:wrap"><a class="btn" href="#/onboard">Add or change teams</a><button class="btn ghost" id="reset">Reset app</button></div>
    <div class="grp-h">About</div><p class="note" style="margin-top:0">Scores for the LMB, LMP, LIDOM, LBPRC and Serie del Caribe come live from the MLB Stats API. NPB and KBO come from npb.jp and koreabaseball.com and refresh about every 15 minutes. Stats and news last updated ${SNAP.generatedAt ? new Date(SNAP.generatedAt).toLocaleString() : '—'}. Add this page to your Home Screen from Safari’s Share menu to use it like an app.</p>`;
  $main.onclick = null;
  $main.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { P.theme = b.dataset.theme; savePrefs(); applyTheme(P.theme); favDots(); viewSettings(); });
  $main.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { if (P.favs.length <= 1) return; P.favs = P.favs.filter(k => k !== b.dataset.rm); if (!isFav(P.theme)) P.theme = P.favs[0]; savePrefs(); applyTheme(primary()); favDots(); viewSettings(); });
  document.getElementById('reset').onclick = () => { if (confirm('Clear your teams and start over?')) { localStorage.removeItem(PREF_KEY); P = { favs: [] }; location.hash = '#/onboard'; } };
}

/* ---------- router ---------- */
function favDots() { const el = document.getElementById('fav-dots'); if (el) el.innerHTML = P.favs.slice(0, 4).map(k => logo(k, 'xs')).join(''); }
function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { view: parts[0] || 'home', parts: parts.slice(1), params: Object.fromEntries(new URLSearchParams(qs || '')) };
}
const VIEWS = { article: viewArticle, home: viewHome, scores: viewScores, watch: viewWatch, league: viewLeague, news: viewNews, team: viewTeam, player: viewPlayer, settings: viewSettings, onboard: viewOnboard };
/* ---------- live updates: refresh game cards and the open game in place ---------- */
async function liveTick() {
  if (document.hidden) return;
  const r = currentRoute(); const today = todayISO();
  const date = r.view === 'scores' ? (r.params.date || today) : today;
  const btns = [...document.querySelectorAll('.g .g-main[data-game]')];
  if (date === today && btns.length) {
    const lgs = new Set(btns.map(b => b.dataset.game.split('|')[1]).filter(isMlbSrc));
    for (const lg of lgs) {
      try {
        const list = await gamesFor(lg, today, 0);
        list.forEach(n => {
          const b = document.querySelector(`.g-main[data-game="mlb|${lg}|${n.id}"]`); const card = b && b.closest('.g');
          if (!card) return; const html = gameCard(n); if (card.outerHTML !== html) { const t = document.createElement('div'); t.innerHTML = html; card.replaceWith(t.firstElementChild); }
        });
      } catch {}
    }
  }
  if (!sheet.hidden && sheet.querySelector('.gs-state.live') && (sheet.dataset.game || '').startsWith('mlb|')) {
    const [, lg, pk] = sheet.dataset.game.split('|'); openMlbGame(lg, pk, true);
  }
}
setInterval(liveTick, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) liveTick(); });

/* pull down at the top of any screen to refresh */
(() => {
  const ind = document.createElement('div'); ind.className = 'ptr'; ind.setAttribute('aria-hidden', 'true');
  ind.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg>'; document.body.appendChild(ind);
  let y0 = null, dy = 0, busy = false;
  addEventListener('touchstart', e => { if (busy || !sheet.hidden || scrollY > 0 || document.body.classList.contains('onboarding')) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  addEventListener('touchmove', e => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy <= 0 || scrollY > 0) { ind.classList.remove('show'); return; } const d = Math.min(dy, 110); ind.classList.add('show'); ind.style.transform = `translateY(${d * .55 - 30}px) rotate(${d * 3}deg)`; }, { passive: true });
  addEventListener('touchend', async () => {
    if (y0 == null) return; y0 = null;
    if (dy > 80) { busy = true; ind.classList.add('spin'); ind.style.transform = 'translateY(16px)'; cache.clear(); await new Promise(r => setTimeout(r, 250)); route(); setTimeout(() => { ind.classList.remove('show', 'spin'); ind.style.transform = ''; busy = false; }, 700); }
    else { ind.classList.remove('show'); ind.style.transform = ''; }
  });
})();

function route() {
  const r = currentRoute();
  if (!P.done && r.view !== 'onboard') { location.replace('#/onboard'); return; }
  if (r.view !== 'onboard') document.body.classList.remove('onboarding');
  const fn = VIEWS[r.view] || viewHome;
  document.body.classList.toggle('art-mode', r.view === 'article');
  if (r.view !== 'article') document.body.classList.remove('art-full');
  document.querySelectorAll('[data-tab]').forEach(a => { const on = a.dataset.tab === (r.view === 'article' ? 'news' : r.view); a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  if (!sheet.hidden) closeSheet();
  clearTimeout(viewScores.t);
  if (!['team', 'player', 'onboard'].includes(r.view)) applyTheme(primary());
  favDots();
  window.scrollTo(0, 0);
  fn(r.params, r.parts);
}
window.addEventListener('hashchange', route);
route();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
