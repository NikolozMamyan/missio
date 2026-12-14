import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Avatar } from '../../components/Avatar'
import { Icon } from '../../components/Icon'
import { dueLabel, todayIso } from '../../lib/dates'
import { cx, dateStr, hello, norm, pl } from '../../lib/text'
import type { Actions } from '../actions'
import { isOfDay } from '../derive'
import type { Model, TaskVM } from '../model'
import { applySuggestion, parse, suggestions } from '../parse'
import { InviteDialog } from '../shared/InviteDialog'
import { TeamPanel } from '../shared/TeamPanel'
import { Toast } from '../shared/Toast'
import { useUi, type Theme } from '../ui'
import { BoardView } from './BoardView'
import { Drawer } from './Drawer'
import { ListView } from './ListView'
import { NewProjectModal } from './NewProjectModal'
import { Summary } from './Summary'
import { EmailNotifSwitch, InstallApp } from '../shared/Prefs'
import { ProjectMembers } from '../shared/ProjectMembers'

export interface DesktopView {
  filtered: TaskVM[]
  openList: TaskVM[]
  doneList: TaskVM[]
}

interface Props {
  m: Model
  a: Actions
  onLogout: () => void
}

export function Desktop({ m, a, onLogout }: Props) {
  const { ui, set } = useUi()
  const navProject = m.proj(ui.nav)
  const manage = !!navProject && m.canManage(navProject)
  const [projMenu, setProjMenu] = useState<'menu' | 'confirm' | null>(null)
  const [projDraft, setProjDraft] = useState<string | null>(null)
  useEffect(() => {
    setProjMenu(null)
    setProjDraft(null)
  }, [ui.nav])
  const saveProjName = () => {
    const name = projDraft?.trim()
    setProjDraft(null)
    if (navProject && name && name !== navProject.name) void a.renameProject(navProject.iri, name)
  }
  const open = m.isOpen
  const q = norm(ui.query.trim())

  const inNav = (t: TaskVM) => {
    if (q) return norm(t.title).includes(q)
    if (ui.nav === 'today') return isOfDay(m, t)
    if (ui.nav === 'mine') return t.assignee === m.me.iri
    if (ui.nav === 'delegated') return t.assignee !== m.me.iri
    if (ui.nav === 'all') return true
    return t.project === ui.nav
  }
  const filtered = m.tasks.filter(inNav)
  const started = (t: TaskVM) => t.stage !== m.firstStageOf(t.project)?.iri
  const countFor = (f: (t: TaskVM) => boolean) => m.tasks.filter((t) => open(t) && f(t)).length
  const counts = {
    today: countFor((t) => isOfDay(m, t)),
    mine: countFor((t) => t.assignee === m.me.iri),
    delegated: countFor((t) => t.assignee !== m.me.iri),
    all: countFor(() => true),
  }

  let kicker = dateStr()
  let heading = `${hello()} ${m.me.name}`
  let sub = ''
  if (q) {
    heading = 'Recherche'
    sub = `${pl(filtered.length, 'tâche trouvée', 'tâches trouvées')} pour « ${ui.query.trim()} ».`
  } else if (ui.nav === 'today') {
    const openToday = filtered.filter(open)
    const urgent = openToday.filter((t) => t.prio).length
    sub = openToday.length
      ? `${pl(openToday.length, 'tâche', 'tâches')} à boucler aujourd’hui${urgent ? `, dont ${pl(urgent, 'urgente', 'urgentes')}` : ''}.`
      : 'Plus rien pour aujourd’hui. Belle journée !'
  } else if (ui.nav === 'mine') {
    heading = 'Mes tâches'
    sub = `${pl(counts.mine, 'tâche ouverte', 'tâches ouvertes')} qui t’attendent.`
  } else if (ui.nav === 'delegated') {
    heading = 'Attribuées à l’équipe'
    sub = `Tu suis ${pl(counts.delegated, 'tâche confiée', 'tâches confiées')} à tes collègues.`
  } else if (ui.nav === 'all') {
    heading = 'Toutes les tâches'
    sub = `${pl(counts.all, 'tâche ouverte', 'tâches ouvertes')} dans l’équipe.`
  } else if (navProject) {
    const all = filtered
    const dn = all.filter((t) => !open(t)).length
    kicker = `Projet commun · #${navProject.tag}`
    heading = navProject.name
    sub = `${pl(navProject.members.length, 'membre', 'membres')} · ${pl(all.length - dn, 'tâche ouverte', 'tâches ouvertes')} · ${all.length ? Math.round((dn / all.length) * 100) : 0} % bouclé`
  }

  const view: DesktopView = {
    filtered,
    openList: filtered.filter(open).sort((x, y) => Number(started(y)) - Number(started(x))),
    doneList: filtered.filter((t) => !open(t)),
  }
  const isList = ui.view === 'list'

  // Escape closes the top-most layer; ⌘K / Ctrl+K focuses the search.
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchRef.current?.focus()
        return
      }
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (ui.showInvite) set({ showInvite: false })
      else if (ui.membersOf) set({ membersOf: null })
      else if (ui.showTeam) set({ showTeam: false })
      else if (ui.showNew) set({ showNew: false })
      else if (ui.openId) set({ openId: null })
      else if (ui.colMenu) set({ colMenu: null, confirmDel: null })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [ui.showInvite, ui.membersOf, ui.showTeam, ui.showNew, ui.openId, ui.colMenu, set])

  return (
    <>
      <div className="shell">
        <Sidebar m={m} counts={counts} searchRef={searchRef} />
        <main className="main">
          <div className="main-inner">
            <header className="hdr">
              <div className="hdr-text anim-rise">
                <span className="kicker">{kicker}</span>
                {projDraft !== null ? (
                  <form onSubmit={(e) => (e.preventDefault(), saveProjName())}>
                    <input
                      className="h1 proj-rename"
                      value={projDraft}
                      autoFocus
                      maxLength={80}
                      onChange={(e) => setProjDraft(e.target.value)}
                      onBlur={saveProjName}
                      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setProjDraft(null))}
                      aria-label="Nom du projet"
                    />
                  </form>
                ) : (
                  <div className="h1-row">
                    <h1 className="h1">{heading}</h1>
                    {manage && !q && (
                      <div className="proj-menu-wrap">
                        <button type="button" className="icon-btn icon-btn-32 t-muted" aria-label="Options du projet" aria-expanded={!!projMenu} onClick={() => setProjMenu(projMenu ? null : 'menu')}>
                          <Icon name="dots" size={18} />
                        </button>
                        {projMenu && navProject && (
                          <div className="col-menu proj-menu anim-pop">
                            {projMenu === 'menu' ? (
                              <>
                                <button type="button" className="menu-item menu-item-sm" onClick={() => (setProjMenu(null), setProjDraft(navProject.name))}>
                                  <Icon name="edit" size={15} />Renommer le projet
                                </button>
                                <button type="button" className="menu-item menu-item-sm t-danger" onClick={() => setProjMenu('confirm')}>
                                  <Icon name="trash" size={15} />Supprimer le projet
                                </button>
                              </>
                            ) : (
                              <>
                                <div className="confirm-text">
                                  <span className="confirm-title">Supprimer « {navProject.name} » ?</span>
                                  <span className="confirm-sub">
                                    {(() => {
                                      const n = m.tasks.filter((t) => t.project === navProject.iri).length
                                      return n ? `Ses ${pl(n, 'tâche', 'tâches')} resteront, sans projet. Ses étapes et son activité seront supprimées.` : 'Ses étapes et son activité seront supprimées.'
                                    })()}
                                  </span>
                                </div>
                                <button type="button" className="menu-item menu-item-sm t-danger" onClick={() => (setProjMenu(null), void a.deleteProject(navProject.iri, navProject.name))}>
                                  <Icon name="trash" size={15} />Oui, supprimer
                                </button>
                                <button type="button" className="menu-item menu-item-sm t-muted" onClick={() => setProjMenu('menu')}>
                                  <Icon name="left" size={15} sw={2.2} />Retour
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
                <p className="sub">{sub}</p>
                {navProject && !q && (
                  <div className="hdr-members">
                    <button type="button" className="av-stack av-stack-9 members-open" onClick={() => set({ membersOf: navProject.iri })} aria-label="Voir les membres du projet" title="Membres du projet">
                      {navProject.members.map((iri) => <Avatar key={iri} p={m.person(iri)} size={30} />)}
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ membersOf: navProject.iri })}>
                      <Icon name="team" size={14} />Membres
                    </button>
                    {m.canEdit && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ showInvite: true, inviteProjects: [navProject.iri] })}>
                        <Icon name="plus" size={14} sw={2.4} />Inviter
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="hdr-actions">
                <div role="group" aria-label="Affichage" className="seg view-seg">
                  <button type="button" className={cx('seg-btn view-btn', isList && 'is-on')} aria-pressed={isList} onClick={() => set({ view: 'list' })}>
                    <Icon name="list" size={16} />Liste
                  </button>
                  <button type="button" className={cx('seg-btn view-btn', !isList && 'is-on')} aria-pressed={!isList} onClick={() => set({ view: 'board' })}>
                    <Icon name="board" size={16} />Tableau
                  </button>
                </div>
                {m.canEdit && (
                  <button type="button" className="btn btn-inv btn-44" onClick={() => set({ showNew: true })}>
                    <Icon name="plus" size={16} sw={2.4} />Nouveau projet
                  </button>
                )}
                <MeMenu m={m} onLogout={onLogout} />
              </div>
            </header>
            {m.canEdit && <SmartForm m={m} a={a} />}
            <div className="content">
              <section aria-label="Tâches" className="tasks-col">
                {isList ? <ListView m={m} a={a} v={view} /> : <BoardView m={m} a={a} v={view} />}
              </section>
              {isList && <Summary m={m} a={a} />}
            </div>
          </div>
        </main>
      </div>
      {ui.openId && <Drawer key={ui.openId} m={m} a={a} />}
      {ui.showNew && <NewProjectModal m={m} a={a} />}
      {ui.showTeam && <TeamPanel m={m} a={a} variant="modal" />}
      {ui.showInvite && <InviteDialog m={m} a={a} variant="modal" />}
      {ui.membersOf && m.proj(ui.membersOf) && <ProjectMembers m={m} a={a} pr={m.proj(ui.membersOf)!} variant="modal" />}
      <Toast variant="desktop" />
    </>
  )
}

/* ---------- Sidebar ---------- */
function Sidebar({ m, counts, searchRef }: { m: Model; counts: Record<'today' | 'mine' | 'delegated' | 'all', number>; searchRef: React.RefObject<HTMLInputElement | null> }) {
  const { ui, set } = useUi()
  const members = m.people.filter((p) => !p.invited && !p.external)
  const invited = m.people.filter((p) => p.invited && !p.external)
  const teamLine = pl(members.length, 'membre', 'membres') + (invited.length ? ` · ${pl(invited.length, 'invitation', 'invitations')} en attente` : '')

  const navItem = (id: string, icon: React.ReactNode, label: string, count: number) => {
    const on = ui.nav === id && !ui.query.trim()
    return (
      <button key={id} type="button" className={cx('nav-item', on && 'is-active')} aria-current={on ? 'page' : undefined} onClick={() => set({ nav: id, query: '' })}>
        {icon}
        <span className="grow ellipsis">{label}</span>
        <span className="nav-count">{count}</span>
      </button>
    )
  }
  const themeBtn = (id: Theme, icon: React.ReactNode, label: string, title?: string) => (
    <button type="button" className={cx('seg-btn theme-btn', ui.theme === id && 'is-on')} aria-pressed={ui.theme === id} title={title} onClick={() => set({ theme: id })}>
      {icon}{label}
    </button>
  )
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

  return (
    <aside className="side">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true"><Icon name="check" size={18} sw={2.6} /></span>
        <span className="brand-name">missio</span>
      </div>
      <label className="search-btn">
        <Icon name="search" size={17} />
        <input
          ref={searchRef}
          className="grow search-input"
          value={ui.query}
          onChange={(e) => set({ query: e.target.value })}
          onKeyDown={(e) => e.key === 'Escape' && (set({ query: '' }), e.currentTarget.blur())}
          placeholder="Rechercher"
          aria-label="Rechercher une tâche"
        />
        <span className="kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
      </label>
      <nav aria-label="Vues" className="nav-list">
        {navItem('today', <Icon name="sun" size={18} />, 'Aujourd’hui', counts.today)}
        {navItem('mine', <Icon name="user" size={18} />, 'Mes tâches', counts.mine)}
        {navItem('delegated', <Icon name="send" size={18} />, 'Attribuées', counts.delegated)}
        {navItem('all', <Icon name="layers" size={18} />, 'Toutes les tâches', counts.all)}
      </nav>
      <div className="nav-list">
        <div className="side-head">
          <span className="side-label">Projets communs</span>
          {m.canEdit && (
            <button type="button" className="icon-btn icon-btn-32" aria-label="Nouveau projet" onClick={() => set({ showNew: true })}>
              <Icon name="plus" size={16} sw={2.2} />
            </button>
          )}
        </div>
        {m.projects.map((p) =>
          navItem(p.iri, <span className="proj-sq" style={{ background: p.color }} />, p.name, m.tasks.filter((t) => m.isOpen(t) && t.project === p.iri).length),
        )}
      </div>
      <div className="side-foot">
        <div className="appearance">
          <span className="side-label side-label-pad">Apparence</span>
          <div role="group" aria-label="Thème" className="seg theme-seg">
            {themeBtn('auto', <Icon name="monitor" size={14} sw={2.2} />, 'Auto', 'Suit le réglage de ton ordinateur')}
            {themeBtn('light', <Icon name="sun" size={14} sw={2.2} />, 'Clair')}
            {themeBtn('dark', <Icon name="moon" size={14} sw={2.2} />, 'Sombre')}
          </div>
        </div>
        <div className="team-card">
          <button type="button" className="team-open" onClick={() => set({ showTeam: true })} aria-label="Voir l’équipe">
            <div className="team-head">
              <span className="team-title">Ton équipe</span>
              <span className="team-line">{teamLine}</span>
            </div>
            <div className="av-stack av-stack-8">
              {m.people.filter((p) => !p.external).map((p) => <Avatar key={p.iri} p={p} size={32} />)}
            </div>
          </button>
          {m.canEdit && (
            <button type="button" className="btn btn-dashed" onClick={() => set({ showInvite: true, inviteProjects: [] })}>
              <Icon name="mail" size={16} />Inviter par e-mail
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

/* ---------- Account menu ---------- */
function MeMenu({ m, onLogout }: { m: Model; onLogout: () => void }) {
  const { set } = useUi()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  return (
    <div className="me-wrap" ref={ref}>
      <button type="button" className="me-btn" aria-expanded={open} aria-label="Mon compte" onClick={() => setOpen(!open)}>
        <span className="av av-44 av-me" title={m.me.full}>{m.me.initials}</span>
      </button>
      {open && (
        <div className="col-menu me-menu anim-pop">
          <div className="confirm-text">
            <span className="confirm-title">{m.me.full}</span>
            <span className="confirm-sub">@{m.me.handle} · {m.me.email}</span>
          </div>
          <span className="menu-sep" aria-hidden="true" />
          <EmailNotifSwitch compact />
          <span className="menu-sep" aria-hidden="true" />
          <button type="button" className="menu-item menu-item-sm" onClick={() => (setOpen(false), set({ showTeam: true }))}>
            <Icon name="team" size={15} />Mon équipe
          </button>
          <InstallApp className="menu-item menu-item-sm" onDone={() => setOpen(false)} />
          <button type="button" className="menu-item menu-item-sm t-danger" onClick={onLogout}>
            <Icon name="logout" size={15} />Se déconnecter
          </button>
        </div>
      )}
    </div>
  )
}

/* ---------- Smart quick-add ---------- */
function SmartForm({ m, a }: { m: Model; a: Actions }) {
  const { ui, set, flash } = useUi()
  const r = parse(m, ui.draft)
  const chips: { label: string; cls: string }[] = []
  if (ui.draft.trim()) {
    if (r.assignee) chips.push({ label: r.assignee === m.me.iri ? 'Pour moi' : `Pour @${m.person(r.assignee).handle}`, cls: 'chip-accent' })
    if (r.due) chips.push({ label: dueLabel(r.due), cls: 'chip-apri' })
    if (r.project) chips.push({ label: m.proj(r.project)?.name ?? '', cls: 'chip-teal' })
    if (r.prio) chips.push({ label: 'Urgent', cls: 'chip-pink' })
  }
  const sg = ui.mClosed ? null : suggestions(m, ui.draft)
  const idx = sg ? Math.min(ui.mIdx, sg.items.length - 1) : 0
  const pick = (sym: string, key: string) => set({ draft: applySuggestion(ui.draft, sym, key), mIdx: 0 })

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!sg) return
    const n = sg.items.length
    if (e.key === 'ArrowDown') (e.preventDefault(), set({ mIdx: (idx + 1) % n }))
    else if (e.key === 'ArrowUp') (e.preventDefault(), set({ mIdx: (idx - 1 + n) % n }))
    else if (e.key === 'Enter' || e.key === 'Tab') (e.preventDefault(), pick(sg.sym, sg.items[idx].key))
    else if (e.key === 'Escape') (e.preventDefault(), set({ mClosed: true }))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!r.title) return
    const navProject = m.proj(ui.nav)
    const due = r.due ?? todayIso()
    set({ draft: '', mClosed: false })
    const t = await a.createTask({
      title: r.title,
      assignee: r.assignee ?? m.me.iri,
      project: r.project ?? navProject?.iri ?? null,
      dueDate: due,
      urgent: r.prio,
    })
    if (!t) return set({ draft: ui.draft })
    const who = m.person(r.assignee)
    flash(`Tâche ajoutée${r.assignee && r.assignee !== m.me.iri ? `, confiée à @${who.handle}` : ''} · ${dueLabel(due)}`)
  }

  return (
    <form className="smart anim-rise" style={{ animationDelay: '80ms' }} onSubmit={submit}>
      <div className="smart-row">
        <Icon name="spark2" size={22} className="spark smart-spark" />
        <label htmlFor="quick-add" className="sr-only">Ajouter une tâche</label>
        <input
          id="quick-add"
          className="smart-input"
          value={ui.draft}
          onChange={(e) => set({ draft: e.target.value, justAdded: null, mClosed: false, mIdx: 0 })}
          onKeyDown={onKey}
          autoComplete="off"
          placeholder="Ajoute une tâche… ex. Relancer le traiteur demain @lea #seminaire !urgent"
        />
        <button type="submit" className="btn btn-accent btn-44 smart-submit">
          Ajouter<span aria-hidden="true" className="kbd-light">↵</span>
        </button>
      </div>
      {chips.length ? (
        <div className="smart-chips">
          <span className="smart-note">Missio a compris :</span>
          {chips.map((c) => <span key={c.cls + c.label} className={cx('chip', c.cls, 'anim-chip')}>{c.label}</span>)}
        </div>
      ) : (
        <div className="smart-hints">
          <span><strong className="t-accent">@pseudo</strong> pour attribuer</span>
          <span><strong className="t-teal">#projet</strong> pour classer</span>
          <span><strong className="t-apri">demain, lundi…</strong> pour l’échéance</span>
          <span><strong className="t-pink">!urgent</strong> pour prioriser</span>
        </div>
      )}
      {sg && (
        <div className="sugg-pop anim-pop" role="listbox" aria-label={sg.sym === '@' ? 'Attribuer à' : 'Ranger dans le projet'}>
          <span className="pop-label">{sg.sym === '@' ? 'Attribuer à' : 'Ranger dans le projet'}</span>
          {sg.items.map((it, i) => {
            const on = i === idx
            const p = 'p' in it ? it.p : null
            const pr = 'pr' in it ? it.pr : null
            return (
              <button
                key={it.key}
                type="button"
                className={cx('menu-item sugg-item', on && 'is-on')}
                role="option"
                aria-selected={on}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(sg.sym, it.key)}
              >
                {p ? <Avatar p={p} size={30} title="" className="av-sugg" /> : <span className="sugg-proj"><span style={{ background: pr!.color }} /></span>}
                <span className="sugg-text">
                  <span className="sugg-primary">{p ? '@' + p.handle : '#' + pr!.tag}</span>
                  <span className="sugg-secondary ellipsis">{p ? p.full + (p.invited ? ' · invitation envoyée' : '') : pr!.name}</span>
                </span>
                {on && <span className="kbd">↵</span>}
              </button>
            )
          })}
        </div>
      )}
    </form>
  )
}
