(function (M) {
  'use strict';

  const T = M.TODAY;
  M.views = M.views || {};

  /* ---------- State ---------- */
  let savedTheme = 'auto';
  try { savedTheme = localStorage.getItem('missio-theme') || 'auto'; } catch (e) {}

  const S = M.S = Object.assign(M.seed(), {
    theme: savedTheme,
    // desktop
    nav: 'today', view: 'list', draft: '', mIdx: 0, mClosed: false,
    openId: null, showNew: false, newName: '', newColor: '#2F7DE1', newMembers: ['cm'],
    showInvite: false, inviteInput: '', invitees: [], inviteRole: 'member', inviteProjects: [], inviteError: '',
    colMenu: null, confirmDel: null, dragStage: null, renaming: null, renameDraft: '', addingCard: null, cardDraft: '',
    addingStage: false, stageDraft: '', stageColor: '#E07B2E',
    dismissed: false, justAdded: null, toast: '', toastId: 0, toastUndo: false,
    // mobile
    mScreen: 'today', mFilter: 'all', mShowDone: false, sheet: false, mDraft: '',
    sDue: null, sWho: null, sProj: null, sPrio: null,
    mProject: 'p1', mTab: 'tasks', mPicker: false, addingIn: null, addDraft: '', addingGroup: false, groupDraft: ''
  });

  /* ---------- Helpers ---------- */
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  M.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ESC[c]);
  M.norm = x => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  M.pl = (n, one, many) => n + ' ' + (n > 1 ? many : one);
  M.person = id => S.people.find(p => p.id === id) || S.people[0];
  M.proj = id => S.projects.find(p => p.id === id);
  M.stage = id => S.stages.find(s => s.id === id) || S.stages[0];
  M.firstStage = () => S.stages.find(s => s.id !== 'done') || S.stages[0];
  M.validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  M.isOpen = t => t.status !== 'done';

  M.hello = function () {
    const h = new Date().getHours();
    return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  };
  M.dateStr = function () {
    try {
      const d = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
      return d.charAt(0).toUpperCase() + d.slice(1);
    } catch (e) { return 'Vendredi 11 décembre'; }
  };

  function ensureOpenStage() {
    const st = S.stages.find(s => s.id !== 'done');
    if (st) return st.id;
    const id = 's' + Date.now();
    S.stages = [{ id: id, label: 'À faire', color: '#9C9AA3' }].concat(S.stages);
    return id;
  }

  /* ---------- Icons ---------- */
  const P = {
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    moon: '<path d="M20 14.5A8 8 0 119.5 4a6.5 6.5 0 0010.5 10.5z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 6.5l8.5 6 8.5-6"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    subs: '<path d="M4 6h10M4 12h10M4 18h6"/><path d="M16 17l2 2 4-4"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    left: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 006 0v-1a10 10 0 10-4 8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    bell: '<path d="M6 9a6 6 0 1112 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 004 0"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    grid: '<rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="3" y="15" width="7" height="6" rx="2"/><rect x="14" y="15" width="7" height="6" rx="2"/>',
    team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.5 0 4 1.5 4.5 4"/>',
    auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 010 17z" fill="currentColor"/>',
    peak: '<path d="M3 20l5-11 4 6 3-4 6 9z"/><circle cx="17" cy="6" r="2"/>'
  };
  const FILL = {
    dots: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
    spark: '<path d="M12 2.5l2 5.6 5.5 2-5.5 2L12 17.6l-2-5.5-5.5-2 5.5-2z"/>',
    spark2: '<path d="M12 2.5l2 5.6 5.5 2-5.5 2L12 17.6l-2-5.5-5.5-2 5.5-2z"/><path d="M19 15l.9 2.3 2.1.8-2.1.8L19 21.2l-.9-2.3-2.1-.8 2.1-.8z" opacity=".55"/>',
    flag: '<path d="M5 3h2v18H5zM8 4h11l-2.5 4.5L19 13H8z"/>'
  };
  // ic('check', 16, 2.2, 'class') — stroke icon, decorative
  M.ic = function (name, size, sw, cls) {
    if (FILL[name]) {
      return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + FILL[name] + '</svg>';
    }
    return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[name] + '</svg>';
  };
  M.grip = '<svg class="grip" width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true"><circle cx="4" cy="4" r="1.6"/><circle cx="10" cy="4" r="1.6"/><circle cx="4" cy="9" r="1.6"/><circle cx="10" cy="9" r="1.6"/><circle cx="4" cy="14" r="1.6"/><circle cx="10" cy="14" r="1.6"/></svg>';

  /* ---------- Render loop ---------- */
  const root = document.getElementById('app');
  const mq = window.matchMedia('(max-width: 720px)');
  let queued = false, rendering = false, pending = false;
  let prevKeys = new Set(), seenKeys = new Set(), tweens = [];
  const tweenVals = {};

  M.isMobile = () => mq.matches;

  // true the first time a key is rendered (used to play enter animations once)
  M.fresh = function (key) { seenKeys.add(key); return !prevKeys.has(key); };
  M.anim = (key, cls) => (M.fresh(key) ? cls : '');
  // animate a CSS property from its last rendered value to the new one
  M.tween = function (key, prop, target, initial) {
    const from = key in tweenVals ? tweenVals[key] : initial;
    tweenVals[key] = target;
    tweens.push({ key: key, prop: prop, target: target });
    return 'data-tween="' + key + '" style="' + prop + ': ' + from + '"';
  };

  function set(patch) {
    if (patch) Object.assign(S, patch);
    if (!queued) { queued = true; queueMicrotask(render); }
  }
  M.set = set;

  function render() {
    queued = false;
    if (M.dragging) { pending = true; return; }
    const ae = document.activeElement;
    let focus = null;
    if (ae && ae.id && root.contains(ae)) {
      focus = { id: ae.id };
      try { focus.s = ae.selectionStart; focus.e = ae.selectionEnd; } catch (e) {}
    }
    const scrolls = {};
    root.querySelectorAll('[data-scroll]').forEach(el => { scrolls[el.dataset.scroll] = [el.scrollTop, el.scrollLeft]; });

    document.body.className = 'app theme-' + S.theme;
    seenKeys = new Set();
    tweens = [];
    rendering = true;
    root.innerHTML = mq.matches ? M.views.mobile() : M.views.desktop();
    rendering = false;
    prevKeys = seenKeys;

    root.querySelectorAll('[data-scroll]').forEach(el => {
      const v = scrolls[el.dataset.scroll];
      if (v) { el.scrollTop = v[0]; el.scrollLeft = v[1]; }
    });
    const auto = root.querySelector('[data-autofocus]');
    if (auto) auto.focus({ preventScroll: true });
    else if (focus) {
      const el = document.getElementById(focus.id);
      if (el) {
        el.focus({ preventScroll: true });
        if (focus.s != null) { try { el.setSelectionRange(focus.s, focus.e); } catch (e) {} }
      }
    }
    if (tweens.length) {
      void root.offsetWidth;
      tweens.forEach(t => {
        const el = root.querySelector('[data-tween="' + t.key + '"]');
        if (el) el.style.setProperty(t.prop, t.target);
      });
    }
  }

  /* ---------- Toast & undo ---------- */
  let toastT = null, undoSnap = null;
  function flash(msg, undo) {
    clearTimeout(toastT);
    undoSnap = undo || null;
    set({ toast: msg, toastUndo: !!undo, toastId: S.toastId + 1 });
    toastT = setTimeout(() => set({ toast: '', toastUndo: false }), undo ? 5200 : 3600);
  }
  M.flash = flash;

  /* ---------- Domain logic ---------- */
  function updateTask(id, patch) {
    set({ tasks: S.tasks.map(t => (t.id === id ? Object.assign({}, t, patch) : t)), justAdded: null });
  }
  function logActivity(projectId, entry) {
    const pr = M.proj(projectId);
    if (pr) pr.activity = [entry].concat(pr.activity || []);
  }
  function toggle(id, ctx) {
    const prev = S.tasks;
    const t = prev.find(x => x.id === id);
    if (!t) return;
    const done = t.status !== 'done';
    updateTask(id, { status: done ? 'done' : ensureOpenStage() });
    if (!done) return;
    if (t.project) logActivity(t.project, { who: 'cm', text: 'a terminé « ' + t.title + ' »', when: 'À l’instant' });
    if (ctx === 'm') flash('Bien joué, une de moins !');
    else if (ctx === 'p') flash('Bravo ! L’équipe est notifiée.');
    else flash('« ' + t.title + ' » est bouclée.', { tasks: prev });
  }

  function findPerson(n) {
    const k = M.norm(n);
    return S.people.find(p => M.norm(p.handle) === k) || S.people.find(p => p.id !== 'cm' && M.norm(p.name) === k);
  }
  M.parse = function (str) {
    const res = { title: '', assignee: null, project: null, due: null, prio: false };
    let s = ' ' + (str || '') + ' ';
    s = s.replace(/@([A-Za-zÀ-ÖØ-öø-ÿ0-9._-]+)/g, (m, n) => {
      const p = findPerson(n.replace(/[._-]+$/, ''));
      if (p) { res.assignee = p.id; return ' '; }
      return m;
    });
    s = s.replace(/#([A-Za-zÀ-ÖØ-öø-ÿ0-9-]+)/g, (m, n) => {
      const k = M.norm(n);
      const pr = S.projects.find(p => M.norm(p.tag) === k || M.norm(p.name).indexOf(k) === 0);
      if (pr) { res.project = pr.id; return ' '; }
      return m;
    });
    s = s.replace(/\s(!+|!?urgent)(?=\s)/gi, () => { res.prio = true; return ' '; });
    const dates = [
      [/\s(aujourd['’]hui|ce soir|ce matin)(?=\s)/i, T],
      [/\s(demain)(?=\s)/i, 'Demain'],
      [/\s((la )?semaine prochaine)(?=\s)/i, 'Semaine prochaine'],
      [/\s(lundi|mardi|mercredi|jeudi|vendredi)(?=\s)/i, null]
    ];
    dates.forEach(d => {
      s = s.replace(d[0], (m, w) => {
        if (!res.due) res.due = d[1] || (w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
        return ' ';
      });
    });
    const title = s.replace(/\s+/g, ' ').trim();
    res.title = title ? title.charAt(0).toUpperCase() + title.slice(1) : '';
    return res;
  };

  M.suggestions = function () {
    if (S.mClosed) return null;
    const m = S.draft.match(/(^|\s)([@#])([^\s@#]*)$/);
    if (!m) return null;
    const sym = m[2], q = M.norm(m[3]);
    const items = sym === '@'
      ? S.people.filter(p => M.norm(p.handle).indexOf(q) === 0 || M.norm(p.full).indexOf(q) === 0).slice(0, 6).map(p => ({ key: p.handle, p: p }))
      : S.projects.filter(pr => M.norm(pr.tag).indexOf(q) === 0 || M.norm(pr.name).indexOf(q) === 0).slice(0, 6).map(pr => ({ key: pr.tag, pr: pr }));
    return items.length ? { sym: sym, items: items } : null;
  };
  function pickSugg(sym, key) {
    const d = S.draft.replace(/([@#])([^\s@#]*)$/, sym + key + ' ');
    if (d !== S.draft) set({ draft: d, mIdx: 0 });
  }

  function makeTask(r, status) {
    const navIsProject = !!M.proj(S.nav);
    return {
      id: 't' + Date.now() + Math.floor(Math.random() * 1000), title: r.title,
      project: r.project || (navIsProject ? S.nav : null),
      assignee: r.assignee || 'cm', due: r.due || T, time: '',
      prio: r.prio, status: status, subs: []
    };
  }

  function deriveInvitee(email, pendingList) {
    const local = email.split('@')[0];
    const parts = local.split(/[._\-+0-9]+/).filter(Boolean);
    const words = parts.length ? parts : [local];
    const cap = w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    const base = M.norm(words[0]).replace(/[^a-z]/g, '') || 'invite';
    const taken = h => S.people.some(p => p.handle === h) || pendingList.some(x => x.handle === h);
    let handle = base;
    if (taken(handle) && words[1]) handle = base + M.norm(words[1]).charAt(0);
    let k = 2;
    while (taken(handle)) { handle = base + k; k++; }
    const av = M.avatarPalette[(S.people.length + pendingList.length) % M.avatarPalette.length];
    return {
      email: email, handle: handle, base: base, auto: true,
      full: words.map(cap).join(' '),
      initials: (words[0].charAt(0) + (words[1] ? words[1].charAt(0) : words[0].charAt(1) || '')).toUpperCase(),
      bg: av.bg, fg: av.fg
    };
  }
  M.deriveInvitee = deriveInvitee;

  function addEmails(list) {
    const inv = S.invitees.slice();
    const bad = [];
    let err = '';
    list.map(x => x.trim()).filter(Boolean).forEach(raw => {
      const email = raw.toLowerCase();
      if (!M.validEmail(email)) { bad.push(raw); err = '« ' + raw + ' » ne ressemble pas à une adresse e-mail.'; return; }
      if (inv.some(x => x.email === email) || S.people.some(p => p.email === email)) { err = email + ' est déjà dans l’équipe ou dans la liste.'; return; }
      inv.push(deriveInvitee(email, inv));
    });
    return { inv: inv, bad: bad, err: err };
  }
  M.conflictOf = function (iv, i, list) {
    if (!iv.handle) return 'Choisis un pseudo.';
    const p = S.people.find(x => x.handle === iv.handle);
    if (p) return '@' + iv.handle + ' est déjà utilisé par ' + p.full + '.';
    if (list.some((x, j) => j !== i && x.handle === iv.handle)) return '@' + iv.handle + ' est en double dans la liste.';
    return '';
  };
  function commitInvite() {
    const v = S.inviteInput.trim();
    if (!v) return;
    const r = addEmails([v]);
    set({ invitees: r.inv, inviteInput: r.bad.length ? v : '', inviteError: r.err });
  }
  function sendInvites() {
    let inv = S.invitees;
    const v = S.inviteInput.trim();
    if (v) {
      const r = addEmails([v]);
      if (r.bad.length || r.err) { set({ invitees: r.inv, inviteError: r.err }); return; }
      inv = r.inv;
    }
    if (!inv.length) { set({ inviteError: 'Ajoute au moins une adresse e-mail.' }); return; }
    const conflict = inv.map((x, i) => M.conflictOf(x, i, inv)).find(Boolean);
    if (conflict) { set({ invitees: inv, inviteInput: '', inviteError: conflict }); return; }
    const stamp = Date.now();
    const np = inv.map((x, i) => ({
      id: 'u' + stamp + i, handle: x.handle, name: x.full.split(' ')[0], full: x.full, initials: x.initials,
      bg: x.bg, fg: x.fg, email: x.email, invited: true, role: S.inviteRole
    }));
    const ids = np.map(p => p.id);
    const projects = S.projects.map(pr => (S.inviteProjects.indexOf(pr.id) >= 0 ? Object.assign({}, pr, { members: pr.members.concat(ids) }) : pr));
    set({
      people: S.people.concat(np), projects: projects,
      showInvite: false, invitees: [], inviteInput: '', inviteError: '',
      newMembers: S.showNew ? S.newMembers.concat(ids) : S.newMembers
    });
    S.inviteProjects.forEach(pid => logActivity(pid, { who: 'cm', text: 'a invité ' + np.map(p => p.full + ' (@' + p.handle + ')').join(', '), when: 'À l’instant' }));
    if (np.length === 1) flash('Invitation envoyée à ' + inv[0].email + ' · écris @' + inv[0].handle + ' pour lui confier une tâche');
    else flash(np.length + ' invitations envoyées · ' + np.map(p => '@' + p.handle).join(', ') + ' sont prêts');
  }

  function removeStage(id, targetId) {
    const prev = { tasks: S.tasks, stages: S.stages };
    const st = M.stage(id);
    if (!st || id === 'done') return;
    const n = S.tasks.filter(t => t.status === id).length;
    const target = targetId ? M.stage(targetId) : null;
    const tasks = target
      ? S.tasks.map(t => (t.status === id ? Object.assign({}, t, { status: target.id }) : t))
      : S.tasks.filter(t => t.status !== id);
    set({ stages: S.stages.filter(x => x.id !== id), tasks: tasks, colMenu: null, confirmDel: null });
    let msg = 'Étape « ' + st.label + ' » supprimée';
    if (n && target) msg += ' · ' + M.pl(n, 'carte déplacée', 'cartes déplacées') + ' dans « ' + target.label + ' »';
    else if (n) msg += ' avec ' + M.pl(n, 'carte', 'cartes');
    flash(msg, prev);
  }
  function moveStageTo(dragId, targetId) {
    if (!dragId || dragId === targetId || dragId === 'done') return;
    const st = S.stages;
    const from = st.findIndex(x => x.id === dragId);
    const to = st.findIndex(x => x.id === targetId);
    if (from < 0 || to < 0) return;
    const moving = st[from];
    const rest = st.filter(x => x.id !== dragId);
    let ti = rest.findIndex(x => x.id === targetId);
    if (targetId !== 'done' && from < to) ti += 1;
    const doneIdx = rest.findIndex(x => x.id === 'done');
    if (doneIdx >= 0 && ti > doneIdx) ti = doneIdx;
    rest.splice(ti, 0, moving);
    const changed = rest.map(x => x.id).join() !== st.map(x => x.id).join();
    set({ stages: rest });
    if (changed) flash('Étape « ' + moving.label + ' » déplacée', { stages: st });
  }
  function moveCardTo(taskId, stageId) {
    const t = S.tasks.find(x => x.id === taskId);
    if (!t || t.status === stageId) return;
    const prev = S.tasks;
    updateTask(taskId, { status: stageId });
    flash('« ' + t.title + ' » → ' + M.stage(stageId).label, { tasks: prev });
  }

  /* ---------- Actions (bound to data-action / data-input / data-submit …) ---------- */
  const A = M.actions = {
    model: (name, v) => set({ [name]: v }),

    setTheme: th => {
      try { localStorage.setItem('missio-theme', th); } catch (e) {}
      set({ theme: th });
    },
    cycleTheme: () => {
      const order = ['auto', 'light', 'dark'];
      const nx = order[(order.indexOf(S.theme) + 1) % 3];
      A.setTheme(nx);
      flash('Thème : ' + { auto: 'automatique', light: 'clair', dark: 'sombre' }[nx]);
    },

    nav: id => set({ nav: id }),
    setView: v => set({ view: v }),

    // quick add
    onDraft: v => set({ draft: v, justAdded: null, mClosed: false, mIdx: 0 }),
    onDraftKey: (arg, e) => {
      const sg = M.suggestions();
      if (!sg) return;
      const n = sg.items.length;
      const idx = Math.min(S.mIdx, n - 1);
      if (e.key === 'ArrowDown') { e.preventDefault(); set({ mIdx: (idx + 1) % n }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); set({ mIdx: (idx - 1 + n) % n }); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickSugg(sg.sym, sg.items[idx].key); }
      else if (e.key === 'Escape') { e.preventDefault(); set({ mClosed: true }); }
    },
    pickSugg: arg => { const i = arg.indexOf('|'); pickSugg(arg.slice(0, i), arg.slice(i + 1)); },
    submitDraft: () => {
      const r = M.parse(S.draft);
      if (!r.title) return;
      const t = makeTask(r, ensureOpenStage());
      set({ tasks: [t].concat(S.tasks), draft: '', justAdded: t.id, mClosed: false });
      const who = M.person(t.assignee);
      flash('Tâche ajoutée' + (t.assignee !== 'cm' ? ', confiée à @' + who.handle : '') + ' · ' + t.due);
    },

    toggle: id => toggle(id),
    mToggle: id => toggle(id, 'm'),
    pToggle: id => toggle(id, 'p'),
    undo: () => {
      if (undoSnap) set(Object.assign({}, undoSnap, { toast: '', toastUndo: false }));
      undoSnap = null;
    },

    // task drawer
    openTask: id => set({ openId: id }),
    closeTask: () => set({ openId: null }),
    setStatus: arg => updateTask(S.openId, { status: arg }),
    assign: pid => {
      const t = S.tasks.find(x => x.id === S.openId);
      if (!t || t.assignee === pid) return;
      updateTask(t.id, { assignee: pid });
      flash(pid === 'cm' ? 'Tu reprends « ' + t.title + ' »' : '« ' + t.title + ' » confiée à @' + M.person(pid).handle);
    },
    togglePrio: () => {
      const t = S.tasks.find(x => x.id === S.openId);
      if (t) updateTask(t.id, { prio: !t.prio });
    },
    toggleSub: i => {
      const t = S.tasks.find(x => x.id === S.openId);
      if (!t) return;
      const idx = Number(i);
      updateTask(t.id, { subs: t.subs.map((y, j) => (j === idx ? { t: y.t, done: !y.done } : y)) });
    },
    toggleOpen: () => { if (S.openId) toggle(S.openId); },
    deleteTask: () => {
      const id = S.openId;
      if (!id) return;
      const prev = S.tasks;
      set({ tasks: prev.filter(t => t.id !== id), openId: null });
      flash('Tâche supprimée', { tasks: prev });
    },

    // smart suggestion
    acceptSuggestion: arg => {
      const parts = arg.split('|');
      const t = S.tasks.find(x => x.id === parts[0]);
      const p = M.person(parts[1]);
      if (!t) return;
      const prev = S.tasks;
      updateTask(t.id, { assignee: p.id });
      if (M.isMobile()) flash('Confiée à ' + p.name);
      else flash('« ' + t.title + ' » confiée à @' + p.handle, { tasks: prev });
    },
    dismissSuggestion: () => set({ dismissed: true }),

    // board
    toggleMenu: id => set({ colMenu: S.colMenu === id ? null : id, confirmDel: null }),
    startRename: id => set({ renaming: id, renameDraft: M.stage(id).label, colMenu: null }),
    onRenameDraft: v => set({ renameDraft: v }),
    saveRename: id => {
      if (S.renaming !== id) return;
      const label = S.renameDraft.trim();
      set({
        stages: label ? S.stages.map(x => (x.id === id ? Object.assign({}, x, { label: label }) : x)) : S.stages,
        renaming: null
      });
    },
    moveLeft: id => A.moveStage(id, -1),
    moveRight: id => A.moveStage(id, 1),
    moveStage: (id, dir) => {
      const ns = S.stages.slice();
      const i = ns.findIndex(x => x.id === id);
      const j = i + dir;
      if (j < 0 || j >= ns.length || ns[j].id === 'done') return;
      const tmp = ns[i]; ns[i] = ns[j]; ns[j] = tmp;
      set({ stages: ns, colMenu: null });
    },
    askRemove: id => {
      if (!S.tasks.some(t => t.status === id)) removeStage(id, null);
      else set({ confirmDel: id });
    },
    removeTo: arg => { const p = arg.split('|'); removeStage(p[0], p[1]); },
    removeWithCards: id => removeStage(id, null),
    cancelRemove: () => set({ confirmDel: null }),
    startAdd: id => set({ addingCard: id, cardDraft: '', colMenu: null }),
    onCardDraft: v => set({ cardDraft: v }),
    cardKey: (arg, e) => { if (e.key === 'Escape') { e.preventDefault(); set({ addingCard: null, cardDraft: '' }); } },
    submitCard: stageId => {
      const r = M.parse(S.cardDraft);
      if (!r.title) { set({ addingCard: null }); return; }
      const t = makeTask(r, stageId);
      set({ tasks: S.tasks.concat([t]), cardDraft: '', justAdded: t.id });
      flash('Carte ajoutée dans « ' + M.stage(stageId).label + ' »');
    },
    startStage: () => set({ addingStage: true, stageDraft: '', colMenu: null }),
    cancelStage: () => set({ addingStage: false, stageDraft: '' }),
    pickStageName: l => set({ stageDraft: l }),
    pickStageColor: c => set({ stageColor: c }),
    submitStage: () => {
      const label = S.stageDraft.trim();
      if (!label) return;
      const ns = S.stages.slice();
      const doneIdx = ns.findIndex(x => x.id === 'done');
      ns.splice(doneIdx < 0 ? ns.length : doneIdx, 0, { id: 's' + Date.now(), label: label, color: S.stageColor });
      const used = ns.map(x => x.color);
      const nextColor = M.stagePalette.find(c => used.indexOf(c) < 0) || M.stagePalette[0];
      set({ stages: ns, addingStage: false, stageDraft: '', stageColor: nextColor });
      flash('Étape « ' + label + ' » ajoutée à ton flux');
    },

    // new project
    openNew: () => set({ showNew: true }),
    closeNew: () => set({ showNew: false }),
    pickSwatch: c => set({ newColor: c }),
    toggleMember: id => {
      if (id === 'cm') return;
      const on = S.newMembers.indexOf(id) >= 0;
      set({ newMembers: on ? S.newMembers.filter(x => x !== id) : S.newMembers.concat([id]) });
    },
    newToInvite: () => set({ showInvite: true, inviteProjects: [], inviteError: '' }),
    createProject: () => {
      const name = S.newName.trim();
      if (!name) return;
      const id = 'p' + Date.now();
      const tag = M.norm(name).replace(/[^a-z0-9]+/g, '').slice(0, 16);
      set({
        projects: S.projects.concat([{ id: id, name: name, short: name, tag: tag, color: S.newColor, members: S.newMembers.slice(), groups: [], activity: [] }]),
        nav: id, showNew: false, newName: '', newMembers: ['cm']
      });
      flash('Projet « ' + name + ' » créé · écris #' + tag + ' pour y ranger une tâche');
    },

    // invitations
    openInvite: () => {
      const pid = M.isMobile() ? S.mProject : (M.proj(S.nav) ? S.nav : null);
      set({ showInvite: true, inviteError: '', inviteProjects: pid ? [pid] : [] });
    },
    closeInvite: () => set({ showInvite: false, inviteError: '' }),
    onInviteInput: v => {
      if (/[,;\s]/.test(v)) {
        const parts = v.split(/[,;\s]+/);
        const last = parts.pop();
        const r = addEmails(parts);
        set({ invitees: r.inv, inviteInput: r.bad.length ? r.bad.join(', ') : last, inviteError: r.err });
      } else {
        set({ inviteInput: v, inviteError: '' });
      }
    },
    onInviteKey: (arg, e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (S.inviteInput.trim()) commitInvite(); else sendInvites(); }
      else if (e.key === 'Backspace' && !S.inviteInput && S.invitees.length) set({ invitees: S.invitees.slice(0, -1) });
    },
    commitInvite: commitInvite,
    sendInvites: sendInvites,
    onHandle: (v, e, el) => {
      const i = Number(el.dataset.arg);
      const h = M.norm(v).replace(/[^a-z0-9._-]/g, '');
      set({ invitees: S.invitees.map((x, j) => (j === i ? Object.assign({}, x, { handle: h, auto: false }) : x)), inviteError: '' });
    },
    removeInvitee: i => set({ invitees: S.invitees.filter((x, j) => j !== Number(i)) }),
    pickRole: r => set({ inviteRole: r }),
    toggleInviteProject: id => {
      const on = S.inviteProjects.indexOf(id) >= 0;
      set({ inviteProjects: on ? S.inviteProjects.filter(x => x !== id) : S.inviteProjects.concat([id]) });
    },

    // mobile — today
    mGo: screen => set({ mScreen: screen, sheet: false, mPicker: false }),
    mFilter: f => set({ mFilter: f }),
    mToggleDone: () => set({ mShowDone: !S.mShowDone }),
    openSheet: () => set({ sheet: true }),
    closeSheet: () => set({ sheet: false }),
    pickDue: w => set({ sDue: w }),
    pickWho: id => set({ sWho: id }),
    pickProj: id => set({ sProj: M.mResolved().proj === id ? '' : id }),
    mTogglePrio: () => set({ sPrio: !M.mResolved().prio }),
    mSubmit: () => {
      const v = M.mResolved();
      if (!v.title) return;
      const t = { id: 't' + Date.now(), title: v.title, project: v.proj || null, assignee: v.who, due: v.due, time: '', prio: !!v.prio, status: ensureOpenStage(), subs: [] };
      set({ tasks: [t].concat(S.tasks), sheet: false, mDraft: '', sDue: null, sWho: null, sProj: null, sPrio: null, justAdded: t.id });
      flash(t.assignee === 'cm' ? 'Ajoutée · ' + t.due : 'Envoyée à @' + M.person(t.assignee).handle + ' · ' + t.due);
    },

    // mobile — project
    mTab: tab => set({ mTab: tab }),
    openPicker: () => set({ mPicker: true }),
    closePicker: () => set({ mPicker: false }),
    pickProject: id => set({ mProject: id, mPicker: false, addingIn: null, addingGroup: false }),
    startAddIn: gid => set({ addingIn: S.addingIn === gid ? null : gid, addDraft: '' }),
    submitAddIn: gid => {
      const r = M.parse(S.addDraft);
      if (!r.title) return;
      const pid = S.mProject;
      const t = {
        id: 't' + Date.now(), title: r.title, project: pid, group: gid === '_' ? undefined : gid,
        assignee: r.assignee || 'cm', due: r.due || 'Sans échéance', time: '', prio: r.prio, status: ensureOpenStage(), subs: []
      };
      const p = M.person(t.assignee);
      logActivity(pid, { who: 'cm', text: 'a ajouté « ' + t.title + ' »' + (t.assignee !== 'cm' ? ' pour @' + p.handle : ''), when: 'À l’instant' });
      set({ tasks: S.tasks.concat([t]), addDraft: '', addingIn: null, justAdded: t.id });
      flash(t.assignee === 'cm' ? 'Tâche ajoutée au projet' : 'Ajoutée et confiée à @' + p.handle);
    },
    startGroup: () => set({ addingGroup: true, groupDraft: '' }),
    submitGroup: () => {
      const name = S.groupDraft.trim();
      if (!name) return;
      const id = 'g' + Date.now();
      const pr = M.proj(S.mProject);
      pr.groups = (pr.groups || []).concat([{ id: id, name: name }]);
      set({ addingGroup: false, groupDraft: '', addingIn: id, addDraft: '' });
      flash('Section « ' + name + ' » créée');
    }
  };

  M.mResolved = function () {
    const r = M.parse(S.mDraft);
    return {
      title: r.title,
      due: S.sDue || r.due || T,
      who: S.sWho || r.assignee || 'cm',
      proj: S.sProj !== null ? S.sProj : r.project,
      prio: S.sPrio !== null ? S.sPrio : r.prio,
      parsed: r
    };
  };

  /* ---------- Event delegation ---------- */
  const call = (name, arg, e, el) => { if (A[name]) A[name](arg, e, el); };

  root.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (el && root.contains(el)) call(el.dataset.action, el.dataset.arg, e, el);
  });
  root.addEventListener('input', e => {
    const el = e.target;
    if (el.dataset.model) A.model(el.dataset.model, el.value);
    else if (el.dataset.input) A[el.dataset.input](el.value, e, el);
  });
  root.addEventListener('submit', e => {
    const f = e.target;
    if (!f.dataset.submit) return;
    e.preventDefault();
    call(f.dataset.submit, f.dataset.arg, e, f);
  });
  root.addEventListener('keydown', e => {
    const el = e.target;
    if (el.dataset && el.dataset.keydown) call(el.dataset.keydown, el.dataset.arg, e, el);
  });
  root.addEventListener('mousedown', e => {
    if (e.target.closest('[data-keep-focus]')) e.preventDefault();
  });
  root.addEventListener('focusout', e => {
    const el = e.target;
    if (!rendering && el.dataset && el.dataset.blur) call(el.dataset.blur, el.dataset.arg, e, el);
  });

  // Board drag & drop (cards between stages, stages by their handle)
  let dragCard = null, dragStageId = null;
  const cols = () => root.querySelectorAll('[data-col]');
  const clearOver = () => cols().forEach(c => c.classList.remove('is-over', 'is-over-stage', 'is-dragging'));
  root.addEventListener('dragstart', e => {
    const card = e.target.closest && e.target.closest('[data-drag-card]');
    const head = e.target.closest && e.target.closest('[data-drag-stage]');
    if (card) {
      dragCard = card.dataset.dragCard; dragStageId = null;
      try { e.dataTransfer.setData('text/plain', dragCard); e.dataTransfer.effectAllowed = 'move'; } catch (err) {}
    } else if (head && head.getAttribute('draggable') === 'true') {
      dragStageId = head.dataset.dragStage; dragCard = null;
      const col = head.closest('[data-col]');
      try {
        e.dataTransfer.setData('text/plain', 'stage:' + dragStageId);
        e.dataTransfer.effectAllowed = 'move';
        if (col) e.dataTransfer.setDragImage(col, 40, 20);
      } catch (err) {}
      setTimeout(() => { if (col) col.classList.add('is-dragging'); }, 0);
      S.colMenu = null; S.confirmDel = null;
    } else return;
    M.dragging = true;
  });
  root.addEventListener('dragover', e => { if (e.target.closest('[data-col]')) e.preventDefault(); });
  root.addEventListener('dragenter', e => {
    const col = e.target.closest('[data-col]');
    if (!col || !M.dragging) return;
    cols().forEach(c => { if (c !== col) c.classList.remove('is-over', 'is-over-stage'); });
    col.classList.add(dragStageId ? 'is-over-stage' : 'is-over');
  });
  function endDrag() {
    clearOver();
    dragCard = null; dragStageId = null;
    M.dragging = false;
    if (pending) { pending = false; set(); }
  }
  root.addEventListener('drop', e => {
    const col = e.target.closest('[data-col]');
    if (!col) return;
    e.preventDefault();
    const target = col.dataset.col, card = dragCard, stageId = dragStageId;
    endDrag();
    if (stageId) moveStageTo(stageId, target);
    else if (card) moveCardTo(card, target);
  });
  root.addEventListener('dragend', endDrag);

  // Escape closes the top-most layer
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (S.showInvite) A.closeInvite();
    else if (S.showNew) A.closeNew();
    else if (S.openId) A.closeTask();
    else if (S.sheet) A.closeSheet();
    else if (S.mPicker) A.closePicker();
    else if (S.colMenu) set({ colMenu: null, confirmDel: null });
  });

  mq.addEventListener('change', () => set());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => set());

  M.start = () => render();
})(window.Missio);
