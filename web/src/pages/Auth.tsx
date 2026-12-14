import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../api/client'
import type { Me } from '../api/types'
import { Icon } from '../components/Icon'
import { cx } from '../lib/text'

const post = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Accept: 'application/json' } })

const message = (e: unknown) => {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'E-mail ou mot de passe incorrect.'
    if (e.status === 429) return 'Trop de tentatives. Réessaie dans quelques minutes.'
    return e.violations[0]?.message ?? e.message
  }
  return 'Serveur injoignable. Vérifie que l’API est lancée.'
}

function useSignedIn() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  return (me: Me) => {
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== 'me' })
    qc.setQueryData(['me'], me)
    navigate('/', { replace: true })
  }
}

function AuthShell({ title, sub, children }: { title: string; sub: ReactNode; children: ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-card anim-modal">
        <div className="brand auth-brand">
          <span className="brand-mark" aria-hidden="true"><Icon name="check" size={18} sw={2.6} /></span>
          <span className="brand-name">missio</span>
        </div>
        <div className="stack-6">
          <h1 className="modal-title">{title}</h1>
          <p className="modal-sub lh-145">{sub}</p>
        </div>
        {children}
      </div>
    </main>
  )
}

function Field({ id, label, ...input }: { id: string; label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="stack-8">
      <label htmlFor={id} className="label-13">{label}</label>
      <div className="field"><input id={id} className="field-input" required {...input} /></div>
    </div>
  )
}

export function Login() {
  const signedIn = useSignedIn()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      signedIn(await post<Me>('/auth/login', { email, password }))
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Connexion" sub="Retrouve les tâches de ton équipe.">
      <form className="stack-14" onSubmit={submit}>
        <Field id="email" label="E-mail" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field id="password" label="Mot de passe" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <span className="t-danger fs-13" role="alert">{error}</span>}
        <button type="submit" className={cx('btn btn-accent btn-48')} disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
      <p className="t-muted fs-13 auth-foot">Pas encore de compte ? <Link to="/inscription" className="t-accent fw600">Créer un compte</Link></p>
    </AuthShell>
  )
}

export function Register() {
  const signedIn = useSignedIn()
  const [form, setForm] = useState({ teamName: '', fullName: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const bind = (k: keyof typeof form) => ({ value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value }) })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      signedIn(await post<Me>('/auth/register', form))
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell title="Créer ton compte" sub="Tu auras ton propre espace, tu pourras créer tes projets et être invité dans ceux des autres.">
      <form className="stack-14" onSubmit={submit}>
        <Field id="team" label="Nom de ton espace" autoFocus placeholder="ex. Agence Durand" {...bind('teamName')} />
        <Field id="name" label="Ton nom" autoComplete="name" placeholder="Prénom Nom" {...bind('fullName')} />
        <Field id="email" label="E-mail" type="email" autoComplete="email" {...bind('email')} />
        <Field id="password" label="Mot de passe" type="password" autoComplete="new-password" minLength={8} placeholder="8 caractères minimum" {...bind('password')} />
        {error && <span className="t-danger fs-13" role="alert">{error}</span>}
        <button type="submit" className="btn btn-accent btn-48" disabled={busy}>{busy ? 'Création…' : 'Créer mon compte'}</button>
      </form>
      <p className="t-muted fs-13 auth-foot">Déjà un compte ? <Link to="/connexion" className="t-accent fw600">Se connecter</Link></p>
    </AuthShell>
  )
}

interface InvitationInfo {
  email: string
  fullName: string
  handle: string
  teamName: string
  invitedBy: string | null
}

export function AcceptInvitation() {
  const { token = '' } = useParams()
  const signedIn = useSignedIn()
  const info = useQuery({ queryKey: ['invitation', token], queryFn: () => api<InvitationInfo>('/auth/invitation/' + encodeURIComponent(token)), retry: false })
  const [fullName, setFullName] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (info.isPending) return <AuthShell title="Invitation" sub="Chargement…">{null}</AuthShell>
  if (info.isError) {
    return (
      <AuthShell title="Lien invalide" sub={message(info.error)}>
        <Link to="/connexion" className="btn btn-outline btn-48">Aller à la connexion</Link>
      </AuthShell>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      signedIn(await post<Me>('/auth/invitation/' + encodeURIComponent(token), { password, fullName: fullName ?? info.data.fullName }))
    } catch (err) {
      setError(message(err))
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title={`Rejoindre « ${info.data.teamName} »`}
      sub={<>{info.data.invitedBy ? `${info.data.invitedBy} t’invite sur Missio.` : 'Tu es invité·e sur Missio.'} Ton pseudo : <strong>@{info.data.handle}</strong></>}
    >
      <form className="stack-14" onSubmit={submit}>
        <Field id="email" label="E-mail" type="email" value={info.data.email} disabled />
        <Field id="name" label="Ton nom" autoComplete="name" value={fullName ?? info.data.fullName} onChange={(e) => setFullName(e.target.value)} />
        <Field id="password" label="Choisis un mot de passe" type="password" autoComplete="new-password" minLength={8} autoFocus placeholder="8 caractères minimum" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <span className="t-danger fs-13" role="alert">{error}</span>}
        <button type="submit" className="btn btn-accent btn-48" disabled={busy}>{busy ? 'Un instant…' : 'Rejoindre l’équipe'}</button>
      </form>
    </AuthShell>
  )
}
