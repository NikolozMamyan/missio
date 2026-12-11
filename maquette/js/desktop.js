(function (M) {
  'use strict';

  const e = M.esc, ic = M.ic, T = M.TODAY;
  const RING_C = 263.9;

  /* ---------- Small builders ---------- */
  function avatar(p, size, opts) {
    opts = opts || {};
    const title = opts.title !== undefined ? opts.title : p.full + ' · @' + p.handle + (p.invited ? ' (invitation envoyée)' : '');
    const cls = 'av av-' + size + (p.invited && !opts.plain ? ' av-invited' : '') + (opts.cls ? ' ' + opts.cls : '');
    return '<span class="' + cls + '" title="' + e(title) + '" style="background:' + e(p.bg) + ';color:' + e(p.fg) + '">' + e(p.initials) + '</span>';
  }
  const checkSvg = (size, key) => '<svg class="' + (M.fresh(key) ? 'check-draw' : '') + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';

  function decorate(t) {
    const S = M.S;
    const pr = M.proj(t.project), pe = M.person(t.assignee), st = M.stage(t.status);
    const done = t.status === 'done';
    const subs = t.subs || [];
    return {
      t: t, pe: pe, st: st, done: done,
      prioHigh: !!t.prio && !done,
      midStage: !done && t.status !== M.firstStage().id,
      projName: pr ? pr.name : 'Sans projet', projColor: pr ? pr.color : 'var(--check)',
      dueLabel: t.due + (t.time ? ' · ' + t.time : ''),
      dueToday: t.due === T && !done,
      hasSubs: subs.length > 0,
      subCount: subs.filter(x => x.done).length + '/' + subs.length,
      isNew: t.id === S.justAdded
    };
  }

  function checkBtn(d, scope) {
    const key = scope + 'chk:' + d.t.id;
    const pop = d.done && M.fresh(key + ':pop') ? ' chk-pop' : '';
    return '<button type="button" class="chk' + (d.done ? ' is-done' : '') + pop + '" data-action="toggle" data-arg="' + e(d.t.id) + '" aria-label="' + e((d.done ? 'Rouvrir : ' : 'Terminer : ') + d.t.title) + '">' +
      (d.done ? checkSvg(14, key) : '') + '</button>';
  }

  const dueMeta = d => '<span class="meta-due' + (d.dueToday ? ' is-due' : '') + '">' + ic('cal', 13, 2.2) + e(d.dueLabel) + '</span>';
  const projMeta = d => '<span class="meta-proj"><span class="sq8" style="background:' + e(d.projColor) + '"></span>' + e(d.projName) + '</span>';

  /* ---------- Sidebar ---------- */
  function navItem(id, icon, label, count) {
    const on = M.S.nav === id;
    return '<button type="button" class="nav-item' + (on ? ' is-active' : '') + '" data-action="nav" data-arg="' + e(id) + '"' + (on ? ' aria-current="page"' : '') + '>' +
      icon + '<span class="grow ellipsis">' + e(label) + '</span><span class="nav-count">' + count + '</span></button>';
  }

  function sidebar(v) {
    const S = M.S;
    const themeBtn = (id, icon, label, title) =>
      '<button type="button" class="seg-btn theme-btn' + (S.theme === id ? ' is-on' : '') + '" data-action="setTheme" data-arg="' + id + '" aria-pressed="' + (S.theme === id) + '"' + (title ? ' title="' + e(title) + '"' : '') + '>' + icon + label + '</button>';

    return '<aside class="side">' +
      '<div class="brand"><span class="brand-mark" aria-hidden="true">' + ic('check', 18, 2.6) + '</span><span class="brand-name">missio</span></div>' +
      '<button type="button" class="search-btn">' + ic('search', 17, 2) + '<span class="grow">Rechercher</span><span class="kbd">⌘K</span></button>' +
      '<nav aria-label="Vues" class="nav-list">' +
        navItem('today', ic('sun', 18, 2), 'Aujourd’hui', v.counts.today) +
        navItem('mine', ic('user', 18, 2), 'Mes tâches', v.counts.mine) +
        navItem('delegated', ic('send', 18, 2), 'Attribuées', v.counts.delegated) +
        navItem('all', ic('layers', 18, 2), 'Toutes les tâches', v.counts.all) +
      '</nav>' +
      '<div class="nav-list">' +
        '<div class="side-head"><span class="side-label">Projets communs</span>' +
          '<button type="button" class="icon-btn icon-btn-32" data-action="openNew" aria-label="Nouveau projet">' + ic('plus', 16, 2.2) + '</button></div>' +
        S.projects.map(p => navItem(p.id, '<span class="proj-sq" style="background:' + e(p.color) + '"></span>', p.name, v.countFor(t => t.project === p.id))).join('') +
      '</div>' +
      '<div class="side-foot">' +
        '<div class="appearance"><span class="side-label side-label-pad">Apparence</span>' +
          '<div role="group" aria-label="Thème" class="seg theme-seg">' +
            themeBtn('auto', ic('monitor', 14, 2.2), 'Auto', 'Suit le réglage de ton ordinateur') +
            themeBtn('light', ic('sun', 14, 2.2), 'Clair') +
            themeBtn('dark', ic('moon', 14, 2.2), 'Sombre') +
          '</div></div>' +
        '<div class="team-card">' +
          '<div class="team-head"><span class="team-title">Ton équipe</span><span class="team-line">' + e(v.teamLine) + '</span></div>' +
          '<div class="av-stack av-stack-8">' + S.people.map(p => avatar(p, 32)).join('') + '</div>' +
          '<button type="button" class="btn btn-dashed" data-action="openInvite">' + ic('mail', 16, 2) + 'Inviter par e-mail</button>' +
        '</div>' +
      '</div>' +
    '</aside>';
  }

  /* ---------- Header ---------- */
  function header(v) {
    const S = M.S;
    const isList = S.view === 'list';
    let members = '';
    if (v.navProject) {
      members = '<div class="hdr-members"><div class="av-stack av-stack-9">' +
        v.navProject.members.map(id => avatar(M.person(id), 30)).join('') + '</div>' +
        '<button type="button" class="btn btn-outline btn-sm" data-action="openInvite">' + ic('plus', 14, 2.4) + 'Inviter</button></div>';
    }
    return '<header class="hdr">' +
      '<div class="hdr-text ' + M.anim('d:hdr', 'anim-rise') + '">' +
        '<span class="kicker">' + e(v.kicker) + '</span>' +
        '<h1 class="h1">' + e(v.heading) + '</h1>' +
        '<p class="sub">' + e(v.sub) + '</p>' + members +
      '</div>' +
      '<div class="hdr-actions">' +
        '<div role="group" aria-label="Affichage" class="seg view-seg">' +
          '<button type="button" class="seg-btn view-btn' + (isList ? ' is-on' : '') + '" data-action="setView" data-arg="list" aria-pressed="' + isList + '">' + ic('list', 16, 2) + 'Liste</button>' +
          '<button type="button" class="seg-btn view-btn' + (!isList ? ' is-on' : '') + '" data-action="setView" data-arg="board" aria-pressed="' + !isList + '">' + ic('board', 16, 2) + 'Tableau</button>' +
        '</div>' +
        '<button type="button" class="btn btn-inv btn-44" data-action="openNew">' + ic('plus', 16, 2.4) + 'Nouveau projet</button>' +
        '<span class="av av-44 av-me" title="Camille Durand">CD</span>' +
      '</div>' +
    '</header>';
  }

  /* ---------- Smart quick-add ---------- */
  function smartForm() {
    const S = M.S;
    const r = M.parse(S.draft);
    const chips = [];
    if (S.draft.trim()) {
      if (r.assignee) chips.push({ label: r.assignee === 'cm' ? 'Pour moi' : 'Pour @' + M.person(r.assignee).handle, cls: 'chip-accent' });
      if (r.due) chips.push({ label: r.due, cls: 'chip-apri' });
      if (r.project) chips.push({ label: M.proj(r.project).name, cls: 'chip-teal' });
      if (r.prio) chips.push({ label: 'Urgent', cls: 'chip-pink' });
    }
    const sg = M.suggestions();
    let sugg = '';
    if (sg) {
      const idx = Math.min(S.mIdx, sg.items.length - 1);
      const title = sg.sym === '@' ? 'Attribuer à' : 'Ranger dans le projet';
      sugg = '<div class="sugg-pop ' + M.anim('d:sugg', 'anim-pop') + '" role="listbox" aria-label="' + title + '">' +
        '<span class="pop-label">' + title + '</span>' +
        sg.items.map((it, i) => {
          const on = i === idx;
          const lead = it.p
            ? avatar(it.p, 30, { title: '', cls: 'av-sugg' })
            : '<span class="sugg-proj"><span style="background:' + e(it.pr.color) + '"></span></span>';
          const primary = it.p ? '@' + it.p.handle : '#' + it.pr.tag;
          const secondary = it.p ? it.p.full + (it.p.invited ? ' · invitation envoyée' : '') : it.pr.name;
          return '<button type="button" class="menu-item sugg-item' + (on ? ' is-on' : '') + '" role="option" aria-selected="' + on + '" data-keep-focus data-action="pickSugg" data-arg="' + e(sg.sym + '|' + it.key) + '">' + lead +
            '<span class="sugg-text"><span class="sugg-primary">' + e(primary) + '</span><span class="sugg-secondary ellipsis">' + e(secondary) + '</span></span>' +
            (on ? '<span class="kbd">↵</span>' : '') + '</button>';
        }).join('') + '</div>';
    }
    const below = chips.length
      ? '<div class="smart-chips"><span class="smart-note">Missio a compris :</span>' +
        chips.map(c => '<span class="chip ' + c.cls + ' ' + M.anim('d:chip:' + c.cls + c.label, 'anim-chip') + '">' + e(c.label) + '</span>').join('') + '</div>'
      : '<div class="smart-hints">' +
        '<span><strong class="t-accent">@pseudo</strong> pour attribuer</span>' +
        '<span><strong class="t-teal">#projet</strong> pour classer</span>' +
        '<span><strong class="t-apri">demain, lundi…</strong> pour l’échéance</span>' +
        '<span><strong class="t-pink">!urgent</strong> pour prioriser</span></div>';

    return '<form class="smart ' + M.anim('d:smart', 'anim-rise') + '" data-submit="submitDraft" style="animation-delay:80ms">' +
      '<div class="smart-row">' + ic('spark2', 22, 0, 'spark smart-spark') +
        '<label for="quick-add" class="sr-only">Ajouter une tâche</label>' +
        '<input id="quick-add" class="smart-input" value="' + e(S.draft) + '" data-input="onDraft" data-keydown="onDraftKey" autocomplete="off" placeholder="Ajoute une tâche… ex. Relancer le traiteur demain @lea #seminaire !urgent">' +
        '<button type="submit" class="btn btn-accent btn-44 smart-submit">Ajouter<span aria-hidden="true" class="kbd-light">↵</span></button>' +
      '</div>' + below + sugg +
    '</form>';
  }

  /* ---------- List view ---------- */
  function listView(v) {
    const open = v.openList, done = v.doneList;
    let html = '<div class="stack-12"><h2 class="section-label">À faire · ' + open.length + '</h2>';
    if (open.length) {
      html += '<div class="stack-8">' + open.map((t, i) => {
        const d = decorate(t);
        const fresh = M.fresh('d:row:' + t.id);
        const anim = fresh ? (d.isNew ? 'anim-new' : 'anim-row') : '';
        return '<div class="task-row ' + anim + '" style="animation-delay:' + Math.min(i * 45, 400) + 'ms">' +
          checkBtn(d, 'l') +
          '<button type="button" class="task-main" data-action="openTask" data-arg="' + e(t.id) + '">' +
            '<span class="task-title">' + e(t.title) + '</span>' +
            '<span class="task-meta">' + projMeta(d) + dueMeta(d) +
              (d.hasSubs ? '<span class="meta-item">' + ic('subs', 13, 2.2) + e(d.subCount) + '</span>' : '') +
            '</span></button>' +
          (d.midStage ? '<span class="pill pill-stage"><span class="dot7" style="background:' + e(d.st.color) + '"></span>' + e(d.st.label) + '</span>' : '') +
          (d.prioHigh ? '<span class="pill pill-warn">' + ic('flag', 12) + 'Urgent</span>' : '') +
          avatar(d.pe, 32, { title: d.pe.full + ' · @' + d.pe.handle }) +
        '</div>';
      }).join('') + '</div>';
    } else {
      html += '<div class="empty ' + M.anim('d:empty', 'anim-rise') + '">' +
        '<span class="empty-mark" aria-hidden="true">' + ic('check', 28, 2.6) + '</span>' +
        '<span class="empty-title">Tout est bouclé ici</span>' +
        '<span class="t-muted">Ajoute une tâche ci-dessus ou profite de ce moment calme.</span></div>';
    }
    if (done.length) {
      html += '<div class="stack-8 done-block"><h2 class="section-label section-label-done">Terminées · ' + done.length + '</h2>' +
        done.map((t, i) => {
          const d = decorate(t);
          return '<div class="task-row is-done ' + M.anim('d:done:' + t.id, 'anim-row') + '" style="animation-delay:' + Math.min(i * 45, 400) + 'ms">' +
            checkBtn(d, 'd') +
            '<button type="button" class="task-main task-main-done" data-action="openTask" data-arg="' + e(t.id) + '">' +
              '<span class="task-title is-done">' + e(t.title) + '</span>' +
              '<span class="task-meta">' + projMeta(d) + '</span></button>' +
            avatar(d.pe, 28, { plain: true, cls: 'av-faded', title: d.pe.full + ' · @' + d.pe.handle }) +
          '</div>';
        }).join('') + '</div>';
    }
    return html + '</div>';
  }

  /* ---------- Board view ---------- */
  function boardView(v) {
    const S = M.S;
    const cols = S.stages.map((c, ci) => {
      const cards = v.filtered.filter(t => t.status === c.id);
      const total = S.tasks.filter(t => t.status === c.id).length;
      const isDone = c.id === 'done';
      const menuOpen = S.colMenu === c.id;
      const renaming = S.renaming === c.id;
      const canLeft = !isDone && ci > 0;
      const canRight = !isDone && ci < S.stages.length - 1 && S.stages[ci + 1].id !== 'done';

      let head = '<div class="colhead" draggable="' + (!isDone && !renaming) + '" data-drag-stage="' + e(c.id) + '" title="' + (isDone ? '« Terminé » reste toujours la dernière étape' : 'Glisse pour déplacer l’étape') + '">' +
        (!isDone ? M.grip : '') + (isDone ? ic('lock', 14, 2, 'col-lock') : '') +
        '<span class="dot10" style="background:' + e(c.color) + '"></span>';
      if (renaming) {
        head += '<form class="grow flex" data-submit="saveRename" data-arg="' + e(c.id) + '">' +
          '<input id="rename-' + e(c.id) + '" class="rename-input" value="' + e(S.renameDraft) + '" data-input="onRenameDraft" data-blur="saveRename" data-arg="' + e(c.id) + '" aria-label="Nom de l’étape"' + (M.fresh('d:rename:' + c.id) ? ' data-autofocus' : '') + '></form>';
      } else {
        head += '<h3 class="col-title">' + e(c.label) + '</h3>';
      }
      head += '<span class="col-count">' + cards.length + '</span>' +
        '<button type="button" class="icon-btn icon-btn-32 t-muted" data-action="toggleMenu" data-arg="' + e(c.id) + '" aria-label="' + e('Options de l’étape ' + c.label) + '" aria-expanded="' + menuOpen + '">' + ic('dots', 16) + '</button></div>';

      let menu = '';
      if (menuOpen) {
        const item = (action, icon, label, extra) => '<button type="button" class="menu-item menu-item-sm' + (extra || '') + '" data-action="' + action + '" data-arg="' + e(c.id) + '">' + icon + label + '</button>';
        menu = '<div class="col-menu ' + M.anim('d:menu:' + c.id + ':' + (S.confirmDel === c.id), 'anim-pop') + '">';
        if (S.confirmDel !== c.id) {
          menu += item('startRename', ic('edit', 15, 2), 'Renommer') +
            (canLeft ? item('moveLeft', ic('left', 15, 2.2), 'Déplacer à gauche') : '') +
            (canRight ? item('moveRight', ic('right', 15, 2.2), 'Déplacer à droite') : '') +
            (!isDone ? item('askRemove', ic('trash', 15, 2), 'Supprimer l’étape', ' t-danger') : '');
        } else {
          menu += '<div class="confirm-text"><span class="confirm-title">' + e('Supprimer « ' + c.label + ' » ?') + '</span>' +
            '<span class="confirm-sub">' + e((total > 1 ? 'Ses ' + total + ' cartes' : 'Sa carte') + ' iront dans :') + '</span></div>' +
            S.stages.filter(x => x.id !== c.id).map(x =>
              '<button type="button" class="menu-item menu-item-sm" data-action="removeTo" data-arg="' + e(c.id + '|' + x.id) + '">' + ic('right', 15, 2.2) +
              '<span class="grow ellipsis">' + e(x.label) + '</span><span class="dot9" style="background:' + e(x.color) + '"></span></button>').join('') +
            '<span class="menu-sep" aria-hidden="true"></span>' +
            item('removeWithCards', ic('trash', 15, 2), 'Supprimer aussi les cartes', ' t-danger') +
            item('cancelRemove', ic('left', 15, 2.2), 'Retour', ' t-muted');
        }
        menu += '</div>';
      }

      const cardHtml = cards.map((t, i) => {
        const d = decorate(t);
        const fresh = M.fresh('d:card:' + t.id + ':' + c.id);
        return '<div class="kcard ' + (fresh ? (d.isNew ? 'anim-new' : 'anim-card') : '') + '" draggable="true" data-drag-card="' + e(t.id) + '" style="animation-delay:' + Math.min(i * 45, 400) + 'ms">' +
          '<div class="kcard-top"><span class="kcard-proj"><span class="sq8" style="background:' + e(d.projColor) + '"></span><span class="ellipsis">' + e(d.projName) + '</span></span>' +
            (d.prioHigh ? '<span class="pill pill-warn pill-sm">Urgent</span>' : '') + '</div>' +
          '<button type="button" class="kcard-title' + (d.done ? ' is-done' : '') + '" data-action="openTask" data-arg="' + e(t.id) + '">' + e(t.title) + '</button>' +
          '<div class="kcard-foot">' + dueMeta(d) + avatar(d.pe, 28, { title: d.pe.full + ' · @' + d.pe.handle }) + '</div>' +
        '</div>';
      }).join('');

      const add = S.addingCard === c.id
        ? '<form class="add-card ' + M.anim('d:addcard:' + c.id, 'anim-chip') + '" data-submit="submitCard" data-arg="' + e(c.id) + '">' +
            '<input id="card-' + e(c.id) + '" class="add-card-input" value="' + e(S.cardDraft) + '" data-input="onCardDraft" data-keydown="cardKey" aria-label="' + e('Nouvelle carte dans ' + c.label) + '" autocomplete="off" placeholder="Titre de la carte… @pseudo #projet"' + (M.fresh('d:addcardf:' + c.id) ? ' data-autofocus' : '') + '>' +
            '<div class="add-card-foot"><span class="hint-xs">Entrée pour ajouter · Échap pour fermer</span>' +
            '<button type="submit" class="btn btn-accent btn-34">Ajouter</button></div></form>'
        : '<button type="button" class="ghost ghost-add" data-action="startAdd" data-arg="' + e(c.id) + '">' + ic('plus', 15, 2.4) + 'Ajouter une carte</button>';

      return '<div class="col" data-col="' + e(c.id) + '">' + head + menu + cardHtml + add + '</div>';
    }).join('');

    let stage;
    if (S.addingStage) {
      stage = '<form class="stage-form ' + M.anim('d:stageform', 'anim-chip') + '" data-submit="submitStage" aria-label="Nouvelle étape">' +
        '<label for="stage-name" class="label-13">Nom de la nouvelle étape</label>' +
        '<input id="stage-name" class="input-field" value="' + e(S.stageDraft) + '" data-model="stageDraft" autocomplete="off" placeholder="ex. À valider, En attente…"' + (M.fresh('d:stagefocus') ? ' data-autofocus' : '') + '>' +
        '<div class="wrap-6">' + ['À valider', 'En attente', 'Bloqué', 'Livré'].filter(l => !S.stages.some(x => M.norm(x.label) === M.norm(l)))
          .map(l => '<button type="button" class="pill-btn" data-action="pickStageName" data-arg="' + e(l) + '">' + e(l) + '</button>').join('') + '</div>' +
        '<div class="row-8">' + M.stagePalette.map((c, i) =>
          '<button type="button" class="swatch swatch-28" data-action="pickStageColor" data-arg="' + c + '" aria-label="Couleur ' + (i + 1) + '" aria-pressed="' + (S.stageColor === c) + '" style="background:' + c + ';' + (S.stageColor === c ? 'box-shadow:0 0 0 3px var(--surface),0 0 0 5px ' + c : '') + '"></button>').join('') + '</div>' +
        '<div class="row-8"><button type="submit" class="btn btn-accent btn-42 grow">Créer l’étape</button>' +
        '<button type="button" class="btn btn-outline btn-42" data-action="cancelStage">Annuler</button></div></form>';
    } else {
      stage = '<button type="button" class="ghost ghost-stage" data-action="startStage">' +
        '<span class="ghost-stage-icon" aria-hidden="true">' + ic('plus', 18, 2.4) + '</span>' +
        '<span class="ghost-stage-title">Nouvelle étape</span><span class="ghost-stage-sub">À valider, En attente, Livré…</span></button>';
    }

    return '<div class="stack-12">' +
      '<div class="board-head"><h2 class="section-label">Ton flux · ' + S.stages.length + ' étapes</h2>' +
      '<span class="t-muted fs-125">Glisse les cartes d’une étape à l’autre, et les étapes par leur poignée ⠿</span></div>' +
      '<div class="board hscroll" data-scroll="board">' + cols + stage + '</div></div>';
  }

  /* ---------- Summary column ---------- */
  function summary(v) {
    const S = M.S;
    let html = '<aside aria-label="Résumé" class="summary">' +
      '<div class="card day-card ' + M.anim('d:day', 'anim-rise') + '" style="animation-delay:120ms">' +
        '<div class="ring-wrap"><svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true" class="ring-svg">' +
          '<circle class="ring-track" cx="52" cy="52" r="42" fill="none" stroke-width="11"></circle>' +
          '<circle class="ring" cx="52" cy="52" r="42" fill="none" stroke-width="11" stroke-linecap="round" stroke-dasharray="263.9" ' + M.tween('d-ring', 'stroke-dashoffset', (RING_C * (1 - v.pct)).toFixed(1) + 'px', RING_C + 'px') + '></circle>' +
        '</svg><span class="ring-label">' + Math.round(v.pct * 100) + '%</span></div>' +
        '<div class="stack-4 min0"><h2 class="card-title">Ta journée</h2><p class="card-text">' + e(v.dayLine) + '</p></div>' +
      '</div>';

    if (v.sug) {
      html += '<div class="hero-card ' + M.anim('d:sug', 'anim-rise') + '" style="animation-delay:180ms">' +
        '<span class="hero-kicker">' + ic('spark', 16, 0, 'spark') + 'Suggestion intelligente</span>' +
        '<p class="hero-text">' + e(v.sug.line) + ' <strong>' + e(v.sug.ask) + '</strong></p>' +
        '<div class="wrap-8"><button type="button" class="btn btn-white btn-40" data-action="acceptSuggestion" data-arg="' + e(v.sug.arg) + '">' + e(v.sug.cta) + '</button>' +
        '<button type="button" class="btn btn-hero-ghost btn-40" data-action="dismissSuggestion">Plus tard</button></div></div>';
    }

    html += '<div class="card stack-14 ' + M.anim('d:loads', 'anim-rise') + '" style="animation-delay:240ms">' +
      '<div class="card-head"><h2 class="card-title">Charge de l’équipe</h2><span class="hint-xs-12">tâches ouvertes</span></div>' +
      v.loads.map(l =>
        '<div class="load-row">' + avatar(l.p, 28, { title: l.p.full }) +
        '<span class="load-name ellipsis">' + e(l.p.id === 'cm' ? 'Moi' : l.p.name) + '</span>' +
        (l.p.invited
          ? '<span class="grow t-accent fs-12">Invitation envoyée</span>'
          : '<span class="track grow"><span class="bar' + (l.n >= 3 ? ' is-hot' : '') + '" ' + M.tween('d-bar:' + l.p.id, 'width', Math.round(l.n / v.maxN * 100) + '%', '0%') + '></span></span>') +
        '<span class="load-n">' + l.n + '</span></div>').join('') +
      '</div></aside>';
    return html;
  }

  /* ---------- Task drawer ---------- */
  function drawer() {
    const S = M.S;
    const t = S.tasks.find(x => x.id === S.openId);
    if (!t) return '';
    const d = decorate(t);
    const subs = t.subs || [];
    return '<button type="button" class="scrim ' + M.anim('d:scrim-task', 'anim-fade') + '" data-action="closeTask" aria-label="Fermer le détail"></button>' +
      '<aside class="drawer ' + M.anim('d:drawer', 'anim-drawer') + '" aria-label="Détail de la tâche">' +
        '<div class="drawer-top"><span class="proj-chip"><span class="sq9" style="background:' + e(d.projColor) + '"></span>' + e(d.projName) + '</span>' +
        '<button type="button" class="icon-btn icon-btn-40" data-action="closeTask" aria-label="Fermer">' + ic('close', 18, 2.2) + '</button></div>' +
        '<h2 class="drawer-title">' + e(t.title) + '</h2>' +
        '<div class="stack-10"><span class="field-label">Étape</span><div role="group" aria-label="Étape" class="wrap-6">' +
          S.stages.map(x => {
            const on = t.status === x.id;
            return '<button type="button" class="status-pill' + (on ? ' is-on' : '') + '" data-action="setStatus" data-arg="' + e(x.id) + '" aria-pressed="' + on + '"><span class="dot8" style="background:' + e(x.color) + '"></span>' + e(x.label) + '</button>';
          }).join('') + '</div></div>' +
        '<div class="stack-12"><span class="field-label">Attribuée à</span><div class="wrap-12">' +
          S.people.map(p => {
            const on = t.assignee === p.id;
            return '<button type="button" class="assign' + (on ? ' is-on' : '') + '" data-action="assign" data-arg="' + e(p.id) + '" aria-pressed="' + on + '" title="' + e(p.full + ' · @' + p.handle + (p.invited ? ' (invitation envoyée)' : '')) + '">' +
              avatar(p, 44, { title: '' }) + '<span class="assign-name">' + e(p.id === 'cm' ? 'Moi' : p.name) + '</span></button>';
          }).join('') + '</div></div>' +
        '<div class="grid-2">' +
          '<div class="info-box"><span class="info-label">Échéance</span><span class="info-value">' + e(d.dueLabel) + '</span></div>' +
          '<button type="button" class="info-box prio-box' + (t.prio ? ' is-urgent' : '') + '" data-action="togglePrio"><span class="info-label">Priorité · clique pour changer</span><span class="info-value">' + (t.prio ? 'Urgent' : 'Normale') + '</span></button>' +
        '</div>' +
        '<div class="stack-10"><div class="card-head"><span class="field-label">Sous-tâches</span><span class="t-muted fs-125">' + e(d.subCount === '0/0' ? '' : d.subCount) + '</span></div>' +
          subs.map((x, i) =>
            '<button type="button" class="sub-row" data-action="toggleSub" data-arg="' + i + '">' +
            '<span class="sub-check' + (x.done ? ' is-done' + (M.fresh('d:sub:' + t.id + i) ? ' chk-pop' : '') : '') + '">' + (x.done ? '<svg class="' + (M.fresh('d:subd:' + t.id + i) ? 'check-draw' : '') + '" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>' : '') + '</span>' +
            '<span class="sub-text' + (x.done ? ' is-done' : '') + '">' + e(x.t) + '</span></button>').join('') +
          (subs.length ? '' : '<span class="t-muted fs-13">Aucune sous-tâche pour l’instant.</span>') +
        '</div>' +
        '<div class="stack-8"><label for="comment" class="field-label">Commentaire</label>' +
          '<div class="field"><input id="comment" class="field-input" placeholder="Écris un mot… @pseudo pour mentionner"></div></div>' +
        '<div class="drawer-actions">' +
          '<button type="button" class="btn btn-50 grow ' + (d.done ? 'btn-soft' : 'btn-accent') + '" data-action="toggleOpen">' + ic('check', 18, 2.6) + (d.done ? 'Rouvrir la tâche' : 'Marquer comme terminée') + '</button>' +
          '<button type="button" class="btn btn-outline btn-square-50 t-danger" data-action="deleteTask" aria-label="Supprimer la tâche">' + ic('trash', 18, 2) + '</button>' +
        '</div>' +
      '</aside>';
  }

  /* ---------- New project modal ---------- */
  function newModal() {
    const S = M.S;
    if (!S.showNew) return '';
    return '<button type="button" class="scrim ' + M.anim('d:scrim-new', 'anim-fade') + '" data-action="closeNew" aria-label="Fermer"></button>' +
      '<div class="modal-wrap modal-wrap-90">' +
      '<form class="modal modal-520 ' + M.anim('d:newmodal', 'anim-modal') + '" data-submit="createProject" aria-label="Nouveau projet commun">' +
        '<div class="modal-head"><div class="stack-6"><h2 class="modal-title">Nouveau projet commun</h2><p class="modal-sub">Regroupe les tâches et invite les collègues concernés.</p></div>' +
        '<button type="button" class="icon-btn icon-btn-40" data-action="closeNew" aria-label="Fermer">' + ic('close', 18, 2.2) + '</button></div>' +
        '<div class="stack-8"><label for="proj-name" class="label-13">Nom du projet</label>' +
          '<div class="field field-14"><input id="proj-name" class="field-input field-input-lg" value="' + e(S.newName) + '" data-model="newName" autocomplete="off" placeholder="ex. Déménagement du 3e étage"' + (M.fresh('d:newfocus') ? ' data-autofocus' : '') + '></div></div>' +
        '<div class="stack-10"><span class="label-13">Couleur</span><div class="row-10">' +
          M.palette.map((c, i) => '<button type="button" class="swatch swatch-40" data-action="pickSwatch" data-arg="' + c + '" aria-label="Couleur ' + (i + 1) + '" aria-pressed="' + (S.newColor === c) + '" style="background:' + c + ';' + (S.newColor === c ? 'box-shadow:0 0 0 3px var(--panel),0 0 0 5px ' + c : '') + '"></button>').join('') +
        '</div></div>' +
        '<div class="stack-10"><span class="label-13">Membres</span><div class="wrap-8">' +
          S.people.map(p => {
            const on = S.newMembers.indexOf(p.id) >= 0;
            return '<button type="button" class="member-chip' + (on ? ' is-on' : '') + '" data-action="toggleMember" data-arg="' + e(p.id) + '" aria-pressed="' + on + '">' +
              avatar(p, 32, { plain: true, title: '' }) + e(p.id === 'cm' ? 'Moi' : p.full) + '</button>';
          }).join('') +
          '<button type="button" class="ghost member-invite" data-action="newToInvite">' + ic('mail', 15, 2) + 'Inviter par e-mail</button>' +
        '</div></div>' +
        '<div class="modal-foot"><button type="button" class="btn btn-outline btn-48" data-action="closeNew">Annuler</button>' +
          '<button type="submit" class="btn btn-accent btn-48"' + (S.newName.trim() ? '' : ' style="opacity:.45"') + '>Créer le projet</button></div>' +
      '</form></div>';
  }

  /* ---------- Invite modal (shared markup for invitees) ---------- */
  M.inviteeRows = function (mobile) {
    const S = M.S;
    return S.invitees.map((iv, i) => {
      const conflict = M.conflictOf(iv, i, S.invitees);
      const note = conflict || (iv.auto && iv.handle !== iv.base ? '@' + iv.base + ' était déjà pris, on a choisi @' + iv.handle + '.' + (mobile ? '' : ' Tu peux le modifier.') : '');
      const handleInput = '<input id="handle-' + i + '" class="handle-input" value="' + e(iv.handle) + '" data-input="onHandle" data-arg="' + i + '" aria-label="' + e('Pseudo de ' + iv.full) + '" autocomplete="off">';
      const head = '<span class="av av-40" style="background:' + e(iv.bg) + ';color:' + e(iv.fg) + '">' + e(iv.initials) + '</span>' +
        '<span class="invitee-id"><span class="invitee-name">' + e(iv.full) + '</span><span class="invitee-mail ellipsis">' + e(iv.email) + '</span></span>';
      const remove = '<button type="button" class="icon-btn icon-btn-36 t-muted" data-action="removeInvitee" data-arg="' + i + '" aria-label="' + e('Retirer ' + iv.email) + '">' + ic('close', 16, 2.2) + '</button>';
      const noteHtml = note ? '<span class="invitee-note' + (conflict ? ' t-danger' : ' t-muted') + '">' + e(note) + '</span>' : '';
      const anim = M.anim('inv:' + iv.email, 'anim-chip');
      if (mobile) {
        return '<div class="invitee ' + anim + '"><div class="invitee-row">' + head + remove + '</div>' +
          '<label class="field handle-field-m' + (conflict ? ' is-error' : '') + '"><span class="t-muted fs-125 mr8">Pseudo</span><span class="at">@</span>' + handleInput + '</label>' + noteHtml + '</div>';
      }
      return '<div class="invitee ' + anim + '"><div class="invitee-row">' + head +
        '<label class="field handle-field' + (conflict ? ' is-error' : '') + '"><span class="at">@</span>' + handleInput + '</label>' + remove + '</div>' +
        (note ? '<span class="invitee-note-pad' + (conflict ? ' t-danger' : ' t-muted') + '">' + e(note) + '</span>' : '') + '</div>';
    }).join('');
  };

  M.inviteMeta = function () {
    const S = M.S;
    const previewEmail = S.inviteInput.trim().toLowerCase();
    const hasPreview = M.validEmail(previewEmail) && !S.invitees.some(x => x.email === previewEmail);
    const preview = hasPreview ? M.deriveInvitee(previewEmail, S.invitees) : null;
    const nInv = S.invitees.length + (hasPreview ? 1 : 0);
    const role = M.roleDefs.find(r => r.id === S.inviteRole) || M.roleDefs[0];
    return {
      preview: preview, nInv: nInv, role: role,
      sendLabel: nInv > 1 ? 'Envoyer ' + nInv + ' invitations' : 'Envoyer l’invitation',
      roles: M.roleDefs.map(r => '<button type="button" class="seg-btn role-btn' + (S.inviteRole === r.id ? ' is-on' : '') + '" data-action="pickRole" data-arg="' + r.id + '" aria-pressed="' + (S.inviteRole === r.id) + '">' + r.label + '</button>').join('')
    };
  };

  function inviteModal() {
    const S = M.S;
    if (!S.showInvite) return '';
    const m = M.inviteMeta();
    return '<button type="button" class="scrim scrim-top ' + M.anim('d:scrim-inv', 'anim-fade') + '" data-action="closeInvite" aria-label="Fermer"></button>' +
      '<div class="modal-wrap modal-wrap-56">' +
      '<form class="modal modal-580 ' + M.anim('d:invmodal', 'anim-modal') + '" data-submit="sendInvites" aria-label="Inviter par e-mail">' +
        '<div class="modal-head"><div class="row-14">' +
          '<span class="invite-mark" aria-hidden="true">' + ic('mail', 22, 2) + '</span>' +
          '<div class="stack-6"><h2 class="modal-title modal-title-25">Inviter des collègues</h2>' +
          '<p class="modal-sub lh-145">Le @pseudo est créé tout seul à partir de l’e-mail. Tu pourras ensuite écrire @pseudo pour leur confier une tâche.</p></div></div>' +
          '<button type="button" class="icon-btn icon-btn-40" data-action="closeInvite" aria-label="Fermer">' + ic('close', 18, 2.2) + '</button></div>' +
        '<div class="stack-8"><label for="invite-email" class="label-13">Adresses e-mail</label>' +
          '<div class="field invite-field' + (S.inviteError ? ' is-error' : '') + '">' + ic('at', 18, 2, 't-muted flex-none') +
            '<input id="invite-email" class="field-input invite-input" value="' + e(S.inviteInput) + '" data-input="onInviteInput" data-keydown="onInviteKey" inputmode="email" autocomplete="off" placeholder="thomas.dubois@gmail.com"' + (M.fresh('d:invfocus') ? ' data-autofocus' : '') + '>' +
            '<button type="button" class="btn btn-soft-accent btn-40" data-action="commitInvite">Ajouter</button></div>' +
          (m.preview ? '<div class="preview ' + M.anim('d:prev', 'anim-chip') + '">' + ic('spark', 15, 0, 'spark') + '<span class="grow">Pseudo créé : <strong>@' + e(m.preview.handle) + '</strong> · ' + e(m.preview.full) + '</span><span class="fs-12 o85">Entrée pour ajouter</span></div>' : '') +
          (S.inviteError ? '<span class="t-danger fs-13 pl4">' + e(S.inviteError) + '</span>' : '<span class="t-muted fs-125 pl4">Astuce : colle plusieurs adresses séparées par des virgules.</span>') +
        '</div>' +
        (S.invitees.length ? '<div class="stack-8">' + M.inviteeRows(false) + '</div>' : '') +
        '<div class="stack-10"><span class="label-13">Rôle</span><div role="group" aria-label="Rôle" class="seg seg-3 role-seg">' + m.roles + '</div>' +
          '<span class="t-muted fs-125 pl4">' + e(m.role.hint) + '</span></div>' +
        '<div class="stack-10"><span class="label-13">Ajouter aux projets</span><div class="wrap-8">' +
          S.projects.map(p => {
            const on = S.inviteProjects.indexOf(p.id) >= 0;
            return '<button type="button" class="proj-pill' + (on ? ' is-on' : '') + '" data-action="toggleInviteProject" data-arg="' + e(p.id) + '" aria-pressed="' + on + '"><span class="sq9" style="background:' + e(p.color) + '"></span>' + e(p.name) + '</button>';
          }).join('') + '</div></div>' +
        '<div class="invite-foot"><span class="t-muted fs-125">Ils recevront un lien pour rejoindre Missio.</span>' +
          '<div class="row-10"><button type="button" class="btn btn-outline btn-48" data-action="closeInvite">Annuler</button>' +
          '<button type="submit" class="btn btn-accent btn-48"' + (m.nInv ? '' : ' style="opacity:.45"') + '>' + ic('send', 16, 2.2) + e(m.sendLabel) + '</button></div></div>' +
      '</form></div>';
  }

  function toast() {
    const S = M.S;
    if (!S.toast) return '';
    return '<div class="toast-wrap"><div class="toast ' + M.anim('d:toast:' + S.toastId, 'anim-modal') + '">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9EF0D9" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="flex-none"><path d="M5 12.5l4.2 4.2L19 7"/></svg>' +
      '<p class="toast-text" aria-live="polite">' + e(S.toast) + '</p>' +
      (S.toastUndo ? '<button type="button" class="btn toast-undo" data-action="undo">Annuler</button>' : '<span aria-hidden="true" class="toast-pad"></span>') +
      '</div></div>';
  }

  /* ---------- Derived values ---------- */
  function derive() {
    const S = M.S;
    const open = M.isOpen;
    const navProject = M.proj(S.nav);
    const inNav = t => {
      if (S.nav === 'today') return t.due === T;
      if (S.nav === 'mine') return t.assignee === 'cm';
      if (S.nav === 'delegated') return t.assignee !== 'cm';
      if (S.nav === 'all') return true;
      return t.project === S.nav;
    };
    const filtered = S.tasks.filter(inNav);
    const first = M.firstStage();
    const countFor = f => S.tasks.filter(t => open(t) && f(t)).length;
    const counts = {
      today: countFor(t => t.due === T),
      mine: countFor(t => t.assignee === 'cm'),
      delegated: countFor(t => t.assignee !== 'cm'),
      all: countFor(() => true)
    };

    const openToday = S.tasks.filter(t => open(t) && t.due === T);
    const urgentToday = openToday.filter(t => t.prio).length;
    let kicker = M.dateStr(), heading = M.hello() + ' Camille', sub = '';
    if (S.nav === 'today') {
      sub = openToday.length
        ? M.pl(openToday.length, 'tâche', 'tâches') + ' à boucler aujourd’hui' + (urgentToday ? ', dont ' + M.pl(urgentToday, 'urgente', 'urgentes') : '') + '.'
        : 'Plus rien pour aujourd’hui. Belle journée !';
    } else if (S.nav === 'mine') {
      heading = 'Mes tâches'; sub = M.pl(counts.mine, 'tâche ouverte', 'tâches ouvertes') + ' qui t’attendent.';
    } else if (S.nav === 'delegated') {
      heading = 'Attribuées à l’équipe'; sub = 'Tu suis ' + M.pl(counts.delegated, 'tâche confiée', 'tâches confiées') + ' à tes collègues.';
    } else if (S.nav === 'all') {
      heading = 'Toutes les tâches'; sub = M.pl(counts.all, 'tâche ouverte', 'tâches ouvertes') + ' dans l’équipe.';
    } else if (navProject) {
      const all = S.tasks.filter(t => t.project === navProject.id);
      const dn = all.filter(t => !open(t)).length;
      kicker = 'Projet commun · #' + navProject.tag;
      heading = navProject.name;
      sub = M.pl(navProject.members.length, 'membre', 'membres') + ' · ' + M.pl(all.length - dn, 'tâche ouverte', 'tâches ouvertes') + ' · ' + (all.length ? Math.round(dn / all.length * 100) : 0) + ' % bouclé';
    }

    const dayAll = S.tasks.filter(t => t.due === T);
    const dayDone = dayAll.filter(t => !open(t)).length;
    const pct = dayAll.length ? dayDone / dayAll.length : 0;
    const nextUp = S.tasks.filter(t => open(t) && t.due === T && t.assignee === 'cm' && t.time).sort((a, b) => a.time.localeCompare(b.time))[0];
    const dayLine = dayDone + ' sur ' + dayAll.length + ' tâches bouclées.' + (nextUp ? ' Prochaine : « ' + nextUp.title + ' » à ' + nextUp.time + '.' : '');

    const members = S.people.filter(p => !p.invited);
    const invited = S.people.filter(p => p.invited);
    const loadOf = id => S.tasks.filter(t => open(t) && t.assignee === id).length;
    const teamLoads = members.filter(p => p.id !== 'cm').map(p => ({ p: p, n: loadOf(p.id) }));
    let sug = null;
    if (teamLoads.length) {
      const busy = teamLoads.reduce((a, b) => (b.n > a.n ? b : a));
      const light = teamLoads.reduce((a, b) => (b.n < a.n ? b : a));
      const movable = first.id === 'done' ? null : S.tasks.find(t => t.assignee === busy.p.id && t.status === first.id);
      if (!S.dismissed && movable && busy.n - light.n >= 2) {
        sug = {
          line: busy.p.name + ' a ' + busy.n + ' tâches ouvertes, ' + light.p.name + (light.n === 0 ? ' n’en a aucune.' : ' seulement ' + light.n + '.'),
          ask: 'Confier « ' + movable.title + ' » à @' + light.p.handle + ' ?',
          cta: 'Confier à ' + light.p.name,
          arg: movable.id + '|' + light.p.id
        };
      }
    }
    const loads = S.people.map(p => ({ p: p, n: loadOf(p.id) }));

    return {
      navProject: navProject, filtered: filtered, counts: counts, countFor: countFor,
      kicker: kicker, heading: heading, sub: sub,
      openList: filtered.filter(open).sort((a, b) => (b.status !== first.id) - (a.status !== first.id)),
      doneList: filtered.filter(t => !open(t)),
      pct: pct, dayLine: dayLine, sug: sug,
      loads: loads, maxN: Math.max(1, ...loads.map(l => l.n)),
      teamLine: M.pl(members.length, 'membre', 'membres') + (invited.length ? ' · ' + M.pl(invited.length, 'invitation', 'invitations') + ' en attente' : '')
    };
  }

  M.views.desktop = function () {
    const S = M.S;
    const v = derive();
    const isList = S.view === 'list';
    return '<div class="shell">' + sidebar(v) +
      '<main class="main"><div class="main-inner">' + header(v) + smartForm() +
        '<div class="content">' +
          '<section aria-label="Tâches" class="tasks-col">' + (isList ? listView(v) : boardView(v)) + '</section>' +
          (isList ? summary(v) : '') +
        '</div></div></main>' +
      '</div>' + drawer() + newModal() + inviteModal() + toast();
  };
})(window.Missio);
