(function (M) {
  'use strict';

  const e = M.esc, ic = M.ic, T = M.TODAY;
  const RING_C = 226.2;

  function avatar(p, size, opts) {
    opts = opts || {};
    const cls = 'av av-' + size + (opts.border && p.invited ? ' av-invited' : '') + (opts.cls ? ' ' + opts.cls : '');
    return '<span class="' + cls + '" title="' + e(opts.title !== undefined ? opts.title : p.full) + '" style="background:' + e(p.bg) + ';color:' + e(p.fg) + '">' + e(p.initials) + '</span>';
  }
  const shortName = pr => (pr ? pr.short || pr.name : 'Sans projet');

  function themeButton() {
    const S = M.S;
    const name = { auto: 'automatique', light: 'clair', dark: 'sombre' }[S.theme];
    const icon = S.theme === 'dark' ? 'moon' : S.theme === 'light' ? 'sun' : 'auto';
    return '<button type="button" class="m-icon-btn" data-action="cycleTheme" aria-label="Thème : ' + name + ' (changer)" title="Thème : ' + name + ' (changer)">' +
      ic(icon, 20, 2, M.anim('m:th:' + S.theme, 'anim-chip')) + '</button>';
  }

  function mCheck(t, done, size, action, key) {
    const pop = done && M.fresh(key + ':pop') ? ' chk-pop' : '';
    return '<button type="button" class="m-chk" data-action="' + action + '" data-arg="' + e(t.id) + '" aria-label="' + e((done ? 'Rouvrir : ' : 'Terminer : ') + t.title) + '">' +
      '<span class="m-chk-box m-chk-' + size + (done ? ' is-done' : '') + pop + '">' +
      (done ? '<svg class="' + (M.fresh(key) ? 'check-draw' : '') + '" width="' + (size - 13) + '" height="' + (size - 13) + '" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>' : '') +
      '</span></button>';
  }

  function cardAnim(key, t, i, max) {
    const fresh = M.fresh(key);
    return {
      cls: fresh ? (t.id === M.S.justAdded ? 'anim-new' : 'anim-row') : '',
      delay: 'animation-delay:' + Math.min(i * 50, max) + 'ms'
    };
  }

  /* ---------- Today ---------- */
  function todayScreen() {
    const S = M.S;
    const open = M.isOpen;
    const byFilter = t => (S.mFilter === 'all' ? true : S.mFilter === 'mine' ? t.assignee === 'cm' : t.assignee !== 'cm');
    const list = S.tasks.filter(byFilter);
    const todayOpen = list.filter(t => open(t) && t.due === T)
      .sort((a, b) => (b.prio - a.prio) || ((b.status === 'doing') - (a.status === 'doing')));
    const later = list.filter(t => open(t) && t.due !== T);
    const done = list.filter(t => !open(t));

    const dayAll = S.tasks.filter(t => t.due === T);
    const dayDone = dayAll.filter(t => !open(t)).length;
    const pct = dayAll.length ? dayDone / dayAll.length : 0;
    const next = S.tasks.filter(t => open(t) && t.due === T && t.assignee === 'cm' && t.time).sort((a, b) => a.time.localeCompare(b.time))[0];

    const team = S.people.filter(p => p.id !== 'cm' && !p.invited);
    const loadOf = id => S.tasks.filter(t => open(t) && t.assignee === id).length;
    let sug = '';
    if (team.length) {
      const loads = team.map(p => ({ p: p, n: loadOf(p.id) }));
      const busy = loads.reduce((a, b) => (b.n > a.n ? b : a));
      const light = loads.reduce((a, b) => (b.n < a.n ? b : a));
      const first = M.firstStage();
      const movable = S.tasks.find(t => t.assignee === busy.p.id && t.status === first.id);
      if (!S.dismissed && movable && busy.n - light.n >= 2) {
        sug = '<div class="m-sug ' + M.anim('m:sug', 'anim-rise') + '" style="animation-delay:120ms">' +
          '<span class="m-sug-mark" aria-hidden="true">' + ic('spark', 20, 0, 'spark') + '</span>' +
          '<div class="m-sug-body"><p class="m-sug-text">' + e(busy.p.name + ' a ' + busy.n + ' tâches ouvertes, ' + light.p.name + (light.n === 0 ? ' aucune.' : ' ' + light.n + '.')) +
          ' <strong>' + e('Confier « ' + movable.title + ' » à ' + light.p.name + ' ?') + '</strong></p>' +
          '<div class="row-8"><button type="button" class="btn btn-accent btn-44 fs-135" data-action="acceptSuggestion" data-arg="' + e(movable.id + '|' + light.p.id) + '">' + e('Confier à ' + light.p.name) + '</button>' +
          '<button type="button" class="btn btn-outline btn-44 fs-135 t-ink2" data-action="dismissSuggestion">Plus tard</button></div></div></div>';
      }
    }

    const filters = [['all', 'Tout'], ['mine', 'Pour moi'], ['team', 'Équipe']];
    const fIdx = filters.findIndex(f => f[0] === S.mFilter);

    const todayCard = (t, i) => {
      const pr = M.proj(t.project), pe = M.person(t.assignee);
      const a = cardAnim('m:t:' + t.id, t, i, 400);
      return '<div class="m-card ' + a.cls + '" style="' + a.delay + '">' + mCheck(t, false, 28, 'mToggle', 'm:c:' + t.id) +
        '<div class="m-card-body"><span class="m-card-title">' + e(t.title) + '</span>' +
        '<span class="m-meta"><span class="meta-proj"><span class="sq8" style="background:' + e(pr ? pr.color : 'var(--check)') + '"></span>' + e(shortName(pr)) + '</span>' +
        (t.time ? '<span class="m-time' + (t.prio ? ' is-due' : '') + '">' + ic('clock', 12, 2.4) + e(t.time) + '</span>' : '') +
        (t.status === 'doing' ? '<span class="t-accent fw600">En cours</span>' : '') +
        (t.prio ? '<span class="t-warn fw600">Urgent</span>' : '') +
        '</span></div>' + avatar(pe, 32) + '</div>';
    };
    const laterCard = (t, i) => {
      const pr = M.proj(t.project), pe = M.person(t.assignee);
      const a = cardAnim('m:l:' + t.id, t, i, 400);
      return '<div class="m-card m-card-soft ' + a.cls + '" style="' + a.delay + '">' + mCheck(t, false, 26, 'mToggle', 'm:lc:' + t.id) +
        '<div class="m-card-body m-gap4"><span class="m-card-title fs-145">' + e(t.title) + '</span>' +
        '<span class="t-muted fs-125">' + e(t.due + ' · ' + shortName(pr)) + '</span></div>' + avatar(pe, 30) + '</div>';
    };
    const doneCard = (t, i) => {
      const pe = M.person(t.assignee);
      return '<div class="m-card m-card-soft m-card-done ' + M.anim('m:d:' + t.id, 'anim-row') + '" style="animation-delay:' + Math.min(i * 50, 400) + 'ms">' +
        mCheck(t, true, 26, 'mToggle', 'm:dc:' + t.id) +
        '<span class="m-done-title">' + e(t.title) + '</span>' + avatar(pe, 28, { cls: 'av-faded' }) + '</div>';
    };

    return '<div class="m-scroll m-scroll-today" data-scroll="m-today">' +
      '<header class="m-hdr ' + M.anim('m:hdr', 'anim-rise') + '">' +
        '<span class="av av-46 av-me" title="Camille Durand">CD</span>' +
        '<div class="m-hdr-text"><span class="t-muted fs-13">' + e(M.dateStr()) + '</span><h1 class="m-h1">' + e(M.hello()) + ' Camille</h1></div>' +
        themeButton() +
        '<button type="button" class="m-icon-btn m-bell" aria-label="Notifications, 2 nouvelles">' + ic('bell', 20, 2) +
          '<span aria-hidden="true" class="m-ping"><span class="ping"></span><span class="m-ping-dot"></span></span></button>' +
      '</header>' +
      '<div class="m-hero ' + M.anim('m:hero', 'anim-rise') + '" style="animation-delay:60ms">' +
        '<div aria-hidden="true" class="m-hero-dots"></div>' +
        '<div class="m-ring"><svg width="92" height="92" viewBox="0 0 92 92" aria-hidden="true" class="ring-svg">' +
          '<circle class="m-ring-track" cx="46" cy="46" r="36" fill="none" stroke-width="10"></circle>' +
          '<circle class="ring m-ring-bar" cx="46" cy="46" r="36" fill="none" stroke-width="10" stroke-linecap="round" stroke-dasharray="226.2" ' + M.tween('m-ring', 'stroke-dashoffset', (RING_C * (1 - pct)).toFixed(1) + 'px', RING_C + 'px') + '></circle>' +
        '</svg><span class="ring-label m-ring-label">' + Math.round(pct * 100) + '%</span></div>' +
        '<div class="m-hero-text"><span class="hero-kicker fs-12">Ta journée</span>' +
          '<span class="m-hero-title">' + dayDone + ' sur ' + dayAll.length + ' tâches bouclées</span>' +
          (next ? '<span class="m-hero-next">Prochaine · ' + e(next.title + ' · ' + next.time) + '</span>' : '') +
        '</div></div>' +
      sug +
      '<div role="group" aria-label="Filtrer" class="m-seg m-seg-3">' +
        '<span class="m-seg-ind" aria-hidden="true" ' + M.tween('m-seg', 'transform', 'translateX(' + fIdx * 100 + '%)', 'translateX(0%)') + '></span>' +
        filters.map(f => '<button type="button" class="m-seg-btn' + (S.mFilter === f[0] ? ' is-on' : '') + '" data-action="mFilter" data-arg="' + f[0] + '" aria-pressed="' + (S.mFilter === f[0]) + '">' + f[1] + '</button>').join('') +
      '</div>' +
      '<section aria-label="Aujourd’hui" class="stack-10"><h2 class="section-label pl4">Aujourd’hui · ' + todayOpen.length + '</h2>' +
        todayOpen.map(todayCard).join('') +
        (todayOpen.length ? '' : '<div class="m-empty ' + M.anim('m:empty', 'anim-rise') + '">Rien d’ouvert ici. Bravo !</div>') +
      '</section>' +
      (later.length ? '<section aria-label="À venir" class="stack-10"><h2 class="section-label pl4">À venir · ' + later.length + '</h2>' + later.map(laterCard).join('') + '</section>' : '') +
      (done.length ? '<section aria-label="Terminées" class="stack-10">' +
        '<button type="button" class="m-done-toggle" data-action="mToggleDone" aria-expanded="' + S.mShowDone + '">Terminées · ' + done.length +
          '<svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' + M.tween('m-chev', 'transform', S.mShowDone ? 'rotate(180deg)' : 'rotate(0deg)', 'rotate(0deg)') + '><path d="M6 9l6 6 6-6"/></svg></button>' +
        (S.mShowDone ? done.map(doneCard).join('') : '') +
      '</section>' : '') +
    '</div>' +
    '<button type="button" class="m-fab" data-action="openSheet" aria-label="Nouvelle tâche">' + ic('plus', 26, 2.4) + '</button>';
  }

  function newTaskSheet() {
    const S = M.S;
    if (!S.sheet) return '';
    const v = M.mResolved();
    const chips = [];
    if (S.mDraft.trim()) {
      if (v.parsed.assignee) chips.push({ label: v.parsed.assignee === 'cm' ? 'Pour moi' : 'Pour @' + M.person(v.parsed.assignee).handle, cls: 'chip-accent' });
      if (v.parsed.due) chips.push({ label: v.parsed.due, cls: 'chip-apri' });
      if (v.parsed.project) chips.push({ label: M.proj(v.parsed.project).name, cls: 'chip-teal' });
      if (v.parsed.prio) chips.push({ label: 'Urgent', cls: 'chip-pink' });
    }
    const whenOpts = [T, 'Demain', 'Lundi', 'Semaine prochaine'];
    if (whenOpts.indexOf(v.due) < 0) whenOpts.push(v.due);

    return '<button type="button" class="scrim scrim-m ' + M.anim('m:scrim-sheet', 'anim-fade') + '" data-action="closeSheet" aria-label="Fermer"></button>' +
      '<form class="m-sheet ' + M.anim('m:sheet', 'anim-sheet') + '" data-submit="mSubmit" aria-label="Nouvelle tâche" data-scroll="m-sheet">' +
        '<span aria-hidden="true" class="m-grabber"></span>' +
        '<div class="m-sheet-head"><h2 class="m-sheet-title">Nouvelle tâche</h2>' +
          '<button type="button" class="m-icon-btn m-icon-btn-plain" data-action="closeSheet" aria-label="Fermer">' + ic('close', 18, 2.2) + '</button></div>' +
        '<div class="stack-10"><label for="m-draft" class="sr-only">Que faut-il faire ?</label>' +
          '<div class="m-draft-field">' + ic('spark', 20, 0, 'spark smart-spark') +
            '<input id="m-draft" class="m-draft-input" value="' + e(S.mDraft) + '" data-model="mDraft" autocomplete="off" placeholder="ex. Appeler l’imprimeur demain @karim"' + (M.fresh('m:draftfocus') ? ' data-autofocus' : '') + '></div>' +
          (chips.length ? '<div class="m-chips"><span class="t-muted fs-12">Compris :</span>' +
            chips.map(c => '<span class="chip chip-sm ' + c.cls + ' ' + M.anim('m:chip:' + c.cls + c.label, 'anim-chip') + '">' + e(c.label) + '</span>').join('') + '</div>' : '') +
        '</div>' +
        '<div class="stack-10"><span class="label-13">Quand ?</span><div class="wrap-8">' +
          whenOpts.map(w => '<button type="button" class="pill-choice' + (v.due === w ? ' is-on' : '') + '" data-action="pickDue" data-arg="' + e(w) + '" aria-pressed="' + (v.due === w) + '">' + e(w) + '</button>').join('') +
        '</div></div>' +
        '<div class="stack-10"><span class="label-13">Pour qui ?</span><div class="m-who hscroll-none" data-scroll="m-who">' +
          S.people.map(p => {
            const on = v.who === p.id;
            return '<button type="button" class="m-who-btn' + (on ? ' is-on' : '') + '" data-action="pickWho" data-arg="' + e(p.id) + '" aria-pressed="' + on + '">' +
              avatar(p, 46, { title: '' }) + '<span class="m-who-name">' + e(p.name) + '</span></button>';
          }).join('') +
        '</div></div>' +
        '<div class="stack-10"><span class="label-13">Projet</span><div class="wrap-8">' +
          S.projects.map(p => {
            const on = v.proj === p.id;
            return '<button type="button" class="proj-pill proj-pill-m' + (on ? ' is-on' : '') + '" data-action="pickProj" data-arg="' + e(p.id) + '" aria-pressed="' + on + '"><span class="sq9" style="background:' + e(p.color) + '"></span>' + e(shortName(p)) + '</button>';
          }).join('') +
        '</div></div>' +
        '<button type="button" class="m-toggle-row" data-action="mTogglePrio" aria-pressed="' + !!v.prio + '">' +
          '<span class="stack-2"><span class="fs-14 fw600">Urgent</span><span class="t-muted fs-12">Remonte en haut de la liste de la personne</span></span>' +
          '<span class="switch-track" ' + M.tween('m-track', 'background', v.prio ? '#E07B2E' : 'var(--line-strong)', 'var(--line-strong)') + '>' +
            '<span class="switch-knob" ' + M.tween('m-knob', 'transform', v.prio ? 'translateX(20px)' : 'translateX(0px)', 'translateX(0px)') + '></span></span>' +
        '</button>' +
        '<button type="submit" class="btn btn-accent m-submit"' + (v.title ? '' : ' style="opacity:.45"') + '>' + e(v.who === 'cm' ? 'Ajouter la tâche' : 'Envoyer à ' + M.person(v.who).name) + '</button>' +
      '</form>';
  }

  /* ---------- Project ---------- */
  function projectScreen() {
    const S = M.S;
    const pr = M.proj(S.mProject) || S.projects[0];
    const tasks = S.tasks.filter(t => t.project === pr.id);
    const total = tasks.length;
    const doneN = tasks.filter(t => t.status === 'done').length;
    const pct = total ? doneN / total : 0;
    const members = pr.members.map(M.person);
    const active = members.filter(p => !p.invited).length;
    const pendingN = members.length - active;
    const isTasks = S.mTab === 'tasks';

    const groups = (pr.groups || []).slice();
    const ungrouped = tasks.filter(t => !groups.some(g => g.id === t.group));
    if (ungrouped.length || !groups.length) groups.unshift({ id: '_', name: 'Tâches' });

    const decorateRow = (t, i) => {
      const pe = M.person(t.assignee);
      const done = t.status === 'done';
      const today = t.due === T;
      const a = cardAnim('p:t:' + t.id, t, i, 300);
      return '<div class="m-card m-card-p' + (done ? ' m-card-soft' : '') + ' ' + a.cls + '" style="' + a.delay + '">' + mCheck(t, done, 26, 'pToggle', 'p:c:' + t.id) +
        '<div class="m-card-body m-gap4"><span class="m-card-title fs-145' + (done ? ' is-done' : '') + '">' + e(t.title) + '</span>' +
        '<span class="m-meta"><span class="' + (today && !done ? 't-due' : '') + '">' + e(done ? 'Terminée' : t.due + (t.time ? ' · ' + t.time : '')) + '</span>' +
        (t.status === 'doing' && !done ? '<span class="t-accent fw600">En cours</span>' : '') +
        (t.prio && !done ? '<span class="t-warn fw600">Urgent</span>' : '') +
        '</span></div>' + avatar(pe, 32, { border: true, cls: done ? 'av-faded-7' : '', title: pe.full + ' · @' + pe.handle }) + '</div>';
    };

    const groupsHtml = groups.map(g => {
      const list = tasks.filter(t => (g.id === '_' ? !pr.groups.some(x => x.id === t.group) : t.group === g.id))
        .sort((a, b) => (a.status === 'done') - (b.status === 'done'));
      const adding = S.addingIn === g.id;
      return '<section class="stack-10"><div class="m-group-head"><h2 class="section-label">' + e(g.name) + ' · ' + list.filter(M.isOpen).length + '/' + list.length + '</h2>' +
        '<button type="button" class="m-icon-btn m-icon-btn-ghost" data-action="startAddIn" data-arg="' + e(g.id) + '" aria-label="' + e('Ajouter une tâche dans ' + g.name) + '">' + ic('plus', 18, 2.2) + '</button></div>' +
        (adding ? '<form class="m-inline-form ' + M.anim('p:add:' + g.id, 'anim-chip') + '" data-submit="submitAddIn" data-arg="' + e(g.id) + '">' +
          '<label for="add-' + e(g.id) + '" class="sr-only">Nouvelle tâche</label>' +
          '<input id="add-' + e(g.id) + '" class="m-inline-input" value="' + e(S.addDraft) + '" data-model="addDraft" autocomplete="off" placeholder="Nouvelle tâche… @lea pour attribuer"' + (M.fresh('p:addf:' + g.id) ? ' data-autofocus' : '') + '>' +
          '<button type="submit" class="btn btn-accent btn-44">Ajouter</button></form>' : '') +
        list.map(decorateRow).join('') + '</section>';
    }).join('');

    const groupForm = S.addingGroup
      ? '<form class="m-inline-form ' + M.anim('p:gform', 'anim-chip') + '" data-submit="submitGroup">' +
        '<label for="new-group" class="sr-only">Nom de la section</label>' +
        '<input id="new-group" class="m-inline-input" value="' + e(S.groupDraft) + '" data-model="groupDraft" autocomplete="off" placeholder="ex. Communication, Budget…"' + (M.fresh('p:gfocus') ? ' data-autofocus' : '') + '>' +
        '<button type="submit" class="btn btn-accent btn-44">Créer</button></form>'
      : '<button type="button" class="ghost m-ghost" data-action="startGroup">' + ic('plus', 16, 2.4) + 'Nouvelle section</button>';

    const activity = pr.activity || [];
    const activityHtml = activity.length
      ? '<ol class="m-activity">' + activity.map((a, i) => {
        const p = M.person(a.who);
        return '<li class="m-act ' + M.anim('p:act:' + pr.id + ':' + (activity.length - i), 'anim-rise') + '" style="animation-delay:' + Math.min(i * 60, 360) + 'ms">' +
          '<div class="m-act-rail">' + avatar(p, 36, { title: p.full }) + '<span class="m-act-line"' + (i === activity.length - 1 ? ' style="opacity:0"' : '') + '></span></div>' +
          '<div class="m-act-body"><span class="m-act-text"><strong>' + e(a.who === 'cm' ? 'Toi' : p.name) + '</strong> ' + e(a.text) + '</span>' +
          (a.quote ? '<span class="m-act-quote">« ' + e(a.quote) + ' »</span>' : '') +
          '<span class="t-muted fs-12">' + e(a.when) + '</span></div></li>';
      }).join('') + '</ol>'
      : '<div class="m-empty">Pas encore d’activité sur ce projet.</div>';

    return '<div class="m-scroll m-scroll-project" data-scroll="m-project-' + pr.id + '">' +
      '<div class="m-topbar">' +
        '<button type="button" class="m-icon-btn m-icon-btn-44" data-action="mGo" data-arg="today" aria-label="Retour à Aujourd’hui">' + ic('back', 20, 2.2) + '</button>' +
        '<span class="t-muted fs-13 fw600">Projet commun</span>' +
        '<div class="row-8">' + themeButton() +
          '<button type="button" class="m-icon-btn m-icon-btn-44" data-action="openPicker" aria-label="Changer de projet">' + ic('dots', 20) + '</button></div>' +
      '</div>' +
      '<header class="stack-14 ' + M.anim('p:hdr:' + pr.id, 'anim-rise') + '">' +
        '<div class="row-14"><span aria-hidden="true" class="m-proj-mark float" style="background:' + e(pr.color) + '">' + ic('peak', 28, 2) + '</span>' +
          '<div class="stack-4 min0"><h1 class="m-h1 m-h1-lg">' + e(pr.name) + '</h1>' +
          '<span class="t-muted fs-13">' + e(active + ' membres' + (pendingN ? ' · ' + pendingN + ' en attente' : '') + ' · ' + (total - doneN) + ' tâches ouvertes') + '</span></div></div>' +
        '<div class="m-members-row"><div class="av-stack av-stack-10 m-members">' +
          members.map(p => avatar(p, 36, { border: true, title: p.full + ' · @' + p.handle + (p.invited ? ' (invitation envoyée)' : '') })).join('') + '</div>' +
          '<button type="button" class="btn btn-inv btn-44 m-invite-btn" data-action="openInvite">' + ic('mail', 17, 2) + 'Inviter</button></div>' +
      '</header>' +
      '<div class="m-progress ' + M.anim('p:prog:' + pr.id, 'anim-rise') + '" style="animation-delay:80ms">' +
        '<div class="card-head"><span class="fs-14 fw600">Avancement</span><span class="m-progress-pct">' + Math.round(pct * 100) + '%</span></div>' +
        '<span class="track track-10"><span class="bar bar-accent" ' + M.tween('p-bar', 'width', Math.round(pct * 100) + '%', '0%') + '></span></span>' +
        '<span class="t-muted fs-13">' + doneN + ' sur ' + total + ' tâches bouclées</span>' +
      '</div>' +
      '<div role="group" aria-label="Sections du projet" class="m-seg m-seg-2">' +
        '<span class="m-seg-ind" aria-hidden="true" ' + M.tween('p-seg', 'transform', isTasks ? 'translateX(0%)' : 'translateX(100%)', 'translateX(0%)') + '></span>' +
        '<button type="button" class="m-seg-btn' + (isTasks ? ' is-on' : '') + '" data-action="mTab" data-arg="tasks" aria-pressed="' + isTasks + '">Tâches</button>' +
        '<button type="button" class="m-seg-btn' + (!isTasks ? ' is-on' : '') + '" data-action="mTab" data-arg="activity" aria-pressed="' + !isTasks + '">Activité</button>' +
      '</div>' +
      (isTasks ? '<div class="stack-22">' + groupsHtml + groupForm + '</div>' : activityHtml) +
    '</div>';
  }

  function pickerSheet() {
    const S = M.S;
    if (!S.mPicker) return '';
    return '<button type="button" class="scrim scrim-m ' + M.anim('m:scrim-pick', 'anim-fade') + '" data-action="closePicker" aria-label="Fermer"></button>' +
      '<div class="m-sheet ' + M.anim('m:picker', 'anim-sheet') + '" role="dialog" aria-label="Changer de projet">' +
        '<span aria-hidden="true" class="m-grabber"></span>' +
        '<div class="m-sheet-head"><h2 class="m-sheet-title">Projets communs</h2>' +
          '<button type="button" class="m-icon-btn m-icon-btn-plain" data-action="closePicker" aria-label="Fermer">' + ic('close', 18, 2.2) + '</button></div>' +
        '<div class="stack-8">' + S.projects.map(p => {
          const n = S.tasks.filter(t => t.project === p.id && M.isOpen(t)).length;
          const on = p.id === S.mProject;
          return '<button type="button" class="m-pick' + (on ? ' is-on' : '') + '" data-action="pickProject" data-arg="' + e(p.id) + '"' + (on ? ' aria-current="true"' : '') + '>' +
            '<span class="proj-sq" style="background:' + e(p.color) + '"></span><span class="grow ellipsis">' + e(p.name) + '</span><span class="nav-count">' + n + '</span></button>';
        }).join('') + '</div></div>';
  }

  function inviteSheet() {
    const S = M.S;
    if (!S.showInvite) return '';
    const m = M.inviteMeta();
    return '<button type="button" class="scrim scrim-m ' + M.anim('m:scrim-inv', 'anim-fade') + '" data-action="closeInvite" aria-label="Fermer"></button>' +
      '<form class="m-sheet ' + M.anim('m:inv', 'anim-sheet') + '" data-submit="sendInvites" aria-label="Inviter par e-mail" data-scroll="m-inv">' +
        '<span aria-hidden="true" class="m-grabber"></span>' +
        '<div class="m-sheet-head m-sheet-head-top"><div class="stack-4"><h2 class="m-sheet-title">Inviter au projet</h2>' +
          '<span class="t-muted fs-13 lh-14">Le @pseudo se crée tout seul à partir de l’e-mail.</span></div>' +
          '<button type="button" class="m-icon-btn m-icon-btn-plain" data-action="closeInvite" aria-label="Fermer">' + ic('close', 18, 2.2) + '</button></div>' +
        '<div class="stack-8"><label for="m-invite" class="label-13">Adresse e-mail</label>' +
          '<div class="field m-invite-field' + (S.inviteError ? ' is-error' : '') + '">' +
            '<input id="m-invite" class="field-input m-invite-input" value="' + e(S.inviteInput) + '" data-input="onInviteInput" data-keydown="onInviteKey" inputmode="email" autocomplete="off" placeholder="thomas.dubois@gmail.com"' + (M.fresh('m:invfocus') ? ' data-autofocus' : '') + '>' +
            '<button type="button" class="btn btn-soft-accent btn-42" data-action="commitInvite">Ajouter</button></div>' +
          (m.preview ? '<div class="preview preview-m ' + M.anim('m:prev', 'anim-chip') + '">' + ic('spark', 15, 0, 'spark flex-none') + '<span>Pseudo créé : <strong>@' + e(m.preview.handle) + '</strong> · ' + e(m.preview.full) + '</span></div>' : '') +
          (S.inviteError ? '<span class="t-danger fs-13">' + e(S.inviteError) + '</span>' : '') +
        '</div>' +
        (S.invitees.length ? '<div class="stack-8">' + M.inviteeRows(true) + '</div>' : '') +
        '<div class="stack-10"><span class="label-13">Rôle</span><div role="group" aria-label="Rôle" class="seg seg-3 role-seg role-seg-m">' + m.roles + '</div>' +
          '<span class="t-muted fs-125">' + e(m.role.hint) + '</span></div>' +
        '<button type="submit" class="btn btn-accent m-submit"' + (m.nInv ? '' : ' style="opacity:.45"') + '>' + ic('send', 18, 2.2) + e(m.sendLabel) + '</button>' +
      '</form>';
  }

  function bottomNav() {
    const S = M.S;
    const item = (screen, icon, label) => {
      const on = S.mScreen === screen;
      return '<button type="button" class="m-nav-item' + (on ? ' is-on' : '') + '" data-action="mGo" data-arg="' + screen + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="m-nav-pill">' + ic(icon, 20, on ? 2.2 : 2) + '</span>' + label + '</button>';
    };
    return '<nav aria-label="Navigation principale" class="m-nav">' +
      item('today', 'sun', 'Aujourd’hui') + item('project', 'grid', 'Projets') +
      '<button type="button" class="m-nav-item"><span class="m-nav-pill">' + ic('team', 20, 2) + '</span>Équipe</button>' +
      '<button type="button" class="m-nav-item"><span class="m-nav-pill">' + ic('user', 20, 2) + '</span>Profil</button>' +
    '</nav>';
  }

  function toast() {
    const S = M.S;
    if (!S.toast) return '';
    return '<div class="m-toast-wrap"><p class="m-toast ' + M.anim('m:toast:' + S.toastId, 'anim-modal') + '" aria-live="polite">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9EF0D9" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="flex-none"><path d="M5 12.5l4.2 4.2L19 7"/></svg>' +
      e(S.toast) + (S.toastUndo ? '<button type="button" class="btn toast-undo" data-action="undo">Annuler</button>' : '') + '</p></div>';
  }

  M.views.mobile = function () {
    const S = M.S;
    const screen = S.mScreen === 'project' ? projectScreen() : todayScreen();
    return '<div class="m-app">' + screen + bottomNav() + newTaskSheet() + pickerSheet() + inviteSheet() + toast() + '</div>';
  };
})(window.Missio);
