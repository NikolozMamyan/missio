import { useQuery } from '@tanstack/react-query'
import { Navigate, Route, Routes } from 'react-router-dom'
import { api, ApiError } from './api/client'
import type { Me } from './api/types'
import { Splash, Workspace } from './app/Workspace'
import { AcceptInvitation, Login, Register } from './pages/Auth'

/** Logged-in user, or null (401). */
export const fetchMe = () =>
  api<Me>('/auth/me', { headers: { Accept: 'application/json' } }).catch((e) => {
    if (e instanceof ApiError && e.status === 401) return null
    throw e
  })

export default function App() {
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe, staleTime: Infinity, retry: 1 })

  if (me.isPending) return <Splash />
  if (me.isError) {
    return (
      <main className="auth">
        <div className="auth-card">
          <h1 className="modal-title">API injoignable</h1>
          <p className="modal-sub">Vérifie que MySQL (Laragon) et le serveur Symfony sont lancés, puis recharge la page.</p>
          <button type="button" className="btn btn-accent btn-48" onClick={() => void me.refetch()}>Réessayer</button>
        </div>
      </main>
    )
  }

  const user = me.data
  return (
    <Routes>
      <Route path="/connexion" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/inscription" element={user ? <Navigate to="/" replace /> : <Register />} />
      <Route path="/invitation/:token" element={<AcceptInvitation />} />
      <Route path="*" element={user ? <Workspace key={user.id} me={user} /> : <Navigate to="/connexion" replace />} />
    </Routes>
  )
}
