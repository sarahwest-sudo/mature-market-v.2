// Teacher / projector screens (T1–T5).
(() => {
  const { esc, statusBadge } = U;
  const socket = io();
  const app = document.getElementById('app');
  const KEY = 'mm_teacher';
  let S = null;
  let pinDraft = '';
  let loginError = '';
  let nextCard = '';
  let hidePrompts = false;
  try { hidePrompts = localStorage.getItem('mm_hide_prompts') === '1'; } catch {}

  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const save = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} };
  const send = (ev, data) => new Promise((res) => socket.emit(ev, data, (r) => { if (r && r.error) U.toast(r.error); res(r || {}); }));

  socket.on('connect', () => {
    const s = saved();
    if (s && S) socket.emit('teacher:resume', s, (r) => { if (r.error) { U.toast(r.error); } });
    else render();
  });
  socket.on('state', (st) => { S = st; render(); });
  setInterval(() => {
    const el = document.getElementById('timer');
    if (el && S) { const t = U.timerText(S.timer); el.textContent = t.text; el.className = 'timer ' + t.cls; }
  }, 250);

  function render() {
    const a = document.activeElement;
    const keep = a && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
    app.innerHTML = view().replace(/Co\.\./g, 'Co.'); // names end in "Co."
    if (keep) { const el = document.getElementById(keep.id); if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch {} } }
  }
  const nameOf = (id) => ((S.businesses || []).find((b) => b.id === id) || {}).name || '';

  function view() {
    if (!S) return loginView();
    const body = { lobby: lobbyView, event: eventView, swot: decideView, hr: decideView, expansion: decideView, because: decideView, results: resultsView, final: finalView }[S.phase]();
    return topbar() + `<div class="wrap" style="max-width:1400px">${body}</div>`;
  }

  function topbar() {
    const t = U.timerText(S.timer, S.serverNow);
    const label = S.phase === 'lobby' ? 'Teacher screen · Lobby' : S.phase === 'final' ? 'Final leaderboard' : `Round ${S.round} of ${S.rounds}` + (S.phase === 'event' ? ' · Event' : S.phase === 'results' ? ' · Results' : '');
    const order = MM.PHASES.map((p) => p.id);
    const cur = order.indexOf(S.phase);
    const pills = ['swot', 'hr', 'expansion', 'because'].includes(S.phase)
      ? `<span class="pills" style="margin:0 0 0 10px">${MM.PHASES.map((p, i) => `<span class="pill ${i === cur ? 'on' : i < cur ? 'done' : ''}">${p.label}${i < cur ? ' ✓' : ''}</span>`).join('')}</span>` : '';
    return `<div class="topbar"><span class="brand">Mature Market</span><span class="sub">${label}</span>${pills}
      <span class="right">${S.phase === 'lobby' ? '<span class="sub">PIN protected</span>' : ''}
      <button class="btn sm" data-act="prompts" title="Teacher prompts">${hidePrompts ? 'Show' : 'Hide'} prompts</button>
      <span id="timer" class="timer ${t.cls}">${t.text}</span></span></div>`;
  }

  // ---------- login ----------
  function loginView() {
    const s = saved();
    return `<div class="topbar"><span class="brand">Mature Market</span><span class="sub">Teacher screen</span></div>
    <div class="wrap" style="max-width:440px"><div class="panel" style="margin-top:50px">
      <h2>Teacher sign in</h2>
      <p class="muted">Enter the teacher PIN to create a game for this lesson. Nothing is saved between lessons.</p>
      <label class="lbl" for="pin">Teacher PIN</label>
      <input type="text" id="pin" inputmode="numeric" autocomplete="off" style="-webkit-text-security:disc" value="${esc(pinDraft)}">
      ${loginError ? `<p style="color:#ff8a80" class="small">${esc(loginError)}</p>` : ''}
      <button class="btn white block" style="margin-top:14px" data-act="create">Create a new game</button>
      ${s ? `<button class="btn block" style="margin-top:8px" data-act="resume">Rejoin game ${esc(s.code)}</button>` : ''}
    </div></div>`;
  }

  // ---------- T1 lobby ----------
  function cardPicker(label) {
    const opts = (S.deck || []).map((id) => `<option value="${id}" ${nextCard === id ? 'selected' : ''}>${esc(MM.EVENT[id].title)} (${esc(MM.EVENT[id].factor)})</option>`).join('');
    return `<div class="panel" style="margin-bottom:10px"><b class="small">Next card</b>
      <select id="nextcard" style="margin-top:6px"><option value="">Random</option>${opts}</select>
      <p class="tiny muted" style="margin:6px 0 0">${S.deck.length} of 8 cards left. Random, or choose one.</p></div>
      <button class="btn white block" data-act="start">${label}</button>`;
  }
  function lobbyView() {
    const all = S.businesses;
    const ready = all.filter((b) => b.ready).length;
    const url = location.origin;
    const rows = all.map((b) => `<tr><td><b>${esc(b.name)}</b>${b.connected ? '' : ' <span class="tiny muted">(offline)</span>'}</td><td>${esc(U.industryLabel(b.industry))}</td><td>${b.style ? esc(MM.STYLE[b.style].name) : ''}</td>
      <td>${b.ready ? '<span class="good">✓</span>' : '<span style="color:var(--amber)">Choosing</span>'}</td><td><button class="btn sm" style="color:var(--ink);border-color:var(--line)" data-act="kick" data-id="${b.id}" title="Remove">✕</button></td></tr>`).join('');
    return `<div class="grid" style="grid-template-columns:340px 1fr">
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="panel" style="text-align:center"><div class="muted">Go to <b style="color:#fff">${esc(url)}</b>, then type</div>
          <div class="bigcode">${esc(S.code)}</div><div class="muted">${ready} of ${all.length} ready</div></div>
        ${hidePrompts ? '' : `<div class="panel small"><b>Run sheet (90 min)</b><br>0–5 min: students join and set up<br>5–71 min: 6 rounds, about 11 min each<br>71–86 min: final leaderboard, print reflections<br>86–90 min: pack up
          <p class="muted" style="margin-top:8px">Say: “You are your own business in the maturity stage. Grow, stagnate or decline is up to you.”</p></div>`}
        <div style="margin-top:auto">${cardPicker('Start round 1')}</div>
      </div>
      <div class="panel light"><h3>Businesses in this market</h3>
        ${all.length ? `<table class="data"><thead><tr><th>Business</th><th>Industry (modelled on)</th><th>Leadership style</th><th>Ready</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">Waiting for students to join…</p>'}
      </div></div>`;
  }

  // ---------- T2 event ----------
  function eventView() {
    const card = MM.EVENT[S.eventId];
    return `<div class="grid" style="grid-template-columns:1fr 260px">
      <div class="eventcard">
        <div><span class="badge factor">${esc(card.factor)}${card.factor === 'Maturity challenge' ? '' : ' factor (STEEPLE)'}</span></div>
        <h1 style="margin-top:14px">${esc(card.title)}</h1>
        <p class="story">${esc(card.story)}</p>
        ${card.oneBusiness && S.eventTarget ? `<p class="story"><b>The named business: ${esc(S.eventTarget.name)}</b></p>` : ''}
        <p class="story">${esc(card.rule)}</p>
        <div class="foot">Hits: ${esc(MM.NUMBER[card.hits].short.toLowerCase())}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        ${hidePrompts ? '' : `<div class="panel small"><b>Teacher prompt</b><p class="muted" style="margin-top:6px">${esc(card.prompt)}</p></div>`}
        <div style="margin-top:auto;display:flex;gap:8px"><button class="btn" data-act="pause">${S.timer.paused ? 'Resume' : 'Pause'}</button><button class="btn white" style="flex:1" data-act="next">Start decisions</button></div>
      </div></div>`;
  }

  // ---------- T3 decisions ----------
  const PROMPTS = {
    swot: 'Ask: “What is one trend in your data? What is one relationship?” A trend is one number moving the same way over time. A relationship is two numbers moving together.',
    hr: 'Ask: “Which number are you trying to fix? Is that competitiveness or efficiency?”',
    expansion: 'Check your leadership style card. Which expansion strategy is your best fit? Who else is on it? Go and talk to them.',
    because: 'Your because line needs the strategy, a number from your data, and a link to competitiveness or efficiency.',
  };
  const NEXT = { swot: 'Next: HR strategy', hr: 'Next: expansion', expansion: 'Next: because', because: 'Show results' };
  function decideView() {
    const label = MM.PHASES.find((p) => p.id === S.phase).label;
    const notDone = S.businesses.filter((b) => !b.done).length;
    const tiles = S.businesses.map((b) => {
      const warn = b.declineStreak >= 1 && !b.parentId;
      const sub = b.parentId ? `<div class="s" style="color:#c9b8ff">Subsidiary of ${esc(nameOf(b.parentId))}</div>` : '';
      return `<div class="w ${warn ? 'warn' : ''}"><b>${esc(b.name)}</b>
        <div class="s ${b.done ? 'okc' : 'waitc'}">${b.done ? '✓ ' + label + (S.phase === 'because' ? ' locked' : ' done') : 'Choosing…'}</div>
        ${warn ? `<div class="s" style="color:#ff9d90">Decline ${b.declineStreak} of 2</div>` : ''}${sub}${b.connected ? '' : '<div class="s muted">offline</div>'}</div>`;
    }).join('');
    const teams = S.teamUps.filter((t) => t.status !== 'cancelled');
    return `<div class="grid" style="grid-template-columns:1fr 320px">
      <div><h3>Who’s done <span class="muted small" style="font-weight:400">(choices stay hidden until results) · ${S.businesses.length - notDone} of ${S.businesses.length}</span></h3>
        <div class="who">${tiles}</div>
        ${hidePrompts ? '' : `<div class="panel small" style="margin-top:18px"><b>Teacher prompt:</b> ${esc(PROMPTS[S.phase])}</div>`}
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="panel light"><h3>Team-ups this round</h3>${teams.length ? teams.map((t) => `<p class="small" style="margin:4px 0">${t.status === 'accepted' ? `<b>${esc(t.from)} + ${esc(t.to)}</b> on ${esc(U.expName(t.strategy).toLowerCase())}` : `<span class="muted">${esc(t.from)} asked ${esc(t.to)} (${esc(U.expName(t.strategy).toLowerCase())}): ${t.status}</span>`}</p>`).join('') : '<p class="small muted">None yet.</p>'}</div>
        ${S.takeoverWatch.length ? `<div class="panel warn"><h3>Takeover watch</h3>${S.takeoverWatch.map((x) => `<p class="small" style="margin:4px 0">${esc(x.text)}</p>`).join('')}</div>` : ''}
        <div style="margin-top:auto;display:flex;gap:8px"><button class="btn" data-act="addtime">+30 sec</button><button class="btn" data-act="pause">${S.timer.paused ? 'Resume' : 'Pause'}</button>
          <button class="btn white" style="flex:1" data-act="next">${NEXT[S.phase]}${S.phase === 'because' && notDone ? ` (${notDone} not locked)` : ''}</button></div>
      </div></div>`;
  }

  // ---------- T4 results ----------
  function resultsView() {
    const R = S.results;
    const max = Math.max(...R.rows.map((r) => r.share), R.rivalShare || 0) * 1.05;    const bar = (name, share, status, cls, sub) => `<div class="bar"><span>${esc(name)}${sub ? `<br><span class="tiny" style="color:var(--purple)">${esc(sub)}</span>` : ''}</span><div class="track"><div class="fill ${cls || ''}" style="width:${(share / max) * 100}%"></div></div><span class="num small">${share.toFixed(1)}%</span><span>${status ? statusBadge(status) : ''}</span></div>`;
    const bars = R.rows.map((r) => bar(r.name, r.share, r.status, '', r.parentId ? 'subsidiary of ' + nameOf(r.parentId) : '')).join('') + (R.rivalShare > 0.05 ? bar('New rival', R.rivalShare, null, 'rival') : '');
    const good = ['Best fit', 'Team-up', 'Event softened', 'Event opportunity', 'Payoff', 'Takeover', 'Situational fit', 'Subsidiary'];
    const bad = ['Clash', 'Holding', 'Event hit', 'No HR strategy', 'Taken over', 'Trade-off'];
    const reason = (r, tags) => r.explain.filter((x) => tags.includes(x.tag)).slice(0, 2).map((x) => x.text).join(' ');
    const sign = (v) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1);
    const lines = [R.riser, R.faller].filter((r, i, a) => r && r.because && a.indexOf(r) === i);
    const last = S.round >= S.rounds;
    return `<div class="grid" style="grid-template-columns:1fr 360px">
      <div class="panel light"><div style="display:flex;justify-content:space-between"><h3>Market share: one shared market</h3><span class="tiny muted">Status after this round</span></div><div class="bars">${bars}</div></div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="panel small">
          <b class="okc">Biggest riser: ${esc(R.riser.name)} ${sign(R.riser.change)}</b><p class="muted" style="margin:2px 0 8px">${esc(reason(R.riser, good))}</p>
          <b style="color:#ff9d90">Biggest faller: ${esc(R.faller.name)} ${sign(R.faller.change)}</b><p class="muted" style="margin:2px 0 0">${esc(reason(R.faller, bad))}</p></div>
        <div class="panel light"><h3>Because lines to discuss</h3>${lines.map((r) => `<div class="quote"><b>${esc(r.name)}:</b> “${esc(r.because)}”</div>`).join('') || '<p class="small muted">No because lines this round.</p>'}
          <p class="small bold">Ask: competitive or efficient? Which number proves it?</p></div>
        <div style="margin-top:auto;display:flex;gap:8px;flex-direction:column">
          ${last ? '<button class="btn white block" data-act="finish">Show final leaderboard</button>' : cardPicker(`Flip round ${S.round + 1} card`)}
          ${S.canUndo ? '<button class="btn block" data-act="undo">Undo round</button>' : ''}
        </div>
      </div></div>`;
  }

  // ---------- T5 final ----------
  function finalView() {
    const F = S.final;
    if (!F) return '';
    const byId = Object.fromEntries(S.businesses.map((b) => [b.id, b]));
    const rows = F.order.map((id) => {
      const b = byId[id];
      const f = F.byId[id];
      const tag = b.parentId ? ` <span class="tiny" style="color:var(--purple)">subsidiary of ${esc(nameOf(b.parentId))}</span>` : b.subsidiaryId ? ` <span class="tiny" style="color:var(--purple)">owns ${esc(nameOf(b.subsidiaryId))}</span>` : '';
      const color = { growth: 'var(--green)', stagnation: 'var(--amber)', decline: 'var(--red)' }[f.status];
      return `<tr><td>${f.rank}</td><td><b>${esc(b.name)}</b>${tag}</td><td class="num">${f.score.competitiveness}</td><td class="num">${f.score.efficiency}</td><td class="num"><b>${f.score.overall}</b></td><td style="color:${color};font-weight:600">${f.status[0].toUpperCase() + f.status.slice(1)}</td></tr>`;
    }).join('');
    const top = (key) => F.order.slice().sort((a, b) => F.byId[b].score[key] - F.byId[a].score[key])[0];
    const mc = top('competitiveness');
    const me = top('efficiency');
    const to = F.order[0];
    return `<div class="grid" style="grid-template-columns:1fr 340px">
      <div class="panel light"><table class="data"><thead><tr><th>#</th><th>Business</th><th class="num">Competitiveness /50</th><th class="num">Efficiency /50</th><th class="num">Overall</th><th>Final status</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div style="display:flex;flex-direction:column;gap:12px">
        <div class="panel"><h3>Awards</h3>
          <div class="tiny muted">Most competitive</div><div class="bold" style="margin-bottom:6px">${esc(byId[mc].name)}</div>
          <div class="tiny muted">Most efficient</div><div class="bold" style="margin-bottom:6px">${esc(byId[me].name)}</div>
          <div class="tiny muted">Top overall</div><div class="bold">${esc(byId[to].name)}</div></div>
        ${hidePrompts ? '' : `<div class="panel small"><b>Discuss:</b> ${esc(byId[mc].name)} won on competitiveness${mc === me ? ' and efficiency' : `, ${esc(byId[me].name)} on efficiency`}. Which HR strategy made the biggest difference, and why?</div>`}
        <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px">
          <button class="btn white block" data-act="printall">Print all reflections</button>
          <button class="btn block" data-act="markbook">Copy results for markbook</button>
          <button class="btn block" data-act="newgame">End and start a new game</button>
        </div>
      </div></div>`;
  }

  // ---------- actions ----------
  app.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    if (act === 'create' || act === 'resume') {
      pinDraft = document.getElementById('pin').value.trim();
      const ev = act === 'create' ? 'teacher:create' : 'teacher:resume';
      const s = saved();
      socket.emit(ev, { pin: pinDraft, code: s && s.code }, (r) => {
        if (r.error) { loginError = r.error; if (act === 'resume' && /ended/.test(r.error)) save(null); render(); return; }
        save({ pin: pinDraft, code: r.code });
      });
    }
    if (act === 'prompts') { hidePrompts = !hidePrompts; try { localStorage.setItem('mm_hide_prompts', hidePrompts ? '1' : '0'); } catch {} render(); }
    if (act === 'start') { const r = await send('teacher:startRound', { cardId: nextCard || null }); if (r.ok) nextCard = ''; }
    if (act === 'next') {
      const notDone = S.businesses.filter((b) => !b.done).length;
      if (S.phase === 'because' && notDone && !confirm(`${notDone} student${notDone === 1 ? ' has' : 's have'} not locked in. Show results anyway? Missing choices count as no HR strategy and hold.`)) return;
      send('teacher:next');
    }
    if (act === 'pause') send('teacher:pause');
    if (act === 'addtime') send('teacher:addTime');
    if (act === 'undo') { if (confirm('Undo this round? Everyone goes back to the because step with their choices kept.')) send('teacher:undo'); }
    if (act === 'kick') { if (confirm('Remove this student from the game?')) send('teacher:kick', { id: el.dataset.id }); }
    if (act === 'finish') send('teacher:finish');
    if (act === 'printall') {
      const names = Object.fromEntries(S.businesses.map((b) => [b.id, b.name]));
      const order = S.final.order;
      const html = order.map((id) => S.reflections.find((r) => r.business.id === id)).filter(Boolean).map((r) => U.reflection(r, (i) => names[i] || '')).join('');
      U.printHTML(html);
    }
    if (act === 'markbook') {
      const byId = Object.fromEntries(S.businesses.map((b) => [b.id, b]));
      const lines = [['Rank', 'First name', 'Business', 'Industry', 'Leadership style', 'Competitiveness /50', 'Efficiency /50', 'Overall /100', 'Final status'].join('\t')];
      for (const id of S.final.order) {
        const b = byId[id];
        const f = S.final.byId[id];
        lines.push([f.rank, b.firstName, b.name, MM.INDUSTRY[b.industry].name, MM.STYLE[b.style].name, f.score.competitiveness, f.score.efficiency, f.score.overall, f.status].join('\t'));
      }
      const text = lines.join('\n');
      try { await navigator.clipboard.writeText(text); U.toast('Copied. Paste into your markbook spreadsheet.'); }
      catch {
        const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); U.toast('Copied. Paste into your markbook spreadsheet.'); } catch { U.toast('Copy failed.'); }
        ta.remove();
      }
    }
    if (act === 'newgame') { if (confirm('Leave this game and create a new one?')) { save(null); S = null; render(); } }
  });
  app.addEventListener('change', (e) => { if (e.target.id === 'nextcard') nextCard = e.target.value; });
  app.addEventListener('input', (e) => { if (e.target.id === 'pin') pinDraft = e.target.value; });
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'pin') app.querySelector('[data-act=create]').click(); });
})();
