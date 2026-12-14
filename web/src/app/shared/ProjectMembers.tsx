import { Avatar } from '../../components/Avatar'
import { Icon } from '../../components/Icon'
import { pl } from '../../lib/text'
import type { Actions } from '../actions'
import type { Model, Person, Proj } from '../model'
import { useUi } from '../ui'

/**
 * Who is in a project. Projects are only visible to their members (admins see all).
 * Members of the project add people; admins and the creator remove them; anyone may leave.
 */
export function ProjectMembers({ m, a, pr, variant }: { m: Model; a: Actions; pr: Proj; variant: 'modal' | 'sheet' }) {
  const { set } = useUi()
  const close = () => set({ membersOf: null })
  const mobile = variant === 'sheet'
  const isIn = (p: Person) => pr.members.includes(p.iri)
  const canAdd = m.canEdit
  const canRemove = (p: Person) =>
    p.iri !== pr.createdBy && (p.isMe || m.me.role === 'admin' || (m.canEdit && pr.createdBy === m.me.iri))
  const inside = m.people.filter(isIn)
  const outside = m.people.filter((p) => !isIn(p))

  const row = (p: Person) => {
    const on = isIn(p)
    const adminNote = !on && p.role === 'admin' ? ' · voit déjà tous les projets' : ''
    return (
      <div key={p.iri} className="team-row anim-chip">
        <div className="team-row-main">
          <Avatar p={p} size={36} />
          <span className="team-row-info">
            <span className="fw600 ellipsis">{p.isMe ? `${p.full} (toi)` : p.full}</span>
            <span className="t-muted fs-125 ellipsis">
              @{p.handle}{p.iri === pr.createdBy ? ' · créateur du projet' : ''}{p.invited ? ' · invitation en attente' : ''}{adminNote}
            </span>
          </span>
          {on && canRemove(p) && (
            <button type="button" className="btn btn-outline btn-sm t-danger" onClick={() => void a.removeFromProject(pr, p).then((ok) => ok && p.isMe && close())}>
              {p.isMe ? 'Quitter' : 'Retirer'}
            </button>
          )}
          {!on && canAdd && (
            <button type="button" className="btn btn-soft-accent btn-sm" onClick={() => void a.addToProject(pr, p)}>
              <Icon name="plus" size={14} sw={2.4} />Ajouter
            </button>
          )}
        </div>
      </div>
    )
  }

  const body = (
    <>
      <div className={mobile ? 'm-sheet-head m-sheet-head-top' : 'modal-head'}>
        <div className="stack-6">
          <h2 className={mobile ? 'm-sheet-title' : 'modal-title modal-title-25'}>Membres de « {pr.name} »</h2>
          <p className="modal-sub lh-145">Seuls les membres voient ce projet, ses tâches et ses commentaires. Les admins de l’équipe voient tous les projets.</p>
        </div>
        <button type="button" className={mobile ? 'm-icon-btn m-icon-btn-plain' : 'icon-btn icon-btn-40'} onClick={close} aria-label="Fermer">
          <Icon name="close" size={18} sw={2.2} />
        </button>
      </div>
      <div className="stack-8">
        <h3 className="section-label">Dans le projet · {inside.length}</h3>
        {inside.map(row)}
      </div>
      {canAdd && outside.length > 0 && (
        <div className="stack-8">
          <h3 className="section-label">Reste de l’équipe · {pl(outside.length, 'personne', 'personnes')}</h3>
          {outside.map(row)}
        </div>
      )}
      {canAdd && (
        <button type="button" className="btn btn-dashed" onClick={() => set({ membersOf: null, showInvite: true, inviteProjects: [pr.iri] })}>
          <Icon name="mail" size={16} />Inviter quelqu’un de nouveau par e-mail
        </button>
      )}
    </>
  )

  return mobile ? (
    <>
      <button type="button" className="scrim scrim-m anim-fade" onClick={close} aria-label="Fermer" />
      <div className="m-sheet anim-sheet" role="dialog" aria-label="Membres du projet">
        <span aria-hidden="true" className="m-grabber" />
        {body}
      </div>
    </>
  ) : (
    <>
      <button type="button" className="scrim scrim-top anim-fade" onClick={close} aria-label="Fermer" />
      <div className="modal-wrap modal-wrap-56">
        <div className="modal modal-580 anim-modal" role="dialog" aria-label="Membres du projet">{body}</div>
      </div>
    </>
  )
}
