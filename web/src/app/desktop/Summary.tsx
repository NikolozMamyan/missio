import { Avatar } from '../../components/Avatar'
import { Icon } from '../../components/Icon'
import { cx } from '../../lib/text'
import type { Actions } from '../actions'
import { dayStats, loadOf, useTween, workloadSuggestion } from '../derive'
import type { Model, Person } from '../model'
import { useUi } from '../ui'

const RING_C = 263.9

export function Summary({ m, a }: { m: Model; a: Actions }) {
  const { ui, set } = useUi()
  const day = dayStats(m)
  const ring = useTween((RING_C * (1 - day.pct)).toFixed(1) + 'px', RING_C + 'px')
  const dayLine = `${day.done} sur ${day.all.length} tâches bouclées.` + (day.next ? ` Prochaine : « ${day.next.title} » à ${day.next.time}.` : '')
  const sug = !ui.dismissed && m.canEdit ? workloadSuggestion(m) : null
  const loads = m.people.filter((p) => p.role !== 'guest').map((p) => ({ p, n: loadOf(m, p) }))
  const maxN = Math.max(1, ...loads.map((l) => l.n))

  return (
    <aside aria-label="Résumé" className="summary">
      <div className="card day-card anim-rise" style={{ animationDelay: '120ms' }}>
        <div className="ring-wrap">
          <svg width="104" height="104" viewBox="0 0 104 104" aria-hidden="true" className="ring-svg">
            <circle className="ring-track" cx="52" cy="52" r="42" fill="none" strokeWidth="11" />
            <circle className="ring" cx="52" cy="52" r="42" fill="none" strokeWidth="11" strokeLinecap="round" strokeDasharray="263.9" style={{ strokeDashoffset: ring }} />
          </svg>
          <span className="ring-label">{Math.round(day.pct * 100)}%</span>
        </div>
        <div className="stack-4 min0">
          <h2 className="card-title">Ta journée</h2>
          <p className="card-text">{dayLine}</p>
        </div>
      </div>

      {sug && (
        <div className="hero-card anim-rise" style={{ animationDelay: '180ms' }}>
          <span className="hero-kicker"><Icon name="spark" size={16} className="spark" />Suggestion intelligente</span>
          <p className="hero-text">
            {sug.busy.p.name} a {sug.busy.n} tâches ouvertes, {sug.light.p.name}{sug.light.n === 0 ? ' n’en a aucune.' : ` seulement ${sug.light.n}.`}{' '}
            <strong>Confier « {sug.movable.title} » à @{sug.light.p.handle} ?</strong>
          </p>
          <div className="wrap-8">
            <button type="button" className="btn btn-white btn-40" onClick={() => void a.assign(sug.movable, sug.light.p, true)}>Confier à {sug.light.p.name}</button>
            <button type="button" className="btn btn-hero-ghost btn-40" onClick={() => set({ dismissed: true })}>Plus tard</button>
          </div>
        </div>
      )}

      <div className="card stack-14 anim-rise" style={{ animationDelay: '240ms' }}>
        <div className="card-head">
          <h2 className="card-title">Charge de l’équipe</h2>
          <span className="hint-xs-12">tâches ouvertes</span>
        </div>
        {loads.map((l) => <LoadRow key={l.p.iri} p={l.p} n={l.n} max={maxN} />)}
      </div>
    </aside>
  )
}

function LoadRow({ p, n, max }: { p: Person; n: number; max: number }) {
  const width = useTween(Math.round((n / max) * 100) + '%', '0%')
  return (
    <div className="load-row">
      <Avatar p={p} size={28} title={p.full} />
      <span className="load-name ellipsis">{p.isMe ? 'Moi' : p.name}</span>
      {p.invited ? (
        <span className="grow t-accent fs-12">Invitation envoyée</span>
      ) : (
        <span className="track grow"><span className={cx('bar', n >= 3 && 'is-hot')} style={{ width }} /></span>
      )}
      <span className="load-n">{n}</span>
    </div>
  )
}
