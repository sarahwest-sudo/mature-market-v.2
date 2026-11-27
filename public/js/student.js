// Student laptop screens (S1–S10).
(() => {
  const { esc, fmt, plain, delta, better, statusBadge, industryLabel } = U;
  const socket = io();
  const app = document.getElementById('app');
  const KEY = 'mm_student';
  let S = null; // latest state from server
  let joinError = '';
  // Local drafts so typing is never wiped by live updates.
  const draft = { name: '', code: new URLSearchParams(location.search).get('code') || '', industry: null, style: null, why: '', swot: {}, because: '', key: '' };

  const send = (ev, data) => new Promise((res) => socket.emit(ev, data, (r) => { if (r && r.error) U.toast(r.error); res(r || {}); }));
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const save = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch {} };

  socket.on('connect', () => {
    const s = saved();
    if (s) socket.emit('student:resume', s, (r) => { if (r && r.error) { save(null); S = null; render(); } });
    else render();
  });
  socket.on('state', (st) => {
    if (st.removed) { save(null); S = null; joinError = 'Your teacher removed you from the game. Join again.'; render(); return; }
    const roundKey = st.round + ':' + st.phase;
    if (roundKey !== draft.key) {
      // new phase: seed drafts from server state
      const d = st.decision || {};
      if (st.phase === 'swot') draft.swot = Object.assign({ s: '', w: '', o: '', t: '', trend: '', relationship: '' }, d.swot || {});
      if (st.phase === 'because') draft.because = d.because || '';
      draft.key = roundKey;
    }
    if (st.phase === 'lobby' && st.me) {
      if (draft.industry == null) draft.industry = st.me.industry;
      if (draft.style == null) draft.style = st.me.style;
      if (!draft.why) draft.why = st.me.why || '';
    }
    S = st;
    render();
  });
  setInterval(() => {
    const el = document.getElementById('timer');
    if (el && S) { const t = U.timerText(S.timer); el.textContent = t.text; el.className = 'timer ' + t.cls; el.style.display = t.text ? '' : 'none'; }
  }, 250);

  // ---------- render with focus preservation ----------
  function render() {
    const a = document.activeElement;
    const keep = a && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd, scroll: a.scrollTop } : null;
    const winScroll = window.scrollY;
    app.innerHTML = view().replace(/Co\.\./g, 'Co.'); // names end in "Co."
    if (keep) {
      const el = document.getElementById(keep.id);
      if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch {} el.scrollTop = keep.scroll; }
    }
    window.scrollTo(0, winScroll);
  }

  function view() {
    if (!S || !S.me) return joinView();
    if (S.phase === 'lobby') return setupView();
    return gameView();
  }

  // ---------- join ----------
  function joinView() {
    return `<div class="topbar"><span class="brand">Mature Market</span><span class="sub">Join your class game</span></div>
    <div class="wrap" style="max-width:460px">
      <div class="card" style="margin-top:40px">
        <h2>Join the game</h2>
        <p class="muted">Type the game code from the projector and your first name. Your business is named after you.</p>
        <label class="lbl" for="code">Game code</label>
        <input type="text" id="code" maxlength="4" autocomplete="off" style="text-transform:uppercase;font-size:1.4rem;letter-spacing:.2em" value="${esc(draft.code)}">
        <label class="lbl" for="fname">Your first name</label>
        <input type="text" id="fname" maxlength="20" autocomplete="off" value="${esc(draft.name)}">
        ${joinError ? `<p class="bad small" style="margin-top:8px">${esc(joinError)}</p>` : ''}
        <button class="btn primary block" style="margin-top:14px" data-act="join">Join</button>
        <p class="tiny muted" style="margin-top:14px">Teacher? <a href="/teacher">Open the teacher screen</a>.</p>
      </div>
    </div>`;
  }

  // ---------- S1 setup ----------
  function setupView() {
    const me = S.me;
    const taken = S.takenIndustries || {};
    const style = MM.STYLE[draft.style];
    const ind = MM.INDUSTRIES.map((i) => {
      const by = taken[i.id];
      const on = draft.industry === i.id;
      return `<button class="tile ${on ? 'on' : ''} ${by ? 'taken' : ''}" ${by || me.ready ? 'disabled' : ''} data-act="industry" data-id="${i.id}" style="margin-bottom:8px">
        <div class="t">${esc(i.name)} · modelled on ${esc(i.brand)}</div>
        <div class="d">${by ? 'Taken by ' + esc(by) : `Strength: ${esc(i.strength)} · Weakness: ${esc(i.weakness)}`}</div></button>`;
    }).join('');
    const styles = MM.STYLES.map((s) => `<button class="tile ${draft.style === s.id ? 'on' : ''}" ${me.ready ? 'disabled' : ''} data-act="style" data-id="${s.id}" style="text-align:center;padding:8px 4px;font-size:.85rem">${s.name}</button>`).join('');
    const best = style ? (style.best.includes('*') ? 'any one strategy (smaller bonus)' : style.best.map((x) => MM.EXPANSION[x].name.toLowerCase()).join(', ')) : '';
    const clash = style ? (style.clash.length ? style.clash.map((x) => MM.EXPANSION[x].name.toLowerCase()).join(', ') : 'none') : '';
    return `<div class="topbar"><span class="brand">Mature Market</span><span class="sub">Game code ${esc(S.code)} · Set up your business</span></div>
    <div class="wrap"><div class="grid g3">
      <div class="card">
        <h3>1. You are the business</h3>
        <p class="small muted">Your first name</p><p><b>${esc(me.firstName)}</b></p>
        <p class="small muted">Your business is called</p><h2>${esc(me.name)}</h2>
        <p class="small muted">You run a business in the maturity stage. Over 6 rounds it will grow, stagnate or decline because of your decisions.</p>
        <div class="notice grey small" style="margin-top:20px"><b>Everyone starts on</b><br>
          Market share: an equal split · Profit $10m<br>Productivity $100k per employee<br>Turnover 15% · Absenteeism 4% · Satisfaction 6/10</div>
      </div>
      <div class="card">
        <h3>2. Pick your industry</h3>
        <p class="small muted">Each one is modelled on a big brand. Figures are made up for the game.</p>
        <div style="max-height:470px;overflow:auto;padding-right:4px">${ind}</div>
      </div>
      <div class="card">
        <h3>3. Pick your leadership style</h3>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${styles}</div>
        ${style ? `<div class="notice grey small" style="margin-top:10px"><b>${style.name}: ${style.tagline}</b><br>Best fit: ${best}<br>Clash: ${clash}</div>` : ''}
        <label class="lbl" for="why">Why this style suits your business</label>
        <textarea id="why" rows="4" ${me.ready ? 'disabled' : ''} placeholder="I chose ... because ...">${esc(draft.why)}</textarea>
        ${me.ready
          ? `<div class="notice green small" style="margin-top:12px"><b>You're ready.</b> Watch the projector. Your teacher will start round 1.</div>
             <button class="btn block" style="margin-top:8px" data-act="unready">Change my choices</button>`
          : `<button class="btn primary block" style="margin-top:14px" data-act="ready">I'm ready</button>`}
      </div>
    </div></div>`;
  }

  // ---------- in-game shell ----------
  function topbar() {
    const me = S.me;
    const t = U.timerText(S.timer, S.serverNow);
    const roundTxt = S.phase === 'final' ? 'Game over' : `Round ${S.round} of ${S.rounds}`;
    return `<div class="topbar"><span class="brand">Mature Market</span>
      <span class="sub">${esc(me.name)} · ${esc(industryLabel(me.industry))} · ${esc(MM.STYLE[me.style].name)}</span>
      ${me.parentId ? `<span class="badge sub">Subsidiary of ${esc(nameOf(me.parentId))}</span>` : ''}
      ${me.subsidiaryId ? `<span class="badge sub">Owns ${esc(nameOf(me.subsidiaryId))}</span>` : ''}
      <span class="right"><b>${roundTxt}</b><span id="timer" class="timer ${t.cls}" style="${t.text && S.phase !== 'final' ? '' : 'display:none'}">${t.text}</span></span></div>`;
  }
  function nameOf(id) {
    if (S.me && S.me.id === id) return S.me.name;
    const c = (S.classmates || []).find((x) => x.id === id);
    return c ? c.name : '';
  }
  function pills() {
    const order = MM.PHASES.map((p) => p.id);
    const cur = order.indexOf(S.phase);
    return `<div class="pills">${MM.PHASES.map((p, i) => `<span class="pill ${i === cur ? 'on' : i < cur ? 'done' : ''}">${i + 1} ${p.label}${i < cur ? ' ✓' : ''}</span>`).join('')}</div>`;
  }
  function gameView() {
    let body = '';
    if (S.phase === 'final') body = finalView();
    else body = pills() + ({ event: eventView, swot: swotView, hr: hrView, expansion: expansionView, because: becauseView, results: resultsView }[S.phase] || (() => ''))();
    return topbar() + `<div class="wrap">${body}</div>`;
  }
  const waitNote = (txt) => `<div class="notice green small" style="margin-top:12px">✓ ${txt || 'Saved. You can change it until your teacher moves on.'}</div>`;

  // ---------- S2 event (and S8 subsidiary) ----------
  function projection(card) {
    const st = S.me.stats;
    const m = { flexibility: ['turnover', 3], minwage: ['profit', -0.8], disconnect: ['productivity', -4], ai: ['productivity', -3], cyclone: ['absenteeism', 1.5] }[card.id];
    if (card.id === 'scandal' && S.eventTarget && S.eventTarget.id === S.me.id) return { k: 'satisfaction', v: fmt('satisfaction', st.satisfaction - 1.5) };
    if (!m) return null;
    return { k: m[0], v: fmt(m[0], st[m[0]] + m[1]) };
  }
  function subsidiaryCard() {
    const me = S.me;
    if (!me.parentId) return '';
    const p = nameOf(me.parentId);
    const pd = S.parentDecision;
    return `<div class="card" style="margin-bottom:14px">
      <h2>${esc(p)} took over your business</h2>
      <p class="muted">${esc(me.name)} was in decline for two rounds in a row. ${esc(p)} bought it as part of its horizontal growth. You are now the CEO of a subsidiary: you still run your staff, and you keep playing every round.</p>
      <div class="grid g2">
        <div class="notice grey"><b class="good">You still decide</b><br>✓ Your HR strategy each round<br>✓ Your SWOT check<br>✓ Your because line</div>
        <div class="notice grey"><b style="color:var(--purple)">${esc(p)} decides</b><br>Your expansion strategy${pd && pd.subExpansion ? `<br><span class="muted">This round: ${esc(U.expName(pd.subExpansion).toLowerCase())}</span>` : ''}<br><span class="muted">Half your profit goes to ${esc(p)}.</span></div>
      </div>
      <p class="small" style="margin-top:10px"><b>Your goal now:</b> lift your efficiency numbers. You are still scored on your own competitiveness and efficiency, and your status badge can still turn to growth.</p>
    </div>`;
  }
  function eventView() {
    const card = MM.EVENT[S.eventId];
    const proj = projection(card);
    const target = card.oneBusiness && S.eventTarget ? `<p><b>This round it is ${esc(S.eventTarget.name.replace(/\.$/, ''))}${S.eventTarget.id === S.me.id ? ' (that’s you!)' : '.'}</b></p>` : '';
    return subsidiaryCard() + `<div class="grid side">
      <div class="card" style="display:flex;flex-direction:column;min-height:420px">
        <div><span class="badge factor">${esc(card.factor)}${card.factor === 'Maturity challenge' ? '' : ' factor (STEEPLE)'}</span> <span class="badge grey">Event card ${S.round} of ${S.rounds}</span></div>
        <h1 style="margin-top:12px">${esc(card.title)}</h1>
        <p class="muted" style="font-size:1.05rem">${esc(card.story)}</p>
        ${target}
        <div class="notice amber"><b>What happens this round</b><br>${esc(card.rule)}</div>
        <div style="margin-top:auto;border-top:1px solid var(--line);padding-top:12px"><b>Think about it:</b> ${esc(card.think)}</div>
      </div>
      ${U.dashboard(S.me, { hit: card.hits, projection: proj && proj.k === card.hits ? proj.v : null, note: 'The highlighted number is the one this event hits.' })}
    </div>`;
  }

  // ---------- S3 SWOT ----------
  function swotView() {
    const me = S.me;
    const d = S.decision;
    const lastNotes = (me.rounds || []).map((rd) => `Round ${rd.round}: ${U.hrName(rd.hr).toLowerCase()}, ${U.expName(rd.expansion).toLowerCase()}${rd.team ? ' + team-up with ' + esc(nameOf(rd.team)) : ''}`).join('. ');
    const box = (k, title, color) => `<div class="box"><div class="h" style="color:${color}">${title}</div><textarea id="swot_${k}" data-swot="${k}" placeholder="Type here">${esc(draft.swot[k] || '')}</textarea></div>`;
    return `<div class="grid g2">
      <div class="card">
        <h3>Your HR data so far</h3>
        ${U.dataTable(me)}
        ${lastNotes ? `<p class="small muted" style="margin-top:10px">${lastNotes}.</p>` : ''}
        <div class="notice grey small" style="margin-top:16px"><b>Remember:</b> a trend is one number moving the same way over time. A relationship is two numbers moving together.</div>
      </div>
      <div class="card">
        <h3>SWOT: your human resources</h3>
        <div class="swot">${box('s', 'STRENGTH', 'var(--green)')}${box('w', 'WEAKNESS', 'var(--red)')}${box('o', 'OPPORTUNITY', 'var(--blue)')}${box('t', 'THREAT', 'var(--amber)')}</div>
        <label class="lbl" for="swot_trend">One trend</label>
        <input type="text" id="swot_trend" data-swot="trend" value="${esc(draft.swot.trend || '')}" placeholder="e.g. Staff turnover rose every round, from 15% to 17%.">
        <label class="lbl" for="swot_relationship">One relationship</label>
        <input type="text" id="swot_relationship" data-swot="relationship" value="${esc(draft.swot.relationship || '')}" placeholder="e.g. As satisfaction rose, productivity rose too.">
        <button class="btn primary block" style="margin-top:16px" data-act="swot">${d.swot ? 'Update my SWOT' : 'Save SWOT'}</button>
        ${d.swot ? waitNote('SWOT saved. Next up: HR strategy, when your teacher moves on.') : ''}
      </div>
    </div>`;
  }

  // ---------- S4 HR ----------
  function hrView() {
    const d = S.decision;
    const card = MM.EVENT[S.eventId];
    const tiles = MM.HR.map((h) => {
      const blocks = card && card.softenedBy.includes(h.id);
      return `<button class="tile ${d.hr === h.id ? 'on' : ''}" data-act="hr" data-id="${h.id}" style="min-height:130px">
        ${d.hr === h.id ? '<span class="flag" style="color:var(--blue)">Chosen</span>' : ''}
        <div class="t">${h.name}</div><div class="d">${h.desc}</div>
        <div class="helps">Helps: ${h.helps}${blocks ? ', softens this round’s event' : ''}</div>
        <div class="costs">Costs: ${h.costs}</div></button>`;
    }).join('');
    const chosen = MM.HRS[d.hr];
    return `<h2>Pick ONE human resource strategy <span class="small muted" style="font-weight:400">Every strategy helps some numbers and costs others.</span></h2>
      <div class="grid g3">${tiles}</div>
      <div class="card" style="margin-top:14px">${chosen
        ? `<b>Competitiveness or efficiency?</b> ${chosen.name} mainly affects ${chosen.mainly}.`
        : '<span class="muted">Choose the strategy that best fixes a weakness or threat in your SWOT.</span>'}</div>
      ${d.hr ? waitNote() : ''}`;
  }

  // ---------- S5 expansion ----------
  function expansionView() {
    const me = S.me;
    const d = S.decision;
    if (me.parentId) {
      const pd = S.parentDecision;
      return subsidiaryCard() + `<div class="card"><h3>${esc(pd ? pd.name : 'Your parent company')} decides your expansion strategy</h3>
        <p>${pd && pd.subExpansion ? `This round: <b>${esc(U.expName(pd.subExpansion))}</b> (${fitText(me.style, pd.subExpansion)})` : 'They have not chosen yet.'}</p>
        <p class="muted small">You can talk to them about which strategy suits your leadership style. Nothing to do here: wait for your teacher to move on.</p></div>`;
    }
    const style = MM.STYLE[me.style];
    const tile = (id, name, desc) => {
      const fit = MM.fitOf(me.style, id);
      const flag = fit === 'best' ? `<span class="badge growth" style="position:absolute;top:10px;right:12px">Best fit${d.expansion === id ? ' for ' + style.name : ''}</span>`
        : fit === 'partial' ? '<span class="badge growth" style="position:absolute;top:10px;right:12px">Fits (smaller bonus)</span>'
        : fit === 'clash' ? '<span class="badge decline" style="position:absolute;top:10px;right:12px">Clash</span>' : '';
      return `<button class="tile ${d.expansion === id ? 'on' : ''}" data-act="exp" data-id="${id}">${flag}<div class="t">${name}</div><div class="d">${desc}</div></button>`;
    };
    const grid = MM.EXPANSIONS.map((e) => tile(e.id, e.name, e.desc)).join('');
    const fit = MM.fitOf(me.style, d.expansion);
    const why = d.expansion && d.expansion !== 'hold' ? fitWhy(style, d.expansion, fit) : d.expansion === 'hold' ? '<div class="notice amber small"><b>Holding:</b> no expansion costs nothing, but in a mature market rivals will take share from you.</div>' : '';

    // takeover
    let takeover = '';
    const targets = S.takeoverTargets || [];
    if (targets.length && !me.subsidiaryId) {
      takeover = `<div class="card" style="margin-top:12px"><h3>Takeover targets</h3>
        <p class="small muted">These businesses have been in decline for two rounds running. Taking one over counts as your horizontal growth. From next round you choose its expansion strategy and half its profit comes to you.</p>
        ${targets.map((t) => {
          const mine = d.takeover === t.id;
          const claimed = t.claimedBy && t.claimedBy !== me.id;
          return `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-top:1px solid var(--line)"><span>${esc(t.name)}${claimed ? ' <span class="muted small">(claimed by ' + esc(nameOf(t.claimedBy)) + ')</span>' : ''}</span>
            ${mine ? '<span class="badge sub">You plan to take over</span> <button class="btn sm" data-act="exp" data-id="horizontal">Cancel</button>' : `<button class="btn sm" ${claimed ? 'disabled' : ''} data-act="takeover" data-id="${t.id}">Take over</button>`}</div>`;
        }).join('')}</div>`;
    }
    // subsidiary picker for parents
    let subPick = '';
    if (me.subsidiaryId && S.subsidiary) {
      const sub = S.subsidiary;
      subPick = `<div class="card" style="margin-top:12px"><h3>Your subsidiary: ${esc(sub.name)} (${esc(MM.STYLE[sub.style].name)})</h3>
        <p class="small muted">You choose its expansion strategy. A best fit with its leader’s style gives it a bonus, and half its profit comes to you.</p>
        <select id="subexp" data-act-change="subexp"><option value="">Choose…</option>${['hold', ...MM.EXPANSIONS.map((e) => e.id)].map((id) => `<option value="${id}" ${d.subExpansion === id ? 'selected' : ''}>${U.expName(id)}${id !== 'hold' ? ' (' + fitText(sub.style, id) + ')' : ''}</option>`).join('')}</select></div>`;
    }

    // team-up panel
    const reqs = S.teamRequests || [];
    const outgoing = reqs.filter((t) => t.from === me.id);
    const incoming = reqs.filter((t) => t.to === me.id);
    let team = '<p class="small muted">Pick a classmate on the same strategy. If they accept, you both get a bigger result.</p>';
    if (d.team) team += `<div class="notice green small">Teamed up with <b>${esc(nameOf(d.team))}</b> on ${esc(U.expName(d.expansion).toLowerCase())}.</div>`;
    else if (d.expansion && d.expansion !== 'hold') {
      const same = (S.classmates || []).filter((c) => c.expansion === d.expansion && !c.parentId && !c.team);
      team += `<div class="tiny muted" style="margin:8px 0 4px;letter-spacing:.05em">ALSO ON ${esc(U.expName(d.expansion).toUpperCase())}</div>`;
      team += same.length ? same.map((c) => {
        const sent = outgoing.some((t) => t.to === c.id);
        return `<div class="notice grey small" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><span><b>${esc(c.name)}</b><br><span class="muted">${esc((MM.INDUSTRY[c.industry] || {}).name || '')}${c.status ? ' · ' + c.status : ''}</span></span>
          ${sent ? '<span class="tiny" style="color:var(--blue);font-weight:700">Request sent</span>' : `<button class="btn sm" data-act="team" data-id="${c.id}">Team up</button>`}</div>`;
      }).join('') : '<p class="small muted">Nobody else has picked this yet.</p>';
    } else team += '<p class="small muted">Choose an expansion strategy first.</p>';
    if (incoming.length && !d.team) {
      team += '<div class="tiny muted" style="margin:10px 0 4px;letter-spacing:.05em">REQUEST FOR YOU</div>' + incoming.map((t) => {
        const switching = t.strategy !== d.expansion;
        const f = MM.fitOf(me.style, t.strategy);
        return `<div class="notice amber small" style="margin-bottom:6px"><b>${esc(nameOf(t.from))}</b> wants to team up on <b>${esc(U.expName(t.strategy).toLowerCase())}</b>.
          ${switching ? `<br>Accepting switches your expansion to ${esc(U.expName(t.strategy).toLowerCase())} (${f === 'best' ? 'a best fit for you' : f === 'clash' ? 'a clash for you' : f === 'partial' ? 'fits, smaller bonus' : 'not a best fit for you'}).` : ''}
          <div style="margin-top:6px"><button class="btn sm dark" data-act="accept" data-id="${t.id}">Accept</button> <button class="btn sm" data-act="decline" data-id="${t.id}">Decline</button></div></div>`;
      }).join('');
    }

    return `<div class="grid side">
      <div>
        <h2>Pick ONE expansion strategy, or hold <span class="small muted" style="font-weight:400">Match it to your leadership style.</span></h2>
        <div class="grid g2" style="gap:8px">${grid}</div>
        <button class="tile ${d.expansion === 'hold' ? 'on' : ''}" data-act="exp" data-id="hold" style="width:auto;margin-top:8px;padding:6px 12px">Hold: no expansion this round</button>
        <div style="margin-top:12px">${why}</div>
        ${takeover}${subPick}
        ${d.expansion ? waitNote() : ''}
      </div>
      <div class="card"><h3>Team up (optional)</h3>${team}</div>
    </div>`;
  }
  function fitText(styleId, exp) {
    const f = MM.fitOf(styleId, exp);
    return f === 'best' ? 'best fit' : f === 'clash' ? 'clash' : f === 'partial' ? 'fits, smaller bonus' : 'no bonus';
  }
  function fitWhy(style, exp, fit) {
    const e = MM.EXPANSION[exp].name.toLowerCase();
    if (fit === 'best') return `<div class="notice green small"><b>Why it fits:</b> ${style.name.toLowerCase()} leadership suits ${e}. ${style.why} You get a market share bonus.</div>`;
    if (fit === 'partial') return `<div class="notice green small"><b>Situational:</b> you adapt to ${e}, so you get a smaller market share bonus.</div>`;
    if (fit === 'clash') return `<div class="notice red small"><b>Clash:</b> ${style.name.toLowerCase()} leadership clashes with ${e}. Staff satisfaction drops 1 point.</div>`;
    return `<div class="notice grey small"><b>No bonus:</b> ${e} still grows your market share, but it is not a best fit for ${style.name.toLowerCase()} leadership.</div>`;
  }

  // ---------- S6 because ----------
  function becauseChecks(text, hr) {
    const t = text.toLowerCase();
    const words = { eoc: ['employer of choice', 'employer'], wellbeing: ['wellbeing', 'well-being', 'well being'], dni: ['diversity', 'inclusion'], flexible: ['flexib'], training: ['training', 'development'], restructuring: ['restructur', 'redundanc'] }[hr] || [];
    return [
      { ok: words.some((w) => t.includes(w)), label: 'Names the strategy' },
      { ok: /\d/.test(t), label: 'Uses a number' },
      { ok: /competitiv|efficien|market share|profit|productiv|turnover|absentee|satisf/.test(t), label: 'Links to competitiveness or efficiency' },
    ];
  }
  function becauseView() {
    const d = S.decision;
    const me = S.me;
    const exp = me.parentId ? (S.parentDecision && S.parentDecision.subExpansion) : d.expansion;
    const fit = MM.fitOf(me.style, exp);
    if (!draft.because && d.hr) draft.because = `I chose ${MM.HRS[d.hr].name.toLowerCase()} because `;
    const checks = becauseChecks(draft.because, d.hr);
    const box = (k, v) => `<div class="notice grey"><div class="tiny muted" style="letter-spacing:.05em">${k}</div><b>${v}</b></div>`;
    return `<div class="card" style="max-width:720px;margin:0 auto">
      <h2>Your decisions this round</h2>
      <div class="grid g3" style="gap:8px">
        ${box('HR STRATEGY', esc(U.hrName(d.hr)))}
        ${box('EXPANSION', esc(U.expName(exp)) + (fit === 'best' ? ' (best fit)' : fit === 'clash' ? ' (clash)' : '') + (me.parentId ? ' (chosen by ' + esc(nameOf(me.parentId)) + ')' : ''))}
        ${box('TEAM UP', d.team ? esc(nameOf(d.team)) + ' (accepted)' : d.takeover ? 'Taking over ' + esc(nameOf(d.takeover)) : 'None')}
      </div>
      <label class="lbl" for="because" style="margin-top:16px">Write your because line</label>
      <div class="tiny muted">I chose [HR strategy] because [a number from your data] ...</div>
      <textarea id="because" rows="4" ${d.locked ? 'disabled' : ''}>${esc(draft.because)}</textarea>
      <div class="checks" id="checks">${checks.map((c) => `<span class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '○'} ${c.label}</span>`).join('')}</div>
      ${d.locked
        ? `<div class="notice green"><b>Locked in.</b> Waiting for ${S.waiting} classmate${S.waiting === 1 ? '' : 's'}. Results show on the projector.</div>`
        : `<button class="btn primary block" data-act="lock">Lock in my turn</button>
           <p class="small muted" style="text-align:center;margin-top:10px">After you lock in, results show on the projector when everyone is done.</p>`}
    </div>`;
  }

  // ---------- S7 results ----------
  function resultsView() {
    const me = S.me;
    const rd = me.rounds[me.rounds.length - 1];
    if (!rd) return '';
    const rows = MM.NUMBERS.map((n) => {
      const d = rd.after[n.id] - rd.before[n.id];
      return `<tr><td>${n.label}</td><td class="num">${plain(n.id, rd.before[n.id])}</td><td class="num"><b>${plain(n.id, rd.after[n.id])}</b></td><td class="num ${better(n.id, d)}">${delta(n.id, d)}</td></tr>`;
    }).join('');
    const st = S.standing || {};
    return `<div class="grid side">
      <div class="card">
        <h2>Round ${rd.round} results ${statusBadge(rd.status)} ${rd.prevStatus && rd.prevStatus !== rd.status ? `<span class="small muted" style="font-weight:400">was ${rd.prevStatus}</span>` : ''}</h2>
        <table class="data"><thead><tr><th>Key indicator</th><th class="num">Before</th><th class="num">After</th><th class="num">Change</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="tiny muted" style="margin-top:8px">Green = better for your business. Red = worse. Lower turnover and absenteeism are better.</p>
        <p class="small muted">Status: market share and profit both up over the last two rounds = growth. One up and one down, or flat = stagnation. Both down = decline.</p>
      </div>
      <div>
        <div class="card"><h3>Why your numbers moved</h3>${rd.explain.map((x) => `<p class="small"><b>${esc(x.tag)}.</b> ${esc(x.text)}</p>`).join('')}</div>
        <div class="card" style="margin-top:12px"><h3>Where you stand</h3>
          <div class="dash"><div class="row"><span>Competitiveness</span><b>${U.ordinal(st.comp)} of ${st.of}</b></div><div class="row"><span>Efficiency</span><b>${U.ordinal(st.eff)} of ${st.of}</b></div><div class="row"><span>Overall</span><b>${U.ordinal(st.overall)} of ${st.of}</b></div></div></div>
        <p class="small muted" style="text-align:center;margin-top:14px">${S.round < S.rounds ? `Look at the projector. Round ${S.round + 1} starts when your teacher flips the next card.` : 'That was the last round. Your final scores are coming.'}</p>
      </div>
    </div>`;
  }

  // ---------- S9 final ----------
  function finalView() {
    const f = S.final;
    if (!f) return '<div class="card">Working out the final scores…</div>';
    const me = S.me;
    const table = (ids) => `<table class="data"><thead><tr><th>Number</th><th>Start → end</th><th class="num">Points</th><th>What caused it</th></tr></thead><tbody>${f.numbers.filter((x) => ids.includes(x.id)).map((x) => `<tr><td><b>${MM.NUMBER[x.id].short}</b></td><td>${fmt(x.id, x.start)} → ${fmt(x.id, x.end)}</td><td class="num"><b>${x.points}/${x.max}</b></td><td class="small">${esc(x.because)}</td></tr>`).join('')}</tbody></table>`;
    const color = { growth: 'var(--green)', stagnation: 'var(--amber)', decline: 'var(--red)' }[f.status];
    return `<div class="card" style="display:flex;align-items:center;gap:20px;flex-wrap:wrap">
        <div><div class="small muted">After ${S.rounds} rounds, ${esc(me.name)} finished in</div><h1 style="color:${color};margin:0">${f.status[0].toUpperCase() + f.status.slice(1)} · ${U.ordinal(f.rank)} of ${f.of}</h1></div>
        <div style="margin-left:auto;display:flex;gap:18px;align-items:center;text-align:center">
          <div><div class="small muted">Competitiveness</div><h2 style="margin:0">${f.score.competitiveness}<span class="small muted">/50</span></h2></div><div>+</div>
          <div><div class="small muted">Efficiency</div><h2 style="margin:0">${f.score.efficiency}<span class="small muted">/50</span></h2></div><div>=</div>
          <div><div class="small muted">Overall</div><h2 style="margin:0">${f.score.overall}<span class="small muted">/100</span></h2></div>
        </div></div>
      <div class="grid g2" style="margin-top:14px">
        <div class="card"><h3>Why you scored ${f.score.competitiveness}/50 for competitiveness</h3>${table(['share', 'profit'])}<div class="notice grey small" style="margin-top:10px"><b>In short:</b> ${esc(f.compShort)}</div></div>
        <div class="card"><h3>Why you scored ${f.score.efficiency}/50 for efficiency</h3>${table(['productivity', 'turnover', 'absenteeism', 'satisfaction'])}<div class="notice grey small" style="margin-top:10px"><b>In short:</b> ${esc(f.effShort)}</div></div>
      </div>
      <div class="grid g3" style="margin-top:14px">
        <div class="card"><h3>${f.rank === 1 ? 'Why 1st' : `Why ${U.ordinal(f.rank)}, not ${U.ordinal(f.rank - 1)}`}</h3><p class="small">${esc(f.whyPlace)}</p></div>
        <div class="notice green"><h3 style="color:var(--green)">Your best decision</h3><p class="small">${esc(f.best)}</p></div>
        <div class="notice red"><h3 style="color:var(--red)">Your costliest decision</h3><p class="small">${esc(f.worst)}</p></div>
      </div>
      <div class="card" style="margin-top:14px;background:var(--ink);color:#fff;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <div><b>Now print your reflection</b><br><span class="small" style="opacity:.8">This breakdown prints on it too. Use it for question 6: evaluate one HR strategy using competitiveness and efficiency.</span></div>
        <button class="btn" style="margin-left:auto;color:var(--ink)" data-act="print">Print my reflection</button></div>`;
  }

  // ---------- events ----------
  app.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    const id = el.dataset.id;
    if (act === 'join') {
      draft.code = (document.getElementById('code').value || '').trim().toUpperCase();
      draft.name = (document.getElementById('fname').value || '').trim();
      joinError = '';
      socket.emit('student:join', { code: draft.code, name: draft.name }, (r) => {
        if (r.error) { joinError = r.error; render(); return; }
        save({ code: r.code, id: r.id });
      });
    }
    if (act === 'industry') { draft.industry = id; render(); send('student:pickIndustry', { industry: id }); }
    if (act === 'style') { draft.style = id; render(); }
    if (act === 'ready') {
      if (!draft.industry) return U.toast('Pick an industry.');
      if (!draft.style) return U.toast('Pick a leadership style.');
      send('student:setup', { industry: draft.industry, style: draft.style, why: draft.why });
    }
    if (act === 'unready') send('student:unready');
    if (act === 'swot') {
      const r = await send('student:swot', draft.swot);
      if (r.ok) U.toast('SWOT saved.');
    }
    if (act === 'hr') send('student:hr', { id });
    if (act === 'exp') send('student:expansion', { id });
    if (act === 'takeover') send('student:expansion', { id: 'horizontal', takeover: id });
    if (act === 'team') send('student:teamRequest', { to: id });
    if (act === 'accept') send('student:teamRespond', { requestId: id, accept: true });
    if (act === 'decline') send('student:teamRespond', { requestId: id, accept: false });
    if (act === 'lock') {
      const checks = becauseChecks(draft.because, S.decision.hr);
      if (!checks.every((c) => c.ok) && !confirm('Your because line is missing a tick. Lock it in anyway?')) return;
      send('student:because', { text: draft.because });
    }
    if (act === 'print') {
      const names = Object.fromEntries((S.classmates || []).map((c) => [c.id, c.name]));
      U.printHTML(U.reflection(S.reflection, (i) => names[i] || S.me.name));
    }
  });
  app.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'why') draft.why = t.value;
    if (t.id === 'because') {
      draft.because = t.value;
      const el = document.getElementById('checks');
      if (el) el.innerHTML = becauseChecks(draft.because, S.decision.hr).map((c) => `<span class="${c.ok ? 'ok' : 'no'}">${c.ok ? '✓' : '○'} ${c.label}</span>`).join('');
    }
    if (t.dataset.swot) draft.swot[t.dataset.swot] = t.value;
    if (t.id === 'code') draft.code = t.value;
    if (t.id === 'fname') draft.name = t.value;
  });
  app.addEventListener('change', (e) => {
    if (e.target.id === 'subexp' && e.target.value) send('student:subExpansion', { id: e.target.value });
  });
  app.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.target.id === 'fname' || e.target.id === 'code')) app.querySelector('[data-act=join]').click();
  });
})();
