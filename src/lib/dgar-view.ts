import {
  Draw,
  card,
  dayText,
  esc,
  fmt,
  matchShareText,
  standingsText,
  wd,
  type Match,
  type Tournament,
} from './tournament';

/** Builds the 6-column Men's knockout bracket in exact top-to-bottom draw order from the Final back. */
export function buildBracketColumns(D: Draw): { label: string; rows: (Match | null)[] }[] {
  const finalM = D.t.matches.find((m) => !m.div && m.round === 'Final');
  if (!finalM) return [];
  const sf = [finalM.a.from, finalM.b.from].map((id) => (id ? D.by.get(id) ?? null : null));
  const qf = sf.flatMap((m) => (m ? [m.a.from, m.b.from].map((id) => (id ? D.by.get(id) ?? null : null)) : [null, null]));
  const r16 = qf.flatMap((m) => (m ? [m.a.from, m.b.from].map((id) => (id ? D.by.get(id) ?? null : null)) : [null, null]));
  const r32 = r16.flatMap((m) => (m ? [m.a.from, m.b.from].map((id) => (id ? D.by.get(id) ?? null : null)) : [null, null]));
  const prelim = r32.map((m) => {
    if (!m) return null;
    const feederId = m.a.from ?? m.b.from;
    return feederId ? D.by.get(feederId) ?? null : null;
  });

  return [
    { label: 'Preliminary', rows: prelim },
    { label: 'Round of 32', rows: r32 },
    { label: 'Round of 16', rows: r16 },
    { label: 'Quarter-finals', rows: qf },
    { label: 'Semi-finals', rows: sf },
    { label: 'Final', rows: [finalM] },
  ];
}

function bracketNode(D: Draw, m: Match | null, highlightTeam: string) {
  if (!m) return '<div class="dg-b-gap" aria-hidden="true"></div>';
  const w = D.win(m);
  const sideHtml = (side: 'a' | 'b') => {
    const nm = D.slotName(m, side);
    const lbl = D.label(m[side], m, side);
    const isC = D.isClub(nm);
    const isHl = highlightTeam && (nm === highlightTeam || (highlightTeam === D.t.club && isC));
    const v = side === 'a' ? m.sa : m.sb;
    let sc = '';
    if ((m.status === 'played' || m.status === 'live') && typeof v === 'number') sc = String(v);
    else if (m.status === 'walkover' && w === side) sc = 'W/O';
    const cls = [
      'dg-bn-ln',
      w ? (w === side ? 'win' : 'lose') : '',
      isC ? 'club' : '',
      !nm ? 'tbd' : '',
      isHl ? 'hl' : '',
    ].filter(Boolean).join(' ');
    return `<div class="${cls}"><span class="n">${esc(lbl)}</span>${sc ? `<span class="g">${sc}</span>` : ''}</div>`;
  };
  const involvesHl = highlightTeam
    ? D.involves(m, highlightTeam)
    : D.involves(m, D.t.club);
  return `<button type="button" class="dg-bn${m.round === 'Final' ? ' final' : ''}${involvesHl ? ' is-club' : ''}${m.status === 'live' ? ' is-live' : ''}" data-share-match="${m.id}" title="Open or share ${esc(D.mno(m.id))}">` +
    `<span class="dg-bn-meta"><span>${esc(D.mno(m.id))} · ${wd(m.date)} ${fmt(m.date).slice(0, 5)}${m.time ? ' · ' + esc(m.time) : ''}</span>` +
    `${m.status === 'live' ? '<b class="dg-live-dot">Live</b>' : m.status === 'postponed' ? '<b>Postp.</b>' : ''}</span>` +
    `${sideHtml('a')}${sideHtml('b')}` +
    `</button>`;
}

