// Tournament fixtures and results.
// Shared by the public page (e.g. /dgar26/), the update form (e.g. /dgar26/update/)
// and the results function (netlify/functions/results.mts).
//
// The fixture (teams, draw, dates, grounds/slots) lives in src/data/tournaments/<slug>.json.
// Scores entered through the update form are stored in Netlify Blobs and fetched by
// the page from /api/results, so results go live without a new build.

// 'live' = Ongoing: the match is being played; scores may be level and nobody advances yet.
// 'played' = Full time (final score): needs a winner unless `allowDraw` is true on a league match.
export type Status = 'scheduled' | 'live' | 'played' | 'walkover' | 'postponed';
export type Slot = { team?: string; from?: number; leaguePos?: number };
export type Match = {
  id: number;
  date: string;              // yyyy-mm-dd (display is dd-mm-yyyy)
  was?: string;              // the date on the original fixture, when the organisers have moved it
  stale?: { date?: string[]; note?: string[]; ground?: string[] }; // saved values known to be out of date; the fixture's value is used instead
  label?: string;            // shown instead of the id, e.g. 'W1' → "Match W1" (a second competition on the same page)
  div?: 'women';             // the match belongs to the women's competition played alongside
  allowDraw?: boolean;       // true for round-robin league matches where a level score may stand
  time?: string;             // start time for this match, when it differs from the ground's usual time
  ground: string | null;     // '1st' | '2nd' | '3rd' | null
  place: string | null;      // label when there is no ground, e.g. 'Opening match', '1st Match', 'Final'
  round: string;
  a: Slot;
  b: Slot;
  status: Status;
  sa: number | null;
  sb: number | null;
  w: 'a' | 'b' | null;       // walkover winner
  fa?: string | null;        // optional manual team override for league-finalist slot A
  fb?: string | null;        // optional manual team override for league-finalist slot B
  note: string;
};
export type Tournament = {
  slug: string;
  path?: string;               // the page's address, e.g. '/dgar26/' (used in shared text)
  name: string;
  short: string;
  titleLines: string[];
  year: string;
  edition: string;
  organiser: string;
  venue: string;
  report: string;
  start: string;
  end: string;
  club: string;
  clubs?: string[];            // when the club fields multiple teams (e.g. A and B sides)
  also?: string;               // a line for a second competition shown on the same page
  times: Record<string, string>;
  slots?: { label: string; time: string }[]; // sequential single-ground match slots (e.g. 1st Match 1:00 PM)
  off?: Record<string, string>; // days inside the tournament with no play, and why (e.g. postponed)
  updated: string;
  notes: string[];
  groups?: { name: string; teams: string[] }[]; // e.g. districts, shown on the page
  groupsNote?: string;
  matches: Match[];
};
/** What the update form saves: the editable fields of every match. */
export type Edit = Pick<Match, 'status' | 'sa' | 'sb' | 'w' | 'date' | 'ground' | 'note'> & {
  place?: string | null;
  time?: string | null;
  fa?: string | null;
  fb?: string | null;
};
export type Live = { updated: string | null; matches: Record<string, Edit> };

export type Standing = {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
};

export const EDIT_FIELDS = ['status', 'sa', 'sb', 'w', 'date', 'ground', 'note', 'place', 'time', 'fa', 'fb'] as const;
export const STATUSES: Status[] = ['scheduled', 'live', 'played', 'walkover', 'postponed'];
export const GROUNDS = ['1st', '2nd', '3rd'];
export const TZ = 'Asia/Kolkata';

/* ---------- merge and validate ---------- */

export function merge(fx: Tournament, live: Live | null | undefined): Tournament {
  const matches = fx.matches.map((m) => {
    const o = live?.matches?.[String(m.id)];
    if (!o) return { ...m };
    const e = pickEdit(o);
    // A save made before the organisers moved this match still carries the old date.
    // The rescheduled date in the fixture wins over it.
    if (m.was && e.date === m.was) e.date = m.date;
    if (m.stale?.date?.includes(e.date)) e.date = m.date;
    if (m.stale?.note?.includes(e.note)) e.note = m.note;
    if (e.ground && m.stale?.ground?.includes(e.ground)) e.ground = m.ground;
    return { ...m, ...e } as Match;
  });
  return { ...fx, matches, updated: live?.updated || fx.updated };
}

export function pickEdit(o: any): Edit {
  const e: Edit = {
    status: o.status,
    sa: o.sa ?? null,
    sb: o.sb ?? null,
    w: o.w ?? null,
    date: o.date,
    ground: o.ground ?? null,
    note: o.note ?? '',
  };
  if (o.place !== undefined) e.place = o.place ?? null;
  if (o.time !== undefined) e.time = o.time ?? null;
  if (o.fa !== undefined && o.fa !== null && o.fa !== '') e.fa = String(o.fa);
  if (o.fb !== undefined && o.fb !== null && o.fb !== '') e.fb = String(o.fb);
  return e;
}

const fin = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
/** Scores are shown for finished matches and for matches in play. */
const shows = (m: Match) => m.status === 'played' || m.status === 'live';

/** Drops what a status can't carry: scores on an upcoming or postponed match, a walkover winner on anything but a walkover.
 *  The form and the function both use it, so what the form shows is exactly what gets saved. */
