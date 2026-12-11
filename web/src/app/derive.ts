import { useEffect, useState } from 'react'
import { todayIso } from '../lib/dates'
import type { Model, Person, TaskVM } from './model'

/** Today's tasks: open ones due today or late, plus those finished today. */
export function isOfDay(m: Model, t: TaskVM) {
  const today = todayIso()
  if (m.isOpen(t)) return !!t.due && t.due <= today
  return t.due === today || (!!t.completedAt && t.completedAt.slice(0, 10) === today)
}

export const isLate = (m: Model, t: TaskVM) => m.isOpen(t) && !!t.due && t.due < todayIso()

export function dayStats(m: Model) {
  const all = m.tasks.filter((t) => isOfDay(m, t))
  const done = all.filter((t) => !m.isOpen(t)).length
  const next = m.tasks
    .filter((t) => m.isOpen(t) && t.due === todayIso() && t.assignee === m.me.iri && t.time)
    .sort((a, b) => a.time.localeCompare(b.time))[0]
  return { all, done, pct: all.length ? done / all.length : 0, next }
}

export const loadOf = (m: Model, p: Person) => m.tasks.filter((t) => m.isOpen(t) && t.assignee === p.iri).length

/** "Léa a 4 tâches ouvertes, Sofia n’en a aucune" → offer to hand over one not-started task. */
export function workloadSuggestion(m: Model) {
  const team = m.people.filter((p) => !p.isMe && !p.invited && p.role !== 'guest').map((p) => ({ p, n: loadOf(m, p) }))
  if (team.length < 2 || !m.firstStage) return null
  const busy = team.reduce((a, b) => (b.n > a.n ? b : a))
  const light = team.reduce((a, b) => (b.n < a.n ? b : a))
  const movable = m.tasks.find((t) => t.assignee === busy.p.iri && t.stage === m.firstStage!.iri)
  if (!movable || busy.n - light.n < 2) return null
  return { busy, light, movable }
}

/** Value that starts at `initial` and moves to `target` after mounting, so CSS transitions play. */
export function useTween<T>(target: T, initial: T): T {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setValue(target))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [target])
  return value
}