export function renderBracket(t: Tournament, highlightTeam = '') {
  const D = new Draw(t);
  const cols = buildBracketColumns(D);
  const clubs = D.clubList();
  return `<div class="dg-sec-head">` +
    `<div><h2>Men’s knockout bracket</h2><p>35 teams · Preliminary through Final. Tap any match to share or save a score card.</p></div>` +
    `<div class="dg-hl-tools" role="group" aria-label="Highlight team in bracket">` +
    `<button type="button" class="tn-btn ${!highlightTeam ? 'red' : 'line'}" data-hl="">Both CHPC sides</button>` +
    clubs.map((c) => `<button type="button" class="tn-btn ${highlightTeam === c ? 'red' : 'line'}" data-hl="${esc(c)}">${esc(c.replace(t.club, 'CHPC'))}</button>`).join('') +
    `</div></div>` +
    `<div class="dg-bracket-scroll"><div class="dg-bracket">` +
    cols.map((col, idx) =>
      `<div class="dg-b-col dg-b-c${idx}">` +
      `<p class="dg-b-ch">${esc(col.label)}</p>` +
      `<div class="dg-b-ms">${col.rows.map((m) => bracketNode(D, m, highlightTeam)).join('')}</div>` +
      `</div>`
    ).join('') +
    `</div></div>`;
}

export function renderWomenLeague(t: Tournament, today: string) {
  const D = new Draw(t);
  const standings = D.leagueStandings('women');
  const complete = D.leagueComplete('women');
  const womenMatches = t.matches.filter((m) => m.div === 'women').sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  const finalM = womenMatches.find((m) => /final/i.test(m.round));
  const leagueMs = womenMatches.filter((m) => /league/i.test(m.round));

  const tableRows = standings.map((r, i) =>
    `<tr class="${i < 2 ? 'top2' : ''}">` +
    `<td class="pos">${i + 1}</td>` +
    `<td class="tm">${esc(r.team.replace(/\s+Women$/, ''))}</td>` +
    `<td>${r.played}</td><td>${r.won}</td><td>${r.drawn}</td><td>${r.lost}</td>` +
    `<td>${r.gf}</td><td>${r.ga}</td><td>${r.gd >= 0 ? '+' : ''}${r.gd}</td>` +
    `<td class="pts">${r.pts}</td>` +
    `</tr>`
  ).join('');

  return `<div class="dg-sec-head">` +
    `<div><h2>3rd DGAR Women’s Polo Championship</h2><p>Five teams play a single round-robin league (16-12-2026 to 30-12-2026); the top two meet in the final on 05-01-2027.</p></div>` +
    `<div class="dg-hl-tools"><span class="tn-copied" id="cp-table" aria-live="polite"></span><button type="button" class="tn-btn line" data-copy-table>Copy table</button></div>` +
    `</div>` +
    `<div class="dg-league-grid">` +
    `<div class="dg-table-card">` +
    `<h3>League standings</h3>` +
    `<div class="table-scroll"><table class="dg-table"><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead>` +
    `<tbody>${tableRows}</tbody></table></div>` +
    `<p class="dg-table-note">Top two teams advance to the final on 05-01-2027 (2 pts win · 1 pt draw; sorted by points, goal difference, goals scored, head-to-head). Official standings and tie-breaks are confirmed by AMPA.${complete ? ' League phase complete.' : ''}</p>` +
    `</div>` +
    (finalM ? `<div class="dg-final-card"><h3>Women’s final</h3>${card(D, finalM, '', { today, team: '', share: true })}</div>` : '') +
    `</div>` +
    `<h3 class="dg-subh">All league matches (W1–W10)</h3>` +
    `<div class="tn-cards">${leagueMs.map((m) => card(D, m, '', { today, team: '', share: true })).join('')}</div>`;
}

