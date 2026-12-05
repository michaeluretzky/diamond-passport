/* Diamond Passport — Sultanes · Buffaloes · Lions hub */
(function () {
'use strict';
const SNAP = window.SNAPSHOT || {};
const API = 'https://statsapi.mlb.com/api/v1';
const $main = document.getElementById('main');

/* ---------- reference data ---------- */
const MY = { lmb: '562', npb: 'b', kbo: 'SS' };
const OPENERS = [
  { league: 'npb', label: 'NPB Opening Day', date: '2027-03-26', note: 'All 12 teams open Friday, March 26' },
  { league: 'kbo', label: 'KBO Opening Day', date: null, note: 'Schedule usually published in late December; 2026 opened March 28' },
  { league: 'lmb', label: 'LMB Opening Day', date: '2027-04-15', note: 'Sultanes open April 16 at Rieleros de Aguascalientes' },
];
const NPB_META = {
  b: { short: 'Buffaloes', abbr: 'ORX', color: '#0a1a3a', city: 'Osaka · Kyocera Dome' },
  h: { short: 'Hawks', abbr: 'SBH', color: '#1d1d1b', city: 'Fukuoka' },
  l: { short: 'Lions', abbr: 'SEI', color: '#1f366a', city: 'Tokorozawa' },
  f: { short: 'Fighters', abbr: 'NHF', color: '#00447c', city: 'Kitahiroshima' },
  m: { short: 'Marines', abbr: 'CLM', color: '#222', city: 'Chiba' },
  e: { short: 'Eagles', abbr: 'RAK', color: '#860010', city: 'Sendai' },
  t: { short: 'Tigers', abbr: 'HAN', color: '#2b2b2b', city: 'Nishinomiya · Koshien' },
  g: { short: 'Giants', abbr: 'YOM', color: '#e86a10', city: 'Tokyo Dome' },
  db: { short: 'BayStars', abbr: 'DB', color: '#0055a5', city: 'Yokohama' },
  c: { short: 'Carp', abbr: 'HIR', color: '#c8102e', city: 'Hiroshima' },
  s: { short: 'Swallows', abbr: 'YAK', color: '#0f5fa8', city: 'Tokyo · Jingu' },
  d: { short: 'Dragons', abbr: 'CHU', color: '#002569', city: 'Nagoya' },
};
const KBO_META = {
  SS: { name: 'Samsung Lions', abbr: 'SS', color: '#074ca1', city: 'Daegu · Lions Park' },
  KT: { name: 'KT Wiz', abbr: 'KT', color: '#111', city: 'Suwon' },
  HT: { name: 'KIA Tigers', abbr: 'KIA', color: '#c30037', city: 'Gwangju' },
  LG: { name: 'LG Twins', abbr: 'LG', color: '#c30452', city: 'Seoul' },
  OB: { name: 'Doosan Bears', abbr: 'DOO', color: '#131230', city: 'Seoul' },
  SK: { name: 'SSG Landers', abbr: 'SSG', color: '#ce0e2d', city: 'Incheon' },
  LT: { name: 'Lotte Giants', abbr: 'LOT', color: '#041e42', city: 'Busan' },
  NC: { name: 'NC Dinos', abbr: 'NC', color: '#315288', city: 'Changwon' },
  HH: { name: 'Hanwha Eagles', abbr: 'HAN', color: '#f26522', city: 'Daejeon' },
  WO: { name: 'Kiwoom Heroes', abbr: 'KIW', color: '#820024', city: 'Seoul · Gocheok' },
};
const KBO_BY_UPPER = Object.fromEntries(Object.entries(KBO_META).map(([c, m]) => [(SNAP.kbo?.teams?.[c]?.name || c), c]));
const NEWS_KEYS = {
  sultanes: { label: 'Sultanes', color: '#c8102e' }, buffaloes: { label: 'Buffaloes', color: '#b49759' }, lions: { label: 'Lions', color: '#074ca1' },
  lmb: { label: 'LMB', color: '#0b2b5c' }, npb: { label: 'NPB', color: '#0a1a3a' }, kbo: { label: 'KBO', color: '#3b6fb6' }, winter: { label: 'LMP', color: '#1f7a4d' },
};
const MEX_LEAGUES = new Set([125, 132]);
const LEAGUE_NAME = { lmb: 'Liga Mexicana de Béisbol', npb: 'Nippon Professional Baseball', kbo: 'KBO League' };

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt3 = v => { if (v == null || v === '') return '—'; const n = Number(v); if (isNaN(n)) return esc(v); return n.toFixed(3).replace(/^0/, ''); };
const fmt2 = v => { if (v == null || v === '') return '—'; const n = Number(v); return isNaN(n) ? esc(v) : n.toFixed(2); };
const num = v => (v == null || v === '' ? '—' : esc(v));
const localISO = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const ago = iso => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago';
  if (s < 86400 * 7) return Math.round(s / 86400) + 'd ago';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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
function lmbLogo(id, size = '', label = '') {
  const ab = esc(String(label || '').replace(/[^A-Za-z ]/g, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 3).toUpperCase() || '•');
  return `<span class="logo ${size}"><img src="https://www.mlbstatic.com/team-logos/${id}.svg" alt="" loading="lazy" onerror="this.parentNode.style.background='#1b2b3d';this.parentNode.innerHTML='<span class=mono>${ab}</span>'"></span>`;
}
function mono(abbr, color, size = '') { return `<span class="logo ${size}" style="background:${color}"><span class="mono">${esc(abbr)}</span></span>`; }
function teamLogo(key, size = '') {
  const [lg, code] = key.split(':');
  if (lg === 'lmb' || lg === 'win') return lmbLogo(code, size);
  if (lg === 'npb') return mono(NPB_META[code]?.abbr || code.toUpperCase(), NPB_META[code]?.color || '#333', size);
  if (lg === 'kbo') return mono(KBO_META[code]?.abbr || code, KBO_META[code]?.color || '#333', size);
  return '';
}
function teamName(key, short) {
  const [lg, code] = key.split(':');
  if (lg === 'lmb') { const t = lmbTeams()[code]; return t ? (short ? t.short : t.name) : code; }
  if (lg === 'npb') return short ? NPB_META[code]?.short : SNAP.npb?.teams?.[code]?.name;
  if (lg === 'kbo') return KBO_META[code]?.name;
  return code;
}
function headshot(id) {
  return `https://img.mlbstatic.com/mlb-photos/image/upload/w_168,d_people:generic:headshot:silo:current.png,q_auto:best,f_auto/v1/people/${id}/headshot/milb/current`;
}
let _lmbTeams;
function lmbTeams() {
  if (_lmbTeams) return _lmbTeams;
  _lmbTeams = {};
  (SNAP.lmb?.divisions || []).forEach(d => d.teams.forEach((t, i) => { _lmbTeams[t.id] = { ...t, division: d.name, rank: i + 1 }; }));
  return _lmbTeams;
}

/* ---------- team records ---------- */
function npbRecord(code) {
  const name = SNAP.npb?.teams?.[code]?.name;
  for (const lg of ['pacific', 'central']) {
    const rows = SNAP.npb?.standings?.[lg] || [];
    const i = rows.findIndex(r => r.team === name);
    if (i >= 0) return { ...rows[i], rank: i + 1, league: lg === 'pacific' ? 'Pacific League' : 'Central League' };
  }
  return null;
}
function kboRecord(code) {
  const nm = SNAP.kbo?.teams?.[code]?.name;
  const rows = SNAP.kbo?.table || [];
  const r = rows.find(x => x.TEAM === nm);
  return r ? { w: r.W, l: r.L, t: r.D, pct: r.PCT, gb: r.GB, rank: r.RK, streak: r.STREAK, league: 'KBO League' } : null;
}
function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

/* ---------- players index ---------- */
let _players;
function players() {
  if (_players) return _players;
  const out = [];
  // LMB
  const lt = lmbTeams();
  const byId = {};
  Object.entries(SNAP.lmb?.stats || {}).forEach(([tid, g]) => {
    g.hitting.forEach(h => { (byId[h.id] ||= { league: 'lmb', id: String(h.id), name: h.name, team: 'lmb:' + tid, pos: h.pos }).bat = h; });
    g.pitching.forEach(p => { const o = (byId[p.id] ||= { league: 'lmb', id: String(p.id), name: p.name, team: 'lmb:' + tid, pos: 'P' }); o.pit = p; if (!o.bat || (o.bat.plateAppearances || 0) < 10) o.pos = 'P'; });
  });
  Object.values(byId).forEach(p => out.push(p));
  // NPB
  Object.entries(SNAP.npb?.teams || {}).forEach(([code, t]) => {
    const bat = Object.fromEntries(t.batting.map(r => [r.raw, r]));
    const pit = Object.fromEntries(t.pitching.map(r => [r.raw, r]));
    t.roster.filter(r => r.group !== 'Manager').forEach(r => {
      const pos = { Pitchers: 'P', Catchers: 'C', Infielders: 'IF', Outfielders: 'OF' }[r.group] || '';
      out.push({ league: 'npb', id: code + '~' + r.raw, name: r.name, team: 'npb:' + code, pos, no: r.no, roster: r, bat: bat[r.raw], pit: pit[r.raw] });
    });
  });
  // KBO
  const kb = {};
  Object.entries(SNAP.kbo?.teams || {}).forEach(([code, t]) => {
    t.batting.forEach(r => { if (!r.pcode) return; (kb[r.pcode] ||= { league: 'kbo', id: r.pcode, name: kboName(r.PLAYER), team: 'kbo:' + code, pos: '' }).bat = r; });
    t.pitching.forEach(r => { if (!r.pcode) return; const o = (kb[r.pcode] ||= { league: 'kbo', id: r.pcode, name: kboName(r.PLAYER), team: 'kbo:' + code, pos: 'P' }); o.pit = r; o.pos = 'P'; });
  });
  [...(SNAP.kbo?.battingLeaders || []), ...(SNAP.kbo?.pitchingLeaders || [])].forEach(r => {
    if (!r.pcode || kb[r.pcode]) return;
    const code = KBO_BY_UPPER[r.TEAM]; if (!code) return;
    const isP = r.ERA != null;
    kb[r.pcode] = { league: 'kbo', id: r.pcode, name: kboName(r.PLAYER), team: 'kbo:' + code, pos: isP ? 'P' : '', [isP ? 'pit' : 'bat']: r };
  });
  Object.values(kb).forEach(p => out.push(p));
  out.forEach(p => { p.q = (p.name + ' ' + teamName(p.team)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); });
  _players = out;
  return out;
}
const KR_SURNAMES = new Set('KIM LEE PARK CHOI JUNG JEONG KANG CHO JO YOON YUN JANG LIM IM HAN OH SEO SHIN KWON HWANG AHN SONG JEON HONG YOO YU KO GO MOON MUN YANG SON BAE BAEK HEO NAM NOH ROH HA KWAK GWAK SUNG SEONG CHA JOO JU WOO KOO GU MIN RYU YOO NA JIN JI UM EOM CHAE WON CHUN BANG GONG HYUN PYO BYUN BYEON YEOM YEO CHOO CHU DO MA WI OK TAK KI BONG SEOL MYUNG MYEONG KYUNG GYEONG NOH JEE PYEON SEOK SUK CHEON KOOK GUK LA RA YOOK'.split(' '));
function kboName(s) { // "KOO Ja Wook" -> "Koo Ja-wook"; "REYES Victor" -> "Victor Reyes"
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
function statSummary(p) {
  if (p.league === 'lmb') {
    if (p.pit && (p.pos === 'P')) return `${p.pit.wins}-${p.pit.losses}, ${p.pit.era} ERA, ${p.pit.strikeOuts} K`;
    if (p.bat) return `${p.bat.avg} AVG, ${p.bat.homeRuns} HR, ${p.bat.rbi} RBI`;
  } else if (p.league === 'npb') {
    if (p.pit && p.pos === 'P') return `${p.pit.W}-${p.pit.L}, ${fmt2(p.pit.ERA)} ERA, ${p.pit.IP} IP`;
    if (p.bat && p.bat.PA > 0) return `${fmt3(p.bat.AVG)} AVG, ${p.bat.HR} HR, ${p.bat.RBI} RBI`;
    return 'No 2026 ichi-gun stats';
  } else if (p.league === 'kbo') {
    if (p.pit && p.pos === 'P') return `${p.pit.W}-${p.pit.L}, ${fmt2(p.pit.ERA)} ERA, ${p.pit.IP} IP`;
    if (p.bat) return `${fmt3(p.bat.AVG)} AVG, ${p.bat.HR} HR, ${p.bat.RBI} RBI`;
  }
  return '';
}
const pHref = p => `#/player/${p.league}/${encodeURIComponent(p.id)}`;

/* ---------- news ---------- */
const newsState = { items: null, live: false, loading: null };
function snapshotNews() {
  const all = [];
  Object.entries(SNAP.news || {}).forEach(([k, arr]) => arr.forEach(i => all.push({ ...i, key: k })));
  return all;
}
function dedupe(items) {
  const seen = new Set(); const out = [];
  items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  for (const i of items) { const k = i.key + '|' + i.title.toLowerCase().replace(/\W+/g, '').slice(0, 60); if (seen.has(k)) continue; seen.add(k); out.push(i); }
  return out;
}
function loadNews() {
  // Headlines come from the data file, refreshed on a schedule. Every link is the publisher's real article URL.
  if (!newsState.items) newsState.items = dedupe(snapshotNews());
  return (newsState.loading ||= Promise.resolve(newsState.items));
}
const cleanTitle = t => String(t || '').replace(/\s*\|\s*Pacific League\.com.*$/i, '').replace(/\s*\|\s*Professional baseball\s*$/i, '');
function newsRow(i) {
  const k = NEWS_KEYS[i.key] || { label: i.key, color: '#999' };
  return `<a class="news" href="${esc(i.link)}" target="_blank" rel="noopener">
    <span class="tag" style="background:${k.color}"></span>
    <span><div class="nt">${esc(cleanTitle(i.title))}</div>
    <div class="nm"><span>${esc(k.label)}</span><span>${esc(i.source)}</span><span>${ago(i.date)}</span>${i.lang === 'es' ? '<span class="lang">ES</span>' : ''}</div></span></a>`;
}

/* ---------- games ---------- */
async function fetchGames(date) {
  const url = `${API}/schedule?sportId=17&sportId=23&date=${date}&hydrate=linescore,team,decisions,probablePitcher,broadcasts(all)`;
  // Only Mexican leagues: LMB (125) and Liga Mexicana del Pacífico (132)
  const d = await getJSON(url, 30000);
  return (d.dates?.[0]?.games || []).filter(g => MEX_LEAGUES.has(g.teams.home.team.league?.id) && MEX_LEAGUES.has(g.teams.away.team.league?.id));
}
function gameState(g) {
  const s = g.status;
  if (s.abstractGameState === 'Live') {
    const ls = g.linescore || {};
    return { cls: 'live', label: ls.currentInning ? `${ls.isTopInning ? 'Top' : 'Bot'} ${ls.currentInningOrdinal}` : 'Live' };
  }
  if (s.abstractGameState === 'Final') return { cls: 'final', label: s.detailedState === 'Final' ? 'Final' + ((g.linescore?.currentInning || 9) !== 9 ? '/' + g.linescore.currentInning : '') : s.detailedState };
  if (/Postponed|Suspended|Cancel/.test(s.detailedState)) return { cls: '', label: s.detailedState };
  return { cls: '', label: s.startTimeTBD ? 'TBD' : new Date(g.gameDate).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) };
}
const SULTANES_WINTER_TEAMS = () => new Set((SNAP.sultanesWinter || []).map(p => p.teamId));
function gameCard(g) {
  const st = gameState(g); const a = g.teams.away, h = g.teams.home;
  const started = st.cls === 'live' || st.cls === 'final';
  const win = side => started && st.cls === 'final' && g.teams[side].isWinner;
  const mine = [a.team.id, h.team.id].some(id => String(id) === MY.lmb);
  const sulCount = (SNAP.sultanesWinter || []).filter(p => p.teamId === a.team.id || p.teamId === h.team.id).length;
  const row = (t, side) => `<div class="trow ${started && st.cls === 'final' ? (win(side) ? 'win' : 'lose') : ''}">
      ${lmbLogo(t.team.id, 'sm', t.team.teamName || t.team.name)}<span class="tn">${esc(t.team.teamName || t.team.name)}<span class="rec">${t.leagueRecord ? t.leagueRecord.wins + '-' + t.leagueRecord.losses : ''}</span></span>
      <span class="sc">${started ? (t.score ?? 0) : ''}</span></div>`;
  let foot = '';
  if (st.cls === 'final' && g.decisions) foot = `W: ${esc(g.decisions.winner?.fullName || '—')} · L: ${esc(g.decisions.loser?.fullName || '—')}`;
  else if (!started) foot = `${esc(a.probablePitcher?.fullName || 'TBD')} vs ${esc(h.probablePitcher?.fullName || 'TBD')}`;
  else foot = esc(g.venue?.name || '');
  const w = watchLink(g, st);
  return `<div class="gcard"><button class="game ${mine ? 'mine' : ''}" data-game="${g.gamePk}">
    <div class="game-head"><span>${esc(shortLeague(h.team.league?.name || ''))}</span><span class="pill ${st.cls}">${esc(st.label)}</span></div>
    ${row(a, 'away')}${row(h, 'home')}
    <div class="game-foot">${foot}${sulCount ? ` · <b style="color:var(--sul-2)">${sulCount} Sultanes player${sulCount > 1 ? 's' : ''}</b>` : ''}</div></button>${w}</div>`;
}
/* ---------- watching ---------- */
const STREAMS = {
  mlbtv: pk => `https://www.mlb.com/tv/g${pk}`,
  lmbtv: 'https://www.lmb.tv/',
  pltv: 'https://pacificleague.com/en/ptv',
  soop: 'https://kbo.sooplive.com/',
};
function streamFor(g) {
  const b = (g.broadcasts || []).find(x => /MLB\.TV/i.test(x.name || ''));
  if (b) return { url: STREAMS.mlbtv(g.gamePk), name: 'MLB.TV' };
  if (g.teams?.home?.team?.league?.id === 125) return { url: STREAMS.lmbtv, name: 'LMB TV' };
  return null;
}
function watchLink(g, st) {
  const s = streamFor(g); if (!s) return '';
  const label = st.cls === 'final' ? 'Watch replay' : st.cls === 'live' ? 'Watch live' : 'Watch at first pitch';
  return `<a class="watch ${st.cls === 'live' ? 'on' : ''}" href="${esc(s.url)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>${label} · ${esc(s.name)}</a>`;
}
function shortLeague(n) {
  return ({ 'Liga Mexicana del Pacifico': 'LMP', 'Mexican League': 'LMB' })[n] || n;
}
async function openGame(pk) {
  openSheet('<div class="skel" style="height:220px"></div>');
  try {
    const [ls, box, sch] = await Promise.all([getJSON(`${API}/game/${pk}/linescore`, 20000), getJSON(`${API}/game/${pk}/boxscore`, 20000), getJSON(`${API}/schedule?gamePk=${pk}&hydrate=broadcasts(all),team`, 20000).catch(() => null)]);
    const sg = sch?.dates?.[0]?.games?.[0];
    const watch = sg ? watchLink(sg, gameState({ ...sg, linescore: ls })) : '';
    const inn = ls.innings || [];
    const n = Math.max(9, inn.length);
    const head = Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('');
    const line = side => Array.from({ length: n }, (_, i) => `<td>${inn[i]?.[side]?.runs ?? (inn[i] ? 'x' : '')}</td>`).join('');
    const at = box.teams.away.team, ht = box.teams.home.team;
    const t = ls.teams || {};
    const lsTbl = `<div class="tbl-wrap card"><table class="ls"><thead><tr><th>Team</th>${head}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
      <tr><td><span class="tcell">${lmbLogo(at.id, 'sm')}${esc(at.teamName || at.name)}</span></td>${line('away')}<td><b>${t.away?.runs ?? 0}</b></td><td>${t.away?.hits ?? 0}</td><td>${t.away?.errors ?? 0}</td></tr>
      <tr><td><span class="tcell">${lmbLogo(ht.id, 'sm')}${esc(ht.teamName || ht.name)}</span></td>${line('home')}<td><b>${t.home?.runs ?? 0}</b></td><td>${t.home?.hits ?? 0}</td><td>${t.home?.errors ?? 0}</td></tr></tbody></table></div>`;
    const batters = side => {
      const tm = box.teams[side];
      const rows = (tm.batters || []).map(id => tm.players['ID' + id]).filter(p => p && p.stats?.batting && Object.keys(p.stats.batting).length);
      if (!rows.length) return side === 'away' ? '<p class="muted small">The box score appears once the game starts.</p>' : '';
      return `<div class="tbl-wrap card"><table><thead><tr><th>${esc(tm.team.teamName || tm.team.name)}</th><th>AB</th><th>R</th><th>H</th><th>RBI</th><th>BB</th><th>K</th><th>AVG</th></tr></thead><tbody>
        ${rows.map(p => { const b = p.stats.batting; return `<tr class="click" data-href="#/player/lmb/${p.person.id}"><td>${esc(p.person.fullName)} <span class="muted small">${esc(p.position?.abbreviation || '')}</span></td><td>${b.atBats}</td><td>${b.runs}</td><td>${b.hits}</td><td>${b.rbi}</td><td>${b.baseOnBalls}</td><td>${b.strikeOuts}</td><td>${esc(p.seasonStats?.batting?.avg || '')}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    };
    const pitchers = side => {
      const tm = box.teams[side];
      const rows = (tm.pitchers || []).map(id => tm.players['ID' + id]).filter(Boolean);
      if (!rows.length) return '';
      return `<div class="tbl-wrap card" style="margin-top:8px"><table><thead><tr><th>Pitcher</th><th>IP</th><th>H</th><th>R</th><th>ER</th><th>BB</th><th>K</th><th>ERA</th></tr></thead><tbody>
        ${rows.map(p => { const s = p.stats.pitching || {}; return `<tr class="click" data-href="#/player/lmb/${p.person.id}"><td>${esc(p.person.fullName)}</td><td>${s.inningsPitched ?? ''}</td><td>${s.hits ?? ''}</td><td>${s.runs ?? ''}</td><td>${s.earnedRuns ?? ''}</td><td>${s.baseOnBalls ?? ''}</td><td>${s.strikeOuts ?? ''}</td><td>${esc(p.seasonStats?.pitching?.era || '')}</td></tr>`; }).join('')}
      </tbody></table></div>`;
    };
    const state = ls.currentInning ? `${ls.inningState || ''} ${ls.currentInningOrdinal || ''}` : '';
    openSheet(`<p class="eyebrow">Game ${pk} ${state ? '· ' + esc(state) : ''}</p>
      <h2 id="sheet-title" style="margin:6px 0 14px">${esc(at.name)} at ${esc(ht.name)}</h2>
      ${watch ? `<div class="sheet-watch">${watch}</div>` : ''}
      ${lsTbl}
      <div class="section"><h3 style="margin-bottom:8px">Box score</h3>${batters('away')}${pitchers('away')}<div style="height:12px"></div>${batters('home')}${pitchers('home')}</div>
      <p class="note">Live league data. Tap a player for his career page.</p>`);
  } catch (e) {
    openSheet(`<h2 id="sheet-title">Game details unavailable</h2><p class="muted">The box score could not be loaded. Try again in a minute.</p>`);
  }
}

/* ---------- KBO / NPB feed (api/v1, built by scripts/build_feeds.py) ---------- */
const FEED_LG = { kbo: 'KBO', npb: 'NPB' };
function feedCard(lg, g) {
  const started = g.status === 'live' || g.status === 'final';
  const cls = g.status === 'live' ? 'live' : g.status === 'final' ? 'final' : g.status === 'postponed' ? 'final' : 'pre';
  const label = g.status === 'scheduled' ? new Date(g.start_time_utc).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : g.status === 'postponed' ? 'Postponed' : g.inning_display;
  const mine = [g.away.name, g.home.name].some(n => /Samsung Lions|ORIX Buffaloes/i.test(n));
  const win = side => g.status === 'final' && g[side].score > g[side === 'away' ? 'home' : 'away'].score;
  const row = side => { const t = g[side]; return `<div class="trow ${g.status === 'final' ? (win(side) ? 'win' : 'lose') : ''}">${mono(t.code, '#1b2b3d', 'sm')}<span class="tn">${esc(t.name)}</span><span class="sc">${started && t.score >= 0 ? t.score : ''}</span></div>`; };
  const foot = g.status === 'scheduled' ? `${esc(g.away.starter_name)} vs ${esc(g.home.starter_name)}` : esc(g.card_summary);
  const w = g.official_stream_url ? `<a class="watch ${g.status === 'live' ? 'on' : ''}" href="${esc(g.official_stream_url)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>${g.status === 'live' ? 'Watch live' : g.status === 'final' ? 'Watch replay' : 'Watch at first pitch'} · ${lg === 'kbo' ? 'SOOP KBO' : 'Pacific League TV'}</a>` : '';
  return `<div class="gcard"><button class="game ${mine ? 'mine' : ''}" data-feed="${lg}/${esc(g.id)}"><div class="game-head"><span>${FEED_LG[lg]}</span><span class="pill ${cls}">${esc(label)}</span></div>${row('away')}${row('home')}<div class="game-foot">${foot}</div></button>${w}</div>`;
}
async function drawAsia() {
  const box = document.getElementById('asia'); if (!box) return;
  const feeds = await Promise.all(Object.keys(FEED_LG).map(lg => getJSON(`api/v1/${lg}/scoreboard.json?t=${Math.floor(Date.now() / 60000)}`, 60000).then(d => [lg, d]).catch(() => [lg, null])));
  if (!document.body.contains(box)) return;
  const cards = [], off = [];
  for (const [lg, d] of feeds) {
    if (d && d.games.length) d.games.forEach(g => cards.push(feedCard(lg, g)));
    else {
      const o = OPENERS.find(x => x.league === lg);
      off.push(`<div class="card os">${teamLogo(lg + ':' + MY[lg])}<div><b style="font:600 15px var(--fb)">${esc(LEAGUE_NAME[lg])}</b><div class="small muted">${d ? esc(d.season_phase) : 'Feed unavailable'} · ${d && d.season_phase !== 'Offseason' ? 'no games today' : o?.date ? 'opens ' + new Date(o.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : 'opening date TBA'}</div></div></div>`);
    }
  }
  box.innerHTML = (cards.length ? `<div class="games">${cards.join('')}</div>` : '') + (off.length ? `<div class="offseason" ${cards.length ? 'style="margin-top:12px"' : ''}>${off.join('')}</div>` : '');
}
async function openFeedGame(key) {
  const [lg, id] = key.split('/');
  openSheet('<div class="skel" style="height:220px"></div>');
  try {
    const d = await getJSON(`api/v1/${lg}/games/${id}.json?t=${Math.floor(Date.now() / 60000)}`, 60000);
    const g = d.games[0], x = d.game_detail;
    const inn = x.linescore.innings, n = Math.max(9, inn.length), T = x.linescore.totals;
    const cell = (i, side) => { const v = inn[i]?.[side]; return v == null ? '' : v < 0 ? 'x' : v; };
    const ls = `<div class="tbl-wrap card"><table class="ls"><thead><tr><th>Team</th>${Array.from({ length: n }, (_, i) => `<th>${i + 1}</th>`).join('')}<th>R</th><th>H</th><th>E</th></tr></thead><tbody>
      ${['away', 'home'].map(s => `<tr><td>${esc(g[s].code)}</td>${Array.from({ length: n }, (_, i) => `<td>${cell(i, s)}</td>`).join('')}<td><b>${T[s].r < 0 ? '' : T[s].r}</b></td><td>${T[s].h < 0 ? '' : T[s].h}</td><td>${T[s].e < 0 ? '' : T[s].e}</td></tr>`).join('')}</tbody></table></div>`;
    const imp = p => p.is_import ? ' <span class="pill pre" style="font-size:10px;padding:1px 6px">Import</span>' : '';
    const bat = s => x.lineups[s].length ? `<div class="tbl-wrap card"><table><thead><tr><th>${esc(g[s].name)}</th><th>AB</th><th>R</th><th>H</th><th>RBI</th><th>AVG</th></tr></thead><tbody>${x.lineups[s].map(p => `<tr><td>${esc(p.name)} <span class="muted small">${esc(p.pos)}</span>${imp(p)}</td><td>${p.ab}</td><td>${p.r < 0 ? '–' : p.r}</td><td>${p.h}</td><td>${p.rbi < 0 ? '–' : p.rbi}</td><td>${esc(p.avg)}</td></tr>`).join('')}</tbody></table></div>` : '';
    const pit = s => x.pitchers[s].length ? `<div class="tbl-wrap card" style="margin-top:8px"><table><thead><tr><th>Pitcher</th><th>IP</th><th>H</th><th>ER</th><th>BB</th><th>K</th><th>ERA</th></tr></thead><tbody>${x.pitchers[s].map(p => `<tr><td>${esc(p.name)}${p.decision ? ` <b class="small">(${esc(p.decision)})</b>` : ''}${imp(p)}</td><td>${esc(p.ip)}</td><td>${p.h}</td><td>${p.er}</td><td>${p.bb}</td><td>${p.so}</td><td>${esc(p.era)}</td></tr>`).join('')}</tbody></table></div>` : '';
    const plays = x.scoring_plays.length ? `<div class="card" style="padding:12px 14px">${x.scoring_plays.map(p => `<div class="small" style="padding:4px 0"><b>${esc(p.inning)}</b> · ${p.away_score}-${p.home_score} · ${esc(p.summary)}</div>`).join('')}</div>` : '';
    const w = g.official_stream_url ? `<div class="sheet-watch"><a class="watch" href="${esc(g.official_stream_url)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Watch · ${lg === 'kbo' ? 'SOOP KBO' : 'Pacific League TV'}</a></div>` : '';
    openSheet(`<p class="eyebrow">${FEED_LG[lg]} · ${esc(g.inning_display)}</p><h2 id="sheet-title" style="margin:6px 0 14px">${esc(g.away.name)} at ${esc(g.home.name)}</h2>${w}${ls}
      ${plays ? `<div class="section"><h3 style="margin-bottom:8px">Scoring plays</h3>${plays}</div>` : ''}
      ${bat('away') || bat('home') ? `<div class="section"><h3 style="margin-bottom:8px">Box score</h3>${bat('away')}${pit('away')}<div style="height:12px"></div>${bat('home')}${pit('home')}</div>` : '<p class="muted small">The box score appears once the game starts.</p>'}
      <p class="note">Source: ${lg === 'kbo' ? 'koreabaseball.com' : 'npb.jp'}. Import players are flagged.</p>`);
  } catch { openSheet('<h2 id="sheet-title">Game details unavailable</h2><p class="muted">Try again in a minute.</p>'); }
}

/* ---------- sheet ---------- */
const sheet = document.getElementById('sheet');
let lastFocus;
function openSheet(html) {
  if (sheet.hidden) lastFocus = document.activeElement;
  document.getElementById('sheet-body').innerHTML = html;
  sheet.hidden = false;
  sheet.querySelector('.sheet-close').focus();
}
function closeSheet() { sheet.hidden = true; lastFocus?.focus?.(); }
sheet.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

/* ---------- global clicks ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('[data-game]');
  if (g) { openGame(g.dataset.game); return; }
  const fg = e.target.closest('[data-feed]');
  if (fg) { openFeedGame(fg.dataset.feed); return; }
  const tr = e.target.closest('[data-href]');
  if (tr) { if (!sheet.hidden) closeSheet(); location.hash = tr.dataset.href; }
});

/* ---------- views ---------- */
function clubCard(cls, key, rec, sub) {
  const [lg] = key.split(':');
  const headline = (newsState.items || []).find(i => i.key === { lmb: 'sultanes', npb: 'buffaloes', kbo: 'lions' }[lg]);
  return `<a class="club ${cls}" href="#/team/${key.replace(':', '/')}">
    <span class="stripe"></span>
    <div class="club-top">${teamLogo(key)}<div><div class="club-name">${esc(teamName(key))}</div><div class="club-meta">${esc(sub)}</div></div></div>
    <div class="club-stats">
      <div><b>${rec ? rec.w + '-' + rec.l : '—'}</b><span>${SNAP.season} record</span></div>
      <div><b>${rec ? ordinal(rec.rank) : '—'}</b><span>${esc(rec?.league || '')}</span></div>
      <div><b>${rec?.pct != null ? fmt3(rec.pct) : '—'}</b><span>Win pct</span></div>
    </div>
    <div class="club-foot"><span>${headline ? esc(cleanTitle(headline.title).slice(0, 74)) + (cleanTitle(headline.title).length > 74 ? '…' : '') : 'Latest news'}</span><span>${headline ? ago(headline.date) : ''}</span></div>
  </a>`;
}
function daysUntil(d) { return Math.ceil((new Date(d + 'T00:00:00') - new Date()) / 86400000); }

async function viewHome() {
  const lt = lmbTeams()[MY.lmb];
  const sulRec = lt ? { w: lt.w, l: lt.l, pct: lt.pct, rank: lt.rank, league: 'LMB Norte' } : null;
  const orx = npbRecord(MY.npb), lio = kboRecord(MY.kbo);
  const render = () => `
    <p class="eyebrow">Your clubs</p>
    <h1 style="margin:6px 0 14px">Mexico · Japan · Korea</h1>
    <div class="grid g3">
      ${clubCard('sul', 'lmb:562', sulRec, 'Monterrey · LMB Zona Norte')}
      ${clubCard('orx', 'npb:b', orx, 'Osaka · NPB Pacific League')}
      ${clubCard('lio', 'kbo:SS', lio, 'Daegu · KBO League')}
    </div>
    <div class="section"><div class="section-head"><h2>Mexican Pacific League · live</h2><a href="#/scores">All scores →</a></div><div id="home-games"><div class="skel" style="height:120px"></div></div></div>
    <div class="section"><div class="section-head"><h2>Countdown to Opening Day</h2></div>
      <div class="offseason">${OPENERS.map(o => `<div class="card os">${teamLogo(o.league + ':' + MY[o.league])}<div>
        ${o.date ? `<div class="countdown">${daysUntil(o.date)} <span class="small muted" style="font-family:var(--fb)">days</span></div>` : `<div class="countdown" style="font-size:22px">TBA</div>`}
        <div><b style="font:600 14px var(--fb)">${esc(o.label)}${o.date ? ' · ' + new Date(o.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</b></div>
        <div class="small muted">${esc(o.note)}</div></div></div>`).join('')}</div></div>
    <div class="grid g2 section">
      <div><div class="section-head"><h2>Top stories</h2><a href="#/news">More news →</a></div><div class="card pad news-list" id="home-news">${(newsState.items || []).filter(i => ['sultanes', 'buffaloes', 'lions'].includes(i.key)).slice(0, 7).map(newsRow).join('')}</div></div>
      <div><div class="section-head"><h2>Sultanes in the LMP</h2><a href="#/team/lmb/562">Roster →</a></div>
        <div class="card pad">${winterList(8)}</div></div>
    </div>`;
  $main.innerHTML = render();
  loadNews().then(() => { if (currentRoute().view === 'home') { const el = document.getElementById('home-news'); if (el) el.innerHTML = newsState.items.filter(i => ['sultanes', 'buffaloes', 'lions'].includes(i.key)).slice(0, 7).map(newsRow).join(''); document.querySelectorAll('.club').forEach(() => {}); } });
  // games: today, else yesterday
  const box = document.getElementById('home-games');
  try {
    let date = new Date(); let games = await fetchGames(localISO(date));
    let label = 'Today';
    if (!games.length) { date.setDate(date.getDate() - 1); games = await fetchGames(localISO(date)); label = 'Yesterday'; }
    if (!document.body.contains(box)) return;
    games.sort((x, y) => rankGame(y) - rankGame(x));
    box.innerHTML = games.length ? `<p class="small muted" style="margin:0 0 8px">${label} · ${games.length} LMP games</p><div class="strip">${games.slice(0, 12).map(gameCard).join('')}</div>` : '<div class="card empty">No games scheduled today.</div>';
  } catch { box.innerHTML = '<div class="card empty">Live scores are unavailable right now.</div>'; }
}
function rankGame(g) {
  let s = 0; const st = g.status.abstractGameState;
  if (st === 'Live') s += 100; else if (st === 'Preview') s += 50;
  if (/Pacifico/.test(g.teams.home.team.league?.name || '')) s += 20;
  const ids = SULTANES_WINTER_TEAMS(); if (ids.has(g.teams.home.team.id) || ids.has(g.teams.away.team.id)) s += 10;
  return s;
}
function winterList(limit) {
  const list = (SNAP.sultanesWinter || []).slice().sort((a, b) => a.team.localeCompare(b.team));
  if (!list.length) return '<p class="muted">No Sultanes players are on LMP rosters right now.</p>';
  const rows = (limit ? list.slice(0, limit) : list).map(p => `<a class="kv" style="text-decoration:none" href="#/player/lmb/${p.id}"><span><b>${esc(p.name)}</b> <span class="muted small">${esc(p.pos)}</span></span><span class="tcell small">${lmbLogo(p.teamId, 'sm')}${esc(p.team)}</span></a>`).join('');
  return rows + (limit && list.length > limit ? `<p class="note">${list.length - limit} more on the <a href="#/team/lmb/562/winter">Sultanes LMP tab</a>.</p>` : '');
}

async function viewScores(params) {
  const date = params.date || localISO(new Date());
  $main.innerHTML = `<p class="eyebrow">Scoreboard</p><h1 style="margin-top:6px">Scores</h1>
    <div class="datebar"><button aria-label="Previous day" data-d="-1">‹</button><input type="date" value="${date}" aria-label="Date"><button aria-label="Next day" data-d="1">›</button><button class="today">Today</button></div>
    <div class="chips" id="lg-chips"></div><div id="games"><div class="games">${'<div class="skel" style="height:130px"></div>'.repeat(6)}</div></div>
    <div class="section"><h2 style="margin-bottom:10px">KBO · NPB today</h2><div id="asia"><div class="skel" style="height:90px"></div></div>
    <p class="note">Korea and Japan scores come from the app’s data feed (koreabaseball.com, npb.jp), refreshed about every 15 minutes. Mexico scores above are live.</p></div>`;
  drawAsia();
  const go = d => { location.hash = '#/scores?date=' + d; };
  $main.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + Number(b.dataset.d)); go(localISO(d)); });
  $main.querySelector('.today').onclick = () => go(localISO(new Date()));
  $main.querySelector('input[type=date]').onchange = e => e.target.value && go(e.target.value);
  const box = document.getElementById('games');
  try {
    const games = await fetchGames(date);
    if (!document.body.contains(box)) return;
    if (!games.length) { box.innerHTML = '<div class="card empty">No games on this date.</div>'; return; }
    const leagues = [...new Set(games.map(g => shortLeague(g.teams.home.team.league?.name || 'Other')))];
    let sel = 'All';
    const chips = document.getElementById('lg-chips');
    const draw = () => {
      chips.innerHTML = ['All', ...leagues].map(l => `<button class="chip ${l === sel ? 'on' : ''}" data-l="${esc(l)}">${esc(l)}</button>`).join('');
      const list = games.filter(g => sel === 'All' || shortLeague(g.teams.home.team.league?.name || 'Other') === sel).sort((x, y) => rankGame(y) - rankGame(x));
      box.innerHTML = `<div class="games">${list.map(gameCard).join('')}</div>`;
    };
    chips.onclick = e => { const b = e.target.closest('[data-l]'); if (b) { sel = b.dataset.l; draw(); } };
    draw();
    if (date === localISO(new Date()) && games.some(g => g.status.abstractGameState !== 'Final')) {
      clearTimeout(viewScores.t); viewScores.t = setTimeout(() => { if (currentRoute().view === 'scores' && sheet.hidden) viewScores(params); }, 60000);
    }
  } catch { box.innerHTML = '<div class="card empty">Scores are unavailable right now. Check your connection and try again.</div>'; }
}

async function viewNews(params) {
  let sel = params.f || 'mine';
  const filters = [['mine', 'My clubs'], ['all', 'All'], ...Object.entries(NEWS_KEYS).map(([k, v]) => [k, v.label])];
  $main.innerHTML = `<p class="eyebrow">Headlines</p><h1 style="margin:6px 0 12px">News</h1>
    <div class="chips">${filters.map(([k, l]) => `<button class="chip ${k === sel ? 'on' : ''}" data-f="${k}">${esc(l)}</button>`).join('')}</div>
    <div class="card pad news-list" id="news"></div><p class="note" id="news-note"></p>`;
  const draw = () => {
    const items = (newsState.items || []).filter(i => sel === 'all' || (sel === 'mine' ? ['sultanes', 'buffaloes', 'lions'].includes(i.key) : i.key === sel));
    document.getElementById('news').innerHTML = items.length ? items.slice(0, 80).map(newsRow).join('') : '<div class="empty">No stories in the last 30 days.</div>';
    document.getElementById('news-note').textContent = 'Headlines updated ' + new Date(SNAP.generatedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '. Tap a headline to read it on the publisher’s site. Spanish-language stories are marked ES.';
  };
  $main.querySelector('.chips').onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; sel = b.dataset.f; $main.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.f === sel)); draw(); };
  draw();
  await loadNews(); if (currentRoute().view === 'news') draw();
}

