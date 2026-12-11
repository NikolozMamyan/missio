import type { Person } from '../app/model'
import { cx } from '../lib/text'

interface Props {
  p: Person
  size: number
  /** Tooltip; defaults to "Nom · @pseudo". Empty string = none. */
  title?: string
  /** Dashed border for members who have not accepted their invitation yet. */
  showInvited?: boolean
  className?: string
}

export function Avatar({ p, size, title, showInvited = true, className }: Props) {
  const t = title ?? `${p.full} · @${p.handle}${p.invited ? ' (invitation envoyée)' : ''}`
  return (
    <span
      className={cx('av', 'av-' + size, showInvited && p.invited && 'av-invited', className)}
      title={t || undefined}
      style={{ background: p.bg, color: p.fg }}
    >
      {p.initials}
    </span>
  )
}
