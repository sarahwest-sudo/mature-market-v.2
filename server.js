// Mature Market: live classroom game server (Express + Socket.IO). All games live in memory.
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const MM = require('./game/data');
const E = require('./game/engine');

const PORT = process.env.PORT || 3000;
const TEACHER_PIN = String(process.env.TEACHER_PIN || '1234');
if (!process.env.TEACHER_PIN) console.warn('TEACHER_PIN is not set: using the default PIN 1234. Set TEACHER_PIN on Render.');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 20000, pingTimeout: 30000 });

app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));
app.get('/data.js', (req, res) => res.sendFile(path.join(__dirname, 'game', 'data.js')));
app.get('/healthz', (req, res) => res.send('ok'));

const games = new Map();
const PHASE_IDS = MM.PHASES.map((p) => p.id);
const clean = (s, max) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const rid = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join(''); } while (games.has(c));
  return c;
}

function createGame() {
  const game = {
    code: newCode(), createdAt: Date.now(), touched: Date.now(),
    phase: 'lobby', round: 0, deck: MM.EVENTS.map((e) => e.id), eventId: null, eventTarget: null,
    timer: { endsAt: null, remaining: 0, paused: false },
    businesses: {}, decisions: {}, teamRequests: [], undo: null, final: null,
  };
  games.set(game.code, game);
  return game;
}

// Housekeeping: forget games after 8 hours without activity.
setInterval(() => {
  const cutoff = Date.now() - 8 * 3600 * 1000;
  for (const [code, g] of games) if (g.touched < cutoff) games.delete(code);
}, 15 * 60 * 1000).unref();

// ---------- helpers ----------
function setTimer(game, seconds) {
  game.timer = { endsAt: seconds ? Date.now() + seconds * 1000 : null, remaining: seconds * 1000, paused: false };
}
function phaseSeconds(id) { return (MM.PHASES.find((p) => p.id === id) || {}).seconds || 0; }

function blankDecision() {
  return { swot: null, hr: null, expansion: null, subExpansion: null, takeover: null, team: null, because: '', locked: false };
}

function list(game) { return Object.values(game.businesses); }
function playing(game) { return list(game).filter((b) => b.ready); }

function doneFor(game, b, phase) {
  const d = game.decisions[b.id];
  if (!d) return false;
  if (phase === 'event') return true;
  if (phase === 'swot') return !!d.swot;
  if (phase === 'hr') return !!d.hr;
  if (phase === 'expansion') return b.parentId ? true : !!d.expansion && (!b.subsidiaryId || !!d.subExpansion);
  if (phase === 'because') return d.locked;
  return true;
}

function takeoverTargets(game) {
  if (game.round < 3) return [];
  return list(game).filter((b) => E.isTakeoverTarget(game, b)).map((b) => {
    const claimedBy = list(game).find((x) => game.decisions[x.id] && game.decisions[x.id].takeover === b.id);
    return { id: b.id, name: b.name, claimedBy: claimedBy ? claimedBy.id : null };
  });
}

function cancelRequestsOf(game, id) {
  for (const t of game.teamRequests) if (t.status === 'pending' && (t.from === id || t.to === id)) t.status = 'cancelled';
}
function dissolveTeam(game, id) {
  const d = game.decisions[id];
  if (d && d.team) {
    const other = game.decisions[d.team];
    if (other && other.team === id) other.team = null;
    d.team = null;
  }
}

function scoresNow(game) {
  const all = list(game);
  const start = E.startStats(all.length);
  const s = all.map((b) => ({ id: b.id, ...E.scoreStats(b.stats, start) }));
  const rank = (key) => {
    const sorted = s.slice().sort((a, b) => b[key] - a[key]);
    const out = {};
    sorted.forEach((x) => { out[x.id] = 1 + sorted.filter((y) => y[key] > x[key]).length; });
    return out;
  };
  return { list: s, comp: rank('competitiveness'), eff: rank('efficiency'), overall: rank('overall') };
}

