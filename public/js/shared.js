// Helpers shared by the student and teacher screens.
const U = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r1 = (v) => Math.round(v * 10) / 10;
  const fmt = (k, v) => {
    if (v == null || isNaN(v)) return '–';
    if (k === 'share') return r1(v).toFixed(1) + '%';
    if (k === 'profit') return '$' + r1(v).toFixed(1) + 'm';
    if (k === 'productivity') return '$' + Math.round(v) + 'k';
    if (k === 'turnover') return r1(v) + '%';
    if (k === 'absenteeism') return r1(v).toFixed(1) + '%';
    if (k === 'satisfaction') return r1(v).toFixed(1) + '/10';
    return String(v);
  };
  const plain = (k, v) => {
    if (k === 'share' || k === 'profit' || k === 'absenteeism' || k === 'satisfaction') return r1(v).toFixed(1);
    if (k === 'turnover') return String(r1(v));
    return String(Math.round(v));
  };
  const delta = (k, d) => {
    const s = d > 0.0001 ? '+' : d < -0.0001 ? '−' : '';
    const a = Math.abs(d);
    if (k === 'productivity') return s + Math.round(a);
    return s + r1(a).toFixed(k === 'turnover' ? (Number.isInteger(r1(a)) ? 0 : 1) : 1);
  };
  const better = (k, d) => {
    const lower = MM.NUMBER[k].lowerBetter;
    if (Math.abs(d) < 0.05) return '';
    return (lower ? d < 0 : d > 0) ? 'good' : 'bad';
  };
  const arrow = (k, d) => (Math.abs(d) < 0.05 ? '' : d > 0 ? ' ↑' : ' ↓');
  const statusBadge = (s) => (s ? `<span class="badge ${s}">${s[0].toUpperCase() + s.slice(1)}</span>` : '');
  const industryLabel = (id) => (MM.INDUSTRY[id] ? `${MM.INDUSTRY[id].name} (modelled on ${MM.INDUSTRY[id].brand})` : '');

  let offset = 0;
  function timerText(t, serverNow) {
    if (serverNow) offset = serverNow - Date.now();
    if (!t) return { text: '', cls: '' };
    let ms;
    if (t.paused) ms = t.remaining;
    else if (t.endsAt) ms = t.endsAt - (Date.now() + offset);
    else return { text: '', cls: '' };
    ms = Math.max(0, ms);
    const s = Math.ceil(ms / 1000);
    return { text: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, cls: t.paused ? 'paused' : s <= 10 ? 'low' : '' };
  }

  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.add('hidden'), 3500);
  }

  // Dashboard with the six numbers; `hit` highlights the number an event hits.
  function dashboard(b, opts = {}) {
    const st = b.stats;
    const prev = b.history && b.history.length > 1 ? b.history[b.history.length - 2] : null;
    const row = (k) => {
      const d = prev ? st[k] - prev[k] : 0;
      const hit = opts.hit === k;
      const extra = hit && opts.projection ? ` → ${opts.projection}?` : '';
      return `<div class="row ${hit ? 'hit' : ''}"><span>${MM.NUMBER[k].short}</span><b>${fmt(k, st[k])}${extra}${prev ? arrow(k, d) : ''}</b></div>`;
    };
    return `<div class="card dash">
      <h3><span>${esc(b.name)}</span>${statusBadge(b.status)}</h3>
      <div class="grp">Competitiveness</div>${row('share')}${row('profit')}
      <div class="grp">Efficiency (HR)</div>${row('productivity')}${row('turnover')}${row('absenteeism')}${row('satisfaction')}
      ${opts.note ? `<p class="tiny muted" style="margin-top:10px">${opts.note}</p>` : ''}
    </div>`;
  }

  function dataTable(b) {
    const h = b.history || [];
    const head = h.map((_, i) => `<th class="num">${i === 0 ? 'Start' : 'Round ' + i}</th>`).join('');
    const rows = MM.NUMBERS.map((n) => `<tr><td>${n.label}</td>${h.map((x) => `<td class="num">${plain(n.id, x[n.id])}</td>`).join('')}</tr>`).join('');
    return `<table class="data"><thead><tr><th>Key indicator</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
  }

  function hrName(id) { return id && MM.HRS[id] ? MM.HRS[id].name : 'None'; }
  function expName(id) { return id && MM.EXPANSION[id] ? MM.EXPANSION[id].name : 'Hold'; }

  // ----- printable A4 reflection -----
  function reflection(data, nameOf) {
    const b = data.business;
    const sum = data.summary;
    const h = b.history || [];
    const ind = MM.INDUSTRY[b.industry] || {};
    const sty = MM.STYLE[b.style] || {};
    const statusTxt = sum ? `${sum.status[0].toUpperCase() + sum.status.slice(1)} · ${ordinal(sum.rank)} of ${sum.of}` : '';
    const indRows = MM.NUMBERS.map((n) => `<tr><td>${n.label}</td>${h.map((x) => `<td class="n">${plain(n.id, x[n.id])}</td>`).join('')}</tr>`).join('');
    const evRows = (data.rounds || []).map((rd) => {
      const ev = MM.EVENT[rd.eventId] || {};
      const exp = expName(rd.expansion) + (rd.fit === 'best' ? ' (best fit)' : rd.fit === 'clash' ? ' (clash)' : '') + (rd.team ? ' + ' + esc(nameOf(rd.team)) : '') + (rd.expansionBy ? ' (chosen by ' + esc(nameOf(rd.expansionBy)) + ')' : '') + (rd.tookOver ? ' (took over ' + esc(nameOf(rd.tookOver)) + ')' : '');
      return `<tr><td>${rd.round}</td><td>${esc(ev.title || '')} (${esc(ev.factor || '')})</td><td>${esc(hrName(rd.hr))}</td><td>${exp}</td><td>${esc(rd.because || '')}</td></tr>`;
    }).join('');
    let scoreRows = '';
    if (sum) {
      const comp = sum.numbers.filter((x) => x.id === 'share' || x.id === 'profit');
      const eff = sum.numbers.filter((x) => x.id !== 'share' && x.id !== 'profit');
      const rows = (arr, label, total, max) => arr.map((x, i) => `<tr>${i === 0 ? `<td rowspan="${arr.length}">${label} ${total}/${max}</td>` : ''}<td>${MM.NUMBER[x.id].short} ${fmt(x.id, x.start)} → ${fmt(x.id, x.end)}</td><td class="n">${x.points}/${x.max}</td><td>${esc(x.because)}</td></tr>`).join('');
      scoreRows = rows(comp, 'Competitiveness', sum.score.competitiveness, 50) + rows(eff, 'Efficiency', sum.score.efficiency, 50);
    }
    const qs = MM.QUESTIONS.map((q, i) => `<div class="q"><div class="qt"><span class="verb ${q.verb}">${q.verb.toUpperCase()}</span> ***${i + 1}. ${esc(q.text)}</div>
      ${q.swot ? '<div class="swotp"><div>Strengths</div><div>Weaknesses</div><div>Opportunities</div><div>Threats</div></div>' : ''}
      ${'<div class="line"></div>'.repeat(q.lines)}</div>`).join('');
    return `<div class="refl">
      <div class="head"><h1>Mature Market: reflection</h1><div>Name: ${esc(b.firstName)}</div></div>
      <div class="meta">
        <div><div class="k">Business</div><b>${esc(b.name)}</b></div>
        <div><div class="k">Industry</div><b>${esc(ind.name || '')} (${esc(ind.brand || '')})</b></div>
        <div><div class="k">Leadership style</div><b>${esc(sty.name || '')}</b></div>
        <div><div class="k">Final status</div><b>${statusTxt}</b>${b.parentId ? '<br>Subsidiary of ' + esc(nameOf(b.parentId)) : ''}${b.subsidiaryId ? '<br>Owns ' + esc(nameOf(b.subsidiaryId)) : ''}</div>
      </div>
      <h2>Your stimulus: key indicators</h2>
      <table><thead><tr><th>Key indicator</th>${h.map((_, i) => `<th class="n">${i === 0 ? 'Start' : 'R' + i}</th>`).join('')}</tr></thead><tbody>${indRows}</tbody></table>
      <h2>Events and your decisions</h2>
      <table><thead><tr><th>Round</th><th>Event card</th><th>HR strategy</th><th>Expansion</th><th>Your because line</th></tr></thead><tbody>${evRows}</tbody></table>
      ${sum ? `<h2>Your final score explained: ${sum.score.competitiveness} + ${sum.score.efficiency} = ${sum.score.overall}/100 (${ordinal(sum.rank)} of ${sum.of})</h2>
      <table><thead><tr><th>Criterion</th><th>Number (start → end)</th><th>Points</th><th>What caused it</th></tr></thead><tbody>${scoreRows}</tbody></table>
      <p style="margin:4px 0"><b>Best decision:</b> ${esc(sum.best)} <b>Costliest decision:</b> ${esc(sum.worst)}</p>` : ''}
      <h2>Reflection questions</h2>
      ${qs}
      <div class="foot">All figures are made up for the game.</div>
    </div>`;
  }

  function ordinal(n) {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function printHTML(html) {
    let el = document.getElementById('print');
    if (!el) { el = document.createElement('div'); el.id = 'print'; document.body.appendChild(el); }
    el.innerHTML = html.replace(/Co\.\./g, 'Co.');
    setTimeout(() => window.print(), 50);
  }

  return { esc, fmt, plain, delta, better, arrow, statusBadge, industryLabel, timerText, toast, dashboard, dataTable, reflection, printHTML, ordinal, hrName, expName };
})();
