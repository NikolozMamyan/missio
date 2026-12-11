import { Icon, Tick } from '../../components/Icon'
import { dueLabel } from '../../lib/dates'
import { cx } from '../../lib/text'
import type { Actions } from '../actions'
import { isLate } from '../derive'
import type { Model, TaskVM } from '../model'

/** Display values of a task (the mockup's `decorate`). */
export function decorate(m: Model, t: TaskVM, justAdded: string | null) {
  const pr = m.proj(t.project)
  const st = m.stage(t.stage)
  const done = !m.isOpen(t)
  const late = isLate(m, t)
  return {
    t,
    pe: m.person(t.assignee),
    st,
    done,
    prioHigh: t.prio && !done,
    midStage: !done && t.stage !== m.firstStageOf(t.project)?.iri,
    projName: pr ? pr.name : 'Sans projet',
    projColor: pr ? pr.color : 'var(--check)',
    dueLabel: (late ? 'En retard · ' : '') + dueLabel(t.due) + (t.time ? ' · ' + t.time : ''),
    dueToday: !done && !!t.due && (late || dueLabel(t.due) === 'Aujourd’hui'),
    hasSubs: t.subs.length > 0,
    subCount: `${t.subs.filter((s) => s.done).length}/${t.subs.length}`,
    isNew: t.iri === justAdded,
  }
}

export type Decorated = ReturnType<typeof decorate>

export function CheckBtn({ d, a, disabled }: { d: Decorated; a: Actions; disabled?: boolean }) {
  return (
    <button
      type="button"
      className={cx('chk', d.done && 'is-done chk-pop')}
      disabled={disabled}
      onClick={() => void a.toggle(d.t)}
      aria-label={(d.done ? 'Rouvrir : ' : 'Terminer : ') + d.t.title}
    >
      {d.done && <Tick size={14} />}
    </button>
  )
}

export const DueMeta = ({ d }: { d: Decorated }) => (
  <span className={cx('meta-due', d.dueToday && 'is-due')}>
    <Icon name="cal" size={13} sw={2.2} />
    {d.dueLabel}
  </span>
)

export const ProjMeta = ({ d }: { d: Decorated }) => (
  <span className="meta-proj">
    <span className="sq8" style={{ background: d.projColor }} />
    {d.projName}
  </span>
)