function standingsTable(rows, cols, meKey) {
  return `<div class="tbl-wrap card"><table><thead><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(r => `<tr class="${r._key === meKey ? 'me' : ''} click" data-href="#/team/${r._key.replace(':', '/')}">${cols.map((c, i) => `<td>${i === 0 ? `<span class="tcell">${teamLogo(r._key, 'sm')}${esc(c[1](r))}</span>` : c[1](r)}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>`;
}
async function viewStandings(params) {
  const sel = params.l || 'lmb';
  const tabs = [['lmb', 'LMB'], ['npb', 'NPB'], ['kbo', 'KBO'], ['lmp', 'LMP winter']];
  $main.innerHTML = `<p class="eyebrow">${SNAP.season} final regular season</p><h1 style="margin-top:6px">Standings</h1>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === sel}" class="${k === sel ? 'on' : ''}" data-l="${k}">${l}</button>`).join('')}</div><div id="st"></div>`;
  $main.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-l]'); if (b) location.hash = '#/standings?l=' + b.dataset.l; };
  const box = document.getElementById('st');
  if (sel === 'lmb') {
    box.innerHTML = '<div class="grid g2">' + (SNAP.lmb?.divisions || []).map(d => `<div><h2 style="margin-bottom:8px">Zona ${esc(d.name)}</h2>${standingsTable(d.teams.map(t => ({ ...t, _key: 'lmb:' + t.id })), [['Team', r => r.short || r.name], ['W', r => r.w], ['L', r => r.l], ['PCT', r => esc(r.pct)], ['GB', r => esc(r.gb)], ['RS', r => r.rs], ['RA', r => r.ra], ['Strk', r => esc(r.streak || '')]], 'lmb:562')}</div>`).join('') + '</div>';
  } else if (sel === 'npb') {
    const map = {}; Object.entries(SNAP.npb?.teams || {}).forEach(([c, t]) => map[t.name] = c);
    box.innerHTML = '<div class="grid g2">' + [['pacific', 'Pacific League'], ['central', 'Central League']].map(([k, l]) => `<div><h2 style="margin-bottom:8px">${l}</h2>${standingsTable((SNAP.npb?.standings?.[k] || []).map(r => ({ ...r, _key: 'npb:' + map[r.team] })), [['Team', r => NPB_META[map[r.team]]?.short || r.team], ['W', r => r.w], ['L', r => r.l], ['T', r => r.t], ['PCT', r => fmt3(r.pct)], ['GB', r => esc(r.gb)], ['Home', r => esc(r.home)]], 'npb:b')}</div>`).join('') + '</div>';
  } else if (sel === 'kbo') {
    const rows = (SNAP.kbo?.table || []).map(r => ({ ...r, _key: 'kbo:' + KBO_BY_UPPER[r.TEAM] }));
    const ts = Object.fromEntries((SNAP.kbo?.teamStats || []).map(r => [r.TEAM, r]));
    box.innerHTML = standingsTable(rows, [['Team', r => KBO_META[KBO_BY_UPPER[r.TEAM]]?.name || r.TEAM], ['W', r => r.W], ['L', r => r.L], ['D', r => r.D], ['PCT', r => fmt3(r.PCT)], ['GB', r => r.GB === 0 ? '—' : r.GB], ['Strk', r => esc(r.STREAK)], ['AVG', r => fmt3(ts[r.TEAM]?.AVG)], ['ERA', r => fmt2(ts[r.TEAM]?.ERA)], ['HR', r => num(ts[r.TEAM]?.HR)]], 'kbo:SS')
      + '<p class="note">Regular-season order by winning percentage. Draws (D) don’t count toward winning percentage in the KBO.</p>';
  } else {
    box.innerHTML = '<div class="skel" style="height:300px"></div>';
    try {
      const d = await getJSON(`${API}/standings?leagueId=132&season=${SNAP.season}&standingsTypes=regularSeason&hydrate=team`, 120000);
      const rows = d.records.flatMap(r => r.teamRecords).map(t => ({ ...t, _key: 'win:' + t.team.id }));
      box.innerHTML = `<h2 style="margin-bottom:8px">Liga Mexicana del Pacífico ${SNAP.season}–${String(SNAP.season + 1).slice(2)}</h2><div class="tbl-wrap card"><table><thead><tr><th>Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>Strk</th><th>RS</th><th>RA</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td><span class="tcell">${lmbLogo(r.team.id, 'sm')}${esc(r.team.teamName || r.team.name)}</span></td><td>${r.wins}</td><td>${r.losses}</td><td>${esc(r.winningPercentage)}</td><td>${esc(r.gamesBack)}</td><td>${esc(r.streak?.streakCode || '')}</td><td>${r.runsScored ?? ''}</td><td>${r.runsAllowed ?? ''}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">Live from the MLB Stats API. The LMP is Mexico’s winter league; many Sultanes players play here in the offseason.</p>`;
    } catch { box.innerHTML = '<div class="card empty">LMP standings are unavailable right now.</div>'; }
  }
}

