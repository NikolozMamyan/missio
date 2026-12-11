import { Avatar } from '../../components/Avatar'
import { Icon } from '../../components/Icon'
import { cx } from '../../lib/text'
import type { Actions } from '../actions'
import type { Model, TaskVM } from '../model'
import { useUi } from '../ui'
import type { DesktopView } from './Desktop'
import { CheckBtn, decorate, DueMeta, ProjMeta } from './task'

export function ListView({ m, a, v }: { m: Model; a: Actions; v: DesktopView }) {
  const { ui, set } = useUi()
  const delay = (i: number) => ({ animationDelay: Math.min(i * 45, 400) + 'ms' })
  // Outside a project, open tasks are grouped by project ("Sans projet" last).
  const inProject = !!m.proj(ui.nav)
  const groups: { key: string; name: string | null; color: string; tasks: TaskVM[] }[] = inProject
    ? [{ key: 'all', name: null, color: '', tasks: v.openList }]
    : [...m.projects.map((p) => ({ key: p.iri, name: p.name, color: p.color, tasks: v.openList.filter((t) => t.project === p.iri) })),
       { key: 'none', name: 'Sans projet', color: 'var(--line-strong)', tasks: v.openList.filter((t) => !m.proj(t.project)) }]
        .filter((g) => g.tasks.length)
  let n = 0

  return (
    <div className="stack-12">
      <h2 className="section-label">À faire · {v.openList.length}</h2>
      {v.openList.length ? (
        <div className="stack-8">
          {groups.map((g) => [
            g.name && (
              <h3 key={g.key + ':h'} className="list-group">
                <span className="sq9" style={{ background: g.color }} />{g.name}<span className="t-muted">{g.tasks.length}</span>
              </h3>
            ),
            ...g.tasks.map((t) => {
            const i = n++
            const d = decorate(m, t, ui.justAdded)
            return (
              <div key={t.iri} className={cx('task-row', d.isNew ? 'anim-new' : 'anim-row')} style={delay(i)}>
                <CheckBtn d={d} a={a} disabled={!m.canEdit} />
                <button type="button" className="task-main" onClick={() => set({ openId: t.iri })}>
                  <span className="task-title">{t.title}</span>
                  <span className="task-meta">
                    <ProjMeta d={d} />
                    <DueMeta d={d} />
                    {d.hasSubs && <span className="meta-item"><Icon name="subs" size={13} sw={2.2} />{d.subCount}</span>}
                  </span>
                </button>
                {d.midStage && (
                  <span className="pill pill-stage"><span className="dot7" style={{ background: d.st.color }} />{d.st.label}</span>
                )}
                {d.prioHigh && <span className="pill pill-warn"><Icon name="flag" size={12} />Urgent</span>}
                <Avatar p={d.pe} size={32} />
              </div>
            )
          }),
          ])}
        </div>
      ) : (
        <div className="empty anim-rise">
          <span className="empty-mark" aria-hidden="true"><Icon name="check" size={28} sw={2.6} /></span>
          <span className="empty-title">Tout est bouclé ici</span>
          <span className="t-muted">{m.canEdit ? 'Ajoute une tâche ci-dessus ou profite de ce moment calme.' : 'Rien à faire pour l’instant.'}</span>
        </div>
      )}
      {v.doneList.length > 0 && (
        <div className="stack-8 done-block">
          <h2 className="section-label section-label-done">Terminées · {v.doneList.length}</h2>
          {v.doneList.map((t, i) => {
            const d = decorate(m, t, ui.justAdded)
            return (
              <div key={t.iri} className="task-row is-done anim-row" style={delay(i)}>
                <CheckBtn d={d} a={a} disabled={!m.canEdit} />
                <button type="button" className="task-main task-main-done" onClick={() => set({ openId: t.iri })}>
                  <span className="task-title is-done">{t.title}</span>
                  <span className="task-meta"><ProjMeta d={d} /></span>
                </button>
                <Avatar p={d.pe} size={28} showInvited={false} className="av-faded" />
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