export function renderShareHub(t: Tournament, today: string) {
  const D = new Draw(t);
  const clubs = D.clubList();
  const chpcMatches = D.path(t.club);
  const nextOrToday = D.on(today).length ? D.on(today) : t.matches.filter((m) => m.date >= today && !D.finished(m)).slice(0, 3);

  return `<div class="dg-sec-head">` +
    `<div><h2>Share fixtures &amp; results</h2><p>One-tap copy for WhatsApp and Instagram, or generate a matchday graphic from any match card.</p></div>` +
    `</div>` +
    `<div class="dg-share-grid">` +
    `<div class="dg-share-card">` +
    `<h3>Quick text summaries</h3>` +
    `<p>Formatted in plain text for WhatsApp groups, story captions or press notes.</p>` +
    `<div class="dg-share-btns">` +
    `<button type="button" class="tn-btn red" data-copy-chpc>Copy CHPC A &amp; B path</button>` +
    `<button type="button" class="tn-btn line" data-copy-table>Copy Women’s table</button>` +
    (D.on(today).length ? `<button type="button" class="tn-btn line" data-copy="${today}">Copy today’s matches</button>` : '') +
    `<button type="button" class="tn-btn line" data-copy-url>Copy page link</button>` +
    `</div>` +
    `<p class="tn-copied dg-share-status" id="dg-hub-status" aria-live="polite"></p>` +
    `</div>` +
    `<div class="dg-share-card">` +
    `<h3>CHPC at a glance</h3>` +
    `<ul class="dg-chpc-list">` +
    clubs.map((c) => {
      const first = D.path(c)[0]?.m;
      return `<li><b>${esc(c)}</b><span>${first ? `${wd(first.date)} ${fmt(first.date)} · ${esc(D.ground(first))}${D.time(first) ? ', ' + esc(D.time(first)) : ''} vs ${esc(D.label(D.slotName(first, 'a') === c ? first.b : first.a, first, D.slotName(first, 'a') === c ? 'b' : 'a'))}` : 'See draw'}</span></li>`;
    }).join('') +
    `</ul>` +
    `</div>` +
    `</div>` +
    `<h3 class="dg-subh">Create a match card image</h3>` +
    `<p class="dg-subp">Tap <b>Share card</b> on any match below (or in the Schedule or Bracket tabs) to export a 1080×1080 PNG card.</p>` +
    `<div class="tn-cards">${(chpcMatches.length ? chpcMatches.map((x) => x.m) : nextOrToday).slice(0, 6).map((m) => card(D, m, '', { today, team: t.club, share: true })).join('')}</div>`;
}

export function chpcFixturesText(t: Tournament) {
  const D = new Draw(t);
  const lines = [t.name, 'Chingkhei Hunba Polo Club — Men’s A & B fixtures', ''];
  for (const c of D.clubList()) {
    lines.push(c);
    for (const item of D.path(c)) {
      const m = item.m;
      const A = D.label(m.a, m, 'a'), B = D.label(m.b, m, 'b'), w = D.win(m);
      const tag = item.kind === 'ifwin' ? ' (if wins)' : '';
      if (m.status === 'played' && D.finished(m)) lines.push(`  • ${fmt(m.date)} (${D.mno(m.id)}): ${A} ${m.sa}–${m.sb} ${B}`);
      else if (m.status === 'walkover' && w) lines.push(`  • ${fmt(m.date)} (${D.mno(m.id)}): ${D.slotName(m, w)} won by walkover (${A} vs ${B})`);
      else lines.push(`  • ${wd(m.date)} ${fmt(m.date)}, ${D.ground(m)}${D.time(m) ? ' (' + D.time(m) + ')' : ''}: ${A} vs ${B}${tag}`);
    }
    lines.push('');
  }
  lines.push(`Live updates: chingkheihunba.club${t.path || '/dgar26/'}`);
  return lines.join('\n');
}

