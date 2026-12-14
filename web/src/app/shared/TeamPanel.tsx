import { useState } from 'react'
import { Avatar } from '../../components/Avatar'
import { Icon } from '../../components/Icon'
import { pl } from '../../lib/text'
import type { Actions } from '../actions'
import type { Model, Person } from '../model'
import { useUi } from '../ui'
import { ROLES } from './InviteDialog'

/** Read-only link with a copy button. */
export function LinkField({ url }: { url: string }) {
  const { flash } = useUi()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      flash('Lien copié')
    } catch {
      flash('Copie impossible : sélectionne le lien à la main')
    }
  }
  return (
    <div className="field link-field">
      <Icon name="link" size={16} className="t-muted flex-none" />
      <input className="field-input link-input" value={url} readOnly onFocus={(e) => e.currentTarget.select()} aria-label="Lien d’invitation" />
      <button type="button" className="btn btn-soft-accent btn-40" onClick={() => void copy()}>Copier</button>
    </div>
  )
}

/** Team members, pending invitations and their links. Modal on desktop, screen on mobile. */
export function TeamPanel({ m, a, variant }: { m: Model; a: Actions; variant: 'modal' | 'screen' }) {
  const { set, flash } = useUi()
  const [links, setLinks] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<string | null>(null)
  const isAdmin = m.me.role === 'admin'
  const members = m.people.filter((p) => !p.invited && !p.external)
  const invited = m.people.filter((p) => p.invited && !p.external)
  const external = m.people.filter((p) => p.external)
  const close = () => set({ showTeam: false })

  const newLink = async (p: Person) => {
    const r = await a.reinvite(p)
    const url = r?.inviteUrl
    if (!r || !url) return
    setLinks((l) => ({ ...l, [p.iri]: url }))
    flash(r.emailSent ? `Nouvelle invitation envoyée à ${r.email}` : 'Nouveau lien créé · copie-le pour le partager')
  }

  const row = (p: Person) => (
    <div key={p.iri} className="team-row anim-chip">
      <div className="team-row-main">
        <Avatar p={p} size={40} />
        <span className="team-row-info">
          <span className="fw600 ellipsis">{p.isMe ? `${p.full} (toi)` : p.full}</span>
          <span className="t-muted fs-125 ellipsis">@{p.handle} · {ROLES.find((r) => r.id === p.role)?.label} · {p.email}</span>
        </span>
        {p.invited && m.canEdit && !links[p.iri] && (
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void newLink(p)}>
            <Icon name="mail" size={14} />Renvoyer l’invitation
          </button>
        )}
        {isAdmin && !p.isMe && !p.external && (confirm === p.iri ? (
          <span className="row-8">
            <button type="button" className="btn btn-outline btn-sm t-danger" onClick={() => void a.removeMember(p)}>Retirer</button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setConfirm(null)}>Annuler</button>
          </span>
        ) : (
          <button type="button" className="icon-btn icon-btn-36 t-muted" aria-label={p.invited ? `Annuler l’invitation de ${p.email}` : `Retirer ${p.full} de l’équipe`} onClick={() => setConfirm(p.iri)}>
            <Icon name="trash" size={16} />
          </button>
        ))}
      </div>
      {confirm === p.iri && (
        <span className="t-danger fs-125">
          {p.invited
            ? 'L’invitation sera annulée.'
            : 'Son compte est conservé : il quitte l’équipe et ses projets, et ses tâches de l’équipe ne lui sont plus attribuées.'}
        </span>
      )}
      {links[p.iri] && <LinkField url={links[p.iri]} />}
    </div>
  )

  const body = (
    <>
      <div className="stack-10">
        <h3 className="section-label">Membres · {members.length}</h3>
        {members.map(row)}
      </div>
      {invited.length > 0 && (
        <div className="stack-10">
          <h3 className="section-label">Invitations en attente · {invited.length}</h3>
          {invited.map(row)}
          <span className="t-muted fs-125">Un nouveau lien remplace le précédent.</span>
        </div>
      )}
      {external.length > 0 && (
        <div className="stack-10">
          <h3 className="section-label">Hors équipe · {external.length}</h3>
          {external.map(row)}
          <span className="t-muted fs-125">Ils ont leur propre compte et partagent un ou plusieurs projets avec toi. Gère-les depuis « Membres » de chaque projet.</span>
        </div>
      )}
      {m.canEdit && (
        <button type="button" className="btn btn-dashed" onClick={() => set({ showInvite: true, inviteProjects: [] })}>
          <Icon name="mail" size={16} />Inviter par e-mail
        </button>
      )}
    </>
  )

  if (variant === 'screen') {
    return (
      <div className="m-scroll m-scroll-project">
        <div className="m-topbar">
          <span className="m-h1 m-h1-sm">Équipe</span>
          <span className="t-muted fs-13">{m.me.full.split(' ')[0]} · {pl(members.length, 'membre', 'membres')}</span>
        </div>
        <div className="stack-22">{body}</div>
      </div>
    )
  }

  return (
    <>
      <button type="button" className="scrim anim-fade" onClick={close} aria-label="Fermer" />
      <div className="modal-wrap modal-wrap-56">
        <div className="modal modal-580 anim-modal" role="dialog" aria-label="Ton équipe">
          <div className="modal-head">
            <div className="stack-6">
              <h2 className="modal-title">Ton équipe</h2>
              <p className="modal-sub">{pl(members.length, 'membre', 'membres')}{invited.length ? ` · ${pl(invited.length, 'invitation', 'invitations')} en attente` : ''}</p>
            </div>
            <button type="button" className="icon-btn icon-btn-40" onClick={close} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
          </div>
          {body}
        </div>
      </div>
    </>
  )
}
