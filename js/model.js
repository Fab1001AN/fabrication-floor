// Rules shared by every screen: parts, weights, progress and status. No page code here,
// so the main software can use the same file.
globalThis.Fab = (() => {
  const BASE = {
    unit: [['base', 'Base', 10], ['panels', 'Panels', 20], ['floor', 'Floor panels', 5], ['internal', 'Internal parts', 25], ['chamber', 'Chamber', 10],
      ['hood', 'Hood', 8], ['roof', 'Roof', 12], ['outer', 'Outer roof', 5], ['misc', 'Misc.', 5]],
    curb: [['c_side', 'Side panels', 50], ['c_joints', 'Joints', 50]],
  };
  // Shop processes behind each part. A part stays WIP until every process is finished; Done means all of them.
  const CUT = ['Cutting', 'Bending'], FOAM = [...CUT, 'Foaming'];
  const FOAMED = ['panels', 'floor', 'roof'];
  // The full list is the standard parts plus those the admin added: settings.extra = { unit: [{ k, label, foam }], curb: [...] }
  const PARTS = { unit: [...BASE.unit], curb: [...BASE.curb] };
  let foamed = new Set(FOAMED);
  const apply = set => { set.extra ??= { unit: [], curb: [] }; foamed = new Set(FOAMED);
    for (const g of ['unit', 'curb']) { PARTS[g] = [...BASE[g], ...set.extra[g].map(x => [x.k, x.label])]; set.extra[g].forEach(x => x.foam && foamed.add(x.k)); } };
  const steps = k => foamed.has(k) ? FOAM : CUT;
  const KINDS = { unit: 'Unit', curb: 'Roof curb', both: 'Unit + roof curb' };
  const STATES = { done: 'Done', part: 'WIP', na: 'N/A' };
  const STATUS = { new: 'Not started', wip: 'Work in process', hold: 'On hold', done: 'Fabrication complete' };
  const HOLDS = ['Waiting for material', 'Drawing issue', 'Machine down', 'Rework', 'Other'];
  const defaults = () => ({ partial: 50, curbShare: 15, workers: false, shiftEnd: '15:30', extra: { unit: [], curb: [] }, w: Object.fromEntries([...BASE.unit, ...BASE.curb].map(([k, , w]) => [k, w])) });

  const groups = u => u.kind === 'both' ? ['unit', 'curb'] : u.kind ? [u.kind] : [];
  // Exact progress of one group. null when every part is N/A.
  const raw = (u, g, set) => { let total = 0, got = 0;
    for (const [k] of PARTS[g]) { const s = u.parts[k]; if (s === 'na') continue; total += set.w[k]; got += s === 'done' ? set.w[k] : s === 'part' ? set.w[k] * set.partial / 100 : 0; }
    return total ? got / total * 100 : null; };
  // Rounded down, so 100% always means everything is done
  const down = x => x == null ? null : Math.floor(x + 1e-9);
  const groupPct = (u, g, set) => down(raw(u, g, set));
  const pct = (u, set) => { const g = groups(u); if (!g.length) return 0;
    const a = raw(u, g[0], set); if (g.length === 1) return down(a) ?? 0;
    const b = raw(u, g[1], set); if (a == null || b == null) return down(a ?? b) ?? 0;
    return down((a * (100 - set.curbShare) + b * set.curbShare) / 100); };
  const status = (u, set) => pct(u, set) === 100 && !u.reopened ? 'done' : u.hold ? 'hold' : u.started ? 'wip' : 'new';
  const projectPct = (units, set) => units.length ? Math.floor(units.reduce((t, u) => t + pct(u, set), 0) / units.length) : 0;

  // What the main software receives for one unit. Assembly can later read "parts" to see what is available.
  const summary = (u, p, set) => ({ stage: 'fabrication', project: p.number, unit: u.unit, type: u.kind ? KINDS[u.kind] : null, status: STATUS[status(u, set)],
    percent: pct(u, set), hold: u.hold ? u.hold.reason : null, due: u.due,
    parts: groups(u).flatMap(g => PARTS[g]).map(([k, label]) => ({ part: label, processes: steps(k), status: STATES[u.parts[k]] || 'Not started' })) });

  // Dates (Monday to Friday; statutory holidays are not known)
  const pad = n => String(n).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => iso(new Date());
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
  const addBusiness = (s, n) => { const step = n < 0 ? -1 : 1; let left = Math.abs(n); while (left) { s = addDays(s, step); if (![0, 6].includes(parse(s).getDay())) left--; } return s; };
  const monday = s => addDays(s, -((parse(s).getDay() + 6) % 7));
  const timing = (u, set, now = today()) => status(u, set) === 'done' || !u.due ? '' : u.due < now ? 'late' : u.due <= addBusiness(now, 3) ? 'soon' : '';
  // Shift-end check: a job that was started but has no part marked WIP or Done.
  // "check" is the day whose shift end should raise it. No clock times are stored.
  const shiftOver = (set, d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}` >= set.shiftEnd;
  const nextCheck = set => shiftOver(set) ? addDays(today(), 1) : today();
  const idle = (u, set) => status(u, set) === 'wip' && !u.reopened && !Object.values(u.parts).some(s => s === 'done' || s === 'part');
  const checkDue = (u, set) => { const day = u.check || today(); return idle(u, set) && (day < today() || (day === today() && shiftOver(set))); };
  const projectNumber = v => { const n = String(v ?? '').trim().replace(/^tm(?=[\s\-_\d]|$)[\s\-_]*/i, ''); return n ? 'TM ' + n : ''; };

  const ROLES = { viewer: 0, fabricator: 1, lead: 2, manager: 3, admin: 4 };
  // Supervisors (lead) run the floor and job board. Only the admin changes weights and supervisor names. The roles are here for when the main software supplies logins.
  const can = (me, min, set) => !!me && ROLES[me.role === 'fabricator' && !set.workers ? 'viewer' : me.role] >= ROLES[min];

  // Test data saved before the curb list became Side panels and Joints: keep every mark that still has a part.
  const people = () => [['s1', 'Riley', 'lead'], ['s2', 'Morgan', 'lead'], ['phi', 'PHI', 'admin']].map(([id, name, role]) => ({ id, name, role }));
  const upgrade = S => { if (!S.users.some(u => /^s\d/.test(u.id))) { S.users = people(); S.asked = {}; S.me = null; }
    if (!S.users.some(u => u.role === 'admin')) S.users = [...S.users.map(u => ({ ...u, role: 'lead' })), people()[2]];
    S.settings.shiftEnd ??= '15:30'; apply(S.settings);
    S.units.forEach(u => { if (u.type === 'Indoor air handler') u.type = 'Air handling unit'; });
    const w = S.settings.w, to = { c_frame: 'c_side', c_corners: 'c_joints' }, all = new Set([...PARTS.unit, ...PARTS.curb].map(p => p[0]));
    if ('c_side' in w && 'workers' in S.settings) return S;
    const move = o => { if (!o) return; for (const [a, b] of Object.entries(to)) if (a in o) o[b] ??= o[a]; for (const k in o) if (!all.has(k)) delete o[k]; };
    S.settings = { ...defaults(), ...S.settings, w: { ...defaults().w, ...Object.fromEntries(Object.entries(w).filter(([k]) => all.has(k))) } };
    S.units.forEach(u => { move(u.parts); move(u.by); move(u.sample?.parts); }); Object.values(S.picked || {}).forEach(move); return S; };

  // Sample data: the same projects and units as Dispatch Check. "sample" is what first-time setup shows as already done.
  const seed = () => { const t = today(), d = n => addBusiness(t, n), list = (s, v) => Object.fromEntries((s || '').split(' ').filter(Boolean).map(k => [k, v]));
    const S = { v: 1, setup: false, settings: defaults(), asked: {}, log: [], me: null, day: null, picked: null,
      users: people(),
      projects: [['1020', 'Maple Grove School', 'Lakeside School Board'], ['1024', 'Harbour Medical Clinic', 'Harbour Health Group'], ['1031', 'Northgate Warehouse', 'Northgate Logistics'], ['1035', 'Start Here Test Project', 'Sample Customer']]
        .map(([n, name, customer]) => ({ id: 'p' + n, number: 'TM ' + n, name, customer })), units: [] };
    const add = (n, unit, type, kind, due, done, part, na, hold) => S.units.push({ id: `tm${n}-${unit.toLowerCase()}`, project: 'p' + n, unit, type, kind, due: d(due), parts: {}, by: {}, started: false, reopened: false, hold: null, finished: null,
      sample: done ? { parts: { ...list(done, 'done'), ...list(part, 'part'), ...list(na, 'na') }, hold: hold || null } : null });
    const R = 'Rooftop unit', A = 'Air handling unit', M = 'Make-up air', E = 'Heat recovery';
    add('1020', 'RTU-1', R, 'both', -1, 'base floor panels chamber c_side', 'internal roof c_joints', '', { reason: 'Waiting for material', note: 'Galvanized sheet for the roof is short.' });
    add('1020', 'RTU-2', R, 'both', 2, 'base floor', 'panels internal c_side', '');
    add('1020', 'AHU-3', A, 'unit', 3, 'base', 'panels', 'hood outer');
    add('1024', 'AHU-1', A, 'unit', 1, 'base floor panels internal chamber', 'roof', 'hood outer');
    add('1024', 'ERV-2', E, 'unit', -4, 'base floor panels internal chamber hood roof misc', '', 'outer');
    add('1031', 'MAU-1', M, 'unit', 6); add('1031', 'MAU-2', M, 'unit', 7); add('1031', 'RTU-3', R, 'both', 12);
    add('1035', 'AHU-1', A, 'unit', 8); add('1035', 'AHU-2', A, null, 9); add('1035', 'MAU-3', M, null, 11);
    return S; };

  return { apply, nextCheck, idle, checkDue, PARTS, steps, upgrade, KINDS, STATES, STATUS, HOLDS, defaults, groups, groupPct, pct, status, projectPct, summary, iso, parse, today, addDays, addBusiness, monday, timing, projectNumber, can, seed };
})();
