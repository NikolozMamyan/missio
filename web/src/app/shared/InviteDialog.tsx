import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { ApiError } from '../../api/client'
import type { InvitedMember, Role } from '../../api/types'
import { Icon } from '../../components/Icon'
import { cx, fromEmail, norm, pl, validEmail } from '../../lib/text'
import type { Actions } from '../actions'
import type { Model } from '../model'
import { useUi } from '../ui'
import { LinkField } from './TeamPanel'

const AVATARS = [
  { bg: '#C9F0E6', fg: '#0B4A3F' }, { bg: '#FFD6E5', fg: '#6B1235' }, { bg: '#D9E8FF', fg: '#123A75' },
  { bg: '#FCE3C0', fg: '#5E3A00' }, { bg: '#E9E3FF', fg: '#35207A' },
]

export const ROLES: { id: Role; label: string; hint: string }[] = [
  { id: 'member', label: 'Membre', hint: 'Peut créer, attribuer et terminer des tâches.' },
  { id: 'admin', label: 'Admin', hint: 'Gère aussi les projets, les étapes et les membres.' },
  { id: 'guest', label: 'Invité', hint: 'Voit et commente uniquement les projets partagés avec lui.' },
]

interface Row {
  email: string
  handle: string
  base: string
  auto: boolean
  full: string
  initials: string
  bg: string
  fg: string
  /** Already has an account: joins the projects, no new account. */
  existing?: boolean
}

