/** Due dates are plain local days, exchanged with the API as "YYYY-MM-DD". */

const pad = (n: number) => String(n).padStart(2, '0')

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const todayIso = () => iso(new Date())

export function addDays(s: string, n: number) {
  const d = parse(s)
  d.setDate(d.getDate() + n)
  return iso(d)
}

/** Next occurrence (strictly after today) of a weekday, 0 = Sunday … 6 = Saturday. */
export function nextWeekday(dow: number) {
  const d = new Date()
  const diff = (dow - d.getDay() + 7) % 7 || 7
  d.setDate(d.getDate() + diff)
  return iso(d)
}

export const WEEKDAYS: Record<string, number> = { lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6, dimanche: 0 }

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function dueLabel(due: string | null) {
  if (!due) return 'Sans échéance'
  const today = todayIso()
  if (due === today) return 'Aujourd’hui'
  if (due === addDays(today, 1)) return 'Demain'
  if (due === addDays(today, -1)) return 'Hier'
  const d = parse(due)
  if (due > today && due <= addDays(today, 6)) return cap(d.toLocaleDateString('fr-FR', { weekday: 'long' }))
  const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
  return cap(label)
}

/** "À l’instant", "Il y a 2 h", "Hier", "Lundi", "3 déc." */
export function ago(dateTime: string) {
  const d = new Date(dateTime)
  const min = Math.round((Date.now() - d.getTime()) / 60000)
  if (min < 1) return 'À l’instant'
  if (min < 60) return `Il y a ${min} min`
  const day = iso(d)
  const today = todayIso()
  if (day === today) return `Il y a ${Math.round(min / 60)} h`
  if (day === addDays(today, -1)) return 'Hier'
  if (day > addDays(today, -7)) return cap(d.toLocaleDateString('fr-FR', { weekday: 'long' }))
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}
