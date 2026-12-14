import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { ApiActivity } from '../../api/types'
import { Avatar } from '../../components/Avatar'
import { Icon, Tick, type IconName } from '../../components/Icon'
import { addDays, ago, dueLabel, nextWeekday, todayIso } from '../../lib/dates'
import { cx, dateStr, hello, pl } from '../../lib/text'
import type { Actions } from '../actions'
import { dayStats, isLate, isOfDay, useTween, workloadSuggestion } from '../derive'
import { fetchList, K, type Model, type Proj, type TaskVM } from '../model'
import { parse } from '../parse'
import { InviteDialog, ROLES } from '../shared/InviteDialog'
import { TeamPanel } from '../shared/TeamPanel'
import { Toast } from '../shared/Toast'
import { useUi, type Theme } from '../ui'
import { PROJECT_PALETTE, tagFor } from '../desktop/NewProjectModal'
import { EmailNotifSwitch, InstallApp } from '../shared/Prefs'
import { ProjectMembers } from '../shared/ProjectMembers'
import { Drawer } from '../desktop/Drawer'

interface Props {
  m: Model
  a: Actions
  onLogout: () => void
}

export function Mobile({ m, a, onLogout }: Props) {
  const { ui, set } = useUi()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (ui.openId) set({ openId: null })
      else if (ui.showInvite) set({ showInvite: false })
      else if (ui.membersOf) set({ membersOf: null })
      else if (ui.sheet) set({ sheet: false })
      else if (ui.mPicker) set({ mPicker: false })
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [ui.openId, ui.showInvite, ui.membersOf, ui.sheet, ui.mPicker, set])

  let screen: ReactNode
  if (ui.mScreen === 'project') screen = <ProjectScreen m={m} a={a} />
  else if (ui.mScreen === 'team') screen = <TeamPanel m={m} a={a} variant="screen" />
  else if (ui.mScreen === 'profile') screen = <ProfileScreen m={m} onLogout={onLogout} />
  else screen = <TodayScreen m={m} a={a} />

  return (
    <div className="m-app">
      {screen}
      <BottomNav />
      {ui.sheet && <NewTaskSheet m={m} a={a} />}
      {ui.mPicker && <PickerSheet m={m} a={a} />}
      {ui.showInvite && <InviteDialog m={m} a={a} variant="sheet" />}
      {ui.membersOf && m.proj(ui.membersOf) && <ProjectMembers m={m} a={a} pr={m.proj(ui.membersOf)!} variant="sheet" />}
      {ui.openId && <Drawer key={ui.openId} m={m} a={a} />}
      <Toast variant="mobile" />
    </div>
  )
}

/* ---------- Shared bits ---------- */
function ThemeButton() {
  const { ui, set, flash } = useUi()
  const names: Record<Theme, string> = { auto: 'automatique', light: 'clair', dark: 'sombre' }
  const icon: IconName = ui.theme === 'dark' ? 'moon' : ui.theme === 'light' ? 'sun' : 'auto'
  const cycle = () => {
    const order: Theme[] = ['auto', 'light', 'dark']
    const nx = order[(order.indexOf(ui.theme) + 1) % 3]
    set({ theme: nx })
    flash('Thème : ' + names[nx])
  }
  return (
    <button type="button" className="m-icon-btn" onClick={cycle} aria-label={`Thème : ${names[ui.theme]} (changer)`} title={`Thème : ${names[ui.theme]} (changer)`}>
      <Icon key={ui.theme} name={icon} size={20} className="anim-chip" />
    </button>
  )
}

function MCheck({ t, done, size, onClick, disabled }: { t: TaskVM; done: boolean; size: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="m-chk" disabled={disabled} onClick={onClick} aria-label={(done ? 'Rouvrir : ' : 'Terminer : ') + t.title}>
      <span className={cx('m-chk-box', 'm-chk-' + size, done && 'is-done chk-pop')}>{done && <Tick size={size - 13} />}</span>
    </button>
  )
}

const delay = (i: number, max: number) => ({ animationDelay: Math.min(i * 50, max) + 'ms' })