export function InviteDialog({ m, a, variant }: { m: Model; a: Actions; variant: 'modal' | 'sheet' }) {
  const { ui, set, flash } = useUi()
  const [input, setInput] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [role, setRole] = useState<Role>('member')
  const [projects, setProjects] = useState<string[]>(ui.inviteProjects)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<InvitedMember[] | null>(null)
  const close = () => set({ showInvite: false })
  const mobile = variant === 'sheet'

  const derive = (email: string, list: Row[]): Row => {
    const w = fromEmail(email)
    const taken = (h: string) => m.people.some((p) => p.handle === h) || list.some((x) => x.handle === h)
    let handle = w.base
    if (taken(handle) && w.second) handle = w.base + w.second
    for (let k = 2; taken(handle); k++) handle = w.base + k
    const av = AVATARS[(m.people.length + list.length) % AVATARS.length]
    return { email, handle, base: w.base, auto: true, full: w.full, initials: w.initials, ...av }
  }

  const addEmails = (list: string[], base = rows) => {
    const inv = base.slice()
    const bad: string[] = []
    let err = ''
    for (const raw of list.map((x) => x.trim()).filter(Boolean)) {
      const email = raw.toLowerCase()
      if (!validEmail(email)) {
        bad.push(raw)
        err = `« ${raw} » ne ressemble pas à une adresse e-mail.`
      } else if (inv.some((x) => x.email === email)) {
        err = `${email} est déjà dans la liste.`
      } else {
        const known = m.people.find((p) => p.email === email)
        if (known && !projects.length) err = `${known.full} a déjà un compte : choisis au moins un projet où l’inviter.`
        else if (known) inv.push({ email, handle: known.handle, base: known.handle, auto: false, full: known.full, initials: known.initials, bg: known.bg, fg: known.fg, existing: true })
        else inv.push(derive(email, inv))
      }
    }
    return { inv, bad, err }
  }

  const conflictOf = (iv: Row, i: number, list: Row[]) => {
    if (iv.existing) return ''
    if (!iv.handle) return 'Choisis un pseudo.'
    const p = m.people.find((x) => x.handle === iv.handle)
    if (p) return `@${iv.handle} est déjà utilisé par ${p.full}.`
    if (list.some((x, j) => j !== i && x.handle === iv.handle)) return `@${iv.handle} est en double dans la liste.`
    return ''
  }

  const commit = () => {
    const v = input.trim()
    if (!v) return
    const r = addEmails([v])
    setRows(r.inv)
    setInput(r.bad.length ? v : '')
    setError(r.err)
  }

  const onInput = (v: string) => {
    if (/[,;\s]/.test(v)) {
      const parts = v.split(/[,;\s]+/)
      const last = parts.pop() ?? ''
      const r = addEmails(parts)
      setRows(r.inv)
      setInput(r.bad.length ? r.bad.join(', ') : last)
      setError(r.err)
    } else {
      setInput(v)
      setError('')
    }
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (input.trim()) commit()
      else void send()
    } else if (e.key === 'Backspace' && !input && rows.length) setRows(rows.slice(0, -1))
  }

  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    let inv = rows
    if (input.trim()) {
      const r = addEmails([input])
      if (r.bad.length || r.err) {
        setRows(r.inv)
        setError(r.err)
        return
      }
      inv = r.inv
      setInput('')
    }
    if (!inv.length) return setError('Ajoute au moins une adresse e-mail.')
    const conflict = inv.map((x, i) => conflictOf(x, i, inv)).find(Boolean)
    setRows(inv)
    if (conflict) return setError(conflict)

    setBusy(true)
    try {
      const res = await a.invite(inv.map((x) => ({ email: x.email, handle: x.handle, fullName: x.full })), role, projects)
      setDone(res)
      const sent = res.every((x) => x.emailSent)
      const r0 = res[0]
      flash(res.length === 1
        ? r0.existing
          ? `${r0.email} avait déjà un compte : ajouté·e au projet${sent ? ' et prévenu·e par e-mail' : ''}`
          : `${sent ? 'Invitation envoyée' : 'Invitation créée'} à ${r0.email} · écris @${r0.handle} pour lui confier une tâche`
        : `${res.length} invitations ${sent ? 'envoyées' : 'créées'} · ${res.map((x) => '@' + x.handle).join(', ')} sont prêts`)
    } catch (err) {
      setError(err instanceof ApiError ? err.violations[0]?.message ?? err.message : 'Envoi impossible, réessaie.')
    } finally {
      setBusy(false)
    }
  }

  const previewEmail = input.trim().toLowerCase()
  const preview = validEmail(previewEmail) && !rows.some((x) => x.email === previewEmail) ? derive(previewEmail, rows) : null
  const nInv = rows.length + (preview ? 1 : 0)
  const roleDef = ROLES.find((r) => r.id === role) ?? ROLES[0]
  const roles = ROLES.filter((r) => r.id !== 'admin' || m.me.role === 'admin')
  const sendLabel = nInv > 1 ? `Envoyer ${nInv} invitations` : 'Envoyer l’invitation'

  const shell = (body: React.ReactNode, onSubmit?: (e: FormEvent) => void) =>
    mobile ? (
      <>
        <button type="button" className="scrim scrim-m anim-fade" onClick={close} aria-label="Fermer" />
        <form className="m-sheet anim-sheet" onSubmit={onSubmit ?? ((e) => (e.preventDefault(), close()))} aria-label="Inviter par e-mail">
          <span aria-hidden="true" className="m-grabber" />
          {body}
        </form>
      </>
    ) : (
      <>
        <button type="button" className="scrim scrim-top anim-fade" onClick={close} aria-label="Fermer" />
        <div className="modal-wrap modal-wrap-56">
          <form className="modal modal-580 anim-modal" onSubmit={onSubmit ?? ((e) => (e.preventDefault(), close()))} aria-label="Inviter par e-mail">
            {body}
          </form>
        </div>
      </>
    )

  const closeBtn = mobile ? (
    <button type="button" className="m-icon-btn m-icon-btn-plain" onClick={close} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
  ) : (
    <button type="button" className="icon-btn icon-btn-40" onClick={close} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
  )

  /* Step 2: links to share */
  if (done) {
    return shell(
      <>
        <div className={mobile ? 'm-sheet-head m-sheet-head-top' : 'modal-head'}>
          <div className="stack-6">
            <h2 className={mobile ? 'm-sheet-title' : 'modal-title modal-title-25'}>{pl(done.length, 'invitation prête', 'invitations prêtes')}</h2>
            <p className="modal-sub lh-145">
              {done.every((x) => x.emailSent)
                ? 'Chaque personne a reçu son lien par e-mail. Le voici aussi, si tu préfères l’envoyer toi-même'
                : 'Envoie ce lien à chaque personne'}{' '}
              (il expire dans 14 jours). Dès qu’elle a choisi son mot de passe, elle a son propre compte et voit les projets où tu l’as invitée. Tu peux déjà lui confier des tâches.
            </p>
          </div>
          {closeBtn}
        </div>
        <div className="stack-12">
          {done.map((x) => (
            <div key={x.user} className="stack-6">
              <span className="fs-14">
                <strong>@{x.handle}</strong> <span className="t-muted">· {x.email}</span>{' '}
                <span className={x.emailSent ? 't-teal fw600' : 't-muted'}>
                  · {x.existing ? 'avait déjà un compte, ajouté·e au projet' : x.emailSent ? 'e-mail envoyé' : 'e-mail non envoyé'}
                </span>
              </span>
              {x.inviteUrl && <LinkField url={x.inviteUrl} />}
            </div>
          ))}
        </div>
        <button type="submit" className={cx('btn btn-accent', mobile ? 'm-submit' : 'btn-48')}>Terminé</button>
      </>,
    )
  }

  /* Step 1: e-mails, role, projects */
  return shell(
    <>
      {mobile ? (
        <div className="m-sheet-head m-sheet-head-top">
          <div className="stack-4">
            <h2 className="m-sheet-title">{projects.length ? 'Inviter au projet' : 'Inviter dans l’équipe'}</h2>
            <span className="t-muted fs-13 lh-14">Le @pseudo se crée tout seul à partir de l’e-mail.</span>
          </div>
          {closeBtn}
        </div>
      ) : (
        <div className="modal-head">
          <div className="row-14">
            <span className="invite-mark" aria-hidden="true"><Icon name="mail" size={22} /></span>
            <div className="stack-6">
              <h2 className="modal-title modal-title-25">Inviter des collègues</h2>
              <p className="modal-sub lh-145">Le @pseudo est créé tout seul à partir de l’e-mail. Quelqu’un qui a déjà un compte Missio est simplement ajouté aux projets choisis.</p>
            </div>
          </div>
          {closeBtn}
        </div>
      )}

      <div className="stack-8">
        <label htmlFor="invite-email" className="label-13">{mobile ? 'Adresse e-mail' : 'Adresses e-mail'}</label>
        <div className={cx('field', mobile ? 'm-invite-field' : 'invite-field', error && 'is-error')}>
          {!mobile && <Icon name="at" size={18} className="t-muted flex-none" />}
          <input
            id="invite-email"
            className={cx('field-input', mobile ? 'm-invite-input' : 'invite-input')}
            value={input}
            onChange={(e) => onInput(e.target.value)}
            onKeyDown={onKey}
            inputMode="email"
            autoComplete="off"
            autoFocus
            placeholder="thomas.dubois@gmail.com"
          />
          <button type="button" className={cx('btn btn-soft-accent', mobile ? 'btn-42' : 'btn-40')} onClick={commit}>Ajouter</button>
        </div>
        {preview && (
          <div className={cx('preview anim-chip', mobile && 'preview-m')}>
            <Icon name="spark" size={15} className={mobile ? 'spark flex-none' : 'spark'} />
            <span className={mobile ? undefined : 'grow'}>Pseudo créé : <strong>@{preview.handle}</strong> · {preview.full}</span>
            {!mobile && <span className="fs-12 o85">Entrée pour ajouter</span>}
          </div>
        )}
        {error ? (
          <span className="t-danger fs-13 pl4">{error}</span>
        ) : (
          !mobile && <span className="t-muted fs-125 pl4">Astuce : colle plusieurs adresses séparées par des virgules.</span>
        )}
      </div>

      {rows.length > 0 && (
        <div className="stack-8">
          {rows.map((iv, i) => {
            const conflict = conflictOf(iv, i, rows)
            const note = iv.existing ? 'A déjà un compte : il sera ajouté aux projets choisis.' : conflict || (iv.auto && iv.handle !== iv.base ? `@${iv.base} était déjà pris, on a choisi @${iv.handle}.${mobile ? '' : ' Tu peux le modifier.'}` : '')
            const handleInput = (
              <input
                className="handle-input"
                value={iv.handle}
                readOnly={iv.existing}
                onChange={(e) => {
                  const h = norm(e.target.value).replace(/[^a-z0-9._-]/g, '')
                  setRows(rows.map((x, j) => (j === i ? { ...x, handle: h, auto: false } : x)))
                  setError('')
                }}
                aria-label={`Pseudo de ${iv.full}`}
                autoComplete="off"
              />
            )
            const head = (
              <>
                <span className="av av-40" style={{ background: iv.bg, color: iv.fg }}>{iv.initials}</span>
                <span className="invitee-id">
                  <span className="invitee-name">{iv.full}</span>
                  <span className="invitee-mail ellipsis">{iv.email}</span>
                </span>
              </>
            )
            const remove = (
              <button type="button" className="icon-btn icon-btn-36 t-muted" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Retirer ${iv.email}`}>
                <Icon name="close" size={16} sw={2.2} />
              </button>
            )
            return mobile ? (
              <div key={iv.email} className="invitee anim-chip">
                <div className="invitee-row">{head}{remove}</div>
                <label className={cx('field handle-field-m', conflict && 'is-error')}>
                  <span className="t-muted fs-125 mr8">Pseudo</span><span className="at">@</span>{handleInput}
                </label>
                {note && <span className={cx('invitee-note', conflict ? 't-danger' : 't-muted')}>{note}</span>}
              </div>
            ) : (
              <div key={iv.email} className="invitee anim-chip">
                <div className="invitee-row">
                  {head}
                  <label className={cx('field handle-field', conflict && 'is-error')}><span className="at">@</span>{handleInput}</label>
                  {remove}
                </div>
                {note && <span className={cx('invitee-note-pad', conflict ? 't-danger' : 't-muted')}>{note}</span>}
              </div>
            )
          })}
        </div>
      )}

      <div className="stack-10">
        <span className="label-13">Rôle</span>
        <div role="group" aria-label="Rôle" className={cx('seg role-seg', roles.length === 3 && 'seg-3', mobile && 'role-seg-m')}>
          {roles.map((r) => (
            <button key={r.id} type="button" className={cx('seg-btn role-btn', role === r.id && 'is-on')} aria-pressed={role === r.id} onClick={() => setRole(r.id)}>{r.label}</button>
          ))}
        </div>
        <span className={cx('t-muted fs-125', !mobile && 'pl4')}>{roleDef.hint}</span>
      </div>

      {!mobile && (
        <div className="stack-10">
          <span className="label-13">Ajouter aux projets</span>
          <div className="wrap-8">
            {m.projects.map((p) => {
              const on = projects.includes(p.iri)
              return (
                <button
                  key={p.iri}
                  type="button"
                  className={cx('proj-pill', on && 'is-on')}
                  aria-pressed={on}
                  onClick={() => setProjects(on ? projects.filter((x) => x !== p.iri) : [...projects, p.iri])}
                >
                  <span className="sq9" style={{ background: p.color }} />{p.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {mobile ? (
        <button type="submit" className="btn btn-accent m-submit" style={nInv && !busy ? undefined : { opacity: 0.45 }}>
          <Icon name="send" size={18} sw={2.2} />{sendLabel}
        </button>
      ) : (
        <div className="invite-foot">
          <span className="t-muted fs-125">Les nouveaux recevront un lien pour rejoindre Missio.</span>
          <div className="row-10">
            <button type="button" className="btn btn-outline btn-48" onClick={close}>Annuler</button>
            <button type="submit" className="btn btn-accent btn-48" style={nInv && !busy ? undefined : { opacity: 0.45 }}>
              <Icon name="send" size={16} sw={2.2} />{sendLabel}
            </button>
          </div>
        </div>
      )}
    </>,
    send,
  )
}