function publicBusiness(b) {
  return {
    id: b.id, name: b.name, firstName: b.firstName, industry: b.industry, style: b.style, why: b.why, ready: b.ready,
    connected: b.connected, stats: b.stats, history: b.history, parentId: b.parentId || null, subsidiaryId: b.subsidiaryId || null,
    status: b.rounds && b.rounds.length ? b.rounds[b.rounds.length - 1].status : null,
    declineStreak: b.rounds ? E.declineStreak(b) : 0,
  };
}

function roundRecord(rd) {
  if (!rd) return null;
  const { ledger, ...rest } = rd;
  return rest;
}

function resultsSummary(game) {
  if (!['results', 'final'].includes(game.phase) || !game.round) return null;
  const all = list(game);
  const rows = all.map((b) => {
    const rd = b.rounds[b.rounds.length - 1];
    return { id: b.id, name: b.name, share: b.stats.share, change: rd ? rd.after.share - rd.before.share : 0, status: rd ? rd.status : null, explain: rd ? rd.explain : [], because: rd ? rd.because : '', parentId: b.parentId || null };
  }).sort((a, b) => b.share - a.share);
  const byChange = rows.slice().sort((a, b) => b.change - a.change);
  const riser = byChange[0];
  const faller = byChange[byChange.length - 1];
  const total = all.reduce((a, b) => a + b.stats.share, 0);
  return { rows, riser, faller, rivalShare: Math.max(0, 100 - total) };
}

// ---------- views ----------
function teacherView(game) {
  const all = list(game);
  const view = {
    role: 'teacher', code: game.code, phase: game.phase, round: game.round, rounds: MM.ROUNDS,
    timer: game.timer, serverNow: Date.now(), deck: game.deck, eventId: game.eventId,
    eventTarget: game.eventTarget ? { id: game.eventTarget, name: (game.businesses[game.eventTarget] || {}).name } : null,
    businesses: all.map((b) => ({ ...publicBusiness(b), done: game.round ? doneFor(game, b, game.phase) : b.ready })),
    teamUps: [], takeoverWatch: [], results: resultsSummary(game), final: game.final,
    canUndo: game.phase === 'results' && !!game.undo,
  };
  if (game.round) {
    for (const t of game.teamRequests) {
      if (t.status === 'cancelled') continue;
      view.teamUps.push({ from: game.businesses[t.from].name, to: game.businesses[t.to].name, strategy: t.strategy, status: t.status });
    }
    for (const b of all) {
      const streak = E.declineStreak(b);
      if (b.parentId) continue;
      if (streak >= 2 && game.round >= 3) view.takeoverWatch.push({ name: b.name, text: `${b.name} has been in decline for ${streak} rounds. It is a takeover target this round.` });
      else if (streak >= 2) view.takeoverWatch.push({ name: b.name, text: `${b.name} has been in decline for ${streak} rounds. It becomes a takeover target from round 3.` });
      else if (streak === 1) view.takeoverWatch.push({ name: b.name, text: `${b.name} is in decline. One more red round and it becomes a takeover target from round ${Math.max(3, game.round + 2)}.` });
    }
    const tk = all.filter((b) => game.decisions[b.id] && game.decisions[b.id].takeover);
    for (const b of tk) view.takeoverWatch.unshift({ name: b.name, text: `${b.name} plans to take over ${game.businesses[game.decisions[b.id].takeover].name}.`, active: true });
  }
  if (game.phase === 'final') {
    view.reflections = all.map((b) => reflectionData(game, b));
  }
  return view;
}

function reflectionData(game, b) {
  return {
    business: publicBusiness(b),
    rounds: b.rounds.map(roundRecord),
    summary: game.final ? game.final.byId[b.id] : null,
  };
}