/* ---------- Today ---------- */
function TodayScreen({ m, a }: { m: Model; a: Actions }) {
  const { ui, set } = useUi()
  const open = m.isOpen
  const mine = (t: TaskVM) => t.assignee === m.me.iri
  const list = m.tasks.filter((t) => (ui.mFilter === 'all' ? true : ui.mFilter === 'mine' ? mine(t) : !mine(t)))
  const doing = (t: TaskVM) => t.stage !== m.firstStageOf(t.project)?.iri
  const todayOpen = list.filter((t) => open(t) && isOfDay(m, t)).sort((x, y) => Number(y.prio) - Number(x.prio) || Number(doing(y)) - Number(doing(x)))
  const later = list.filter((t) => open(t) && !isOfDay(m, t)).sort((x, y) => (x.due ?? '9999').localeCompare(y.due ?? '9999'))
  const done = list.filter((t) => !open(t) && isOfDay(m, t))
  const day = dayStats(m)
  const ring = useTween((226.2 * (1 - day.pct)).toFixed(1) + 'px', '226.2px')
  const sug = !ui.dismissed && m.canEdit ? workloadSuggestion(m) : null
  const filters: [UiFilter, string][] = [['all', 'Tout'], ['mine', 'Pour moi'], ['team', 'Équipe']]
  const fIdx = filters.findIndex((f) => f[0] === ui.mFilter)
  const ind = useTween(`translateX(${fIdx * 100}%)`, 'translateX(0%)')
  const chev = useTween(ui.mShowDone ? 'rotate(180deg)' : 'rotate(0deg)', 'rotate(0deg)')
  const toggle = (t: TaskVM) => void a.toggle(t, 'm')

  return (
    <>
      <div className="m-scroll m-scroll-today">
        <header className="m-hdr anim-rise">
          <button type="button" className="me-btn" onClick={() => set({ mScreen: 'profile' })} aria-label="Mon profil">
            <span className="av av-46 av-me" title={m.me.full}>{m.me.initials}</span>
          </button>
          <div className="m-hdr-text">
            <span className="t-muted fs-13">{dateStr()}</span>
            <h1 className="m-h1">{hello()} {m.me.name}</h1>
          </div>
          <ThemeButton />
        </header>

        <div className="m-hero anim-rise" style={{ animationDelay: '60ms' }}>
          <div aria-hidden="true" className="m-hero-dots" />
          <div className="m-ring">
            <svg width="92" height="92" viewBox="0 0 92 92" aria-hidden="true" className="ring-svg">
              <circle className="m-ring-track" cx="46" cy="46" r="36" fill="none" strokeWidth="10" />
              <circle className="ring m-ring-bar" cx="46" cy="46" r="36" fill="none" strokeWidth="10" strokeLinecap="round" strokeDasharray="226.2" style={{ strokeDashoffset: ring }} />
            </svg>
            <span className="ring-label m-ring-label">{Math.round(day.pct * 100)}%</span>
          </div>
          <div className="m-hero-text">
            <span className="hero-kicker fs-12">Ta journée</span>
            <span className="m-hero-title">{day.done} sur {day.all.length} tâches bouclées</span>
            {day.next && <span className="m-hero-next">Prochaine · {day.next.title} · {day.next.time}</span>}
          </div>
        </div>

        {sug && (
          <div className="m-sug anim-rise" style={{ animationDelay: '120ms' }}>
            <span className="m-sug-mark" aria-hidden="true"><Icon name="spark" size={20} className="spark" /></span>
            <div className="m-sug-body">
              <p className="m-sug-text">
                {sug.busy.p.name} a {sug.busy.n} tâches ouvertes, {sug.light.p.name}{sug.light.n === 0 ? ' aucune.' : ` ${sug.light.n}.`}{' '}
                <strong>Confier « {sug.movable.title} » à {sug.light.p.name} ?</strong>
              </p>
              <div className="row-8">
                <button type="button" className="btn btn-accent btn-44 fs-135" onClick={() => void a.assign(sug.movable, sug.light.p)}>Confier à {sug.light.p.name}</button>
                <button type="button" className="btn btn-outline btn-44 fs-135 t-ink2" onClick={() => set({ dismissed: true })}>Plus tard</button>
              </div>
            </div>
          </div>
        )}

        <div role="group" aria-label="Filtrer" className="m-seg m-seg-3">
          <span className="m-seg-ind" aria-hidden="true" style={{ transform: ind }} />
          {filters.map(([id, label]) => (
            <button key={id} type="button" className={cx('m-seg-btn', ui.mFilter === id && 'is-on')} aria-pressed={ui.mFilter === id} onClick={() => set({ mFilter: id })}>{label}</button>
          ))}
        </div>

        <section aria-label="Aujourd’hui" className="stack-10">
          <h2 className="section-label pl4">Aujourd’hui · {todayOpen.length}</h2>
          {todayOpen.map((t, i) => {
            const pr = m.proj(t.project)
            const late = isLate(m, t)
            return (
              <div key={t.iri} className={cx('m-card', t.iri === ui.justAdded ? 'anim-new' : 'anim-row')} style={delay(i, 400)}>
                <MCheck t={t} done={false} size={28} onClick={() => toggle(t)} disabled={!m.canEdit} />
                <div className="m-card-body m-card-open" role="button" tabIndex={0} onClick={() => set({ openId: t.iri })} onKeyDown={(e) => e.key === 'Enter' && set({ openId: t.iri })}>
                  <span className="m-card-title">{t.title}</span>
                  <span className="m-meta">
                    <span className="meta-proj"><span className="sq8" style={{ background: pr ? pr.color : 'var(--check)' }} />{pr ? pr.name : 'Sans projet'}</span>
                    {late && <span className="t-due fw600">En retard · {dueLabel(t.due)}</span>}
                    {t.time && <span className={cx('m-time', t.prio && 'is-due')}><Icon name="clock" size={12} sw={2.4} />{t.time}</span>}
                    {doing(t) && <span className="t-accent fw600">{m.stage(t.stage).label}</span>}
                    {t.prio && <span className="t-warn fw600">Urgent</span>}
                  </span>
                </div>
                <Avatar p={m.person(t.assignee)} size={32} title={m.person(t.assignee).full} showInvited={false} />
              </div>
            )
          })}
          {!todayOpen.length && <div className="m-empty anim-rise">Rien d’ouvert ici. Bravo !</div>}
        </section>

        {later.length > 0 && (
          <section aria-label="À venir" className="stack-10">
            <h2 className="section-label pl4">À venir · {later.length}</h2>
            {later.map((t, i) => {
              const pr = m.proj(t.project)
              return (
                <div key={t.iri} className={cx('m-card m-card-soft', t.iri === ui.justAdded ? 'anim-new' : 'anim-row')} style={delay(i, 400)}>
                  <MCheck t={t} done={false} size={26} onClick={() => toggle(t)} disabled={!m.canEdit} />
                  <div className="m-card-body m-gap4 m-card-open" role="button" tabIndex={0} onClick={() => set({ openId: t.iri })} onKeyDown={(e) => e.key === 'Enter' && set({ openId: t.iri })}>
                    <span className="m-card-title fs-145">{t.title}</span>
                    <span className="t-muted fs-125">{dueLabel(t.due)} · {pr ? pr.name : 'Sans projet'}</span>
                  </div>
                  <Avatar p={m.person(t.assignee)} size={30} title={m.person(t.assignee).full} showInvited={false} />
                </div>
              )
            })}
          </section>
        )}

        {done.length > 0 && (
          <section aria-label="Terminées" className="stack-10">
            <button type="button" className="m-done-toggle" onClick={() => set({ mShowDone: !ui.mShowDone })} aria-expanded={ui.mShowDone}>
              Terminées · {done.length}
              <svg className="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: chev }}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
            {ui.mShowDone && done.map((t, i) => (
              <div key={t.iri} className="m-card m-card-soft m-card-done anim-row" style={delay(i, 400)}>
                <MCheck t={t} done size={26} onClick={() => toggle(t)} disabled={!m.canEdit} />
                <span className="m-done-title">{t.title}</span>
                <Avatar p={m.person(t.assignee)} size={28} title={m.person(t.assignee).full} showInvited={false} className="av-faded" />
              </div>
            ))}
          </section>
        )}
      </div>
      {m.canEdit && (
        <button type="button" className="m-fab" onClick={() => set({ sheet: true })} aria-label="Nouvelle tâche">
          <Icon name="plus" size={26} sw={2.4} />
        </button>
      )}
    </>
  )
}

