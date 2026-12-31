// Screens. Test version: everything is kept in this browser only.
{
  const F = Fab, KEY = 'fabrication-floor', $ = (s, r = document) => r.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const app = $('#app'), dlg = $('#dlg'), toastEl = $('#toast');
  let S, who = '', tab = 'all', q = '', step = 1, dialog = null, undo = null, toastTimer;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ }
  S = S?.v === 1 ? F.upgrade(S) : F.seed();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* keeps working until the page closes */ } };

  const me = () => S.users.find(u => u.id === S.me), can = r => F.can(me(), r, S.settings);
  const unit = id => S.units.find(u => u.id === id), proj = u => S.projects.find(p => p.id === u.project);
  const name = u => `${proj(u).number} ${u.unit}`, pct = u => F.pct(u, S.settings), stat = u => F.status(u, S.settings), when = u => F.timing(u, S.settings);
  const date = s => F.parse(s).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' });
  const log = (u, text) => S.log.push({ unit: u?.id ?? null, text, by: me().name, on: F.today() });
  const partName = k => [...F.PARTS.unit, ...F.PARTS.curb].find(p => p[0] === k)[1];

  // ---- the unit drawing: each part is coloured by its status ----
  const SHAPES = {
    outer: ['<polygon points="36,40 200,24 364,40 364,46 36,46"/>'], roof: ['<rect x="44" y="48" width="312" height="13"/>'],
    panels: ['<rect x="44" y="63" width="112" height="92"/>', 'M81 63V155M119 63V155M88 104v12M126 104v12'],
    internal: ['<rect x="158" y="63" width="112" height="92"/>', 'M214 81a28 28 0 1 0 .1 0ZM214 109L214 83M214 109L237 122M214 109L191 122'],
    chamber: ['<rect x="272" y="63" width="84" height="92"/>', 'M284 75L344 143M344 75L284 143'],
    hood: ['<polygon points="358,68 394,100 394,118 358,118"/>', 'M364 112h24M364 105h24'], misc: ['<rect x="16" y="84" width="26" height="42" rx="2"/>', 'M24 94h10M24 102h10'],
    floor: ['<rect x="44" y="157" width="312" height="9"/>'], base: ['<rect x="36" y="168" width="328" height="18"/>', 'M90 173h22M288 173h22'],
    c_side: ['<rect x="62" y="194" width="276" height="44"/>', 'M62 203H338M154 203V238M246 203V238'],
    c_joints: ['<path d="M42 194h18v44H42ZM340 194h18v44h-18Z"/>', 'M51 201v30M349 201v30'] };
  const draw = (kind, parts = {}, tap = false) => { const u = { kind }, g = F.groups(u), box = kind === 'unit' ? '8 18 392 174' : kind === 'curb' ? '34 186 332 58' : '8 18 392 226';
    return `<svg class="draw" viewBox="${box}" ${tap ? 'role="group" aria-label="Drawing of the unit"' : 'aria-hidden="true"'}>` + g.flatMap(x => F.PARTS[x]).filter(([k]) => SHAPES[k]).map(([k, label]) => SHAPES[k][0].replace(/^<(\w+)/, `<$1 class="p ${parts[k] || ''}"`).replace('/>', tap ? `><title>${label}: ${F.STATES[parts[k]] || 'Not started'}</title></${SHAPES[k][0].match(/^<(\w+)/)[1]}>` : '/>')
      + (SHAPES[k][1] ? `<path class="d" d="${SHAPES[k][1]}"/>` : '')).join('') + '</svg>'; };
  const key = () => '<p class="key">' + [['', 'Not started'], ['part', 'WIP'], ['done', 'Done'], ['na', 'N/A']].map(([c, t]) => `<span><svg class="draw" style="display:inline-block" viewBox="0 0 18 18" aria-hidden="true"><rect class="p ${c}" x="1" y="1" width="16" height="16"/></svg>${t}</span>`).join('') + '</p>';

  const bar = (n, label, cls = '') => `<div class="pbar ${cls}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${n}" aria-label="${esc(label)}"><i style="width:${n}%"></i></div>`;
  const tag = u => { const s = stat(u); return `<span class="tag ${{ new: '', wip: 't-prog', hold: 't-warn', done: 't-done' }[s]}">${F.STATUS[s]}</span>`; };
  const due = u => u.due ? ({ late: `<span class="tag t-red">Late: due ${date(u.due)}</span>`, soon: `<span class="tag t-warn">Due ${date(u.due)}</span>` }[when(u)] || `<span class="soft small">Due ${date(u.due)}</span>`) : '';
  const kinds = (sel, act, id = '') => `<div class="kinds" role="group" aria-label="What is being built">${Object.entries(F.KINDS).map(([k, l]) => `<button type="button" id="k-${k}" data-a="${act}" data-v="${k}" data-id="${id}" aria-pressed="${sel === k}">${draw(k)}<span>${l}</span></button>`).join('')}</div>`;
  const rows = (u, act, locked) => F.groups(u).map(g => `<section class="card"><div class="meterline"><h2>${g === 'unit' ? 'Unit parts' : 'Roof curb parts'}</h2><b>${F.groupPct(u, g, S.settings) ?? 'N/A'}${F.groupPct(u, g, S.settings) == null ? '' : '%'}</b></div>`
    + F.PARTS[g].map(([k, label]) => `<div class="prow"><div><b>${label}</b><span class="route ${u.parts[k] === 'done' ? 'ok' : ''}">${F.steps(k).map(x => `<i>${x}</i>`).join('')}</span><small>Weight ${S.settings.w[k]}${u.by[k] && u.parts[k] ? ', by ' + esc(u.by[k]) : ''}</small></div><div class="st" role="group" aria-label="${label}">`
      + Object.entries(F.STATES).map(([v, t]) => `<button id="b-${u.id}-${k}-${v}" data-a="${act}" data-id="${u.id}" data-k="${k}" data-v="${v}" aria-pressed="${u.parts[k] === v}" ${locked ? 'disabled' : ''}>${t}</button>`).join('') + '</div></div>').join('') + '</section>').join('');

  // ---- screens ----
  const sups = () => S.users.filter(u => u.role === 'lead');
  const login = () => `<div class="login"><div class="l"><h1>Fabrication Floor</h1><p>See every unit in the shop, what is done and what is next.</p></div><div class="r"><h2>Which supervisor is working?</h2>${sups().map(u => `<button id="in-${u.id}" data-a="signin" data-id="${u.id}"><span>${esc(u.name)}</span></button>`).join('')}<h3 style="margin-top:16px">Admin</h3>${S.users.filter(u => u.role === 'admin').map(u => `<button id="in-${u.id}" data-a="signin" data-id="${u.id}"><span>${esc(u.name)}</span></button>`).join('')}<p class="soft small">Your changes are recorded under the name you pick.</p></div></div>`;

  const setup = () => { const P = S.picked ??= Object.fromEntries(S.units.filter(u => u.sample).map(u => [u.id, structuredClone(u.sample.parts)])), n = Object.keys(P).length;
    if (step === 1) return `<div class="bar"><div><h1>Which units are you working on?</h1><p class="soft">First-time setup. Tick everything already on the floor. In this test, five units are ticked as an example.</p></div></div>`
      + S.projects.map(p => { const us = S.units.filter(u => u.project === p.id); return us.length ? `<section class="card"><h2>${esc(p.number)} <span class="soft">${esc(p.name)}</span></h2><div>${us.map(u => pickrow(u, u.id in P, 'setpick')).join('')}</div></section>` : ''; }).join('')
      + `<div class="bar"><p class="soft">${n} selected</p><button class="go" id="next" data-a="step" data-v="2">${n ? 'Next: set progress' : 'Continue with none'}</button></div>`;
    const us = S.units.filter(u => u.id in P);
    return `<div><h1>What is already finished?</h1><p class="soft">Open each unit and mark its parts. You can also do this later.</p></div>`
      + us.map(u => { const v = { ...u, parts: P[u.id] }; return `<details class="card" id="d-${u.id}"><summary><span class="meterline" style="display:inline-flex;width:calc(100% - 24px);margin:0"><b style="font-size:20px">${esc(name(u))}</b><b>${pct(v)}%</b></span></summary>${u.kind ? rows(v, 'setpart', false) : '<h3>What is being built?</h3>' + kinds(null, 'setkind', u.id)}</details>`; }).join('')
      + `<div class="bar"><button id="back" data-a="step" data-v="1">Back</button><button class="go" id="fin" data-a="setupdone">Finish setup</button></div>`; };

  const pickrow = (u, on, act) => `<label class="pickrow"><input type="checkbox" id="c-${u.id}" data-c="${act}" data-id="${u.id}" ${on ? 'checked' : ''}><span><b>${esc(name(u))}</b><small>${esc(u.type)}, ${u.kind ? F.KINDS[u.kind].toLowerCase() : 'choose unit or curb when it starts'}</small></span>${due(u)}</label>`;

  const TABS = { all: ['All', () => true], wip: ['Work in process', u => stat(u) === 'wip'], hold: ['On hold', u => stat(u) === 'hold'], late: ['Late', u => when(u) === 'late'], new: ['Not started', u => stat(u) === 'new'],
    week: ['Finished this week', u => stat(u) === 'done' && u.finished >= F.monday(F.today())], done: ['All complete', u => stat(u) === 'done'] };
  const order = u => ({ done: 3, new: 2 }[stat(u)] ?? 1) + (u.due || '9999');
  const found = () => S.units.filter(TABS[tab][1]).filter(u => { const p = proj(u); return `${name(u)} ${p.name} ${p.customer} ${u.type}`.toLowerCase().includes(q.trim().toLowerCase()); }).sort((a, b) => order(a) < order(b) ? -1 : 1);
  const card = u => { const n = pct(u), s = stat(u); return `<article class="card uc ${when(u) === 'late' ? 'late' : ''}"><div><a class="t" href="#unit-${u.id}">${esc(name(u))}</a><p class="soft">${esc(proj(u).name)}</p></div>
    ${u.kind ? draw(u.kind, u.parts) : '<p class="note">Choose unit or roof curb when this job starts.</p>'}
    <div class="end"><div class="row">${tag(u)}${s === 'done' ? '' : due(u)}</div>${u.hold && s === 'hold' ? `<p class="small">${esc(u.hold.reason)}</p>` : ''}<div><div class="meterline"><span class="soft small">${u.kind ? F.KINDS[u.kind] : ''}</span><span class="pc">${n}%</span></div>${bar(n, name(u) + ' progress', s)}</div>
    ${s === 'new' && can('fabricator') ? `<button id="s-${u.id}" data-a="start1" data-id="${u.id}">Start this job</button>` : ''}</div></article>`; };
  const cards = () => { const l = found(); return l.length ? l.map(card).join('') : `<p class="card" style="grid-column:1/-1">No units here${q ? ' match your search' : ''}.</p>`; };
  const floor = () => `<div class="bar"><h1>Fabrication Floor</h1>${can('fabricator') ? '<button class="go" id="startjob" data-a="startlist">Start a job</button>' : ''}</div>
    <div class="tabs">${Object.entries(TABS).map(([k, [l, f]]) => `<button id="t-${k}" data-a="tab" data-v="${k}" aria-pressed="${tab === k}">${l} <b>${S.units.filter(f).length}</b></button>`).join('')}</div>
    <div class="bar"><input class="find" id="q" type="search" placeholder="Search job, unit or customer" aria-label="Search units" value="${esc(q)}">${key()}</div><div class="grid" id="cards">${cards()}</div>`;

  const unitPage = u => { const p = proj(u), n = pct(u), s = stat(u), locked = !can('fabricator') || s === 'done', L = S.log.filter(x => x.unit === u.id).reverse();
    return `<p><a href="#floor">Back to the floor</a></p><section class="card"><div class="bar"><div><h1>${esc(name(u))}</h1><p class="soft">${esc(p.name)}, ${esc(p.customer)}</p></div><div class="row">${tag(u)}${s === 'done' ? '' : due(u)}</div></div>
      <div><div class="meterline"><b>${s === 'done' ? 'Finished' : 'Progress'}</b><span class="big">${n}%</span></div>${bar(n, 'Fabrication progress', 'big ' + s)}</div>
      <div class="row">${s === 'new' && u.kind && can('fabricator') ? `<button class="go" id="s1" data-a="start1" data-id="${u.id}">Start this job</button>` : ''}
      ${s === 'wip' && can('fabricator') ? `<button id="hold" data-a="hold" data-id="${u.id}">Put on hold</button>` : ''}${s === 'done' && can('lead') ? `<button id="reopen" data-a="reopen" data-id="${u.id}">Reopen unit</button>` : ''}
      ${u.reopened && n === 100 && can('lead') ? `<button class="go" id="close" data-a="close" data-id="${u.id}">Mark complete again</button>` : ''}</div></section>
      ${s === 'hold' ? `<div class="alert bar"><div><b>On hold: ${esc(u.hold.reason)}</b>${u.hold.note ? `<p>${esc(u.hold.note)}</p>` : ''}</div>${can('fabricator') ? `<button id="resume" data-a="resume" data-id="${u.id}">Resume work</button>` : ''}</div>` : ''}
      ${F.idle(u, S.settings) && can('fabricator') ? `<section class="card bar" id="idle"><div><h2>No progress recorded yet</h2><p class="soft">Update each part that is in progress or complete. If this job was started in error, return it to Not started.</p></div><button data-a="unstart" data-id="${u.id}" id="unstart">Return to Not started</button></section>` : ''}
      ${u.kind ? `<div class="cols"><div class="stackv">${rows(u, 'part', locked)}${locked ? '' : `<p class="soft small">Tap Done only when every process under the part is finished; until then it is WIP and counts ${S.settings.partial}%. Tap a selected button again to clear it. N/A parts are left out of the percentage.</p>`}</div>
        <div class="stackv"><section class="card">${draw(u.kind, u.parts, true)}${key()}</section>
        <section class="card"><div class="meterline"><h2>Details</h2>${can('lead') ? `<button id="chk" data-a="kind" data-id="${u.id}">Change</button>` : ''}</div><dl><dt>Building</dt><dd>${F.KINDS[u.kind]}</dd><dt>Type</dt><dd>${esc(u.type)}</dd><dt>Due</dt><dd>${u.due ? date(u.due) : 'Not set'}</dd></dl></section>
        <section class="card"><h2>History</h2>${L.length ? `<ul class="log">${L.slice(0, 30).map(x => `<li>${esc(x.text)}<br><span class="soft small">${esc(x.by)}, ${date(x.on)}</span></li>`).join('')}</ul>` : '<p class="soft">No changes yet.</p>'}</section></div></div>`
      : `<section class="card"><h2>What is being built?</h2><p class="soft">This sets the parts list for the job.</p>${can('fabricator') ? kinds(null, 'setunitkind', u.id) : '<p>Not chosen yet.</p>'}</section>`}`; };

  const jobs = () => `<div class="bar"><div><h1>Job board</h1><p class="soft">A stand-in for your main software. Jobs added here appear on the fabrication floor, and each project card shows the fabrication bar.</p></div>${can('lead') ? '<button class="go" id="addp" data-a="addproject">Add project</button>' : ''}</div><div class="jobs">`
    + [...S.projects].reverse().map(p => { const us = S.units.filter(u => u.project === p.id), n = F.projectPct(us, S.settings), going = us.filter(u => ['wip', 'hold'].includes(stat(u))).length, fin = us.length && us.every(u => stat(u) === 'done');
      return `<section class="card"><div class="bar"><div><h2>${esc(p.number)} ${esc(p.name)}</h2><p class="soft">${esc(p.customer)}</p></div><span class="tag ${fin ? 't-done' : going || n ? 't-prog' : ''}">${fin ? 'Fabrication complete' : going || n ? 'Work in process' : 'Not started'}</span></div>
      <div><div class="meterline"><b>Fabrication</b><span class="big">${n}%</span></div>${bar(n, p.number + ' fabrication', 'big')}</div>
      <div>${us.map(u => `<div class="jrow"><a href="#unit-${u.id}">${esc(u.unit)}</a><div class="j2">${bar(pct(u), name(u), stat(u))}</div><b>${pct(u)}%</b></div>`).join('') || '<p class="soft">No units yet.</p>'}</div>${can('lead') ? `<button id="au-${p.id}" data-a="addunit" data-id="${p.id}">Add unit</button>` : ''}</section>`; }).join('') + '</div>';

  // Every change by every supervisor, newest first
  const logPage = () => { const names = [...new Set([...S.users.map(u => u.name), ...S.log.map(x => x.by)])], L = S.log.filter(x => !who || x.by === who).reverse();
    return `<div class="bar"><div><h1>Change log</h1><p class="soft">Every change and who made it.</p></div><label>Made by<select id="lw" data-c="who"><option value="">Everyone</option>${names.map(n => `<option ${n === who ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label></div>
      <section class="card">${L.length ? `<ul class="log">${L.slice(0, 200).map(x => { const u = x.unit && unit(x.unit); return `<li><b>${esc(x.by)}</b> <span class="soft small">${date(x.on)}</span><br>${u ? `<a href="#unit-${u.id}">${esc(name(u))}</a> ` : ''}${esc(x.text)}</li>`; }).join('')}</ul>${L.length > 200 ? '<p class="soft small">Showing the latest 200.</p>' : ''}` : '<p class="soft">No changes yet.</p>'}</section>`; };

  const wt = (k, label, v) => `<label class="wrow" data-k="${k}"><span>${label}</span><input type="number" id="w-${k}" name="${k}" data-w min="1" max="100" step="1" required value="${v}"></label>`;
  const GROUP = { unit: 'Unit', curb: 'Roof curb' };
  const xrow = (g, x, v) => `<div class="wrow xrow" data-k="${x.k}" data-g="${g}" data-x><input id="n-${x.k}" data-n aria-label="Part name" placeholder="Part name" maxlength="40" required autocomplete="off" value="${esc(x.label)}">
    <input type="number" id="w-${x.k}" data-w aria-label="Weight" placeholder="Weight" min="1" max="100" step="1" required value="${v}">
    <select id="p-${x.k}" data-p aria-label="Processes"><option value="cut">Cutting, bending</option><option value="foam" ${x.foam ? 'selected' : ''}>Cutting, bending, foaming</option></select><button type="button" id="r-${x.k}" data-a="droppart" data-k="${x.k}">Remove</button></div>`;
  const weights = () => { const w = S.settings; return `<h1>Settings</h1><form class="card" data-f="people"><h2>Supervisors</h2><p class="soft">These names appear on the front page. Clear a name to remove it. Earlier entries in the change log keep the name they were made under.</p><div class="two">${sups().map((u, i) => `<label>Supervisor ${i + 1}<input id="sup-${u.id}" name="${u.id}" maxlength="40" autocomplete="off" value="${esc(u.name)}"></label>`).join('')}<label>Add another (optional)<input id="sup-new" name="new" maxlength="40" autocomplete="off"></label></div><p class="err" id="perr"></p><button class="go" id="psave">Save names</button></form><div><h2>Part weights</h2><p class="soft">How much each part counts toward a unit’s percentage. You can add your own parts to either list. Each list must total exactly 100 before you can save.</p></div><form class="stackv" data-f="weights"><div class="two">
    ${['unit', 'curb'].map(g => `<section class="card"><div class="meterline"><h2>${GROUP[g]}</h2><b id="sum-${g}"></b></div><div id="list-${g}">${F.PARTS[g].map(([k, l]) => { const x = w.extra[g].find(e => e.k === k); return x ? xrow(g, x, w.w[k]) : wt(k, l, w.w[k]); }).join('')}</div><p class="err" id="msg-${g}" role="status"></p><button type="button" id="add-${g}" data-a="addpart" data-v="${g}">Add part to ${GROUP[g].toLowerCase()}</button></section>`).join('')}</div>
    <section class="card"><h2>Other settings</h2>${wt('partial', 'Credit for WIP (%)', w.partial)}${wt('curbShare', 'Curb’s share of a Unit + roof curb (%)', w.curbShare)}<label class="wrow" style="grid-template-columns:minmax(0,1fr) 150px"><span>Shift end (when jobs without progress are checked)</span><input type="time" id="shiftend" name="shiftEnd" required value="${w.shiftEnd}"></label></section><p class="err" id="werr"></p><div class="row"><button class="go" id="wsave">Save parts and weights</button><button type="button" id="wdef" data-a="defaults">Use starting weights</button></div></form>
    <details class="card"><summary>For the developer: data sent to the main software</summary><p class="soft">One record per unit. This is an example from ${esc(name(S.units[0]))}.</p><pre id="json">${esc(JSON.stringify(F.summary(S.units[0], proj(S.units[0]), w), null, 2))}</pre><button id="copy" data-a="copy">Copy example</button></details>`; };

  const route = () => location.hash.slice(1) || 'floor';
  function render() {
    const keep = document.activeElement?.id, open = [...app.querySelectorAll('details[open]')].map(d => d.id);
    if (!me()) app.innerHTML = login();
    else { const r = route(), u = r.startsWith('unit-') && unit(r.slice(5)), first = !S.setup && can('fabricator');
      const page = r === 'weights' && can('admin') ? weights() : first ? setup() : u ? unitPage(u) : r === 'jobs' ? jobs() : r === 'log' ? logPage() : floor(), on = u ? '' : ['jobs', 'log'].includes(r) || (r === 'weights' && can('admin')) ? r : 'floor';
      const link = (h, t) => `<a href="#${h}" ${on === h ? 'aria-current="page"' : ''}>${t}</a>`;
      app.innerHTML = `<div class="demo"><div class="wrap"><span>Test version: sample data, saved in this browser only.</span><span class="row">${first || !can('fabricator') ? '' : '<button id="ask" data-a="askagain">Show the daily question</button><button id="askidle" data-a="testidle">Show the shift-end check</button>'}<button id="reset" data-a="reset">Reset test data</button></span></div></div>
        <header><div class="wrap"><a class="brand" href="#floor">Fabrication Floor</a><nav>${first ? (can('admin') ? link('floor', 'First-time setup') : '') : link('floor', 'Floor') + link('jobs', 'Job board') + link('log', 'Change log')}${can('admin') ? link('weights', 'Settings') : ''}</nav><div class="who"><span>${esc(me().name)}${can('admin') ? ' (Admin)' : ''}</span><button id="out" data-a="signout">Switch user</button></div></div></header><main class="wrap stackv">${page}</main>`; }
    open.forEach(i => { const d = i && document.getElementById(i); if (d) d.open = true; });
    if (keep) document.getElementById(keep)?.focus({ preventScroll: true });
    if ($('#sum-unit')) sums();
  }
  const done = () => { save(); render(); };
  // Totals update as the admin types. Returns the first list that is not exactly 100.
  const sums = () => { let bad = ''; for (const g of ['unit', 'curb']) { const t = [...$('#list-' + g).querySelectorAll('[data-w]')].reduce((a, i) => a + Number(i.value || 0), 0), e = $('#sum-' + g), off = Math.abs(t - 100);
    const text = t === 100 ? '' : `${GROUP[g]} parts total ${t}. ${t > 100 ? 'Reduce' : 'Increase'} the weights by ${off} to reach 100.`;
    e.textContent = `Total ${t} of 100`; e.className = text ? 'stop' : ''; $('#msg-' + g).textContent = text; bad ||= text; } $('#werr').textContent = ''; return bad; };

  // ---- dialogs ----
  const D = {
    daily: () => `<h2 id="dlgt">Good day, ${esc(me().name)}. Has fabrication started on any new jobs today?</h2><p class="bigq soft">Select Yes to choose the jobs from the project list.</p><div class="row" style="margin-top:20px"><button class="go" id="yes" data-a="dailyyes">Yes, select jobs</button><button id="no" data-a="dailyno">No, continue with current work</button></div>`,
    idle: id => { const u = unit(id), n = S.units.filter(x => F.checkDue(x, S.settings)).length; return `<h2 id="dlgt">Shift-end check: ${esc(name(u))}</h2><p class="bigq">This job is marked as started, but no part has been updated. Please confirm its status.</p><p class="soft">${esc(proj(u).name)}${u.kind ? ', ' + F.KINDS[u.kind].toLowerCase() : ''}${n > 1 ? `. ${n} jobs need confirmation.` : ''}</p>
      <div class="form" style="margin-top:20px;gap:10px"><button class="go" id="iyes" data-a="idleyes" data-id="${id}">Work has started. Update part status</button><button id="ino" data-a="idleno" data-id="${id}">Started in error. Return to Not started</button><button id="ilater" data-a="idlelater" data-id="${id}">Remind me at the next shift end</button></div>`; },
    list: () => { const us = S.units.filter(u => stat(u) === 'new'); return `<h2 id="dlgt">Start a job</h2>${us.length ? `<form data-f="list"><input id="lq" type="search" placeholder="Search job or unit" aria-label="Search jobs"><div style="margin-top:12px">${us.map(u => `<div class="lr" data-t="${esc((name(u) + ' ' + proj(u).name).toLowerCase())}">${pickrow(u, false, 'lpick')}${u.kind ? '' : `<label class="kindsel" id="ks-${u.id}" hidden>What is being built?<select id="kv-${u.id}"><option value="">Choose one</option>${Object.entries(F.KINDS).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>`}</div>`).join('')}</div><p class="err" id="derr"></p><div class="bar"><button type="button" id="dx" data-a="closedlg">Cancel</button><button class="go" id="dok">Start selected</button></div></form>` : '<p>Every job on the board has been started.</p><div class="bar"><button id="dx" data-a="closedlg">Close</button></div>'}`; },
    hold: id => `<h2 id="dlgt">Put ${esc(name(unit(id)))} on hold</h2><form class="form" data-f="hold" data-id="${id}"><label>Reason<select id="hr" name="reason">${F.HOLDS.map(h => `<option>${h}</option>`).join('')}</select></label><label>Note (optional)<textarea id="hn" name="note" maxlength="300"></textarea></label><div class="bar"><button type="button" id="dx" data-a="closedlg">Cancel</button><button class="go" id="dok">Put on hold</button></div></form>`,
    kind: id => `<h2 id="dlgt">What is being built?</h2><p class="soft">Marks already made are kept if you switch back.</p><div style="margin-top:14px">${kinds(unit(id).kind, 'setunitkind', id)}</div><div class="bar"><button id="dx" data-a="closedlg">Cancel</button></div>`,
    project: () => `<h2 id="dlgt">Add project</h2><form class="form" data-f="project"><label>Project number<input id="pn" name="number" required placeholder="TM 1040"></label><label>Project name<input id="pm" name="name" required></label><label>Customer<input id="pc" name="customer" required></label><p class="err" id="derr"></p><div class="bar"><button type="button" id="dx" data-a="closedlg">Cancel</button><button class="go" id="dok">Save and add units</button></div></form>`,
    unit: id => `<h2 id="dlgt">Add unit to ${esc(S.projects.find(p => p.id === id).number)}</h2><form class="form" data-f="unit" data-id="${id}"><div><h3 style="margin-bottom:8px">What is being built?</h3>${kinds(null, 'choose')}</div><input type="hidden" id="uk" name="kind"><div class="two"><label>Unit name<input id="un" name="unit" required placeholder="RTU-1"></label><label>Unit type<select id="ut" name="type"><option>Rooftop unit</option><option>Indoor air handler</option><option>Make-up air</option><option>Heat recovery</option></select></label></div><label>Fabrication due date<input id="ud" name="due" type="date"></label><p class="err" id="derr"></p><div class="bar"><button type="button" id="dx" data-a="closedlg">Cancel</button><button class="go" id="dok">Add to job board</button></div></form>`,
    droppart: k => { const n = S.units.filter(u => u.parts[k]).length; return `<h2 id="dlgt">Remove ${esc(partName(k))}?</h2><p>This part is already marked on ${n} ${n === 1 ? 'unit' : 'units'}. Those marks are deleted when you save.</p><div class="bar"><button id="dx" data-a="closedlg">Cancel</button><button class="go" id="dok" data-a="dropyes" data-k="${k}">Remove part</button></div>`; },
    reset: () => `<h2 id="dlgt">Reset test data?</h2><p>Every job, mark and log entry you made in this test is removed, and first-time setup starts again. Supervisor names, parts and weights are kept.</p><div class="bar"><button id="dx" data-a="closedlg">Cancel</button><button class="go" id="dok" data-a="resetyes">Reset</button></div>`,
  };
  const show = (n, id) => { dialog = [n, id]; dlg.innerHTML = D[n](id); if (!dlg.open) dlg.showModal(); };
  const hide = () => { dialog = null; if (dlg.open) dlg.close(); };
  // Closing with Escape counts as "later", so the same question does not come straight back
  dlg.addEventListener('close', () => { if (dialog?.[0] === 'idle') unit(dialog[1]).check = F.nextCheck(S.settings); if (dialog?.[0] === 'daily') S.asked[S.me] = F.today(); if (dialog) save(); dialog = null; });
  const toast = (text, before) => { clearTimeout(toastTimer); undo = before || null; toastEl.innerHTML = `<span>${esc(text)}</span>${before ? '<button data-a="undo" id="undo">Undo</button>' : ''}`; toastTimer = setTimeout(() => { toastEl.innerHTML = ''; undo = null; }, before ? 8000 : 4000); };

  // ---- changes ----
  const start = u => { if (u.started) return; u.started = true; u.check = F.nextCheck(S.settings); log(u, 'Job started'); };
  const unstart = u => { const b = structuredClone(u); u.started = false; u.check = null; log(u, 'Returned to Not started (started in error)'); return b; };
  const settle = u => { if (pct(u) === 100) { u.finished = F.today(); u.hold = null; u.reopened = false; log(u, 'Fabrication complete'); return true; } u.finished = null; return false; };
  const setKind = (u, k) => { const was = pct(u) === 100; if (u.kind === k) return; u.kind = k; log(u, 'Building: ' + F.KINDS[k]); if (pct(u) === 100 && !was) settle(u); else if (pct(u) !== 100) u.finished = null; };
  const errAt = m => { $('#derr').textContent = m; };
  const nextIdle = () => { const u = S.units.find(x => F.checkDue(x, S.settings)); if (u) show('idle', u.id); return !!u; };
  const greet = () => { if (!S.setup || me()?.role !== 'lead' || dlg.open) return; if (!nextIdle() && S.asked[S.me] !== F.today()) show('daily'); };

  const A = {
    signin: d => { S.me = d.id; S.day = F.today(); tab = 'all'; q = ''; step = 1; done(); scrollTo(0, 0); greet(); },
    signout: () => { S.me = null; hide(); toastEl.innerHTML = ''; undo = null; location.hash = 'floor'; done(); },
    step: d => { step = +d.v; done(); scrollTo(0, 0); },
    setpart: d => { const P = S.picked[d.id]; if (P[d.k] === d.v) delete P[d.k]; else P[d.k] = d.v; done(); },
    setkind: d => { unit(d.id).kind = d.v; done(); },
    setupdone: () => { for (const [id, parts] of Object.entries(S.picked)) { const u = unit(id); u.parts = parts; u.by = Object.fromEntries(Object.keys(parts).map(k => [k, me().name])); u.started = true; u.check = F.nextCheck(S.settings); log(u, 'Added in first-time setup'); if (!settle(u)) u.hold = u.sample?.hold || null; }
      S.setup = true; S.picked = null; S.asked[S.me] = F.today(); location.hash = 'floor'; done(); scrollTo(0, 0); toast('Setup finished. This is your fabrication floor.'); },
    tab: d => { tab = d.v; render(); },
    startlist: () => show('list'),
    start1: d => { const u = unit(d.id); if (!u.kind) { location.hash = 'unit-' + u.id; return; } const b = structuredClone(u); start(u); done(); toast(`${name(u)} is now work in process`, b); },
    part: d => { const u = unit(d.id); if (!can('fabricator') || stat(u) === 'done') return; const b = structuredClone(u), off = u.parts[d.k] === d.v; start(u);
      if (off) { delete u.parts[d.k]; delete u.by[d.k]; } else { u.parts[d.k] = d.v; u.by[d.k] = me().name; }
      log(u, `${partName(d.k)}: ${off ? 'cleared' : F.STATES[d.v]}`); const fin = settle(u); done(); toast(fin ? `${name(u)} fabrication is complete` : `${partName(d.k)}: ${off ? 'cleared' : F.STATES[d.v]}. ${pct(u)}% complete`, b); },
    undo: () => { if (!undo) return; const i = S.units.findIndex(u => u.id === undo.id); S.units[i] = undo; log(undo, 'Last change undone'); done(); toast('Change undone'); },
    hold: d => show('hold', d.id), kind: d => show('kind', d.id),
    resume: d => { const u = unit(d.id); u.hold = null; log(u, 'Work resumed'); done(); toast(`${name(u)} is back in process`); },
    reopen: d => { const u = unit(d.id); u.reopened = true; u.finished = null; log(u, 'Reopened'); done(); toast('Unit reopened. You can change its parts.'); },
    close: d => { const u = unit(d.id); settle(u); done(); toast(`${name(u)} fabrication is complete`); },
    setunitkind: d => { const u = unit(d.id), b = structuredClone(u); setKind(u, d.v); hide(); done(); toast(`Building: ${F.KINDS[d.v]}`, b); },
    choose: d => { $('#uk').value = d.v; dlg.querySelectorAll('.kinds button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); errAt(''); },
    idleyes: d => { unit(d.id).check = F.nextCheck(S.settings); hide(); location.hash = 'unit-' + d.id; done(); scrollTo(0, 0); toast('Please update each part that is in progress or complete.'); },
    idleno: d => { const b = unstart(unit(d.id)); hide(); done(); toast(`${name(unit(d.id))} is back to Not started`, b); greet(); },
    idlelater: d => { unit(d.id).check = F.nextCheck(S.settings); hide(); done(); greet(); },
    unstart: d => { const b = unstart(unit(d.id)); done(); toast(`${name(unit(d.id))} is back to Not started`, b); },
    testidle: () => { const l = S.units.filter(u => F.idle(u, S.settings)); if (!l.length) return toast('Every started job has progress recorded. Start a job without marking a part to see this check.'); show('idle', l[0].id); },
    askagain: () => show('daily'), closedlg: hide,
    dailyyes: () => { S.asked[S.me] = F.today(); save(); show('list'); },
    dailyno: () => { S.asked[S.me] = F.today(); hide(); tab = 'wip'; location.hash = 'floor'; done(); },
    addproject: () => show('project'), addunit: d => show('unit', d.id),
    reset: () => show('reset'), resetyes: () => { S = { ...F.seed(), users: S.users, settings: S.settings }; step = 1; tab = 'all'; q = ''; hide(); location.hash = 'floor'; done(); toast('Test data reset'); },
    addpart: d => { const k = 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); $('#list-' + d.v).insertAdjacentHTML('beforeend', xrow(d.v, { k, label: '' }, '')); $('#n-' + k).focus(); sums(); keepForm(); },
    droppart: d => { if (S.units.some(u => u.parts[d.k])) show('droppart', d.k); else A.dropyes(d); },
    dropyes: d => { hide(); $(`.xrow[data-k="${d.k}"]`)?.remove(); sums(); keepForm(); },
    defaults: () => { const x = F.defaults(); for (const [k, v] of Object.entries({ ...x.w, partial: x.partial, curbShare: x.curbShare })) $('#w-' + k).value = v; sums(); },
    copy: async () => { try { await navigator.clipboard.writeText($('#json').textContent); toast('Example copied'); } catch { toast('Copying is blocked here. Select the text instead.'); } },
  };
  const FORMS = {
    list: () => { const ids = [...dlg.querySelectorAll('[data-c=lpick]:checked')].map(x => x.dataset.id); if (!ids.length) return errAt('Tick at least one job.');
      const kv = id => document.getElementById('kv-' + id), miss = ids.find(id => kv(id) && !kv(id).value); if (miss) return errAt(`Choose what is being built for ${name(unit(miss))}.`);
      ids.forEach(id => { const u = unit(id); if (kv(id)) setKind(u, kv(id).value); start(u); }); hide(); tab = 'wip'; q = ''; location.hash = ids.length === 1 ? 'unit-' + ids[0] : 'floor'; done(); toast(ids.length === 1 ? `${name(unit(ids[0]))} is now work in process` : `${ids.length} jobs started`); },
    hold: (v, f) => { const u = unit(f.dataset.id); u.hold = { reason: v.reason, note: v.note.trim() }; log(u, `On hold: ${v.reason}${v.note.trim() ? '. ' + v.note.trim() : ''}`); hide(); done(); toast(`${name(u)} is on hold`); },
    project: v => { const number = F.projectNumber(v.number); if (!number || !v.name.trim() || !v.customer.trim()) return errAt('Fill in all three fields.'); if (S.projects.some(p => p.number.toLowerCase() === number.toLowerCase())) return errAt(`${number} is already on the job board.`);
      const p = { id: 'p' + Date.now().toString(36), number, name: v.name.trim(), customer: v.customer.trim() }; S.projects.push(p); log(null, `Project ${number} ${p.name} added`); done(); show('unit', p.id); },
    unit: (v, f) => { const project = f.dataset.id, nm = v.unit.trim(); if (!v.kind) return errAt('Choose Unit, Roof curb or Unit + roof curb.'); if (!nm) return errAt('Enter a unit name.');
      if (S.units.some(u => u.project === project && u.unit.toLowerCase() === nm.toLowerCase())) return errAt(`${nm} already exists in this project.`);
      const u = { id: 'u' + Date.now().toString(36), project, unit: nm, type: v.type, kind: v.kind, due: v.due, parts: {}, by: {}, started: false, reopened: false, hold: null, finished: null, sample: null }; S.units.push(u); log(u, 'Added from the job board'); hide(); done(); toast(`${name(u)} is now on the fabrication floor`); },
    people: v => { if (!can('admin')) return; const list = [...sups().map(u => ({ ...u, name: v[u.id].trim() })), { id: 's' + Date.now().toString(36).replace(/^\D*/, '1'), name: v.new.trim(), role: 'lead' }], bad = m => { $('#perr').textContent = m; }, keep = list.filter(u => u.name);
      if (!keep.length) return bad('Keep at least one supervisor.');
      const admins = S.users.filter(u => u.role === 'admin');
      if (new Set([...keep, ...admins].map(u => u.name.toLowerCase())).size < keep.length + admins.length) return bad('Everyone needs a different name.');
      const was = sups(), text = keep.map(u => { const o = was.find(x => x.id === u.id); return !o ? `${u.name} added` : o.name !== u.name ? `${o.name} renamed to ${u.name}` : ''; }).concat(was.filter(o => !keep.some(u => u.id === o.id)).map(o => `${o.name} removed`)).filter(Boolean).join(', ');
      if (text) log(null, 'Supervisors: ' + text); S.users = [...keep, ...admins]; done(); toast('Names saved'); },
    weights: v => { if (!can('admin')) return; const err = m => { $('#werr').textContent = m; };
      const read = g => [...$('#list-' + g).querySelectorAll('.wrow')].map(r => ({ k: r.dataset.k, extra: 'x' in r.dataset, label: r.querySelector('[data-n]')?.value.trim() ?? partName(r.dataset.k), foam: r.querySelector('[data-p]')?.value === 'foam', w: +r.querySelector('[data-w]').value }));
      const L = { unit: read('unit'), curb: read('curb') };
      for (const g of ['unit', 'curb']) { if (L[g].some(x => !x.label)) return err('Enter a name for every added part.');
        const names = L[g].map(x => x.label.toLowerCase()), twice = L[g].find((x, i) => names.indexOf(x.label.toLowerCase()) !== i); if (twice) return err(`${twice.label} is already in the ${GROUP[g].toLowerCase()} list.`); }
      const bad = sums(); if (bad) return err('Not saved. ' + bad);
      const old = S.settings, was = new Map(S.units.map(u => [u.id, { done: stat(u) === 'done', pct: pct(u) }])), notes = [];
      for (const [k, t] of [['partial', 'Credit for WIP'], ['curbShare', 'Curb share']]) if (old[k] !== +v[k]) notes.push(`${t} ${old[k]} to ${+v[k]}`);
      if (v.shiftEnd !== old.shiftEnd) notes.push(`Shift end ${old.shiftEnd} to ${v.shiftEnd}`);
      const added = { unit: [], curb: [] }, gone = [];
      for (const g of ['unit', 'curb']) { for (const x of L[g]) { const e = old.extra[g].find(o => o.k === x.k), to = GROUP[g].toLowerCase();
          if (x.extra && !e) { added[g].push(x.k); notes.push(`${x.label} added to ${to} (weight ${x.w})`); continue; }
          if (e && e.label !== x.label) notes.push(`${e.label} renamed to ${x.label}`); if (e && !!e.foam !== x.foam) notes.push(`${x.label} foaming ${x.foam ? 'added' : 'removed'}`);
          if (old.w[x.k] !== x.w) notes.push(`${x.label} weight ${old.w[x.k]} to ${x.w}`); }
        for (const e of old.extra[g]) if (!L[g].some(x => x.k === e.k)) { gone.push(e.k); notes.push(`${e.label} removed from ${GROUP[g].toLowerCase()}`); } }
      const extra = g => L[g].filter(x => x.extra).map(({ k, label, foam }) => ({ k, label, foam }));
      S.settings = { ...old, partial: +v.partial, curbShare: +v.curbShare, shiftEnd: v.shiftEnd, extra: { unit: extra('unit'), curb: extra('curb') }, w: Object.fromEntries([...L.unit, ...L.curb].map(x => [x.k, x.w])) };
      F.apply(S.settings);
      if (notes.length) log(null, 'Settings: ' + notes.join(', '));
      Object.values(S.picked || {}).forEach(p => gone.forEach(k => delete p[k]));
      for (const u of S.units) { gone.forEach(k => { delete u.parts[k]; delete u.by[k]; });
        // A finished unit stays finished: a part invented later does not apply to it
        if (was.get(u.id).done) for (const g of F.groups(u)) added[g].forEach(k => { u.parts[k] = 'na'; });
        else if (u.started && was.get(u.id).pct < 100 && pct(u) === 100) settle(u); }
      done(); toast('Settings saved. All percentages are updated.'); },
  };

  // ---- events ----
  document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](b.dataset); });
  document.addEventListener('submit', e => { e.preventDefault(); const f = e.target; if (FORMS[f.dataset.f]) FORMS[f.dataset.f](Object.fromEntries(new FormData(f)), f); });
  document.addEventListener('change', e => { const c = e.target.dataset?.c, id = e.target.dataset?.id;
    if (c === 'setpick') { if (e.target.checked) S.picked[id] = structuredClone(unit(id).sample?.parts || {}); else delete S.picked[id]; done(); }
    if (c === 'who') { who = e.target.value; render(); }
    if (c === 'lpick') { const k = document.getElementById('ks-' + id); if (k) k.hidden = !e.target.checked; } });
  document.addEventListener('input', e => { const i = e.target.id;
    if (i === 'q') { q = e.target.value; $('#cards').innerHTML = cards(); }
    if (i === 'lq') dlg.querySelectorAll('.lr').forEach(r => { r.hidden = !r.dataset.t.includes(e.target.value.trim().toLowerCase()); });
    if (e.target.closest('[data-f=weights]')) sums();
    keepForm(); });
  const keepForm = () => window.claude?.hot?.snapshot?.(() => ({ extra: [...document.querySelectorAll('[data-x]')].map(r => [r.dataset.g, r.dataset.k]), tab, q, step, dialog, vals: [...document.querySelectorAll('dialog input,dialog select,dialog textarea,[data-f=weights] input,[data-f=weights] select,[data-f=people] input')].map(x => [x.id, x.type === 'checkbox' ? x.checked : x.value]) }));
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); if (!route().startsWith('unit-')) greet(); });
  const idleCheck = () => { if (S.setup && me()?.role === 'lead' && !dlg.open && !document.hidden && S.day === F.today()) nextIdle(); };
  setInterval(idleCheck, 30000);

  // On a new day the front page asks who is working again, so nobody's changes go under yesterday's name
  const newDay = () => { if (!me() || S.day === F.today()) return false; S.me = null; hide(); save(); return true; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (newDay()) render(); else idleCheck(); });

  const boot = d => { if (d?.tab in TABS) { tab = d.tab; q = d.q || ''; step = d.step || 1; } newDay(); render();
    if (d?.dialog && me()) show(...d.dialog); else if (me()) greet();
    for (const [g, k] of d?.extra || []) if ($('#list-' + g) && !$(`.xrow[data-k="${k}"]`)) $('#list-' + g).insertAdjacentHTML('beforeend', xrow(g, { k, label: '' }, ''));
    for (const [id, v] of d?.vals || []) { const x = document.getElementById(id); if (!x) continue; if (typeof v === 'boolean') { x.checked = v; x.dispatchEvent(new Event('change', { bubbles: true })); } else { x.value = v; if (id === 'uk' && v) A.choose({ v }); } }
    if ($('#sum-unit')) sums(); };
  if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