function studentView(game, id) {
  const me = game.businesses[id];
  if (!me) return { role: 'student', code: game.code, removed: true };
  const all = list(game);
  const d = game.decisions[id] || blankDecision();
  const view = {
    role: 'student', code: game.code, phase: game.phase, round: game.round, rounds: MM.ROUNDS,
    timer: game.timer, serverNow: Date.now(), eventId: game.eventId,
    eventTarget: game.eventTarget ? { id: game.eventTarget, name: (game.businesses[game.eventTarget] || {}).name } : null,
    me: { ...publicBusiness(me), rounds: me.rounds.map(roundRecord), pendingPayoffs: (me.pending || []).map((p) => p.label) },
    decision: d,
    takenIndustries: Object.fromEntries(all.filter((b) => b.industry && b.id !== id).map((b) => [b.industry, b.firstName])),
    classmates: all.filter((b) => b.id !== id).map((b) => ({
      id: b.id, name: b.name, industry: b.industry, status: publicBusiness(b).status, parentId: b.parentId || null, subsidiaryId: b.subsidiaryId || null,
      expansion: game.phase === 'expansion' && game.decisions[b.id] ? game.decisions[b.id].expansion : null,
      team: game.decisions[b.id] ? game.decisions[b.id].team : null,
    })),
    teamRequests: game.teamRequests.filter((t) => t.status === 'pending' && (t.from === id || t.to === id)),
    takeoverTargets: takeoverTargets(game).filter((t) => t.id !== id),
    parentDecision: me.parentId && game.decisions[me.parentId] ? { subExpansion: game.decisions[me.parentId].subExpansion, name: game.businesses[me.parentId].name } : null,
    subsidiary: me.subsidiaryId ? publicBusiness(game.businesses[me.subsidiaryId]) : null,
    waiting: game.round ? all.filter((b) => !doneFor(game, b, 'because')).length : 0,
    count: all.length,
  };
  if (game.round && ['results', 'final'].includes(game.phase)) {
    const sc = scoresNow(game);
    view.standing = { comp: sc.comp[id], eff: sc.eff[id], overall: sc.overall[id], of: all.length };
  }
  if (game.phase === 'final' && game.final) {
    view.final = game.final.byId[id];
    view.reflection = reflectionData(game, me);
  }
  return view;
}

// ---------- broadcast ----------
const pending = new Set();
function broadcast(game) {
  game.touched = Date.now();
  if (pending.has(game.code)) return;
  pending.add(game.code);
  setImmediate(async () => {
    pending.delete(game.code);
    const sockets = await io.in(game.code).fetchSockets();
    let tv = null;
    for (const s of sockets) {
      if (s.data.role === 'teacher') s.emit('state', tv || (tv = teacherView(game)));
      else if (s.data.role === 'student') s.emit('state', studentView(game, s.data.playerId));
    }
  });
}

// ---------- game flow ----------
function startRound(game, cardId) {
  if (game.round >= MM.ROUNDS) return 'All six rounds are done.';
  if (game.phase === 'lobby') {
    const all = list(game);
    if (all.length < 2) return 'At least two students need to join.';
    const notReady = all.filter((b) => !b.ready);
    if (notReady.length) return `Waiting for ${notReady.map((b) => b.firstName).join(', ')} to press I'm ready (or remove them).`;
    const start = E.startStats(all.length);
    for (const b of all) {
      b.stats = { ...start };
      b.core = MM.START.profit;
      b.history = [{ ...start }];
      b.rounds = [];
      b.pending = [];
      b.lastOneOffs = [];
    }
  } else if (game.phase !== 'results') return 'Finish this round first.';
  let id = cardId && game.deck.includes(cardId) ? cardId : game.deck[Math.floor(Math.random() * game.deck.length)];
  game.deck = game.deck.filter((x) => x !== id);
  game.round += 1;
  game.eventId = id;
  const card = MM.EVENT[id];
  const all = list(game);
  game.eventTarget = card.oneBusiness ? all[Math.floor(Math.random() * all.length)].id : null;
  game.decisions = Object.fromEntries(all.map((b) => [b.id, blankDecision()]));
  game.teamRequests = [];
  game.undo = null;
  game.phase = 'event';
  setTimer(game, phaseSeconds('event'));
  return null;
}

