import { useState, type FormEvent } from 'react'
import { Avatar } from '../../components/Avatar'
import { Icon } from '../../components/Icon'
import { cx, norm } from '../../lib/text'
import type { Actions } from '../actions'
import type { Model } from '../model'
import { useUi } from '../ui'

export const PROJECT_PALETTE = ['#4B3FE0', '#0E8F7E', '#E07B2E', '#D6457A', '#2F7DE1']

/** Unique #tag from the project name: "Déménagement du 3e" → "demenagementdu3e". */
export function tagFor(m: Model, name: string) {
  const base = norm(name).replace(/[^a-z0-9]+/g, '').slice(0, 16) || 'projet'
  let tag = base
  for (let k = 2; m.projects.some((p) => p.tag === tag); k++) tag = base + k
  return tag
}

export function NewProjectModal({ m, a }: { m: Model; a: Actions }) {
  const { set, flash } = useUi()
  const [name, setName] = useState('')
  const [color, setColor] = useState('#2F7DE1')
  const [members, setMembers] = useState<string[]>([m.me.iri])
  const [busy, setBusy] = useState(false)
  const close = () => set({ showNew: false })

  const toggle = (iri: string) => {
    if (iri === m.me.iri) return
    setMembers((l) => (l.includes(iri) ? l.filter((x) => x !== iri) : [...l, iri]))
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n || busy) return
    setBusy(true)
    const tag = tagFor(m, n)
    const p = await a.createProject(n, color, members, tag)
    setBusy(false)
    if (!p) return
    set({ showNew: false, nav: p['@id'], query: '' })
    flash(`Projet « ${n} » créé · écris #${p.tag} pour y ranger une tâche`)
  }

  return (
    <>
      <button type="button" className="scrim anim-fade" onClick={close} aria-label="Fermer" />
      <div className="modal-wrap modal-wrap-90">
        <form className="modal modal-520 anim-modal" onSubmit={submit} aria-label="Nouveau projet commun">
          <div className="modal-head">
            <div className="stack-6">
              <h2 className="modal-title">Nouveau projet commun</h2>
              <p className="modal-sub">Regroupe les tâches et invite les collègues concernés.</p>
            </div>
            <button type="button" className="icon-btn icon-btn-40" onClick={close} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
          </div>
          <div className="stack-8">
            <label htmlFor="proj-name" className="label-13">Nom du projet</label>
            <div className="field field-14">
              <input id="proj-name" className="field-input field-input-lg" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" autoFocus placeholder="ex. Déménagement du 3e étage" />
            </div>
          </div>
          <div className="stack-10">
            <span className="label-13">Couleur</span>
            <div className="row-10">
              {PROJECT_PALETTE.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  className="swatch swatch-40"
                  aria-label={`Couleur ${i + 1}`}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  style={{ background: c, boxShadow: color === c ? `0 0 0 3px var(--panel),0 0 0 5px ${c}` : undefined }}
                />
              ))}
            </div>
          </div>
          <div className="stack-10">
            <span className="label-13">Membres</span>
            <div className="wrap-8">
              {m.people.map((p) => {
                const on = members.includes(p.iri)
                return (
                  <button key={p.iri} type="button" className={cx('member-chip', on && 'is-on')} aria-pressed={on} onClick={() => toggle(p.iri)}>
                    <Avatar p={p} size={32} title="" showInvited={false} />
                    {p.isMe ? 'Moi' : p.full}
                  </button>
                )
              })}
              <button type="button" className="ghost member-invite" onClick={() => set({ showInvite: true, inviteProjects: [] })}>
                <Icon name="mail" size={15} />Inviter par e-mail
              </button>
            </div>
          </div>
          <div className="modal-foot">
            <button type="button" className="btn btn-outline btn-48" onClick={close}>Annuler</button>
            <button type="submit" className="btn btn-accent btn-48" style={name.trim() ? undefined : { opacity: 0.45 }}>Créer le projet</button>
          </div>
        </form>
      </div>
    </>
  )
}