/** Draws a 1080×1080 CHPC-branded PNG matchday card onto a canvas element. */
export async function drawMatchCard(canvas: HTMLCanvasElement, t: Tournament, m: Match) {
  try { await document.fonts.ready; } catch {}
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = 1080, H = 1080;
  canvas.width = W;
  canvas.height = H;

  const D = new Draw(t);
  const A = D.label(m.a, m, 'a');
  const B = D.label(m.b, m, 'b');
  const w = D.win(m);
  const done = D.finished(m);
  const isLive = m.status === 'live';

  // Background: crest navy
  ctx.fillStyle = '#0f1f3d';
  ctx.fillRect(0, 0, W, H);

  // Subtle diagonal kit lattice on navy
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let x = -H; x < W + H; x += 36) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + H, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke();
  }

  // Top jersey-red banner + collar trim
  ctx.fillStyle = '#c4161c';
  ctx.fillRect(0, 0, W, 196);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 196, W, 5);
  ctx.fillStyle = '#0f1f3d'; ctx.fillRect(0, 201, W, 5);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 206, W, 5);
  ctx.fillStyle = '#c4161c'; ctx.fillRect(0, 211, W, 5);

  const dispFont = "'Big Shoulders Display Variable', 'Arial Narrow', sans-serif";
  const bodyFont = "'Instrument Sans Variable', system-ui, sans-serif";

  // Header copy
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 24px ${bodyFont}`;
  ctx.fillText('CHINGKHEI HUNBA POLO CLUB · MATCHDAY', 64, 72);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 58px ${dispFont}`;
  ctx.fillText(t.short.toUpperCase(), 64, 146);

  // Status pill on top right
  const statusText = isLive ? 'ONGOING' : m.status === 'walkover' ? 'WALKOVER' : m.status === 'postponed' ? 'POSTPONED' : done ? (w ? 'FULL TIME' : 'DRAW') : 'FIXTURE';
  ctx.font = `700 24px ${bodyFont}`;
  const sw = ctx.measureText(statusText).width + 44;
  ctx.fillStyle = '#0f1f3d';
  roundRect(ctx, W - 64 - sw, 52, sw, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(statusText, W - 64 - sw + 22, 84);

  // Match meta
  ctx.fillStyle = '#ff9a9d';
  ctx.font = `700 28px ${bodyFont}`;
  ctx.fillText(`${D.mno(m.id).toUpperCase()}  ·  ${m.round.toUpperCase()}`, 64, 294);

  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  ctx.font = `600 30px ${bodyFont}`;
  ctx.fillText(`${wdlName(m.date)} ${fmt(m.date)}  ·  ${D.ground(m)}${D.time(m) ? ' · ' + D.time(m) : ''}`, 64, 344);

  // White scoreboard card with a 12px jersey-red collar accent
  ctx.save();
  roundRect(ctx, 64, 392, W - 128, 496, 28);
  ctx.clip();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(64, 392, W - 128, 496);
  ctx.fillStyle = '#c4161c';
  ctx.fillRect(64, 392, W - 128, 12);
  ctx.restore();

  const drawTeamBlock = (name: string, score: string, yTop: number, isWin: boolean, isLose: boolean, isClub: boolean) => {
    ctx.fillStyle = isClub ? '#c4161c' : isLose ? '#4a5872' : '#0f1f3d';
    const lines = wrapText(ctx, name, W - 340, 56, dispFont);
    ctx.font = `${isLose ? 700 : 800} 54px ${dispFont}`;
    lines.slice(0, 2).forEach((ln, idx) => {
      ctx.fillText(ln, 112, yTop + idx * 58);
    });
    if (score) {
      ctx.fillStyle = isClub ? '#c4161c' : isWin ? '#c4161c' : isLose ? '#4a5872' : '#0f1f3d';
      ctx.font = `900 112px ${dispFont}`;
      ctx.textAlign = 'right';
      ctx.fillText(score, W - 112, yTop + 44);
      ctx.textAlign = 'left';
    }
  };

  const sA = (done || isLive) && typeof m.sa === 'number' ? String(m.sa) : m.status === 'walkover' && w === 'a' ? 'W/O' : '';
  const sB = (done || isLive) && typeof m.sb === 'number' ? String(m.sb) : m.status === 'walkover' && w === 'b' ? 'W/O' : '';

  drawTeamBlock(A, sA, 505, w === 'a', !!w && w !== 'a', D.isClub(A));

  // Divider with VS or dash
  ctx.fillStyle = '#d6deeb';
  ctx.fillRect(112, 628, W - 224, 2);
  if (!sA && !sB) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(112, 610, 64, 36);
    ctx.fillStyle = '#4a5872';
    ctx.font = `800 26px ${bodyFont}`;
    ctx.fillText('VS', 120, 637);
  }

  drawTeamBlock(B, sB, 725, w === 'b', !!w && w !== 'b', D.isClub(B));

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `700 28px ${bodyFont}`;
  ctx.fillText('chingkheihunba.club/dgar26', 64, 982);

  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = `500 22px ${bodyFont}`;
  ctx.fillText(`Organised by ${t.organiser} · Not an official AMPA record`, 64, 1022);
}

function wdlName(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, font: string) {
  ctx.font = `800 ${size}px ${font}`;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
    else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { dayText, matchShareText, standingsText };