function resolve(game) {
  game.undo = structuredClone({ businesses: game.businesses, decisions: game.decisions, teamRequests: game.teamRequests });
  E.resolveRound(game);
  game.phase = 'results';
  setTimer(game, 0);
  if (game.round >= MM.ROUNDS) game.final = E.finalSummaries(game);
}

function nextPhase(game) {
  const i = PHASE_IDS.indexOf(game.phase);
  if (game.phase === 'because') return resolve(game);
  if (game.phase === 'results') {
    if (game.round >= MM.ROUNDS) { game.final = E.finalSummaries(game); game.phase = 'final'; }
    return;
  }
  if (i >= 0 && i < PHASE_IDS.length - 1) {
    game.phase = PHASE_IDS[i + 1];
    setTimer(game, phaseSeconds(game.phase));
    if (game.phase === 'expansion') {
      // subsidiaries do not choose their own expansion
      for (const b of list(game)) if (b.parentId) game.decisions[b.id].expansion = null;
    }
  }
}

function maybeAutoResolve(game) {
  if (game.phase === 'because' && list(game).every((b) => game.decisions[b.id].locked)) resolve(game);
}

// ---------- sockets ----------
io.on('connection', (socket) => {
  const reply = (cb, payload) => { if (typeof cb === 'function') cb(payload); };
  const teacherGame = () => (socket.data.role === 'teacher' ? games.get(socket.data.code) : null);
  const studentCtx = () => {
    if (socket.data.role !== 'student') return null;
    const game = games.get(socket.data.code);
    if (!game || !game.businesses[socket.data.playerId]) return null;
    return { game, me: game.businesses[socket.data.playerId], d: game.decisions[socket.data.playerId] };
  };

  // ----- teacher -----
  socket.on('teacher:create', ({ pin } = {}, cb) => {
    if (String(pin) !== TEACHER_PIN) return reply(cb, { error: 'That PIN is not right.' });
    const game = createGame();
    socket.data = { role: 'teacher', code: game.code };
    socket.join(game.code);
    reply(cb, { code: game.code });
    broadcast(game);
  });

  socket.on('teacher:resume', ({ pin, code } = {}, cb) => {
    if (String(pin) !== TEACHER_PIN) return reply(cb, { error: 'That PIN is not right.' });
    const game = games.get(String(code || '').toUpperCase());
    if (!game) return reply(cb, { error: 'That game has ended or the server restarted.' });
    socket.data = { role: 'teacher', code: game.code };
    socket.join(game.code);
    reply(cb, { code: game.code });
    broadcast(game);
  });

  const teacherAction = (name, fn) => socket.on(name, (arg = {}, cb) => {
    const game = teacherGame();
    if (!game) return reply(cb, { error: 'Not connected to a game.' });
    const err = fn(game, arg || {});
    reply(cb, err ? { error: err } : { ok: true });
    broadcast(game);
  });

  teacherAction('teacher:startRound', (game, { cardId }) => startRound(game, cardId));
  teacherAction('teacher:next', (game) => {
    if (game.phase === 'lobby') return 'Start round 1 first.';
    nextPhase(game);
  });
  teacherAction('teacher:addTime', (game) => {
    if (game.timer.paused) game.timer.remaining += 30000;
    else if (game.timer.endsAt) game.timer.endsAt = Math.max(game.timer.endsAt, Date.now()) + 30000;
    else game.timer = { endsAt: Date.now() + 30000, remaining: 30000, paused: false };
  });
  teacherAction('teacher:pause', (game) => {
    const t = game.timer;
    if (t.paused) game.timer = { endsAt: Date.now() + t.remaining, remaining: t.remaining, paused: false };
    else if (t.endsAt) game.timer = { endsAt: null, remaining: Math.max(0, t.endsAt - Date.now()), paused: true };
  });
  teacherAction('teacher:undo', (game) => {
    if (game.phase !== 'results' || !game.undo) return 'Nothing to undo.';
    Object.assign(game, game.undo);
    game.undo = null;
    game.final = null;
    for (const d of Object.values(game.decisions)) d.locked = false;
    game.phase = 'because';
    setTimer(game, phaseSeconds('because'));
  });
  teacherAction('teacher:kick', (game, { id }) => {
    if (game.phase !== 'lobby') return 'Students can only be removed before round 1.';
    delete game.businesses[id];
  });
  teacherAction('teacher:finish', (game) => {
    if (game.round < MM.ROUNDS || game.phase !== 'results') return 'Finish round 6 first.';
    nextPhase(game);
  });

  // ----- student -----
  socket.on('student:join', ({ code, name } = {}, cb) => {
    const game = games.get(String(code || '').trim().toUpperCase());
    if (!game) return reply(cb, { error: 'No game with that code. Check the code on the projector.' });
    if (game.phase !== 'lobby') return reply(cb, { error: 'This game has already started.' });
    let first = clean(name, 20).replace(/\s+/g, ' ');
    if (!first) return reply(cb, { error: 'Type your first name.' });
    first = first.charAt(0).toUpperCase() + first.slice(1);
    const names = new Set(list(game).map((b) => b.name));
    let bizName = `${first} Co.`;
    for (let i = 2; names.has(bizName); i++) bizName = `${first} ${i} Co.`;
    const id = rid();
    game.businesses[id] = { id, firstName: first, name: bizName, industry: null, style: null, why: '', ready: false, connected: true, stats: null, history: [], rounds: [] };
    socket.data = { role: 'student', code: game.code, playerId: id };
    socket.join(game.code);
    reply(cb, { code: game.code, id });
    broadcast(game);
  });

  socket.on('student:resume', ({ code, id } = {}, cb) => {
    const game = games.get(String(code || '').toUpperCase());
    if (!game || !game.businesses[id]) return reply(cb, { error: 'gone' });
    socket.data = { role: 'student', code: game.code, playerId: id };
    socket.join(game.code);
    game.businesses[id].connected = true;
    reply(cb, { code: game.code, id });
    broadcast(game);
  });

  const studentAction = (name, fn) => socket.on(name, (arg = {}, cb) => {
    const ctx = studentCtx();
    if (!ctx) return reply(cb, { error: 'Not connected to a game.' });
    const err = fn(ctx, arg || {});
    reply(cb, err ? { error: err } : { ok: true });
    if (!err) maybeAutoResolve(ctx.game);
    broadcast(ctx.game);
  });

  studentAction('student:setup', ({ game, me }, { industry, style, why }) => {
    if (game.phase !== 'lobby') return 'The game has started.';
    if (!MM.INDUSTRY[industry]) return 'Pick an industry.';
    if (list(game).some((b) => b.id !== me.id && b.industry === industry)) return 'Someone else just took that industry. Pick another.';
    me.industry = industry;
    if (style !== undefined) {
      if (!MM.STYLE[style]) return 'Pick a leadership style.';
      me.style = style;
    }
    if (why !== undefined) {
      const w = clean(why, 300);
      if (w.length < 10) return 'Write one sentence on why this style suits your business.';
      me.why = w;
      me.ready = true;
    }
  });
  studentAction('student:pickIndustry', ({ game, me }, { industry }) => {
    if (game.phase !== 'lobby') return 'The game has started.';
    if (!MM.INDUSTRY[industry]) return 'Pick an industry.';
    if (list(game).some((b) => b.id !== me.id && b.industry === industry)) return 'Someone else just took that industry.';
    me.industry = industry;
    me.ready = false;
  });
  studentAction('student:unready', ({ game, me }) => {
    if (game.phase !== 'lobby') return 'The game has started.';
    me.ready = false;
  });

  studentAction('student:swot', ({ game, d }, s) => {
    if (game.phase !== 'swot') return 'The SWOT check is closed.';
    d.swot = {
      s: clean(s.s, 300), w: clean(s.w, 300), o: clean(s.o, 300), t: clean(s.t, 300),
      trend: clean(s.trend, 300), relationship: clean(s.relationship, 300),
    };
  });
  studentAction('student:hr', ({ game, d }, { id }) => {
    if (game.phase !== 'hr') return 'HR strategy choices are closed.';
    if (!MM.HRS[id]) return 'Pick one HR strategy.';
    d.hr = id;
  });
  studentAction('student:expansion', ({ game, me, d }, { id, takeover }) => {
    if (game.phase !== 'expansion') return 'Expansion choices are closed.';
    if (me.parentId) return `${game.businesses[me.parentId].name} chooses your expansion strategy.`;
    if (id !== 'hold' && !MM.EXPANSION[id]) return 'Pick an expansion strategy or hold.';
    if (takeover) {
      if (id !== 'horizontal') return 'A takeover counts as horizontal growth.';
      const t = game.businesses[takeover];
      if (!t || !E.isTakeoverTarget(game, t)) return 'That business cannot be taken over.';
      if (!E.canBuy(me)) return 'You cannot take over another business right now.';
      const other = list(game).find((b) => b.id !== me.id && game.decisions[b.id].takeover === takeover);
      if (other) return `${other.name} has already claimed that takeover.`;
    }
    if (d.expansion !== id) {
      dissolveTeam(game, me.id);
      for (const t of game.teamRequests) if (t.status === 'pending' && t.from === me.id) t.status = 'cancelled';
    }
    d.expansion = id;
    d.takeover = takeover || null;
  });
  studentAction('student:subExpansion', ({ game, me, d }, { id }) => {
    if (game.phase !== 'expansion') return 'Expansion choices are closed.';
    if (!me.subsidiaryId) return 'You do not own a subsidiary.';
    if (id !== 'hold' && !MM.EXPANSION[id]) return 'Pick an expansion strategy or hold.';
    d.subExpansion = id;
  });
  studentAction('student:teamRequest', ({ game, me, d }, { to }) => {
    if (game.phase !== 'expansion') return 'Team-ups happen in the expansion step.';
    const other = game.businesses[to];
    if (!other || other.id === me.id) return 'Pick a classmate.';
    if (me.parentId || other.parentId) return 'Subsidiaries cannot team up.';
    if (!d.expansion || d.expansion === 'hold') return 'Pick an expansion strategy first.';
    if (d.team) return 'You already have a team-up this round.';
    if (game.decisions[to].team) return `${other.name} already has a team-up.`;
    for (const t of game.teamRequests) if (t.status === 'pending' && t.from === me.id) t.status = 'cancelled';
    game.teamRequests.push({ id: rid(), from: me.id, to, strategy: d.expansion, status: 'pending' });
  });
  studentAction('student:teamRespond', ({ game, me, d }, { requestId, accept }) => {
    if (game.phase !== 'expansion') return 'Team-ups happen in the expansion step.';
    const t = game.teamRequests.find((x) => x.id === requestId && x.to === me.id && x.status === 'pending');
    if (!t) return 'That request is no longer open.';
    if (!accept) { t.status = 'declined'; return; }
    const from = game.decisions[t.from];
    if (from.team || from.expansion !== t.strategy) { t.status = 'cancelled'; return 'That request is no longer open.'; }
    dissolveTeam(game, me.id);
    t.status = 'accepted';
    d.expansion = t.strategy;
    d.takeover = null;
    d.team = t.from;
    from.team = me.id;
    cancelRequestsOf(game, me.id);
    cancelRequestsOf(game, t.from);
    t.status = 'accepted';
  });
  studentAction('student:because', ({ game, d }, { text }) => {
    if (game.phase !== 'because') return 'Because lines are closed.';
    const tx = clean(text, 500);
    if (tx.length < 15) return 'Write your full because line first.';
    d.because = tx;
    d.locked = true;
  });

  socket.on('disconnect', () => {
    if (socket.data.role === 'student') {
      const game = games.get(socket.data.code);
      const me = game && game.businesses[socket.data.playerId];
      if (me) { me.connected = false; broadcast(game); }
    }
  });
});

server.listen(PORT, () => console.log(`Mature Market running on port ${PORT}`));
