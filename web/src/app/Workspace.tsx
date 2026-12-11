import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import type { Me } from '../api/types'
import { useActions } from './actions'
import { Desktop } from './desktop/Desktop'
import { Mobile } from './mobile/Mobile'
import { useModel, type Model } from './model'
import { UiProvider } from './ui'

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

  const logout = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    qc.setQueryData(['me'], null)
    navigate('/connexion', { replace: true })
  }

  return mobile ? <Mobile m={m} a={a} onLogout={() => void logout()} /> : <Desktop m={m} a={a} onLogout={() => void logout()} />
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