function leaderBox(title, list, val) {
  return `<div class="card pad leader"><h3>${esc(title)}</h3><ol>${list.map((p, i) => `<li><a href="${pHref(p)}" style="text-decoration:none;display:flex;gap:8px;align-items:center;min-width:0"><span class="muted small" style="width:14px">${i + 1}</span>${teamLogo(p.team, 'sm')}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span></a><span class="v">${val(p)}</span></li>`).join('')}</ol></div>`;
}
function leaders(league) {
  const ps = players().filter(p => p.league === league);
  const top = (arr, f, asc, filter) => arr.filter(filter).sort((a, b) => asc ? f(a) - f(b) : f(b) - f(a)).slice(0, 5);
  if (league === 'lmb') {
    const B = ps.filter(p => p.bat), P = ps.filter(p => p.pit);
    return [
      leaderBox('Batting average', top(B, p => +p.bat.avg, false, p => p.bat.plateAppearances >= 250), p => esc(p.bat.avg)),
      leaderBox('Home runs', top(B, p => p.bat.homeRuns, false, () => true), p => p.bat.homeRuns),
      leaderBox('RBI', top(B, p => p.bat.rbi, false, () => true), p => p.bat.rbi),
      leaderBox('ERA', top(P, p => +p.pit.era, true, p => parseFloat(p.pit.inningsPitched) >= 75), p => esc(p.pit.era)),
      leaderBox('Strikeouts', top(P, p => p.pit.strikeOuts, false, () => true), p => p.pit.strikeOuts),
      leaderBox('Saves', top(P, p => p.pit.saves, false, () => true), p => p.pit.saves),
    ].join('');
  }
  if (league === 'npb') {
    const B = ps.filter(p => p.bat), P = ps.filter(p => p.pit);
    return [
      leaderBox('Batting average', top(B, p => p.bat.AVG, false, p => p.bat.PA >= 443), p => fmt3(p.bat.AVG)),
      leaderBox('Home runs', top(B, p => p.bat.HR, false, () => true), p => p.bat.HR),
      leaderBox('RBI', top(B, p => p.bat.RBI, false, () => true), p => p.bat.RBI),
      leaderBox('ERA', top(P, p => p.pit.ERA, true, p => parseFloat(p.pit.IP) >= 143), p => fmt2(p.pit.ERA)),
      leaderBox('Strikeouts', top(P, p => p.pit.SO, false, () => true), p => p.pit.SO),
      leaderBox('Saves', top(P, p => p.pit.SV, false, () => true), p => p.pit.SV),
    ].join('');
  }
  const BL = (SNAP.kbo?.battingLeaders || []).map(r => players().find(p => p.league === 'kbo' && p.id === r.pcode)).filter(Boolean);
  const PL = (SNAP.kbo?.pitchingLeaders || []).map(r => players().find(p => p.league === 'kbo' && p.id === r.pcode)).filter(Boolean);
  const B = ps.filter(p => p.bat), P = ps.filter(p => p.pit);
  return [
    leaderBox('Batting average', BL.slice(0, 5), p => fmt3(p.bat.AVG)),
    leaderBox('Home runs', top(B, p => p.bat.HR, false, () => true), p => p.bat.HR),
    leaderBox('RBI', top(B, p => p.bat.RBI, false, () => true), p => p.bat.RBI),
    leaderBox('ERA', PL.filter(p => p.pit).slice(0, 5), p => fmt2(p.pit.ERA)),
    leaderBox('Wins', top(P, p => p.pit.W, false, () => true), p => p.pit.W),
    leaderBox('Saves', top(P, p => p.pit.SV, false, () => true), p => p.pit.SV),
  ].join('');
}
function viewPlayers(params) {
  const lg = params.l || 'all';
  const q0 = params.q || '';
  $main.innerHTML = `<p class="eyebrow">LMB · NPB · KBO</p><h1 style="margin-top:6px">Players</h1>
    <div class="search"><input type="search" placeholder="Search ${players().length.toLocaleString()} players by name or team" value="${esc(q0)}" aria-label="Search players" autocomplete="off"></div>
    <div class="chips">${[['all', 'All leagues'], ['lmb', 'LMB'], ['npb', 'NPB'], ['kbo', 'KBO']].map(([k, l]) => `<button class="chip ${k === lg ? 'on' : ''}" data-l="${k}">${l}</button>`).join('')}</div>
    <div id="pres"></div>`;
  const input = $main.querySelector('input');
  let cur = lg;
  const draw = () => {
    const q = input.value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const box = document.getElementById('pres');
    if (!q) {
      const sets = cur === 'all' ? ['lmb', 'npb', 'kbo'] : [cur];
      box.innerHTML = sets.map(l => `<div class="section"><div class="section-head"><h2>${LEAGUE_NAME[l]} leaders · ${SNAP.season}</h2></div><div class="leader-grid">${leaders(l)}</div></div>`).join('');
      return;
    }
    const res = players().filter(p => (cur === 'all' || p.league === cur) && q.split(/\s+/).every(w => p.q.includes(w))).slice(0, 60);
    box.innerHTML = res.length ? `<div class="plist">${res.map(playerRow).join('')}</div>` : '<div class="card empty">No players match that search.</div>';
  };
  input.oninput = () => { draw(); history.replaceState(null, '', `#/players?l=${cur}&q=${encodeURIComponent(input.value)}`); };
  $main.querySelector('.chips').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; cur = b.dataset.l; $main.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.l === cur)); draw(); };
  draw();
  if (matchMedia('(min-width:900px)').matches) input.focus();
}
function playerRow(p) {
  const badge = p.league === 'lmb' ? `<span class="num"><img src="${headshot(p.id)}" alt="" loading="lazy"></span>` : `<span class="num">${esc(p.no || p.pos || '·')}</span>`;
  return `<a class="prow" href="${pHref(p)}">${badge}<span style="min-width:0"><div class="pn">${esc(p.name)}</div><div class="pm">${esc(p.pos)} · ${esc(teamName(p.team, true) || teamName(p.team))}</div></span><span class="pline">${esc(statSummary(p))}</span></a>`;
}