export function normEdit(e: Edit): Edit {
  const c = { ...e };
  if (c.status !== 'walkover') c.w = null;
  if (c.status === 'scheduled' || c.status === 'postponed') { c.sa = null; c.sb = null; }
  if (!c.fa) delete c.fa;
  if (!c.fb) delete c.fb;
  return c;
}

/** True when the edit says the same as the fixture file, so there is nothing to save for that match. */
export function sameAsFixture(fx: Match, e: Edit) {
  return JSON.stringify(normEdit(pickEdit(fx))) === JSON.stringify(normEdit(e));
}

/** A real calendar date in yyyy-mm-dd form (rejects 2026-11-31 and the like). */
function realDate(iso: string) {
  if (!/^20\d\d-\d\d-\d\d$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Returns an error message, or '' when the edit is valid. Used by the form and the function.
 *  With the tournament given, the date must also fall near it (30 days before the start to 60 days after the end). */
export function checkEdit(id: number, e: any, t?: Pick<Tournament, 'start' | 'end' | 'matches'>): string {
  if (!e || typeof e !== 'object') return `Match ${id}: missing.`;
  if (!STATUSES.includes(e.status)) return `Match ${id}: unknown status.`;
  for (const k of ['sa', 'sb'] as const) {
    if (e[k] !== null && !(Number.isInteger(e[k]) && e[k] >= 0 && e[k] <= 99)) return `Match ${id}: scores must be whole numbers from 0 to 99.`;
  }
  if (e.w !== null && e.w !== 'a' && e.w !== 'b') return `Match ${id}: walkover winner must be the first or second team.`;
  if (typeof e.date !== 'string' || !realDate(e.date)) return `Match ${id}: the date is not valid.`;
  if (t && (e.date < addDays(t.start, -30) || e.date > addDays(t.end, 60))) return `Match ${id}: the date ${fmt(e.date)} is too far from the tournament (${fmt(t.start)} to ${fmt(t.end)}).`;
  if (e.ground !== null && !GROUNDS.includes(e.ground)) return `Match ${id}: unknown ground.`;
  if (e.place !== undefined && e.place !== null && (typeof e.place !== 'string' || e.place.length > 40)) return `Match ${id}: the match label is too long.`;
  if (e.time !== undefined && e.time !== null && (typeof e.time !== 'string' || e.time.length > 20)) return `Match ${id}: the match time is too long.`;
  if (typeof e.note !== 'string' || e.note.length > 160) return `Match ${id}: the note must be 160 characters or fewer.`;
  const fxMatch = t?.matches?.find((x) => x.id === id);
  if (e.fa || e.fb) {
    if (e.fa && e.fb && e.fa === e.fb) return `Match ${id}: the two finalists cannot be the same team.`;
    if (t?.matches) {
      const validTeams = new Set<string>();
      t.matches.forEach((m) => { if (m.a.team) validTeams.add(m.a.team); if (m.b.team) validTeams.add(m.b.team); });
      if (e.fa && !validTeams.has(e.fa)) return `Match ${id}: unknown finalist team.`;
      if (e.fb && !validTeams.has(e.fb)) return `Match ${id}: unknown finalist team.`;
    }
  }
  if (e.status === 'live' && (!fin(e.sa) || !fin(e.sb))) return `Match ${id}: an ongoing match needs both scores (0 is fine), or set it back to Upcoming.`;
  if (e.status === 'played') {
    if (!fin(e.sa) || !fin(e.sb)) return `Match ${id}: enter both scores, or set the status back to Upcoming.`;
    if (e.sa === e.sb && !fxMatch?.allowDraw) return `Match ${id}: the scores are level, ${e.sa}–${e.sb}. A final score needs a winner. If the match is still going on, mark it Ongoing.`;
  }
  if (e.status === 'walkover' && e.w !== 'a' && e.w !== 'b') return `Match ${id}: choose which team gets the walkover.`;
  return '';
}

/* ---------- dates ---------- */

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');
function dp(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}
export const fmt = (iso: string) => { const p = dp(iso); return `${pad(p.d)}-${pad(p.m)}-${p.y}`; };
export const wd = (iso: string) => WD[dp(iso).wd];
export const wdl = (iso: string) => WDL[dp(iso).wd];
export const dayNum = (iso: string) => pad(dp(iso).d);
export function addDays(iso: string, n: number) {
  const p = dp(iso);
  return new Date(Date.UTC(p.y, p.m - 1, p.d + n)).toISOString().slice(0, 10);
}
export function todayIST(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch { return now.toISOString().slice(0, 10); }
}
export function stamp(isoTime: string) {
  try {
    const s = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(isoTime));
    return s.replace(/\//g, '-').replace(/\s?(am|pm)$/i, (m) => ' ' + m.trim().toUpperCase());
  } catch { return isoTime; }
}
export function allDates(t: Tournament) {
  const out: string[] = [];
  let d = t.start;
  const last = t.matches.reduce((x, m) => (m.date > x ? m.date : x), t.end);
  // Guard against a bad saved date stretching the day strip for years.
  for (let n = 0; d <= last && n < 400; n++) { out.push(d); d = addDays(d, 1); }
  return out;
}

/* ---------- league & draw ---------- */

export class Draw {
  t: Tournament;
  by = new Map<number, Match>();
  next = new Map<number, Match>();
  private _standings = new Map<string, Standing[]>();
  private _leagueDone = new Map<string, boolean>();

  constructor(t: Tournament) {
    this.t = t;
    t.matches.forEach((m) => this.by.set(m.id, m));
    t.matches.forEach((m) => [m.a, m.b].forEach((s) => { if (s.from) this.next.set(s.from, m); }));
  }

  clubList(): string[] {
    return this.t.clubs?.length ? this.t.clubs : [this.t.club];
  }

  isClub(name: string | null | undefined): boolean {
    return !!name && this.clubList().includes(name);
  }

  win(m: Match): 'a' | 'b' | null {
    if (m.status === 'played' && fin(m.sa) && fin(m.sb) && m.sa !== m.sb) return m.sa > m.sb ? 'a' : 'b';
    if (m.status === 'walkover' && (m.w === 'a' || m.w === 'b')) return m.w;
    return null;
  }

  finished(m: Match): boolean {
    return !!this.win(m) || (m.status === 'played' && fin(m.sa) && fin(m.sb));
  }

  leagueMatches(div = 'women'): Match[] {
    return this.t.matches.filter((m) => (m.div || '') === div && /league/i.test(m.round));
  }

  leagueComplete(div = 'women'): boolean {
    if (this._leagueDone.has(div)) return this._leagueDone.get(div)!;
    const lm = this.leagueMatches(div);
    const done = lm.length > 0 && lm.every((m) => this.finished(m));
    this._leagueDone.set(div, done);
    return done;
  }

  leagueStandings(div = 'women'): Standing[] {
    if (this._standings.has(div)) return this._standings.get(div)!;
    const lm = this.leagueMatches(div);
    const map = new Map<string, Standing>();
    const ensure = (team: string) => {
      let r = map.get(team);
      if (!r) { r = { team, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0 }; map.set(team, r); }
      return r;
    };
    lm.forEach((m) => { if (m.a.team) ensure(m.a.team); if (m.b.team) ensure(m.b.team); });

    const h2h = new Map<string, number>(); // "A|B" -> positive if A beat B
    for (const m of lm) {
      if (!this.finished(m) || !m.a.team || !m.b.team) continue;
      const A = ensure(m.a.team), B = ensure(m.b.team);
      A.played++; B.played++;
      const w = this.win(m);
      if (m.status === 'walkover' && w) {
        if (w === 'a') { A.won++; A.pts += 2; B.lost++; h2h.set(`${A.team}|${B.team}`, 1); h2h.set(`${B.team}|${A.team}`, -1); }
        else { B.won++; B.pts += 2; A.lost++; h2h.set(`${B.team}|${A.team}`, 1); h2h.set(`${A.team}|${B.team}`, -1); }
      } else if (fin(m.sa) && fin(m.sb)) {
        A.gf += m.sa; A.ga += m.sb;
        B.gf += m.sb; B.ga += m.sa;
        if (m.sa > m.sb) { A.won++; A.pts += 2; B.lost++; h2h.set(`${A.team}|${B.team}`, 1); h2h.set(`${B.team}|${A.team}`, -1); }
        else if (m.sb > m.sa) { B.won++; B.pts += 2; A.lost++; h2h.set(`${B.team}|${A.team}`, 1); h2h.set(`${A.team}|${B.team}`, -1); }
        else { A.drawn++; B.drawn++; A.pts += 1; B.pts += 1; }
      }
    }
    const list = [...map.values()].map((r) => ({ ...r, gd: r.gf - r.ga }));
    list.sort((x, y) =>
      (y.pts - x.pts) ||
      (y.gd - x.gd) ||
      (y.gf - x.gf) ||
      (h2h.get(`${y.team}|${x.team}`) ?? 0) ||
      x.team.localeCompare(y.team)
    );
    this._standings.set(div, list);
    return list;
  }

  /** Resolves the team name for a specific match side, including manual finalist overrides and completed leagues. */
  slotName(m: Match, side: 'a' | 'b'): string | null {
    const manual = side === 'a' ? m.fa : m.fb;
    if (manual) return manual;
    const s = m[side];
    if (s.leaguePos) {
      const div = m.div || 'women';
      if (this.leagueComplete(div)) return this.leagueStandings(div)[s.leaguePos - 1]?.team ?? null;
      return null;
    }
    return this.name(s);
  }

  name(s: Slot): string | null {
    if (s.team) return s.team;
    if (s.leaguePos) return null;
    const src = s.from ? this.by.get(s.from) : undefined;
    const w = src && this.win(src);
    return src && w ? this.slotName(src, w) : null;
  }

  contenders(s: Slot, div = 'women'): string[] {
    const n = this.name(s);
    if (n) return [n];
    if (s.leaguePos) return this.leagueStandings(div).map((r) => r.team);
    const src = s.from ? this.by.get(s.from) : undefined;
    return src ? [...this.contenders(src.a, div), ...this.contenders(src.b, div)] : [];
  }

  contText(s: Slot, div = 'women') {
    if (s.leaguePos) {
      const st = this.leagueStandings(div);
      const anyPlayed = st.some((r) => r.played > 0);
      const leader = st[s.leaguePos - 1];
      if (anyPlayed && leader) return `Currently ${s.leaguePos === 1 ? '1st' : '2nd'}: ${leader.team} (${leader.pts} pts)`;
      return 'Top two teams from the league table';
    }
    const c = this.contenders(s, div);
    return c.length <= 4 ? c.join(' / ') : `One of ${c.length} teams`;
  }

  /** "Match 4", or "Match W1" for a match with its own label. */
  mno(id?: number) { const m = id ? this.by.get(id) : undefined; return `Match ${m?.label || id}`; }

  label(s: Slot, m?: Match, side?: 'a' | 'b') {
    if (m && side) {
      const sn = this.slotName(m, side);
      if (sn) return sn;
    } else {
      const n = this.name(s);
      if (n) return n;
    }
    if (s.leaguePos) return `${s.leaguePos === 1 ? '1st' : '2nd'} in league`;
    return `Winner of ${this.mno(s.from)}`;
  }

  ground(m: Match) { return m.ground ? `${m.ground} Ground` : (m.place || 'Time / ground to be announced'); }
  time(m: Match) { return m.time || (m.ground && this.t.times[m.ground]) || ''; }

  on(date: string) {
    return this.t.matches.filter((m) => m.date === date)
      .sort((a, b) => (a.ground && b.ground ? a.ground.localeCompare(b.ground) : 0) || (a.time && b.time ? a.time.localeCompare(b.time) : 0) || a.id - b.id);
  }

  involves(m: Match, team: string) {
    const a = this.slotName(m, 'a'), b = this.slotName(m, 'b');
    if (team === this.t.club && this.t.clubs?.length) return this.isClub(a) || this.isClub(b);
    return a === team || b === team;
  }

  teams() {
    const s = new Set<string>();
    this.t.matches.forEach((m) => { if (m.a.team) s.add(m.a.team); if (m.b.team) s.add(m.b.team); });
    return [...s].sort((a, b) => a.localeCompare(b));
  }

  /** A team's matches: played, the next one, then the ones it plays only if it keeps winning. */
  path(team: string): { m: Match; kind: 'won' | 'lost' | 'draw' | 'next' | 'ifwin' }[] {
    if (team === this.t.club && this.t.clubs?.length) {
      const seen = new Map<number, { m: Match; kind: 'won' | 'lost' | 'draw' | 'next' | 'ifwin' }>();
      const rank = { won: 4, lost: 4, draw: 4, next: 3, ifwin: 1 };
      for (const sideTeam of this.t.clubs) {
        for (const item of this.path(sideTeam)) {
          const prev = seen.get(item.m.id);
          if (!prev || rank[item.kind] > rank[prev.kind]) seen.set(item.m.id, item);
        }
      }
      return [...seen.values()].sort((x, y) => x.m.date.localeCompare(y.m.date) || x.m.id - y.m.id);
    }

    // Round-robin league path: all league matches for this team, plus the league final.
    const leagueMs = this.t.matches.filter((x) => /league/i.test(x.round) && (x.a.team === team || x.b.team === team));
    if (leagueMs.length) {
      const out: { m: Match; kind: 'won' | 'lost' | 'draw' | 'next' | 'ifwin' }[] = [];
      let nextAssigned = false;
      for (const lm of leagueMs.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)) {
        const w = this.win(lm);
        if (w) out.push({ m: lm, kind: this.slotName(lm, w) === team ? 'won' : 'lost' });
        else if (this.finished(lm)) out.push({ m: lm, kind: 'draw' });
        else { out.push({ m: lm, kind: nextAssigned ? 'ifwin' : 'next' }); nextAssigned = true; }
      }
      const finM = this.t.matches.find((x) => (x.a.leaguePos || x.b.leaguePos) && (x.div || 'women') === (leagueMs[0].div || 'women'));
      if (finM) {
        const fa = this.slotName(finM, 'a'), fb = this.slotName(finM, 'b');
        if (fa === team || fb === team) {
          const w = this.win(finM);
          out.push({ m: finM, kind: w ? (this.slotName(finM, w) === team ? 'won' : 'lost') : 'next' });
        } else if (!this.leagueComplete(leagueMs[0].div || 'women')) {
          out.push({ m: finM, kind: 'ifwin' });
        }
      }
      return out;
    }

    let m = this.t.matches.find((x) => x.a.team === team || x.b.team === team);
    const out: { m: Match; kind: 'won' | 'lost' | 'draw' | 'next' | 'ifwin' }[] = [];
    let sure = true;
    while (m) {
      const w = this.win(m);
      if (w) {
        const won = this.slotName(m, w) === team;
        out.push({ m, kind: won ? 'won' : 'lost' });
        if (!won) break;
      } else { out.push({ m, kind: sure ? 'next' : 'ifwin' }); sure = false; }
      m = this.next.get(m.id);
    }
    return out;
  }
}

/* ---------- rendering (HTML strings, used at build time and in the browser) ---------- */

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

type Opts = { today: string; team: string };

function miniItem(D: Draw, m: Match) {
  const w = D.win(m), A = D.label(m.a, m, 'a'), B = D.label(m.b, m, 'b');
  const where = `${esc(D.ground(m))}${D.time(m) ? ' · ' + esc(D.time(m)) : ''} · ${esc(D.mno(m.id))}${m.status === 'postponed' ? ' · Postponed' : ''}${m.status === 'live' ? ' · <span class="tn-live-tag">Ongoing</span>' : ''}`;
  const ln = (side: 'a' | 'b', nm: string) => {
    const cls = [w && w !== side ? 'lose' : '', D.isClub(nm) ? 'club' : ''].join(' ');
    let sc = '';
    const v = side === 'a' ? m.sa : m.sb;
    if (shows(m) && fin(v)) sc = `<span class="tn-mini-sc${w && w !== side ? ' lose' : ''}">${v}</span>`;
    else if (m.status === 'walkover' && w === side) sc = '<span class="tn-mini-vs">W/O</span>';
    return `<div class="tn-mini-line"><span class="tn-mini-nm ${cls}">${esc(nm)}</span>${sc}</div>`;
  };
  if (!w && m.status !== 'live' && !D.finished(m)) return `<li><span class="tn-mini-where">${where}</span>${ln('a', A)}<span class="tn-mini-vs">vs</span>${ln('b', B)}</li>`;
  return `<li><span class="tn-mini-where">${where}</span>${ln('a', A)}${ln('b', B)}</li>`;
}

function nextLine(D: Draw, m: Match) {
  const n = D.next.get(m.id);
  if (!n) return '';
  const other = n.a.from === m.id ? n.b : n.a;
  const otherSide: 'a' | 'b' = n.a.from === m.id ? 'b' : 'a';
  const on = D.slotName(n, otherSide);
  const opp = on ? `<b>${esc(on)}</b>` : `the winner of ${esc(D.mno(other.from))}`;
  const w = D.win(m);
  const wn = w ? D.slotName(m, w) : null;
  const who = wn ? `<b>${esc(wn)}</b> play` : 'Winner plays';
  return `<p class="tn-next">${who} ${opp} next · ${wd(n.date)} ${fmt(n.date)}, ${esc(D.ground(n))}</p>`;
}

function slot(D: Draw, m: Match, side: 'a' | 'b', kind: string, team: string) {
  const s = m[side], w = D.win(m);
  let nm = D.slotName(m, side), ifw = false;
  if (!nm && kind === 'ifwin' && team) {
    if (s.leaguePos) { nm = team; ifw = true; }
    else if (D.contenders(s, m.div || 'women').includes(team)) { nm = team; ifw = true; }
  }
  const cls = ['tn-team'];
  if (w) cls.push(w === side ? 'win' : 'lose');
  if (D.isClub(nm)) cls.push('club');
  const v = side === 'a' ? m.sa : m.sb;
  let sc = '';
  if (shows(m) && fin(v)) sc = `<span class="tn-score">${v}</span>`;
  else if (m.status === 'walkover' && w === side) sc = '<span class="tn-score wo">W/O</span>';
  const l = ifw
    ? `<span class="tn-name">${esc(nm)}</span><span class="tn-sub">${s.leaguePos ? 'If top two in league' : `If they win ${esc(D.mno(s.from))}`}</span>`
    : nm ? `<span class="tn-name">${esc(nm)}</span>`
      : `<span class="tn-name tbd">${s.leaguePos ? `${s.leaguePos === 1 ? '1st' : '2nd'} in league` : `Winner of ${esc(D.mno(s.from))}`}</span><span class="tn-sub">${esc(D.contText(s, m.div || 'women'))}</span>`;
  return `<div class="${cls.join(' ')}"><div class="tn-tl">${l}</div>${sc}</div>`;
}

export function card(D: Draw, m: Match, kind: string, o: Opts & { share?: boolean }) {
  const w = D.win(m), done = D.finished(m);
  const tags: string[] = [];
  if (m.div === 'women') tags.push('<span class="tn-pill women">Women</span>');
  if (kind === 'ifwin') tags.push('<span class="tn-pill">If they win</span>');
  if (m.status === 'postponed') tags.push('<span class="tn-pill navy">Postponed</span>');
  else if (m.status === 'live') tags.push('<span class="tn-pill red live">Ongoing</span>');
  else if (done) tags.push(`<span class="tn-pill">${m.status === 'walkover' ? 'Walkover' : w ? 'Full time' : 'Draw'}</span>`);
  else if (m.date === o.today) tags.push('<span class="tn-pill red">Today</span>');
  const club = D.involves(m, D.t.club) || (kind === 'ifwin' && D.isClub(o.team));
  const vs = done || shows(m) ? '' : '<span class="tn-vs">vs</span>';
  const moved = m.was && m.was !== m.date ? `<p class="tn-moved">Moved from ${wd(m.was)} ${fmt(m.was)}</p>` : '';
  const shareBtn = o.share ? `<button type="button" class="tn-card-share" data-share-match="${m.id}" aria-label="Share ${esc(D.mno(m.id))}">Share card</button>` : '';
  return `<article class="tn-match${club ? ' is-club' : ''}${kind === 'ifwin' ? ' ifwin' : ''}${m.status === 'live' ? ' is-live' : ''}" id="m-${m.id}">` +
    `<div class="tn-meta"><span><span class="tn-where">${esc(D.ground(m))}</span>${D.time(m) ? ' · ' + esc(D.time(m)) : ''}</span>` +
    `<span class="tn-tags"><span>${esc(D.mno(m.id))} · ${esc(m.round)}</span>${tags.join('')}</span></div>` +
    `<div class="tn-teams">${slot(D, m, 'a', kind, o.team)}${vs}${slot(D, m, 'b', kind, o.team)}</div>` +
    (m.status === 'live' ? '<p class="tn-note">Score so far. The final score is added at full time.</p>' : '') +
    (m.note ? `<p class="tn-note">${esc(m.note)}</p>` : '') + moved +
    nextLine(D, m) +
    (shareBtn ? `<div class="tn-card-foot">${shareBtn}</div>` : '') +
    '</article>';
}

function dayBlock(D: Draw, d: string, cards: string, ms: Match[], o: Opts & { share?: boolean }) {
  const rounds = [...new Set(ms.map((m) => m.round))].join(' · ');
  return `<section class="tn-day" id="d-${d}"><div class="tn-day-head"><div class="tn-day-title"><h2>${wdl(d)}</h2>` +
    `<span class="tn-date">${fmt(d)}</span><span class="tn-pill">${esc(rounds)}</span>${d === o.today ? '<span class="tn-pill red">Today</span>' : ''}</div>` +
    `<div class="tn-day-tools"><span class="tn-copied" id="cp-${d}" aria-live="polite"></span>` +
    (o.share ? `<button type="button" class="tn-btn line" data-share-day="${d}">Share day</button>` : '') +
    `<button type="button" class="tn-btn line" data-copy="${d}">Copy as text</button></div></div>` +
    `<div class="tn-cards">${cards}</div></section>`;
}

function clubPanelBody(D: Draw, team: string, label?: string) {
  const p = D.path(team);
  const nextC = p.find((x) => x.kind === 'next');
  const lost = p.find((x) => x.kind === 'lost');
  const wonN = p.filter((x) => x.kind === 'won').length;
  const head = label ? `<p class="tn-side-lbl">${esc(label)}</p>` : '';
  if (nextC) {
    const m = nextC.m;
    const otherSide: 'a' | 'b' = D.slotName(m, 'a') === team ? 'b' : 'a';
    const opp = m[otherSide];
    const on = D.slotName(m, otherSide);
    return head + `<div class="tn-big">${wd(m.date).toUpperCase()} ${dayNum(m.date)}<small>${fmt(m.date)} · ${esc(D.ground(m))}${D.time(m) ? ', ' + esc(D.time(m)) : ''}</small></div>` +
      `<p>${wonN ? 'Next' : 'First'} match, ${esc(m.round)}, against ${on ? `<b>${esc(on)}</b>` : `the winner of ${esc(D.mno(opp.from))} (${esc(D.contText(opp, m.div || 'women'))})`}.</p>` +
      (m.status === 'live' ? `<p class="tn-club-live"><span class="tn-live-tag">Ongoing</span> ${esc(D.label(m.a, m, 'a'))} <b>${m.sa}–${m.sb}</b> ${esc(D.label(m.b, m, 'b'))}</p>` : '');
  }
  if (lost) {
    const lm = lost.m, lw = D.win(lm)!;
    const score = lm.status === 'walkover' ? 'by walkover' : `${lw === 'a' ? lm.sa : lm.sb}–${lw === 'a' ? lm.sb : lm.sa}`;
    return head + `<p>Out in ${esc(D.mno(lm.id))} (${esc(lm.round)}), ${score} to <b>${esc(D.slotName(lm, lw))}</b>.</p>`;
  }
  if (p.length && p[p.length - 1].kind === 'won') {
    return head + `<p><b>Champions.</b> ${esc(team)} won the final.</p>`;
  }
  return '';
}

/** The live part of the page: panels, day strip and the day-by-day list. */
export function render(t: Tournament, o: Opts & { share?: boolean; divFilter?: '' | 'men' | 'women' }) {
  const D = new Draw(t);
  const club = t.club;
  const decided = (m: Match) => D.finished(m);

  // panels
  const tm = D.on(o.today);
  let todayBody: string;
  if (tm.length) todayBody = `<ul class="tn-mini">${tm.map((m) => miniItem(D, m)).join('')}</ul>`;
  else {
    const nx = t.matches.filter((m) => m.date > o.today && !decided(m)).map((m) => m.date).sort()[0];
    const offToday = t.off?.[o.today];
    todayBody = `<p class="tn-empty">No matches today${offToday ? `: ${esc(offToday.charAt(0).toLowerCase() + offToday.slice(1))}` : ''}.${nx ? ` Next match day: ${wd(nx)} ${fmt(nx)} (${D.on(nx).length} ${D.on(nx).length === 1 ? 'match' : 'matches'}).` : ' The tournament is complete.'}</p>`;
  }
  // Latest results: the most recent day with results, other than today when the Today panel already shows them.
  const played = t.matches.filter(decided).map((m) => m.date).filter((d) => !(tm.length && d === o.today)).sort();
  const lastD = played[played.length - 1];
  const resBody = lastD ? `<ul class="tn-mini">${D.on(lastD).filter(decided).map((m) => miniItem(D, m)).join('')}</ul>` : '<p class="tn-empty">No results yet.</p>';

  const clubs = D.clubList();
  let clubPanelHtml = '';
  if (clubs.length > 1) {
    const blocks = clubs.map((c) => `<div class="tn-club-side">${clubPanelBody(D, c, c)}</div>`).join('');
    const acts = clubs.map((c) => `<button type="button" class="tn-btn white" data-follow="${esc(c)}">${esc(c.replace(club, 'Follow'))}</button>`).join('');
    clubPanelHtml = `<div class="tn-panel tn-club"><div><p class="tn-ceyebrow">The club’s two sides</p><h2>${esc(club)}</h2></div>` +
      `<div class="tn-club-sides">${blocks}</div>` +
      `<div class="tn-pact"><button type="button" class="tn-btn white" data-follow="${esc(club)}">Both sides</button>${acts}</div></div>`;
  } else {
    const p = D.path(club), entry = p[0]?.m, nextC = p.find((x) => x.kind === 'next'), wonN = p.filter((x) => x.kind === 'won').length;
    clubPanelHtml = `<div class="tn-panel tn-club"><div><p class="tn-ceyebrow">${nextC ? (wonN ? 'The club’s next match' : 'The club’s first match') : 'The club'}</p><h2>${esc(club)}</h2><p class="tn-psub">${entry ? `Enters in ${esc(entry.round)}, ${esc(D.mno(entry.id))}` : ''}</p></div>${clubPanelBody(D, club)}` +
      `<div class="tn-pact"><button type="button" class="tn-btn white" data-follow="${esc(club)}">Follow the club’s path</button></div></div>`;
  }

  const panels = `<section class="tn-live"><div class="wrap"><div class="tn-panels">` +
    `<div class="tn-panel tn-today"><div><h2>Today</h2><p class="tn-psub">${wdl(o.today)} ${fmt(o.today)}</p></div>${todayBody}` +
    (tm.length ? `<div class="tn-pact"><button type="button" class="tn-btn ghost" data-jump="${o.today}">See today’s matches</button></div>` : '') + '</div>' +
    `<div class="tn-panel tn-latest"><div><h2>Latest results</h2><p class="tn-psub">${lastD ? `${wdl(lastD)} ${fmt(lastD)}` : '&nbsp;'}</p></div>${resBody}</div>` +
    clubPanelHtml +
    `</div></div></section>`;

  // day strip
  const matchOk = (m: Match) => !o.divFilter || (o.divFilter === 'women' ? m.div === 'women' : !m.div);
  const pathDates = o.team ? new Set(D.path(o.team).filter((x) => matchOk(x.m)).map((x) => x.m.date)) : null;
  const chips = allDates(t).map((d) => {
    const ms = D.on(d).filter(matchOk), n = ms.length;
    const isFinal = ms.some((m) => /final$/i.test(m.round) && !/semi|quarter/i.test(m.round));
    const cls = ['tn-chip'];
    if (d < o.today) cls.push('past');
    if (d === o.today) cls.push('today');
    if (!n) cls.push('rest');
    if (isFinal) cls.push('final');
    const c = !n ? (t.off?.[d] ? 'Off' : 'Rest') : isFinal ? 'Final' : ms.every((m) => /semi-final/i.test(m.round)) ? 'Semis' : `${n} ${n === 1 ? 'match' : 'matches'}`;
    const dis = !n || (pathDates && !pathDates.has(d)) ? ' disabled' : '';
    return `<button type="button" class="${cls.join(' ')}" data-jump="${d}"${dis} aria-label="${wdl(d)} ${fmt(d)}, ${c}"><span class="w">${wd(d)}</span><span class="d">${dayNum(d)}</span><span class="c">${c}</span></button>`;
  }).join('');
  // Follow a team: a text box that narrows the team list as people type (wired up in the page script).
  const strip = `<nav class="tn-strip" aria-label="Match days"><div class="wrap"><div class="tn-days" id="tn-days">${chips}</div>` +
    `<div class="tn-follow"><label for="tn-team-q">Follow</label><div class="tn-combo">` +
    `<input id="tn-team-q" type="text" role="combobox" aria-expanded="false" aria-controls="tn-team-list" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Type a team name" value="${esc(o.team)}" />` +
    (o.team ? `<button type="button" class="tn-clear" data-follow="" aria-label="Show all teams">×</button>` : '') +
    `<ul id="tn-team-list" class="tn-options" role="listbox" aria-label="Teams" hidden></ul></div></div></div></nav>`;

  // days
  let days = '';
  if (o.team) {
    const pth = D.path(o.team).filter((x) => matchOk(x.m)), last = pth[pth.length - 1];
    const st = !pth.length ? '' : last.kind === 'lost' ? `Out in ${esc(D.mno(last.m.id))}.` : last.kind === 'won' ? 'Champions.' : last.kind === 'draw' ? 'League match drawn.' : 'Still in the tournament.';
    days += `<div class="tn-filter"><p>Showing <b>${esc(o.team)}</b>: ${pth.length} ${pth.length === 1 ? 'match' : 'matches'} on their path. ${st} Dashed cards are matches they play only if they win or finish top two.</p><button type="button" class="tn-btn line" data-follow="">Show all teams</button></div>`;
    const byDate: Record<string, typeof pth> = {};
    pth.forEach((x) => { (byDate[x.m.date] ||= []).push(x); });
    Object.keys(byDate).sort().forEach((d) => {
      days += dayBlock(D, d, byDate[d].map((x) => card(D, x.m, x.kind, o)).join(''), byDate[d].map((x) => x.m), o);
    });
  } else {
    allDates(t).forEach((d) => {
      const ms = D.on(d).filter(matchOk);
      if (!ms.length) {
        if (o.divFilter) return;
        days += `<div class="tn-rest${t.off?.[d] ? ' off' : ''}" id="d-${d}"><b>${wd(d)} ${dayNum(d)}</b><span>${fmt(d)} · No matches${t.off?.[d] ? `. ${esc(t.off[d])}` : ''}</span></div>`;
        return;
      }
      days += dayBlock(D, d, ms.map((m) => card(D, m, '', o)).join(''), ms, o);
    });
  }
  const notes = `<div class="tn-notes">${t.notes.map((n) => `<p>${esc(n)}</p>`).join('')}<p class="tn-updated">Results updated ${esc(stamp(t.updated))} IST.</p></div>`;
  return panels + strip + `<section class="tn-list"><div class="wrap">${days}${notes}</div></section>`;
}

/** Plain text for one day, for pasting into a story caption or WhatsApp. */
export function dayText(t: Tournament, d: string, team = '') {
  const D = new Draw(t);
  let ms = D.on(d);
  if (team) ms = D.path(team).map((x) => x.m).filter((m) => m.date === d);
  const lines = [t.name, `${wdl(d)} ${fmt(d)} · ${t.venue}`, ''];
  ms.forEach((m) => {
    const A = D.label(m.a, m, 'a'), B = D.label(m.b, m, 'b'), w = D.win(m);
    const prefix = m.div === 'women' ? 'Women: ' : '';
    if (m.status === 'played' && D.finished(m)) lines.push(`${prefix}${A} ${m.sa} – ${m.sb} ${B}`);
    else if (m.status === 'live') lines.push(`${prefix}${A} ${m.sa} – ${m.sb} ${B} (ongoing)`);
    else if (m.status === 'walkover' && w) lines.push(`${prefix}${D.slotName(m, w)} won by walkover (${A} vs ${B})`);
    else lines.push(`${prefix}${D.ground(m)}${D.time(m) ? ', ' + D.time(m) : ''}: ${A} vs ${B}${m.status === 'postponed' ? ' (postponed)' : ''}`);
  });
  lines.push('', `Full fixture: chingkheihunba.club${t.path || '/tournament/'}`);
  return lines.join('\n');
}

/** Plain text for a single match, for sharing on WhatsApp / Instagram. */
export function matchShareText(t: Tournament, m: Match) {
  const D = new Draw(t);
  const A = D.label(m.a, m, 'a'), B = D.label(m.b, m, 'b'), w = D.win(m);
  const hdr = `${t.short} · ${D.mno(m.id)} (${m.round})`;
  const when = `${wdl(m.date)} ${fmt(m.date)}${D.time(m) ? ', ' + D.time(m) : ''}`;
  let score = `${A} vs ${B}`;
  if (m.status === 'played' && D.finished(m)) score = `${A} ${m.sa} – ${m.sb} ${B}`;
  else if (m.status === 'live') score = `${A} ${m.sa} – ${m.sb} ${B} (Ongoing)`;
  else if (m.status === 'walkover' && w) score = `${D.slotName(m, w)} won by walkover (${A} vs ${B})`;
  else if (m.status === 'postponed') score = `${A} vs ${B} (Postponed)`;
  return `${hdr}\n${when}\n${score}\n\nchingkheihunba.club${t.path || '/tournament/'}`;
}

/** Plain text for the Women's league standings table. */
export function standingsText(t: Tournament, div = 'women') {
  const D = new Draw(t);
  const rows = D.leagueStandings(div);
  const lines = [`${t.short} — Women’s League Standings`, ''];
  rows.forEach((r, i) => {
    lines.push(`${i + 1}. ${r.team} — ${r.pts} pts (${r.played}P ${r.won}W ${r.drawn}D ${r.lost}L, GD ${r.gd >= 0 ? '+' : ''}${r.gd})`);
  });
  lines.push('', `Full fixture & results: chingkheihunba.club${t.path || '/tournament/'}`);
  return lines.join('\n');
}

/** Teams whose name, or any word in it, starts with what was typed. The club comes first. */
export function findTeams(t: Tournament, q: string) {
  const D = new Draw(t);
  const clubs = t.clubs?.length ? [t.club, ...t.clubs] : [t.club];
  const rest = D.teams().filter((x) => !clubs.includes(x));
  const all = [...clubs, ...rest];
  const s = q.trim().toLowerCase();
  if (!s) return all;
  return all.filter((name) => {
    const isC = name === t.club || t.clubs?.includes(name);
    const n = isC ? `${name.toLowerCase()} chpc chingkheihunba` : name.toLowerCase();
    return n.startsWith(s) || n.split(/[\s–&-]+/).some((w) => w && w.startsWith(s));
  });
}
