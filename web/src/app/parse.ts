import type { Iri } from '../api/types'
import { addDays, nextWeekday, todayIso, WEEKDAYS } from '../lib/dates'
import { norm } from '../lib/text'
import type { Model, Person, Proj } from './model'

export interface Parsed {
  title: string
  assignee: Iri | null
  project: Iri | null
  due: string | null
  prio: boolean
}

function findPerson(m: Model, n: string) {
  const k = norm(n)
  return m.people.find((p) => norm(p.handle) === k) ?? m.people.find((p) => !p.isMe && norm(p.name) === k)
}

/** "Relancer le traiteur demain @lea #seminaire !urgent" → title, assignee, project, due date, urgent. */
export function parse(m: Model, str: string): Parsed {
  const res: Parsed = { title: '', assignee: null, project: null, due: null, prio: false }
  let s = ' ' + (str || '') + ' '
  s = s.replace(/@([A-Za-zÀ-ÖØ-öø-ÿ0-9._-]+)/g, (all, n: string) => {
    const p = findPerson(m, n.replace(/[._-]+$/, ''))
    if (p) {
      res.assignee = p.iri
      return ' '
    }
    return all
  })
  s = s.replace(/#([A-Za-zÀ-ÖØ-öø-ÿ0-9-]+)/g, (all, n: string) => {
    const k = norm(n)
    const pr = m.projects.find((p) => norm(p.tag) === k || norm(p.name).indexOf(k) === 0)
    if (pr) {
      res.project = pr.iri
      return ' '
    }
    return all
  })
  s = s.replace(/\s(!+|!?urgent)(?=\s)/gi, () => {
    res.prio = true
    return ' '
  })
  const today = todayIso()
  const dates: [RegExp, (w: string) => string][] = [
    [/\s(aujourd['’]hui|ce soir|ce matin)(?=\s)/i, () => today],
    [/\s(après-demain|apres-demain)(?=\s)/i, () => addDays(today, 2)],
    [/\s(demain)(?=\s)/i, () => addDays(today, 1)],
    [/\s((la )?semaine prochaine)(?=\s)/i, () => addDays(today, 7)],
    [/\s(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?=\s)/i, (w) => nextWeekday(WEEKDAYS[w.toLowerCase()])],
  ]
  for (const [re, toDate] of dates) {
    s = s.replace(re, (_all, w: string) => {
      if (!res.due) res.due = toDate(w)
      return ' '
    })
  }
  const title = s.replace(/\s+/g, ' ').trim()
  res.title = title ? title.charAt(0).toUpperCase() + title.slice(1) : ''
  return res
}

export type Suggestion = { sym: '@'; items: { key: string; p: Person }[] } | { sym: '#'; items: { key: string; pr: Proj }[] }

/** Autocomplete for the word being typed after @ or #. */
export function suggestions(m: Model, draft: string): Suggestion | null {
  const match = draft.match(/(^|\s)([@#])([^\s@#]*)$/)
  if (!match) return null
  const q = norm(match[3])
  if (match[2] === '@') {
    const items = m.people
      .filter((p) => norm(p.handle).startsWith(q) || norm(p.full).startsWith(q))
      .slice(0, 6)
      .map((p) => ({ key: p.handle, p }))
    return items.length ? { sym: '@', items } : null
  }
  const items = m.projects
    .filter((pr) => norm(pr.tag).startsWith(q) || norm(pr.name).startsWith(q))
    .slice(0, 6)
    .map((pr) => ({ key: pr.tag, pr }))
  return items.length ? { sym: '#', items } : null
}

export const applySuggestion = (draft: string, sym: string, key: string) => draft.replace(/([@#])([^\s@#]*)$/, sym + key + ' ')