type UiFilter = 'all' | 'mine' | 'team'

/* ---------- New task sheet ---------- */
function NewTaskSheet({ m, a }: { m: Model; a: Actions }) {
  const { ui, set, flash } = useUi()
  const r = parse(m, ui.mDraft)
  const today = todayIso()
  const due = ui.sDue !== undefined ? ui.sDue : r.due ?? today
  const who = ui.sWho ?? r.assignee ?? m.me.iri
  const proj = ui.sProj !== null ? ui.sProj || null : r.project
  const prio = ui.sPrio !== null ? ui.sPrio : r.prio
  const knob = useTween(prio ? 'translateX(20px)' : 'translateX(0px)', 'translateX(0px)')
  const track = useTween(prio ? '#E07B2E' : 'var(--line-strong)', 'var(--line-strong)')

  const chips: { label: string; cls: string }[] = []
  if (ui.mDraft.trim()) {
    if (r.assignee) chips.push({ label: r.assignee === m.me.iri ? 'Pour moi' : `Pour @${m.person(r.assignee).handle}`, cls: 'chip-accent' })
    if (r.due) chips.push({ label: dueLabel(r.due), cls: 'chip-apri' })
    if (r.project) chips.push({ label: m.proj(r.project)?.name ?? '', cls: 'chip-teal' })
    if (r.prio) chips.push({ label: 'Urgent', cls: 'chip-pink' })
  }
  const whenOpts: { iso: string | null; label: string }[] = []
  for (const o of [
    { iso: today, label: 'Aujourd’hui' },
    { iso: addDays(today, 1), label: 'Demain' },
    { iso: nextWeekday(1), label: 'Lundi' },
    { iso: addDays(today, 7), label: 'Semaine prochaine' },
    { iso: null, label: 'Sans date' },
  ]) if (!whenOpts.some((x) => x.iso === o.iso)) whenOpts.push(o)
  if (!whenOpts.some((x) => x.iso === due)) whenOpts.push({ iso: due, label: dueLabel(due) })

  const reset = { sheet: false, mDraft: '', sDue: undefined, sWho: null, sProj: null, sPrio: null }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!r.title) return
    const t = await a.createTask({ title: r.title, project: proj, assignee: who, dueDate: due, urgent: prio })
    if (!t) return
    set(reset)
    flash(who === m.me.iri ? `Ajoutée · ${dueLabel(due)}` : `Envoyée à @${m.person(who).handle} · ${dueLabel(due)}`)
  }

  return (
    <>
      <button type="button" className="scrim scrim-m anim-fade" onClick={() => set({ sheet: false })} aria-label="Fermer" />
      <form className="m-sheet anim-sheet" onSubmit={submit} aria-label="Nouvelle tâche">
        <span aria-hidden="true" className="m-grabber" />
        <div className="m-sheet-head">
          <h2 className="m-sheet-title">Nouvelle tâche</h2>
          <button type="button" className="m-icon-btn m-icon-btn-plain" onClick={() => set({ sheet: false })} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
        </div>
        <div className="stack-10">
          <label htmlFor="m-draft" className="sr-only">Que faut-il faire ?</label>
          <div className="m-draft-field">
            <Icon name="spark" size={20} className="spark smart-spark" />
            <input id="m-draft" className="m-draft-input" value={ui.mDraft} onChange={(e) => set({ mDraft: e.target.value })} autoComplete="off" autoFocus placeholder="ex. Appeler l’imprimeur demain @karim" />
          </div>
          {chips.length > 0 && (
            <div className="m-chips">
              <span className="t-muted fs-12">Compris :</span>
              {chips.map((c) => <span key={c.cls + c.label} className={cx('chip chip-sm anim-chip', c.cls)}>{c.label}</span>)}
            </div>
          )}
        </div>
        <div className="stack-10">
          <span className="label-13">Quand ?</span>
          <div className="wrap-8">
            {whenOpts.map((w) => (
              <button key={w.label} type="button" className={cx('pill-choice', due === w.iso && 'is-on')} aria-pressed={due === w.iso} onClick={() => set({ sDue: w.iso })}>{w.label}</button>
            ))}
          </div>
        </div>
        <div className="stack-10">
          <span className="label-13">Pour qui ?</span>
          <div className="m-who hscroll-none">
            {m.people.filter((p) => proj || !p.external || who === p.iri).map((p) => (
              <button key={p.iri} type="button" className={cx('m-who-btn', who === p.iri && 'is-on')} aria-pressed={who === p.iri} onClick={() => set({ sWho: p.iri })}>
                <Avatar p={p} size={46} title="" showInvited={false} />
                <span className="m-who-name">{p.isMe ? 'Moi' : p.name}</span>
              </button>
            ))}
          </div>
        </div>
        {m.projects.length > 0 && (
          <div className="stack-10">
            <span className="label-13">Projet</span>
            <div className="wrap-8">
              {m.projects.map((p) => (
                <button key={p.iri} type="button" className={cx('proj-pill proj-pill-m', proj === p.iri && 'is-on')} aria-pressed={proj === p.iri} onClick={() => set({ sProj: proj === p.iri ? '' : p.iri })}>
                  <span className="sq9" style={{ background: p.color }} />{p.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" className="m-toggle-row" onClick={() => set({ sPrio: !prio })} aria-pressed={prio}>
          <span className="stack-2"><span className="fs-14 fw600">Urgent</span><span className="t-muted fs-12">Remonte en haut de la liste de la personne</span></span>
          <span className="switch-track" style={{ background: track }}><span className="switch-knob" style={{ transform: knob }} /></span>
        </button>
        <button type="submit" className="btn btn-accent m-submit" style={r.title ? undefined : { opacity: 0.45 }}>
          {who === m.me.iri ? 'Ajouter la tâche' : `Envoyer à ${m.person(who).name}`}
        </button>
      </form>
    </>
  )
}

/* ---------- Project ---------- */
function ProjectScreen({ m, a }: { m: Model; a: Actions }) {
  const { ui, set } = useUi()
  const pr = m.proj(ui.mProject) ?? m.projects[0]
  if (!pr) {
    return (
      <div className="m-scroll m-scroll-project">
        <div className="m-topbar">
          <span className="m-h1 m-h1-sm">Projets</span>
          <ThemeButton />
        </div>
        <div className="m-empty">Aucun projet commun pour l’instant.</div>
        {m.canEdit && (
          <button type="button" className="btn btn-accent m-submit" onClick={() => set({ mPicker: true })}>
            <Icon name="plus" size={18} sw={2.4} />Créer un projet
          </button>
        )}
      </div>
    )
  }
  return <ProjectDetail key={pr.iri} m={m} a={a} pr={pr} />
}

function ProjectDetail({ m, a, pr }: { m: Model; a: Actions; pr: Proj }) {
  const { ui, set, flash } = useUi()
  const tasks = m.tasks.filter((t) => t.project === pr.iri)
  const total = tasks.length
  const doneN = tasks.filter((t) => !m.isOpen(t)).length
  const pct = total ? doneN / total : 0
  const members = pr.members.map(m.person)
  const active = members.filter((p) => !p.invited).length
  const pendingN = members.length - active
  const isTasks = ui.mTab === 'tasks'
  const bar = useTween(Math.round(pct * 100) + '%', '0%')
  const seg = useTween(isTasks ? 'translateX(0%)' : 'translateX(100%)', 'translateX(0%)')
  const activity = useQuery({
    queryKey: K.activities(pr.iri),
    queryFn: () => fetchList<ApiActivity>('/activities?project=' + encodeURIComponent(pr.iri)),
    refetchInterval: 20_000,
    enabled: !isTasks,
  })

  const sections = m.sections.filter((s) => s.project === pr.iri).sort((x, y) => x.position - y.position)
  const known = new Set(sections.map((s) => s.iri))
  const ungrouped = tasks.filter((t) => !t.section || !known.has(t.section))
  const groups = [...(ungrouped.length || !sections.length ? [{ iri: '_', name: 'Tâches' }] : []), ...sections.map((s) => ({ iri: s.iri, name: s.name }))]

  const submitAdd = async (e: FormEvent, gid: string) => {
    e.preventDefault()
    const r = parse(m, ui.addDraft)
    if (!r.title) return
    const who = r.assignee ?? m.me.iri
    const t = await a.createTask({ title: r.title, project: pr.iri, section: gid === '_' ? null : gid, assignee: who, dueDate: r.due, urgent: r.prio })
    if (!t) return
    set({ addDraft: '', addingIn: null })
    flash(who === m.me.iri ? 'Tâche ajoutée au projet' : `Ajoutée et confiée à @${m.person(who).handle}`)
  }
  const submitGroup = async (e: FormEvent) => {
    e.preventDefault()
    const name = ui.groupDraft.trim()
    if (!name) return
    const s = await a.createSection(pr.iri, name)
    if (!s) return
    set({ addingGroup: false, groupDraft: '', addingIn: s['@id'], addDraft: '' })
    flash(`Section « ${name} » créée`)
  }

  return (
    <div className="m-scroll m-scroll-project">
      <div className="m-topbar">
        <button type="button" className="m-icon-btn m-icon-btn-44" onClick={() => set({ mScreen: 'today' })} aria-label="Retour à Aujourd’hui"><Icon name="back" size={20} sw={2.2} /></button>
        <span className="t-muted fs-13 fw600">Projet commun</span>
        <div className="row-8">
          <ThemeButton />
          <button type="button" className="m-icon-btn m-icon-btn-44" onClick={() => set({ mPicker: true })} aria-label="Changer de projet"><Icon name="dots" size={20} /></button>
        </div>
      </div>
      <header className="stack-14 anim-rise">
        <div className="row-14">
          <span aria-hidden="true" className="m-proj-mark float" style={{ background: pr.color }}><Icon name="peak" size={28} /></span>
          <div className="stack-4 min0">
            <h1 className="m-h1 m-h1-lg">{pr.name}</h1>
            <span className="t-muted fs-13">{pl(active, 'membre', 'membres')}{pendingN ? ` · ${pendingN} en attente` : ''} · {pl(total - doneN, 'tâche ouverte', 'tâches ouvertes')}</span>
          </div>
        </div>
        <div className="m-members-row">
          <button type="button" className="av-stack av-stack-10 m-members members-open" onClick={() => set({ membersOf: pr.iri })} aria-label="Voir les membres du projet">
            {members.map((p) => <Avatar key={p.iri} p={p} size={36} />)}
          </button>
          {m.canEdit && (
            <button type="button" className="btn btn-inv btn-44 m-invite-btn" onClick={() => set({ showInvite: true, inviteProjects: [pr.iri] })}>
              <Icon name="mail" size={17} />Inviter
            </button>
          )}
        </div>
      </header>
      <div className="m-progress anim-rise" style={{ animationDelay: '80ms' }}>
        <div className="card-head"><span className="fs-14 fw600">Avancement</span><span className="m-progress-pct">{Math.round(pct * 100)}%</span></div>
        <span className="track track-10"><span className="bar bar-accent" style={{ width: bar }} /></span>
        <span className="t-muted fs-13">{doneN} sur {total} tâches bouclées</span>
      </div>
      <div role="group" aria-label="Sections du projet" className="m-seg m-seg-2">
        <span className="m-seg-ind" aria-hidden="true" style={{ transform: seg }} />
        <button type="button" className={cx('m-seg-btn', isTasks && 'is-on')} aria-pressed={isTasks} onClick={() => set({ mTab: 'tasks' })}>Tâches</button>
        <button type="button" className={cx('m-seg-btn', !isTasks && 'is-on')} aria-pressed={!isTasks} onClick={() => set({ mTab: 'activity' })}>Activité</button>
      </div>

      {isTasks ? (
        <div className="stack-22">
          {groups.map((g) => {
            const list = tasks
              .filter((t) => (g.iri === '_' ? !t.section || !known.has(t.section) : t.section === g.iri))
              .sort((x, y) => Number(!m.isOpen(x)) - Number(!m.isOpen(y)))
            const adding = ui.addingIn === g.iri
            return (
              <section key={g.iri} className="stack-10">
                <div className="m-group-head">
                  <h2 className="section-label">{g.name} · {list.filter(m.isOpen).length}/{list.length}</h2>
                  {m.canEdit && (
                    <button type="button" className="m-icon-btn m-icon-btn-ghost" onClick={() => set({ addingIn: adding ? null : g.iri, addDraft: '' })} aria-label={`Ajouter une tâche dans ${g.name}`}>
                      <Icon name="plus" size={18} sw={2.2} />
                    </button>
                  )}
                </div>
                {adding && (
                  <form className="m-inline-form anim-chip" onSubmit={(e) => void submitAdd(e, g.iri)}>
                    <label htmlFor={'add-' + g.iri} className="sr-only">Nouvelle tâche</label>
                    <input id={'add-' + g.iri} className="m-inline-input" value={ui.addDraft} onChange={(e) => set({ addDraft: e.target.value })} autoComplete="off" autoFocus placeholder="Nouvelle tâche… @pseudo pour attribuer" />
                    <button type="submit" className="btn btn-accent btn-44">Ajouter</button>
                  </form>
                )}
                {list.map((t, i) => {
                  const pe = m.person(t.assignee)
                  const done = !m.isOpen(t)
                  const today = !!t.due && t.due <= todayIso()
                  return (
                    <div key={t.iri} className={cx('m-card m-card-p', done && 'm-card-soft', t.iri === ui.justAdded ? 'anim-new' : 'anim-row')} style={delay(i, 300)}>
                      <MCheck t={t} done={done} size={26} onClick={() => void a.toggle(t, 'p')} disabled={!m.canEdit} />
                      <div className="m-card-body m-gap4 m-card-open" role="button" tabIndex={0} onClick={() => set({ openId: t.iri })} onKeyDown={(e) => e.key === 'Enter' && set({ openId: t.iri })}>
                        <span className={cx('m-card-title fs-145', done && 'is-done')}>{t.title}</span>
                        <span className="m-meta">
                          <span className={today && !done ? 't-due' : undefined}>{done ? 'Terminée' : dueLabel(t.due) + (t.time ? ' · ' + t.time : '')}</span>
                          {!done && t.stage !== m.firstStageOf(t.project)?.iri && <span className="t-accent fw600">{m.stage(t.stage).label}</span>}
                          {t.prio && !done && <span className="t-warn fw600">Urgent</span>}
                        </span>
                      </div>
                      <Avatar p={pe} size={32} className={done ? 'av-faded-7' : undefined} />
                    </div>
                  )
                })}
              </section>
            )
          })}
          {m.canEdit && (ui.addingGroup ? (
            <form className="m-inline-form anim-chip" onSubmit={(e) => void submitGroup(e)}>
              <label htmlFor="new-group" className="sr-only">Nom de la section</label>
              <input id="new-group" className="m-inline-input" value={ui.groupDraft} onChange={(e) => set({ groupDraft: e.target.value })} autoComplete="off" autoFocus placeholder="ex. Communication, Budget…" />
              <button type="submit" className="btn btn-accent btn-44">Créer</button>
            </form>
          ) : (
            <button type="button" className="ghost m-ghost" onClick={() => set({ addingGroup: true, groupDraft: '' })}>
              <Icon name="plus" size={16} sw={2.4} />Nouvelle section
            </button>
          ))}
        </div>
      ) : activity.data?.length ? (
        <ol className="m-activity">
          {activity.data.map((act, i, all) => {
            const p = m.person(act.actor)
            return (
              <li key={act['@id']} className="m-act anim-rise" style={{ animationDelay: Math.min(i * 60, 360) + 'ms' }}>
                <div className="m-act-rail">
                  <Avatar p={p} size={36} title={p.full} showInvited={false} />
                  <span className="m-act-line" style={i === all.length - 1 ? { opacity: 0 } : undefined} />
                </div>
                <div className="m-act-body">
                  <span className="m-act-text"><strong>{p.isMe ? 'Toi' : p.name}</strong> {act.text}</span>
                  {act.quote && <span className="m-act-quote">« {act.quote} »</span>}
                  <span className="t-muted fs-12">{ago(act.createdAt)}</span>
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="m-empty">{activity.isPending ? 'Chargement…' : 'Pas encore d’activité sur ce projet.'}</div>
      )}
    </div>
  )
}

/* ---------- Project picker ---------- */
function PickerSheet({ m, a }: { m: Model; a: Actions }) {
  const { ui, set, flash } = useUi()
  const [name, setName] = useState('')
  const current = m.proj(ui.mProject) ?? m.projects[0]

  const create = async (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    const color = PROJECT_PALETTE[m.projects.length % PROJECT_PALETTE.length]
    const p = await a.createProject(n, color, [m.me.iri], tagFor(m, n))
    if (!p) return
    set({ mProject: p['@id'], mPicker: false, mScreen: 'project', mTab: 'tasks' })
    flash(`Projet « ${n} » créé · écris #${p.tag} pour y ranger une tâche`)
  }

  return (
    <>
      <button type="button" className="scrim scrim-m anim-fade" onClick={() => set({ mPicker: false })} aria-label="Fermer" />
      <div className="m-sheet anim-sheet" role="dialog" aria-label="Changer de projet">
        <span aria-hidden="true" className="m-grabber" />
        <div className="m-sheet-head">
          <h2 className="m-sheet-title">Projets communs</h2>
          <button type="button" className="m-icon-btn m-icon-btn-plain" onClick={() => set({ mPicker: false })} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
        </div>
        <div className="stack-8">
          {m.projects.map((p) => {
            const n = m.tasks.filter((t) => t.project === p.iri && m.isOpen(t)).length
            const on = p.iri === current?.iri
            return (
              <button key={p.iri} type="button" className={cx('m-pick', on && 'is-on')} aria-current={on || undefined} onClick={() => set({ mProject: p.iri, mPicker: false, addingIn: null, addingGroup: false, mScreen: 'project' })}>
                <span className="proj-sq" style={{ background: p.color }} />
                <span className="grow ellipsis">{p.name}</span>
                <span className="nav-count">{n}</span>
              </button>
            )
          })}
        </div>
        {m.canEdit && (
          <form className="m-inline-form" onSubmit={(e) => void create(e)}>
            <label htmlFor="new-project" className="sr-only">Nom du nouveau projet</label>
            <input id="new-project" className="m-inline-input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" placeholder="Nouveau projet…" />
            <button type="submit" className="btn btn-accent btn-44">Créer</button>
          </form>
        )}
      </div>
    </>
  )
}

/* ---------- Profile ---------- */
function ProfileScreen({ m, onLogout }: { m: Model; onLogout: () => void }) {
  const { ui, set } = useUi()
  const themes: [Theme, IconName, string][] = [['auto', 'monitor', 'Auto'], ['light', 'sun', 'Clair'], ['dark', 'moon', 'Sombre']]
  return (
    <div className="m-scroll m-scroll-project">
      <div className="m-topbar">
        <span className="m-h1 m-h1-sm">Profil</span>
      </div>
      <div className="m-progress anim-rise">
        <div className="row-14">
          <span className="av av-46 av-me">{m.me.initials}</span>
          <div className="stack-4 min0">
            <span className="fs-14 fw600">{m.me.full}</span>
            <span className="t-muted fs-13 ellipsis">@{m.me.handle} · {ROLES.find((r) => r.id === m.me.role)?.label}</span>
            <span className="t-muted fs-13 ellipsis">{m.me.email}</span>
          </div>
        </div>
      </div>
      <div className="stack-10">
        <span className="label-13">Apparence</span>
        <div role="group" aria-label="Thème" className="seg theme-seg">
          {themes.map(([id, icon, label]) => (
            <button key={id} type="button" className={cx('seg-btn theme-btn', ui.theme === id && 'is-on')} aria-pressed={ui.theme === id} onClick={() => set({ theme: id })}>
              <Icon name={icon} size={14} sw={2.2} />{label}
            </button>
          ))}
        </div>
      </div>
      <div className="stack-10">
        <span className="label-13">Notifications</span>
        <EmailNotifSwitch />
      </div>
      <InstallApp className="btn btn-outline m-submit" />
      <button type="button" className="btn btn-outline m-submit t-danger" onClick={onLogout}>
        <Icon name="logout" size={18} />Se déconnecter
      </button>
    </div>
  )
}

/* ---------- Bottom navigation ---------- */
function BottomNav() {
  const { ui, set } = useUi()
  const item = (screen: typeof ui.mScreen, icon: IconName, label: string) => {
    const on = ui.mScreen === screen
    return (
      <button type="button" className={cx('m-nav-item', on && 'is-on')} aria-current={on ? 'page' : undefined} onClick={() => set({ mScreen: screen, sheet: false, mPicker: false })}>
        <span className="m-nav-pill"><Icon name={icon} size={20} sw={on ? 2.2 : 2} /></span>
        {label}
      </button>
    )
  }
  return (
    <nav aria-label="Navigation principale" className="m-nav">
      {item('today', 'sun', 'Aujourd’hui')}
      {item('project', 'grid', 'Projets')}
      {item('team', 'team', 'Équipe')}
      {item('profile', 'user', 'Profil')}
    </nav>
  )
}