/* ---------- team hub ---------- */
const HERO_BG = { 'lmb:562': 'linear-gradient(135deg,#0b2b5c,#14408a)', 'npb:b': 'linear-gradient(135deg,#0a1a3a,#1b2f5c)', 'kbo:SS': 'linear-gradient(135deg,#053a7d,#074ca1)' };
const NEWS_FOR = { 'lmb:562': 'sultanes', 'npb:b': 'buffaloes', 'kbo:SS': 'lions' };
function sortableTable(id, cols, rows, defSort, desc = true) {
  const state = { k: defSort, desc };
  const render = () => {
    const c = cols.find(c => c.k === state.k);
    const sorted = rows.slice().sort((a, b) => { const va = c.v(a), vb = c.v(b); const na = parseFloat(va), nb = parseFloat(vb); const r = (isNaN(na) || isNaN(nb)) ? String(va).localeCompare(String(vb)) : na - nb; return state.desc ? -r : r; });
    return `<table><thead><tr>${cols.map(c => `<th class="sortable ${c.k === state.k ? 'sorted' : ''}" data-k="${c.k}" scope="col">${c.l}${c.k === state.k ? (state.desc ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>
      ${sorted.map(r => `<tr class="click" data-href="${r._href}">${cols.map(c => `<td>${c.f ? c.f(r) : esc(c.v(r) ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  };
  setTimeout(() => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = render();
    el.addEventListener('click', e => { const th = e.target.closest('th[data-k]'); if (!th) return; e.stopPropagation(); state.desc = state.k === th.dataset.k ? !state.desc : th.dataset.k !== 'name'; state.k = th.dataset.k; el.innerHTML = render(); });
  });
  return `<div class="tbl-wrap card" id="${id}"></div>`;
}
function teamStatTables(key) {
  const ps = players().filter(p => p.team === key);
  const B = ps.filter(p => p.bat && (p.league !== 'npb' || p.bat.PA > 0)).map(p => ({ ...p, _href: pHref(p) }));
  const P = ps.filter(p => p.pit).map(p => ({ ...p, _href: pHref(p) }));
  const nm = { k: 'name', l: 'Player', v: r => r.name, f: r => esc(r.name) };
  const [lg] = key.split(':');
  let bc, pc;
  if (lg === 'lmb') {
    bc = [nm, { k: 'g', l: 'G', v: r => r.bat.gamesPlayed }, { k: 'pa', l: 'PA', v: r => r.bat.plateAppearances }, { k: 'avg', l: 'AVG', v: r => r.bat.avg }, { k: 'hr', l: 'HR', v: r => r.bat.homeRuns }, { k: 'rbi', l: 'RBI', v: r => r.bat.rbi }, { k: 'sb', l: 'SB', v: r => r.bat.stolenBases }, { k: 'obp', l: 'OBP', v: r => r.bat.obp }, { k: 'ops', l: 'OPS', v: r => r.bat.ops }];
    pc = [nm, { k: 'g', l: 'G', v: r => r.pit.gamesPlayed }, { k: 'gs', l: 'GS', v: r => r.pit.gamesStarted }, { k: 'w', l: 'W', v: r => r.pit.wins }, { k: 'l', l: 'L', v: r => r.pit.losses }, { k: 'sv', l: 'SV', v: r => r.pit.saves }, { k: 'ip', l: 'IP', v: r => r.pit.inningsPitched }, { k: 'so', l: 'SO', v: r => r.pit.strikeOuts }, { k: 'era', l: 'ERA', v: r => r.pit.era }, { k: 'whip', l: 'WHIP', v: r => r.pit.whip }];
  } else if (lg === 'npb') {
    bc = [nm, { k: 'g', l: 'G', v: r => r.bat.G }, { k: 'pa', l: 'PA', v: r => r.bat.PA }, { k: 'avg', l: 'AVG', v: r => r.bat.AVG, f: r => fmt3(r.bat.AVG) }, { k: 'hr', l: 'HR', v: r => r.bat.HR }, { k: 'rbi', l: 'RBI', v: r => r.bat.RBI }, { k: 'sb', l: 'SB', v: r => r.bat.SB }, { k: 'obp', l: 'OBP', v: r => r.bat.OBP, f: r => fmt3(r.bat.OBP) }, { k: 'slg', l: 'SLG', v: r => r.bat.SLG, f: r => fmt3(r.bat.SLG) }];
    pc = [nm, { k: 'g', l: 'G', v: r => r.pit.G }, { k: 'w', l: 'W', v: r => r.pit.W }, { k: 'l', l: 'L', v: r => r.pit.L }, { k: 'sv', l: 'SV', v: r => r.pit.SV }, { k: 'hld', l: 'HLD', v: r => r.pit.HLD }, { k: 'ip', l: 'IP', v: r => r.pit.IP }, { k: 'so', l: 'SO', v: r => r.pit.SO }, { k: 'era', l: 'ERA', v: r => r.pit.ERA, f: r => fmt2(r.pit.ERA) }];
  } else {
    bc = [nm, { k: 'g', l: 'G', v: r => r.bat.G }, { k: 'pa', l: 'PA', v: r => r.bat.PA }, { k: 'avg', l: 'AVG', v: r => r.bat.AVG, f: r => fmt3(r.bat.AVG) }, { k: 'h', l: 'H', v: r => r.bat.H }, { k: 'hr', l: 'HR', v: r => r.bat.HR }, { k: 'rbi', l: 'RBI', v: r => r.bat.RBI }, { k: 'sb', l: 'SB', v: r => r.bat.SB }];
    pc = [nm, { k: 'g', l: 'G', v: r => r.pit.G }, { k: 'w', l: 'W', v: r => r.pit.W }, { k: 'l', l: 'L', v: r => r.pit.L }, { k: 'sv', l: 'SV', v: r => r.pit.SV }, { k: 'hld', l: 'HLD', v: r => r.pit.HLD }, { k: 'ip', l: 'IP', v: r => r.pit.IP }, { k: 'era', l: 'ERA', v: r => r.pit.ERA, f: r => fmt2(r.pit.ERA) }];
  }
  return `<h2 style="margin-bottom:8px">Batting</h2>${sortableTable('tb-bat', bc, B, 'pa')}
    <h2 style="margin:20px 0 8px">Pitching</h2>${sortableTable('tb-pit', pc, P, 'ip')}
    <p class="note">${lg === 'kbo' ? 'KBO’s English site lists up to 20 batters and 20 pitchers per team.' : lg === 'npb' ? 'NPB first-team (ichi-gun) stats. Tap a column to sort.' : 'Tap a column to sort.'} ${SNAP.season} regular season.</p>`;
}
function rosterView(key) {
  const [lg, code] = key.split(':');
  if (lg === 'npb') {
    const t = SNAP.npb.teams[code];
    const mgr = t.roster.find(r => r.group === 'Manager');
    const groups = ['Pitchers', 'Catchers', 'Infielders', 'Outfielders'];
    const ps = players().filter(p => p.team === key);
    return (mgr ? `<p class="muted" style="margin-top:0">Manager: <b style="color:var(--text)">${esc(mgr.name)}</b></p>` : '') + groups.map(g => {
      const list = ps.filter(p => p.roster.group === g);
      const main = list.filter(p => !p.roster.developmental), dev = list.filter(p => p.roster.developmental);
      return `<div class="roster-group"><h3>${g} <span class="muted small">${main.length}</span></h3><div class="plist">${main.map(playerRow).join('')}</div>
        ${dev.length ? `<p class="small muted" style="margin:10px 0 6px">Developmental (ikusei) players</p><div class="plist">${dev.map(playerRow).join('')}</div>` : ''}</div>`;
    }).join('');
  }
  const ps = players().filter(p => p.team === key);
  const P = ps.filter(p => p.pos === 'P'), H = ps.filter(p => p.pos !== 'P');
  return `<div class="roster-group"><h3>Position players <span class="muted small">${H.length}</span></h3><div class="plist">${H.map(playerRow).join('')}</div></div>
    <div class="roster-group"><h3>Pitchers <span class="muted small">${P.length}</span></h3><div class="plist">${P.map(playerRow).join('')}</div></div>
    <p class="note">Players who appeared for the club in ${SNAP.season}.${lg === 'kbo' ? ' KBO listings come from its English stats pages.' : ''}</p>`;
}
async function viewTeam(params, parts) {
  const [lg, code, tab0] = parts;
  const key = lg + ':' + code;
  const name = teamName(key);
  if (!name) { $main.innerHTML = '<div class="card empty">Team not found.</div>'; return; }
  let rec, sub, meta;
  if (lg === 'lmb') { const t = lmbTeams()[code]; rec = t && { w: t.w, l: t.l, pct: t.pct, rank: t.rank, league: 'Zona ' + t.division, gb: t.gb }; sub = `LMB · Zona ${t?.division || ''}`; }
  if (lg === 'npb') { rec = npbRecord(code); sub = `NPB · ${rec?.league || ''} · ${NPB_META[code]?.city || ''}`; }
  if (lg === 'kbo') { rec = kboRecord(code); sub = `KBO League · ${KBO_META[code]?.city || ''}`; }
  const bg = HERO_BG[key] || `linear-gradient(135deg,${lg === 'npb' ? NPB_META[code].color : lg === 'kbo' ? KBO_META[code].color : '#1b2b3d'},#1b2b3d)`;
  const tabs = [['overview', 'Overview'], ['roster', 'Roster'], ['stats', 'Stats'], ...(key === 'lmb:562' ? [['winter', 'LMP winter']] : []), ...(lg === 'lmb' ? [['schedule', 'Schedule']] : []), ['news', 'News']];
  const tab = tabs.some(t => t[0] === tab0) ? tab0 : 'overview';
  $main.innerHTML = `<button class="back" onclick="history.length>1?history.back():location.hash='#/home'">‹ Back</button>
    <section class="hero" style="background:${bg}">
      <div class="hero-row">${teamLogo(key, 'lg')}<div><h1>${esc(name)}</h1><div class="sub">${esc(sub)}</div></div></div>
      <div class="hero-stats"><div><b>${rec ? rec.w + '-' + rec.l + (rec.t ? '-' + rec.t : '') : '—'}</b><span>${SNAP.season} record</span></div><div><b>${rec ? ordinal(rec.rank) : '—'}</b><span>${esc(rec?.league || '')}</span></div><div><b>${rec ? fmt3(rec.pct) : '—'}</b><span>Win pct</span></div><div><b>${rec?.gb != null && rec.gb !== '-' && rec.gb !== '--' && rec.gb !== 0 ? esc(rec.gb) : '—'}</b><span>Games back</span></div></div>
    </section>
    <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-t="${k}">${l}</button>`).join('')}</div>
    <div id="tab"></div>`;
  $main.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-t]'); if (b) location.hash = `#/team/${lg}/${code}/${b.dataset.t}`; };
  const box = document.getElementById('tab');
  const nk = NEWS_FOR[key];
  if (tab === 'overview') {
    const ps = players().filter(p => p.team === key);
    const topBat = ps.filter(p => p.bat).sort((a, b) => hrOf(b) - hrOf(a)).slice(0, 4);
    const topPit = ps.filter(p => p.pit).sort((a, b) => soOf(b) - soOf(a)).slice(0, 4);
    const opener = OPENERS.find(o => o.league === lg);
    box.innerHTML = `<div class="grid g2">
      <div class="card pad"><h3 style="margin-bottom:6px">Next season</h3><div class="kv"><span>League</span><b>${esc(LEAGUE_NAME[lg])}</b></div><div class="kv"><span>Opening Day</span><b>${opener?.date ? new Date(opener.date + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }) : 'TBA'}</b></div>${key === 'lmb:562' ? '<div class="kv"><span>First series</span><b>at Rieleros, Apr 16</b></div><div class="kv"><span>Home opener</span><b>vs Guerreros, Apr 20</b></div><div class="kv"><span>Ballpark</span><b>Walmart Park</b></div>' : ''}${key === 'npb:b' ? '<div class="kv"><span>Ballpark</span><b>Kyocera Dome Osaka</b></div>' : ''}${key === 'kbo:SS' ? '<div class="kv"><span>Ballpark</span><b>Daegu Samsung Lions Park</b></div>' : ''}</div>
      <div class="card pad"><h3 style="margin-bottom:6px">Team leaders · ${SNAP.season}</h3>${topBat.map(p => `<a class="kv" style="text-decoration:none" href="${pHref(p)}"><span>${esc(p.name)}</span><span class="muted small">${esc(statSummary(p))}</span></a>`).join('')}${topPit.map(p => `<a class="kv" style="text-decoration:none" href="${pHref(p)}"><span>${esc(p.name)}</span><span class="muted small">${esc(statSummary(p))}</span></a>`).join('')}</div>
    </div>
    ${nk ? `<div class="section"><div class="section-head"><h2>Latest news</h2><a href="#/team/${lg}/${code}/news">All →</a></div><div class="card pad news-list" id="tnews"></div></div>` : ''}`;
    if (nk) { const draw = () => { const el = document.getElementById('tnews'); if (el) el.innerHTML = (newsState.items || []).filter(i => i.key === nk).slice(0, 6).map(newsRow).join('') || '<div class="empty">No recent stories.</div>'; }; draw(); loadNews().then(draw); }
  } else if (tab === 'roster') box.innerHTML = rosterView(key);
  else if (tab === 'stats') box.innerHTML = teamStatTables(key);
  else if (tab === 'winter') box.innerHTML = `<div class="card pad">${winterList(0)}</div><p class="note">Sultanes players now with Mexican Pacific League (LMP) clubs. Tap a player for his stats.</p>`;
  else if (tab === 'news') {
    const k = nk || lg;
    const draw = () => { box.innerHTML = `<div class="card pad news-list">${(newsState.items || []).filter(i => i.key === k).slice(0, 40).map(newsRow).join('') || '<div class="empty">No recent stories.</div>'}</div>${!nk ? `<p class="note">Showing ${esc(LEAGUE_NAME[lg])} news.</p>` : ''}`; };
    draw(); loadNews().then(() => currentRoute().view === 'team' && draw());
  } else if (tab === 'schedule') {
    box.innerHTML = '<div class="skel" style="height:260px"></div>';
    try {
      let d = await getJSON(`${API}/schedule?sportId=23&teamId=${code}&season=${SNAP.season + 1}&gameType=R&hydrate=team`, 600000);
      let season = SNAP.season + 1;
      if (!d.totalGames) { d = await getJSON(`${API}/schedule?sportId=23&teamId=${code}&season=${SNAP.season}&hydrate=team`, 600000); season = SNAP.season; }
      const games = d.dates.flatMap(x => x.games);
      const list = season === SNAP.season ? games.slice(-20).reverse() : games.slice(0, 30);
      box.innerHTML = `<p class="small muted">${season === SNAP.season ? `The ${SNAP.season + 1} schedule isn’t in the data feed yet. Showing the last 20 games of ${SNAP.season}.` : `${season} schedule`}</p>
        <div class="tbl-wrap card"><table><thead><tr><th>Date</th><th>Opponent</th><th>Result</th></tr></thead><tbody>${list.map(g => {
          const home = String(g.teams.home.team.id) === code; const me = home ? g.teams.home : g.teams.away; const op = home ? g.teams.away : g.teams.home;
          const fin = g.status.abstractGameState === 'Final' && me.score != null;
          return `<tr class="click" data-game="${g.gamePk}"><td>${new Date(g.gameDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</td><td style="text-align:left"><span class="tcell">${home ? 'vs' : '@'} ${lmbLogo(op.team.id, 'sm')}${esc(op.team.teamName || op.team.name)}</span></td><td>${fin ? `<b style="color:${me.isWinner ? 'var(--ok)' : 'var(--live)'}">${me.isWinner ? 'W' : 'L'}</b> ${me.score}-${op.score}` : esc(g.status.detailedState)}</td></tr>`;
        }).join('')}</tbody></table></div>`;
    } catch { box.innerHTML = '<div class="card empty">Schedule unavailable right now.</div>'; }
  }
}
const hrOf = p => +(p.bat?.homeRuns ?? p.bat?.HR ?? 0) * 10 + +(p.bat?.rbi ?? p.bat?.RBI ?? 0) / 100;
const soOf = p => +(p.pit?.strikeOuts ?? p.pit?.SO ?? p.pit?.W ?? 0);

/* ---------- player page ---------- */
async function viewPlayer(params, parts) {
  const [lg, rawId] = parts; const id = decodeURIComponent(rawId || '');
  const p = players().find(x => x.league === lg && x.id === id);
  const back = `<button class="back" onclick="history.length>1?history.back():location.hash='#/players'">‹ Back</button>`;
  if (lg === 'lmb') return viewLmbPlayer(id, p, back);
  if (!p) { $main.innerHTML = back + '<div class="card empty">Player not found.</div>'; return; }
  const bg = lg === 'npb' ? (HERO_BG[p.team] || `linear-gradient(135deg,${NPB_META[p.team.split(':')[1]].color},#1b2b3d)`) : (HERO_BG[p.team] || `linear-gradient(135deg,${KBO_META[p.team.split(':')[1]].color},#1b2b3d)`);
  const r = p.roster || {};
  const isP = p.pos === 'P';
  let bio = '', line = '', ext = '';
  if (lg === 'npb') {
    bio = `<div class="bio" style="color:#fff">${[['Number', r.no], ['Position', ({ P: 'Pitcher', C: 'Catcher', IF: 'Infielder', OF: 'Outfielder' })[p.pos]], ['Born', r.born], ['Bats / Throws', `${r.bats || '—'} / ${r.throws || '—'}`], ['Height', r.ht ? r.ht + ' cm (' + cmToFt(r.ht) + ')' : '—'], ['Weight', r.wt ? r.wt + ' kg (' + Math.round(r.wt * 2.2046) + ' lb)' : '—'], ['Roster', r.developmental ? 'Developmental' : 'Registered']].map(([k, v]) => `<div><span style="color:rgba(255,255,255,.7)">${k}</span><b>${esc(v || '—')}</b></div>`).join('')}</div>`;
    ext = r.url;
  } else ext = (p.bat || p.pit)?.url;
  const tiles = [];
  if (p.bat && (lg !== 'npb' || p.bat.PA > 0)) { const b = p.bat; tiles.push(['AVG', fmt3(b.AVG)], ['HR', b.HR], ['RBI', b.RBI], ['H', b.H], ['SB', b.SB], ['G', b.G]); if (lg === 'npb') tiles.splice(4, 0, ['OBP', fmt3(b.OBP)], ['SLG', fmt3(b.SLG)]); }
  const ptiles = [];
  if (p.pit) { const s = p.pit; ptiles.push(['ERA', fmt2(s.ERA)], ['W-L', `${s.W}-${s.L}`], ['IP', s.IP], ['SO', s.SO ?? '—'], ['SV', s.SV], ['HLD', s.HLD], ['G', s.G]); }
  const tileHtml = arr => `<div class="statline">${arr.map(([k, v]) => `<div><b>${esc(v ?? '—')}</b><span>${k}</span></div>`).join('')}</div>`;
  line = (isP ? [ptiles, tiles] : [tiles, ptiles]).filter(a => a.length).map((a, i) => `<h3 style="margin-top:18px">${SNAP.season} ${a === ptiles ? 'pitching' : 'batting'}</h3>${tileHtml(a)}`).join('') || `<p class="muted" style="margin-top:16px">No ${SNAP.season} first-team stats.</p>`;
  $main.innerHTML = `${back}<section class="hero" style="background:${bg}">
      <div class="hero-row">${teamLogo(p.team, 'lg')}<div><p class="eyebrow" style="color:rgba(255,255,255,.7)">${esc(teamName(p.team))}</p><h1>${esc(p.name)}</h1><div class="sub">${esc(LEAGUE_NAME[lg])}${p.pos ? ' · ' + esc(p.pos) : ''}</div></div></div>${bio}</section>
    ${line}
    <div class="row" style="margin-top:18px">${ext ? `<a class="btn dark" href="${esc(ext)}" target="_blank" rel="noopener">Official ${lg.toUpperCase()} profile ↗</a>` : ''}<a class="btn" href="#/team/${p.team.replace(':', '/')}/roster">Team roster</a></div>
    <p class="note">${lg === 'npb' ? 'Bio and stats from NPB.jp (English).' : 'Stats from the KBO’s official English site.'} Career history is on the official profile.</p>`;
}
const cmToFt = cm => { const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)}′${i % 12}″`; };
async function viewLmbPlayer(id, p, back) {
  $main.innerHTML = back + '<div class="skel" style="height:200px"></div><div class="skel" style="height:300px;margin-top:14px"></div>';
  try {
    const pp = (await getJSON(`${API}/people/${id}?hydrate=currentTeam`, 600000)).people[0];
    const isP = pp.primaryPosition?.code === '1';
    const groups = isP ? ['pitching', 'hitting'] : ['hitting', 'pitching'];
    const scopes = ['sportId=23', 'leagueListId=win_all'];
    const res = await Promise.all(groups.flatMap(g => scopes.map(s => getJSON(`${API}/people/${id}/stats?stats=yearByYear&group=${g}&${s}`, 600000).then(d => ({ g, splits: (d.stats?.[0]?.splits || []) })).catch(() => ({ g, splits: [] })))));
    const by = { hitting: [], pitching: [] };
    res.forEach(r => by[r.g].push(...r.splits.filter(s => s.team && MEX_LEAGUES.has(s.league?.id))));
    Object.values(by).forEach(a => a.sort((x, y) => (y.season - x.season) || String(x.league?.name).localeCompare(String(y.league?.name))));
    const teamKey = p?.team || 'lmb:562';
    const bg = HERO_BG[teamKey] || 'linear-gradient(135deg,#1b2b3d,#0d1b2a)';
    const age = pp.currentAge ? pp.currentAge : '';
    const cur = pp.currentTeam;
    const season = by[groups[0]].find(s => s.league?.id === 125 && String(s.season) === String(SNAP.season));
    const tiles = season ? (isP ? [['ERA', season.stat.era], ['W-L', season.stat.wins + '-' + season.stat.losses], ['IP', season.stat.inningsPitched], ['SO', season.stat.strikeOuts], ['WHIP', season.stat.whip], ['SV', season.stat.saves]] : [['AVG', season.stat.avg], ['HR', season.stat.homeRuns], ['RBI', season.stat.rbi], ['OPS', season.stat.ops], ['SB', season.stat.stolenBases], ['G', season.stat.gamesPlayed]]) : [];
    const ybyTable = g => {
      const rows = by[g]; if (!rows.length) return '';
      const cols = g === 'hitting' ? [['G', 'gamesPlayed'], ['PA', 'plateAppearances'], ['AVG', 'avg'], ['HR', 'homeRuns'], ['RBI', 'rbi'], ['SB', 'stolenBases'], ['OBP', 'obp'], ['OPS', 'ops']] : [['G', 'gamesPlayed'], ['GS', 'gamesStarted'], ['W', 'wins'], ['L', 'losses'], ['SV', 'saves'], ['IP', 'inningsPitched'], ['SO', 'strikeOuts'], ['ERA', 'era'], ['WHIP', 'whip']];
      return `<h2 style="margin:22px 0 8px">Career ${g === 'hitting' ? 'batting' : 'pitching'}</h2><div class="tbl-wrap card"><table><thead><tr><th>Year</th><th style="text-align:left">Team</th><th style="text-align:left">League</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr></thead><tbody>
        ${rows.map(s => `<tr class="${s.league?.id === 125 ? '' : ''}"><td>${s.season}</td><td style="text-align:left">${esc(s.team.name)}</td><td style="text-align:left" class="muted">${esc(shortLeague(s.league?.name || s.sport?.abbreviation || ''))}</td>${cols.map(c => `<td>${esc(s.stat[c[1]] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    };
    $main.innerHTML = `${back}<section class="hero" style="background:${bg}">
      <div class="hero-row"><img class="headshot" src="${headshot(id)}" alt="${esc(pp.fullName)}"><div>
        <p class="eyebrow" style="color:rgba(255,255,255,.7)">${esc(p ? teamName(p.team) : (cur?.name || ''))}</p><h1>${esc(pp.fullName)}${pp.primaryNumber ? ` <span style="opacity:.6">#${esc(pp.primaryNumber)}</span>` : ''}</h1>
        <div class="sub">${esc(pp.primaryPosition?.name || '')}${cur && (!p || String(cur.id) !== p.team.split(':')[1]) ? ` · Now with ${esc(cur.name)}` : ''}</div></div></div>
      <div class="bio" style="color:#fff">${[['Age', age], ['Born', pp.birthDate ? new Date(pp.birthDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : ''], ['From', [pp.birthCity, pp.birthCountry].filter(Boolean).join(', ')], ['Bats / Throws', `${pp.batSide?.code || '—'} / ${pp.pitchHand?.code || '—'}`], ['Height', pp.height], ['Weight', pp.weight ? pp.weight + ' lb' : '']].map(([k, v]) => `<div><span style="color:rgba(255,255,255,.7)">${k}</span><b>${esc(v || '—')}</b></div>`).join('')}</div>
    </section>
    ${tiles.length ? `<h3 style="margin-top:18px">${SNAP.season} LMB ${isP ? 'pitching' : 'batting'}</h3><div class="statline">${tiles.map(([k, v]) => `<div><b>${esc(v ?? '—')}</b><span>${k}</span></div>`).join('')}</div>` : ''}
    ${groups.map(ybyTable).join('') || '<p class="muted">No career stats available.</p>'}
    <p class="note">Mexican career only: LMB and LMP (Mexican Pacific League).</p>`;
  } catch {
    $main.innerHTML = back + '<div class="card empty">This player page could not be loaded. Check your connection and try again.</div>';
  }
}

/* ---------- watch ---------- */
async function viewWatch() {
  const card = (logoKey, title, sub, rows) => `<div class="card pad wcard"><div class="row" style="gap:12px;align-items:center;margin-bottom:10px">${teamLogo(logoKey)}<div><h2 style="margin:0">${esc(title)}</h2><div class="small muted">${esc(sub)}</div></div></div>${rows.map(r => `<a class="kv wrow" href="${esc(r.url)}" target="_blank" rel="noopener"><span><b>${esc(r.name)}</b><span class="small muted" style="display:block">${esc(r.what)}</span></span><span class="wcost">${esc(r.cost)} ›</span></a>`).join('')}</div>`;
  $main.innerHTML = `<p class="eyebrow">Live video</p><h1 style="margin:6px 0 6px">Watch</h1>
    <p class="muted" style="margin:0 0 14px">Tap a game to open its official live stream. Streams play in the broadcaster’s app or site.</p>
    <div class="section" style="margin-top:0"><div class="section-head"><h2>Mexican Pacific League · today</h2><a href="#/scores">All scores →</a></div><div id="watch-games"><div class="skel" style="height:120px"></div></div></div>
    <div class="grid g3 section">
      ${card('lmb:562', 'Sultanes · LMB', 'Season starts April 15, 2027', [
        { name: 'LMB TV', what: 'Official LMB streaming service. Every Sultanes game, live and on demand.', cost: 'Paid', url: STREAMS.lmbtv },
        { name: 'MLB.TV', what: 'Carries Mexican Pacific League games now, where many Sultanes play in winter.', cost: 'Paid', url: 'https://www.mlb.com/live-stream-games/subscribe' },
      ])}
      ${card('npb:b', 'Buffaloes · NPB', 'Season starts March 26, 2027', [
        { name: 'Pacific League TV', what: 'Official stream for all 6 Pacific League clubs, including every Orix game. English site.', cost: 'About $11/mo', url: STREAMS.pltv },
      ])}
      ${card('kbo:SS', 'Lions · KBO', '2027 schedule not yet released', [
        { name: 'SOOP · KBO Global', what: 'Official international stream. Every KBO game, live and replay, free outside Korea.', cost: 'Free', url: STREAMS.soop },
      ])}
    </div>
    <p class="note">Sources: <a href="https://www.debate.com.mx/deportes/lmp-donde-y-a-que-hora-ver-en-vivo-el-duelo-entre-algodoneros-y-jaguares-20261112-0145.html" target="_blank" rel="noopener">Debate (LMP on MLB.TV)</a>, <a href="https://www.lmb.tv/" target="_blank" rel="noopener">LMB TV</a>, <a href="https://pacificleague.com/en/ptv" target="_blank" rel="noopener">Pacific League TV</a>, <a href="https://www.kcurrent.net/2026/09/how-to-watch-kbo-baseball-in-us-legal.html" target="_blank" rel="noopener">K-Current (KBO on SOOP)</a>. The live-game buttons use each game’s broadcast listing from the league data feed.</p>`;
  const box = document.getElementById('watch-games');
  try {
    let date = new Date(); let games = await fetchGames(localISO(date)); let label = 'Today';
    if (!games.length) { date.setDate(date.getDate() - 1); games = await fetchGames(localISO(date)); label = 'Yesterday (replays)'; }
    if (!document.body.contains(box)) return;
    games.sort((x, y) => rankGame(y) - rankGame(x));
    box.innerHTML = games.length ? `<p class="small muted" style="margin:0 0 8px">${label} · ${games.length} games</p><div class="games">${games.map(gameCard).join('')}</div>` : '<div class="card empty">No Mexican league games today. Check back tomorrow.</div>';
  } catch { box.innerHTML = '<div class="card empty">Games are unavailable right now. Check your connection and try again.</div>'; }
}

/* ---------- router ---------- */
function currentRoute() {
  const h = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { view: parts[0] || 'home', parts: parts.slice(1), params: Object.fromEntries(new URLSearchParams(qs || '')) };
}
const VIEWS = { home: viewHome, scores: viewScores, watch: viewWatch, news: viewNews, standings: viewStandings, players: viewPlayers, team: viewTeam, player: viewPlayer };
function route() {
  const r = currentRoute();
  const fn = VIEWS[r.view] || viewHome;
  const tab = { team: null, player: 'players' }[r.view] ?? r.view;
  document.querySelectorAll('[data-tab]').forEach(a => { const on = a.dataset.tab === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
  if (!sheet.hidden) closeSheet();
  clearTimeout(viewScores.t);
  fn(r.params, r.parts);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
const up = document.getElementById('updated');
if (SNAP.generatedAt) up.textContent = 'Stats updated ' + new Date(SNAP.generatedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
loadNews();
route();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
