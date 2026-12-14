import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../../api/client'
import type { Me } from '../../api/types'
import { fetchMe } from '../../App'
import { Icon } from '../../components/Icon'
import { isIosBrowser, useInstall } from '../../lib/pwa'
import { cx } from '../../lib/text'
import { useUi } from '../ui'

/** On/off for e-mail notifications (mentions, assignments, comments, daily digest). */
export function EmailNotifSwitch({ compact }: { compact?: boolean }) {
  const qc = useQueryClient()
  const { flash } = useUi()
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: Infinity }).data
  const [busy, setBusy] = useState(false)
  if (!me) return null
  const on = me.emailNotifications

  const toggle = async () => {
    setBusy(true)
    try {
      const next = await api<Me>('/auth/me', { method: 'PATCH', body: JSON.stringify({ emailNotifications: !on }), headers: { Accept: 'application/json' } })
      qc.setQueryData(['me'], next)
      flash(next.emailNotifications ? 'Notifications par e-mail activées' : 'Notifications par e-mail coupées')
    } catch {
      flash('Impossible d’enregistrer le réglage')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className={cx('m-toggle-row', compact && 'toggle-compact')} onClick={() => void toggle()} aria-pressed={on} disabled={busy}>
      <span className="stack-2">
        <span className={cx('fw600', compact ? 'fs-13' : 'fs-14')}>Notifications par e-mail</span>
        <span className="t-muted fs-12">Mentions, tâches confiées, commentaires et récap du matin</span>
      </span>
      <span className="switch-track" style={{ background: on ? 'var(--accent)' : 'var(--line-strong)' }}>
        <span className="switch-knob" style={{ transform: on ? 'translateX(20px)' : 'translateX(0px)' }} />
      </span>
    </button>
  )
}

/** "Installer l’application" when the browser allows it; a hint on iPhone. */
export function InstallApp({ className, onDone }: { className: string; onDone?: () => void }) {
  const { canInstall, install } = useInstall()
  if (canInstall) {
    return (
      <button type="button" className={className} onClick={() => void install().then(onDone)}>
        <Icon name="monitor" size={15} />Installer l’application
      </button>
    )
  }
  if (isIosBrowser()) {
    return <span className="t-muted fs-12 install-hint">Pour installer Missio : bouton Partager, puis « Sur l’écran d’accueil ».</span>
  }
  return null
}
