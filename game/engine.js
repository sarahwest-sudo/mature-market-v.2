// Mature Market simulation engine. Pure functions over a game object.
const MM = require('./data');

const KEYS = ['share', 'profit', 'productivity', 'turnover', 'absenteeism', 'satisfaction'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
// Business names end in "Co.", so avoid "Co.." at the end of sentences.
const tidy = (s) => String(s).replace(/\.\.(?!\.)/g, '.');

// ---------- scoring ----------
// Points are awarded for improvement from the start value. No change earns about half the points.
const SCORE_RULES = {
  share: { base: 12, max: 25, per: 24, relative: true }, // per 1.0 relative change (e.g. +50% = +12)
  profit: { base: 12, max: 25, per: 3.75 }, // per $1m
  productivity: { base: 7, max: 15, per: 0.45 }, // per $1k
  turnover: { base: 7, max: 15, per: 1.6, lowerBetter: true }, // per 1 point
  absenteeism: { base: 5, max: 10, per: 4, lowerBetter: true }, // per 1 point
  satisfaction: { base: 5, max: 10, per: 3 }, // per 1 point
};

function startStats(n) {
  return { share: 100 / Math.max(1, n), ...MM.START };
}

function scoreStats(stats, start) {
  const pts = {};
  for (const k of KEYS) {
    const rule = SCORE_RULES[k];
    let change = rule.relative ? stats[k] / start[k] - 1 : stats[k] - start[k];
    if (rule.lowerBetter) change = -change;
    pts[k] = clamp(Math.round(rule.base + rule.per * change), 0, rule.max);
  }
  const competitiveness = pts.share + pts.profit;
  const efficiency = pts.productivity + pts.turnover + pts.absenteeism + pts.satisfaction;
  return { pts, competitiveness, efficiency, overall: competitiveness + efficiency };
}

// ---------- status badge ----------
function statusFrom(history, r) {
  const now = history[r];
  const then = history[Math.max(0, r - 2)];
  const d = (k, eps) => {
    const x = now[k] - then[k];
    return x > eps ? 1 : x < -eps ? -1 : 0;
  };
  const s = d('share', 0.05);
  const p = d('profit', 0.05);
  if (s === 1 && p === 1) return 'growth';
  if (s === -1 && p === -1) return 'decline';
  return 'stagnation';
}

// ---------- takeover rules ----------
function declineStreak(b) {
  let n = 0;
  for (let i = b.rounds.length - 1; i >= 0; i--) {
    if (b.rounds[i].status === 'decline') n++;
    else break;
  }
  return n;
}

function isTakeoverTarget(game, b) {
  return game.round >= 3 && !b.parentId && !b.subsidiaryId && declineStreak(b) >= 2;
}

function canBuy(b) {
  return !b.parentId && !b.subsidiaryId;
}

// ---------- round resolution ----------
function hrLabel(id) {
  return id && MM.HRS[id] ? MM.HRS[id].name : 'No HR strategy';
}
function expLabel(id) {
  return id && MM.EXPANSION[id] ? MM.EXPANSION[id].name : 'Hold';
}

function resolveRound(game) {
  const r = game.round;
  const card = MM.EVENT[game.eventId];
  const list = Object.values(game.businesses);
  const n = list.length;
  const ctx = {};

  // Takeovers agreed this round take effect now (they count as the buyer's horizontal growth).
  for (const b of list) {
    const d = game.decisions[b.id];
    if (d.takeover && game.businesses[d.takeover]) {
      const t = game.businesses[d.takeover];
      if (isTakeoverTarget(game, t) && canBuy(b)) {
        t.parentId = b.id;
        b.subsidiaryId = t.id;
        d.expansion = 'horizontal';
        d.tookOver = t.id;
        game.decisions[t.id].takenOverBy = b.id;
      }
    }
  }

  // Effective decisions
  for (const b of list) {
    const d = game.decisions[b.id];
    const hr = d.hr || null;
    let exp = d.expansion || 'hold';
    if (d.takenOverBy == null && b.parentId && game.decisions[b.parentId] && game.decisions[b.parentId].subExpansion) {
      exp = game.decisions[b.parentId].subExpansion;
    }
    const team = d.team && game.decisions[d.team] && game.decisions[d.team].team === b.id ? d.team : null;
    ctx[b.id] = { hr, exp, team, fit: MM.fitOf(b.style, exp), ledger: [], explain: [], oneOff: 0 };
  }

  const add = (c, num, label, delta, extra) => {
    if (Math.abs(delta) < 1e-9) return;
    c.ledger.push({ num, label, delta, round: r, ...(extra || {}) });
  };

  // ----- HR numbers -----
  const before = {};
  for (const b of list) {
    const c = ctx[b.id];
    const s = b.stats;
    before[b.id] = { ...s };
    const hr = c.hr;
    const H = hrLabel(hr);
    const soft = card ? (card.softenedBy.includes(hr) || (card.softenedBy.includes('expansion') && c.exp !== 'hold') || card.softenedBy.includes(c.exp)) : false;
    c.softened = soft;
    const isTarget = card && card.oneBusiness ? game.eventTarget === b.id : true;
    const E = card ? 'Event: ' + card.title : '';

    // Satisfaction
    let dSat = 0;
    const satHR = { eoc: 0.3, wellbeing: 0.4, dni: 0.6, flexible: 0.3, training: 0.3, restructuring: -1.0 }[hr] || 0;
    add(c, 'satisfaction', H, satHR); dSat += satHR;
    add(c, 'satisfaction', 'Mature market: routine sets in', -0.1); dSat -= 0.1;
    if (c.fit === 'clash') { add(c, 'satisfaction', 'Clash: leadership style vs expansion', -1); dSat -= 1; }
    if (c.team) { add(c, 'satisfaction', 'Team-up', 0.1); dSat += 0.1; }
    if (card && card.id === 'scandal' && isTarget) {
      const v = soft ? -0.3 : -1.5; add(c, 'satisfaction', E, v); dSat += v;
    }

    // Turnover
    let dTurn = 0;
    const turnHR = { eoc: -2, wellbeing: -1.5, flexible: -2, training: -0.5, restructuring: 3 }[hr] || 0;
    add(c, 'turnover', H, turnHR); dTurn += turnHR;
    add(c, 'turnover', 'Mature market: staff see fewer new opportunities', 0.5); dTurn += 0.5;
    const satKnockT = -(s.satisfaction - 6) * 0.4;
    add(c, 'turnover', 'Knock-on from staff satisfaction', satKnockT); dTurn += satKnockT;
    if (card && card.id === 'flexibility' && !soft) { add(c, 'turnover', E, 3); dTurn += 3; }

    // Absenteeism
    let dAbs = 0;
    const absHR = { wellbeing: -0.4, flexible: -0.2, restructuring: 0.3 }[hr] || 0;
    add(c, 'absenteeism', H, absHR); dAbs += absHR;
    add(c, 'absenteeism', 'Mature market: routine sets in', 0.1); dAbs += 0.1;
    const satKnockA = -(s.satisfaction - 6) * 0.1;
    add(c, 'absenteeism', 'Knock-on from staff satisfaction', satKnockA); dAbs += satKnockA;
    if (card && card.id === 'cyclone') { const v = soft ? 0.3 : 1.5; add(c, 'absenteeism', E, v); dAbs += v; }

    // Productivity
    let dProd = 0;
    if (b.pending && b.pending.length) {
      for (const p of b.pending) { add(c, 'productivity', p.label, p.delta, { payoff: true }); dProd += p.delta; }
      c.payoffs = b.pending.slice();
      b.pending = [];
    }
    add(c, 'productivity', 'Experience and better systems', 1); dProd += 1;
    const prodHR = { restructuring: 6, flexible: -1 }[hr] || 0;
    add(c, 'productivity', H, prodHR); dProd += prodHR;
    const satKnockP = (s.satisfaction - 6) * 0.8;
    add(c, 'productivity', 'Knock-on from staff satisfaction', satKnockP); dProd += satKnockP;
    const absKnockP = -(s.absenteeism - 4) * 0.8;
    add(c, 'productivity', 'Knock-on from absenteeism', absKnockP); dProd += absKnockP;
    if (card && card.id === 'disconnect') { const v = soft ? -1 : -4; add(c, 'productivity', E, v); dProd += v; }
    if (card && card.id === 'ai') { const v = soft ? 4 : -3; add(c, 'productivity', E, v); dProd += v; }
    // Payoffs that land next round
    if (hr === 'training') b.pending = (b.pending || []).concat([{ label: 'Training and development payoff', delta: 5 }]);
    if (c.exp === 'rnd') b.pending = (b.pending || []).concat([{ label: 'Research and development payoff', delta: 2 }]);

    c.next = {
      satisfaction: clamp(s.satisfaction + dSat, 0, 10),
      turnover: clamp(s.turnover + dTurn, 3, 45),
      absenteeism: clamp(s.absenteeism + dAbs, 1.5, 15),
      productivity: clamp(s.productivity + dProd, 50, 200),
    };
  }

  // ----- Market share (one shared market) -----
  const total = list.reduce((a, b) => a + b.stats.share, 0);
  let target = total;
  if (card && card.id === 'rival') target = total * 0.95;
  let rawTotal = 0;
  for (const b of list) {
    const c = ctx[b.id];
    const comps = [];
    const push = (label, g) => { if (Math.abs(g) > 1e-9) comps.push({ label, g }); };
    if (c.exp === 'hold') push('Holding: no expansion', -0.015);
    else push(expLabel(c.exp), 0.03 + (c.exp === 'horizontal' || c.exp === 'innovation' ? 0.01 : 0));
    if (c.fit === 'best') push('Best fit: ' + MM.STYLE[b.style].name + ' + ' + expLabel(c.exp), 0.04);
    if (c.fit === 'partial') push('Situational fit: ' + expLabel(c.exp), 0.02);
    if (c.team) push('Team-up with ' + game.businesses[c.team].name, 0.02);
    if (c.hr === 'eoc') push('Employer of choice', 0.03);
    if (c.hr === 'dni') push('Diversity and inclusion', 0.015);
    push('Knock-on from staff satisfaction', (b.stats.satisfaction - 6) * 0.005);
    if (card) {
      const E = 'Event: ' + card.title;
      if (card.id === 'plateau' && c.exp === 'hold') push(E, -0.04);
      if (card.id === 'scandal' && game.eventTarget === b.id) push(E, c.softened ? -0.01 : -0.06);
      if (card.id === 'rival') push(E, c.softened ? 0.02 : -0.02);
    }
    c.shareComps = comps;
    c.raw = b.stats.share * (1 + comps.reduce((a, x) => a + x.g, 0));
    rawTotal += c.raw;
  }
  for (const b of list) {
    const c = ctx[b.id];
    const scale = target / rawTotal;
    const newShare = c.raw * scale;
    let attributed = 0;
    for (const comp of c.shareComps) {
      const pts = b.stats.share * comp.g * scale;
      attributed += pts;
      add(c, 'share', comp.label, pts);
    }
    const resid = newShare - b.stats.share - attributed;
    add(c, 'share', card && card.id === 'rival' ? 'Shared market: the new rival and classmates growing' : 'Shared market: classmates growing too', resid);
    c.next.share = newShare;
  }

  // ----- Profit -----
  for (const b of list) {
    const c = ctx[b.id];
    const s = b.stats;
    let dCore = 0;
    const core = (label, v) => { add(c, 'profit', label, v, { core: true }); dCore += v; };
    core('Market share change', b.core * (c.next.share / s.share - 1) * 0.9);
    core('Labour productivity change', (c.next.productivity - s.productivity) * 0.08);
    core('Cost of replacing staff (turnover)', -(c.next.turnover - s.turnover) * 0.08);
    core('Cost of absenteeism', -(c.next.absenteeism - s.absenteeism) * 0.25);
    core('Mature market: costs creep up', -0.15);
    if (card && card.id === 'minwage') core('Event: ' + card.title, c.softened ? -0.3 : -0.8);
    if (c.hr === 'restructuring') core('Restructuring (redundancies): lower wage bill', 1.2);
    b.core += dCore;

    // One-off spending this round
    const hrCost = { eoc: -1.5, wellbeing: -1.0, dni: -0.5, training: -1.0 }[c.hr] || 0;
    const expCost = c.exp === 'hold' ? 0 : -0.4 + (['vertical', 'exporting', 'niche'].includes(c.exp) ? 0.3 : 0);
    c.oneOffs = [];
    if (hrCost) c.oneOffs.push({ label: hrLabel(c.hr) + ' spending', delta: hrCost });
    if (expCost) c.oneOffs.push({ label: expLabel(c.exp) + ' spending', delta: expCost });
    c.oneOff = hrCost + expCost;
  }
  // Subsidiaries send half their profit to their parent.
  for (const b of list) {
    const c = ctx[b.id];
    c.profitOwn = b.core + c.oneOff;
  }
  for (const b of list) {
    const c = ctx[b.id];
    let dividend = 0;
    if (b.subsidiaryId && ctx[b.subsidiaryId] && !game.decisions[b.id].tookOver) {
      dividend = Math.max(0, ctx[b.subsidiaryId].profitOwn) * 0.5;
      c.oneOffs.push({ label: 'Half of ' + game.businesses[b.subsidiaryId].name + '’s profit (subsidiary)', delta: dividend });
    }
    c.dividend = dividend;
    c.next.profit = c.profitOwn + dividend;
  }

  // ----- Commit, status, explanations -----
  for (const b of list) {
    const c = ctx[b.id];
    const prevOneOffs = b.lastOneOffs || [];
    for (const o of prevOneOffs) add(c, 'profit', o.label + ' ended (last round)', -o.delta, { oneOffEnd: true });
    for (const o of c.oneOffs) add(c, 'profit', o.label, o.delta, { oneOff: true });
    b.lastOneOffs = c.oneOffs;

    for (const k of KEYS) b.stats[k] = r2(c.next[k]);
    b.history.push({ ...b.stats });
    const status = statusFrom(b.history, b.history.length - 1);
    const prevStatus = b.rounds.length ? b.rounds[b.rounds.length - 1].status : null;
    const d = game.decisions[b.id];
    b.rounds.push({
      round: r,
      eventId: game.eventId,
      eventTarget: game.eventTarget || null,
      hr: c.hr,
      expansion: c.exp,
      expansionBy: b.parentId && !d.takenOverBy && game.decisions[b.parentId] && game.decisions[b.parentId].subExpansion ? b.parentId : null,
      fit: c.fit,
      team: c.team,
      tookOver: d.tookOver || null,
      takenOverBy: d.takenOverBy || null,
      swot: d.swot || null,
      because: d.because || '',
      softened: c.softened,
      status,
      prevStatus,
      before: before[b.id],
      after: { ...b.stats },
      ledger: c.ledger,
      explain: explainRound(game, b, c, card).map((x) => ({ tag: x.tag, text: tidy(x.text) })),
    });
  }
  return ctx;
}

function explainRound(game, b, c, card) {
  const out = [];
  const hit = card && (!card.oneBusiness || game.eventTarget === b.id);
  if (card && hit && card.id !== 'ai') {
    if (c.softened) {
      const by = card.softenedBy.includes(c.hr) ? hrLabel(c.hr) : expLabel(c.exp);
      out.push({ tag: 'Event softened', text: `${by} protected you from “${card.title}”.` });
    } else {
      out.push({ tag: 'Event hit', text: `“${card.title}” hit your ${MM.NUMBER[card.hits].short.toLowerCase()}.` });
    }
  }
  if (card && card.id === 'ai') {
    out.push(c.softened
      ? { tag: 'Event opportunity', text: 'Training meant your staff used the new AI tools well: productivity up.' }
      : { tag: 'Event hit', text: 'Without training, the AI and automation gap cost you productivity.' });
  }
  if (c.payoffs && c.payoffs.length) out.push({ tag: 'Payoff', text: c.payoffs.map((p) => p.label.replace(' payoff', '')).join(' and ') + ' last round lifted productivity this round.' });
  const st = MM.STYLE[b.style];
  if (c.fit === 'best') out.push({ tag: 'Best fit', text: `${st.name} + ${expLabel(c.exp).toLowerCase()} gave a market share bonus.` });
  if (c.fit === 'partial') out.push({ tag: 'Situational fit', text: `A situational leader adapted to ${expLabel(c.exp).toLowerCase()}: a smaller market share bonus.` });
  if (c.fit === 'clash') out.push({ tag: 'Clash', text: `${st.name} leadership clashes with ${expLabel(c.exp).toLowerCase()}: staff satisfaction down 1 point.` });
  if (c.exp === 'hold') out.push({ tag: 'Holding', text: 'With no expansion, the mature market slowly took share away from you.' });
  if (c.team) out.push({ tag: 'Team-up', text: `Teaming up with ${game.businesses[c.team].name} added market share for both of you.` });
  const d = game.decisions[b.id];
  if (d.tookOver) out.push({ tag: 'Takeover', text: `You took over ${game.businesses[d.tookOver].name} as horizontal growth. From next round half its profit comes to you.` });
  if (d.takenOverBy) out.push({ tag: 'Taken over', text: `${game.businesses[d.takenOverBy].name} took over your business. You keep playing as its subsidiary.` });
  if (c.dividend) out.push({ tag: 'Subsidiary', text: `Half of your subsidiary’s profit added $${r1(c.dividend)}m.` });
  const tradeoff = {
    eoc: 'Employer of choice incentives cost $1.5m profit this round.',
    wellbeing: 'Staff wellbeing programs cost $1m profit this round.',
    dni: 'Diversity and inclusion cost $0.5m profit this round.',
    flexible: 'Flexible rosters cost a little productivity.',
    training: 'Training cost $1m profit now; it pays off in productivity next round.',
    restructuring: 'Redundancies lifted profit but staff satisfaction fell and turnover rose.',
  }[c.hr];
  if (tradeoff) out.push({ tag: 'Trade-off', text: tradeoff });
  if (!c.hr) out.push({ tag: 'No HR strategy', text: 'You did not choose an HR strategy, so nothing protected your staff numbers.' });
  return out;
}

// ---------- end-of-game summaries ----------
function fmtNum(k, v) {
  if (k === 'share') return r1(v).toFixed(1) + '%';
  if (k === 'profit') return '$' + r1(v).toFixed(1) + 'm';
  if (k === 'productivity') return '$' + Math.round(v) + 'k';
  if (k === 'turnover') return Math.round(v * 10) / 10 + '%';
  if (k === 'absenteeism') return r1(v).toFixed(1) + '%';
  if (k === 'satisfaction') return r1(v).toFixed(1);
  return String(v);
}
function fmtDelta(k, v) {
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (k === 'share') return sign + r1(a).toFixed(1) + ' pts';
  if (k === 'profit') return sign + '$' + r1(a).toFixed(1) + 'm';
  if (k === 'productivity') return sign + '$' + r1(a) + 'k';
  if (k === 'turnover' || k === 'absenteeism') return sign + r1(a) + ' pts';
  return sign + r1(a);
}

function causesFor(b, k) {
  const agg = {};
  const last = b.rounds.length;
  for (const rd of b.rounds) {
    for (const e of rd.ledger) {
      if (e.num !== k) continue;
      if (k === 'profit' && (e.oneOff || e.oneOffEnd)) {
        if (!(e.oneOff && rd.round === b.rounds[last - 1].round)) continue; // only final-round spending still counts
      }
      const key = e.label;
      agg[key] = agg[key] || { label: key, delta: 0, rounds: new Set() };
      agg[key].delta += e.delta;
      agg[key].rounds.add(rd.round);
    }
  }
  const lowerBetter = MM.NUMBER[k].lowerBetter;
  const items = Object.values(agg)
    .filter((x) => Math.abs(x.delta) >= (k === 'share' ? 0.05 : 0.1))
    .map((x) => ({ label: x.label, delta: x.delta, good: lowerBetter ? x.delta < 0 : x.delta > 0, rounds: [...x.rounds].sort((a, c) => a - c) }))
    .sort((a, c) => Math.abs(c.delta) - Math.abs(a.delta))
    .slice(0, 4);
  return items;
}

function roundsText(rs, total) {
  if (total && rs.length === total && total > 2) return 'every round';
  if (rs.length > 2 && rs[rs.length - 1] - rs[0] === rs.length - 1) return `rounds ${rs[0]}\u2013${rs[rs.length - 1]}`;
  return (rs.length === 1 ? 'round ' : 'rounds ') + rs.join(', ');
}

function causeSentence(k, items, total) {
  if (!items.length) return 'Very little changed this number.';
  return items.slice(0, 3).map((i) => `${i.label} (${roundsText(i.rounds, total)}) ${fmtDelta(k, i.delta)}`).join('; ') + '.';
}

function finalSummaries(game) {
  const list = Object.values(game.businesses);
  const start = startStats(list.length);
  const rows = list.map((b) => ({ b, score: scoreStats(b.stats, start) }));
  rows.sort((a, c) => c.score.overall - a.score.overall || c.score.competitiveness - a.score.competitiveness || a.b.name.localeCompare(c.b.name));
  rows.forEach((row, i) => { row.rank = i + 1; });
  const out = {};
  rows.forEach((row, i) => {
    const b = row.b;
    const numbers = KEYS.map((k) => {
      const items = causesFor(b, k);
      return { id: k, start: start[k], end: b.stats[k], points: row.score.pts[k], max: SCORE_RULES[k].max, causes: items, because: causeSentence(k, items, b.rounds.length) };
    });
    // per-round score movement -> best and costliest decision
    let prev = scoreStats(b.history[0], start).overall;
    const moves = b.rounds.map((rd, idx) => {
      const sc = scoreStats(b.history[idx + 1], start).overall;
      const mv = sc - prev;
      prev = sc;
      return { rd, mv };
    });
    const best = moves.slice().sort((a, c) => c.mv - a.mv)[0];
    const worst = moves.slice().sort((a, c) => a.mv - c.mv)[0];
    const describe = (m) => {
      if (!m) return '';
      const rd = m.rd;
      const parts = [hrLabel(rd.hr).toLowerCase(), rd.expansion === 'hold' ? 'holding (no expansion)' : expLabel(rd.expansion).toLowerCase() + (rd.fit === 'best' ? ' (best fit)' : rd.fit === 'clash' ? ' (clash)' : '')];
      let s = `Round ${rd.round}: ${parts[0]} + ${parts[1]}${rd.team ? ' with ' + game.businesses[rd.team].name : ''}.`;
      const chg = KEYS.map((k) => ({ k, d: rd.after[k] - rd.before[k], w: Math.abs(scoreStats({ ...rd.before, [k]: rd.after[k] }, start).overall - scoreStats(rd.before, start).overall) }))
        .sort((a, c) => c.w - a.w).slice(0, 2);
      s += ' ' + chg.map((x) => `${MM.NUMBER[x.k].short} ${fmtDelta(x.k, x.d)}`).join(', ') + '.';
      s += ` Your score moved ${m.mv >= 0 ? '+' : '−'}${Math.abs(m.mv)}.`;
      if (rd.prevStatus && rd.prevStatus !== rd.status) s += ` You moved from ${rd.prevStatus} to ${rd.status}.`;
      return tidy(s);
    };
    let whyPlace;
    if (i === 0) {
      const next = rows[1];
      whyPlace = next ? `You finished on top. ${next.b.name} was ${row.score.overall - next.score.overall} point${row.score.overall - next.score.overall === 1 ? '' : 's'} behind (${next.score.overall}).` : 'You finished on top.';
    } else {
      const above = rows[i - 1];
      const dc = above.score.competitiveness - row.score.competitiveness;
      const de = above.score.efficiency - row.score.efficiency;
      const part = (d, name) => (d > 0 ? `${d} more on ${name}` : d < 0 ? `${-d} less on ${name}` : `the same on ${name}`);
      const gap = above.score.overall - row.score.overall;
      whyPlace = `${above.b.name} scored ${above.score.overall}: ${part(dc, 'competitiveness')} and ${part(de, 'efficiency')}. You were ${gap} point${gap === 1 ? '' : 's'} behind.`;
    }
    const compItems = numbers.filter((x) => x.id === 'share' || x.id === 'profit');
    const effItems = numbers.filter((x) => x.id !== 'share' && x.id !== 'profit');
    const short = (arr, label) => {
      const good = arr.filter((x) => x.points >= x.max * 0.6).map((x) => MM.NUMBER[x.id].short.toLowerCase());
      const bad = arr.filter((x) => x.points <= x.max * 0.3).map((x) => MM.NUMBER[x.id].short.toLowerCase());
      let s = '';
      if (good.length) s += `Strong ${good.join(' and ')}. `;
      if (bad.length) s += `Weak ${bad.join(' and ')}. `;
      if (!s) s = `Your ${label} numbers stayed close to where they started. `;
      return s.trim();
    };
    out[b.id] = {
      rank: row.rank,
      of: rows.length,
      score: row.score,
      status: b.rounds.length ? b.rounds[b.rounds.length - 1].status : 'stagnation',
      numbers,
      best: describe(best),
      worst: worst && best && worst.rd.round !== best.rd.round ? describe(worst) : 'No round lost you points.',
      whyPlace: tidy(whyPlace),
      compShort: short(compItems, 'competitiveness'),
      effShort: short(effItems, 'efficiency'),
    };
  });
  return { order: rows.map((r) => r.b.id), byId: out };
}

module.exports = {
  KEYS, SCORE_RULES, startStats, scoreStats, statusFrom, resolveRound, isTakeoverTarget, canBuy, declineStreak,
  finalSummaries, fmtNum, fmtDelta, hrLabel, expLabel,
};
