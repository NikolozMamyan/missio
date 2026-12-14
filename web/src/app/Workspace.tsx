import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client'
import type { Me } from '../api/types'
import { useActions } from './actions'
import { Desktop } from './desktop/Desktop'
import { Mobile } from './mobile/Mobile'
import { useModel, type Model } from './model'
import { UiProvider, useUi } from './ui'

const MOBILE = '(max-width: 720px)'

function useMobile() {
  const [mobile, setMobile] = useState(() => window.matchMedia(MOBILE).matches)
  useEffect(() => {
    const mq = window.matchMedia(MOBILE)
    const on = () => setMobile(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return mobile
}

export function Workspace({ me }: { me: Me }) {
  const m = useModel(me)
  return <UiProvider>{m ? <Loaded m={m} /> : <Splash />}</UiProvider>
}

function Loaded({ m }: { m: Model }) {
  const a = useActions(m)
  const mobile = useMobile()
  const qc = useQueryClient()
  const navigate = useNavigate()
  useTaskLink(m, mobile)

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    qc.setQueryData(['me'], null)
    navigate('/connexion', { replace: true })
  }

  return mobile ? <Mobile m={m} a={a} onLogout={() => void logout()} /> : <Desktop m={m} a={a} onLogout={() => void logout()} />
}

/** "/?tache=42" (links in notification e-mails) opens that task, then cleans the URL. */
function useTaskLink(m: Model, mobile: boolean) {
  const [params, setParams] = useSearchParams()
  const { set, flash } = useUi()
  const id = params.get('tache')
  useEffect(() => {
    if (!id) return
    setParams((p) => (p.delete('tache'), p), { replace: true })
    const t = m.tasks.find((x) => String(x.id) === id)
    if (!t) return flash('Cette tâche n’existe plus ou ne t’est pas accessible.')
    if (!mobile) set({ openId: t.iri })
    else if (t.project) set({ mScreen: 'project', mProject: t.project, mTab: 'tasks', openId: t.iri })
    else set({ mScreen: 'today', openId: t.iri })
  }, [id, m.tasks, mobile, set, flash, setParams])
}

export function Splash() {
  return (
    <div className="splash" aria-busy="true">
      <span className="brand-mark splash-mark" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.2 4.2L19 7" /></svg>
      </span>
    </div>
  )
}
