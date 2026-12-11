import { useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Avatar } from '../../components/Avatar'
import { Grip, Icon } from '../../components/Icon'
import { todayIso } from '../../lib/dates'
import { cx, norm } from '../../lib/text'
import type { Actions } from '../actions'
import type { Model, Stg } from '../model'
import { parse } from '../parse'
import { useUi } from '../ui'
import type { DesktopView } from './Desktop'
import { decorate, DueMeta } from './task'

export const STAGE_PALETTE = ['#E07B2E', '#D6457A', '#2F7DE1', '#C79A00', '#7A4FE0', '#0E8F7E']

export function BoardView({ m, a, v }: { m: Model; a: Actions; v: DesktopView }) {
  const { ui, set, flash } = useUi()
  const stages = m.stages
  const drag = useRef<{ card?: string; stage?: string }>({})
  const [over, setOver] = useState<{ col: string; stage: boolean } | null>(null)
  const [draggingCol, setDraggingCol] = useState<string | null>(null)
  const edit = m.canEdit

  const endDrag = () => {
    drag.current = {}
    setOver(null)
    setDraggingCol(null)
  }

  const moveStageTo = (dragIri: string, target: Stg) => {
    const moving = stages.find((s) => s.iri === dragIri)
    if (!moving || moving.done || dragIri === target.iri) return
    const from = stages.indexOf(moving)
    const to = stages.indexOf(target)
    const rest = stages.filter((s) => s !== moving)
    let ti = rest.indexOf(target)
    if (!target.done && from < to) ti += 1
    const doneIdx = rest.findIndex((s) => s.done)
    if (doneIdx >= 0 && ti > doneIdx) ti = doneIdx
    rest.splice(ti, 0, moving)
    void a.reorderStages(rest, { prev: stages, label: moving.label })
  }

  const onDrop = (e: DragEvent, c: Stg) => {
    e.preventDefault()
    const { card, stage } = drag.current
    endDrag()
    if (stage) moveStageTo(stage, c)
    else if (card) {
      const t = m.tasks.find((x) => x.iri === card)
      if (t) void a.moveCard(t, c)
    }
  }

  const swap = (s: Stg, dir: -1 | 1) => {
    const order = stages.slice()
    const i = order.indexOf(s)
    const j = i + dir
    if (j < 0 || j >= order.length || order[j].done) return
    ;[order[i], order[j]] = [order[j], order[i]]
    set({ colMenu: null })
    void a.reorderStages(order)
  }

  const submitCard = async (e: FormEvent, c: Stg) => {
    e.preventDefault()
    const r = parse(m, ui.cardDraft)
    if (!r.title) return set({ addingCard: null })
    set({ cardDraft: '' })
    const t = await a.createTask({
      title: r.title,
      stage: c.iri,
      assignee: r.assignee ?? m.me.iri,
      project: r.project ?? m.proj(ui.nav)?.iri ?? null,
      dueDate: r.due ?? todayIso(),
      urgent: r.prio,
    })
    if (t) flash(`Carte ajoutée dans « ${c.label} »`)
  }

  const saveRename = (s: Stg) => {
    if (ui.renaming !== s.iri) return
    const label = ui.renameDraft.trim()
    set({ renaming: null })
    if (label && label !== s.label) void a.renameStage(s, label)
  }

  const submitStage = (e: FormEvent) => {
    e.preventDefault()
    const label = ui.stageDraft.trim()
    if (!label) return
    const used = [...stages.map((s) => s.color), ui.stageColor]
    set({ addingStage: false, stageDraft: '', stageColor: STAGE_PALETTE.find((c) => !used.includes(c)) ?? STAGE_PALETTE[0] })
    void a.createStage(label, ui.stageColor)
  }

  return (
    <div className="stack-12">
      <div className="board-head">
        <h2 className="section-label">Ton flux · {stages.length} étapes</h2>
        {edit && <span className="t-muted fs-125">Glisse les cartes d’une étape à l’autre, et les étapes par leur poignée ⠿</span>}
      </div>
      <div className="board hscroll">
        {stages.map((c, ci) => {
          const cards = v.filtered.filter((t) => t.stage === c.iri)
          const total = m.tasks.filter((t) => t.stage === c.iri).length
          const menuOpen = ui.colMenu === c.iri
          const renaming = ui.renaming === c.iri
          const canLeft = !c.done && ci > 0
          const canRight = !c.done && ci < stages.length - 1 && !stages[ci + 1].done
          const item = (onClick: () => void, icon: React.ReactNode, label: string, extra?: string) => (
            <button type="button" className={cx('menu-item menu-item-sm', extra)} onClick={onClick}>{icon}{label}</button>
          )
          return (
            <div
              key={c.iri}
              className={cx('col', over?.col === c.iri && (over.stage ? 'is-over-stage' : 'is-over'), draggingCol === c.iri && 'is-dragging')}
              onDragOver={(e) => edit && e.preventDefault()}
              onDragEnter={() => (drag.current.card || drag.current.stage) && setOver({ col: c.iri, stage: !!drag.current.stage })}
              onDrop={(e) => onDrop(e, c)}
            >
              <div
                className="colhead"
                draggable={edit && !c.done && !renaming}
                title={c.done ? '« Terminé » reste toujours la dernière étape' : edit ? 'Glisse pour déplacer l’étape' : undefined}
                onDragStart={(e) => {
                  if (e.target !== e.currentTarget) return
                  drag.current = { stage: c.iri }
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', 'stage')
                  const col = e.currentTarget.parentElement
                  if (col) e.dataTransfer.setDragImage(col, 40, 20)
                  setTimeout(() => setDraggingCol(c.iri), 0)
                  set({ colMenu: null, confirmDel: null })
                }}
                onDragEnd={endDrag}
              >
                {!c.done && edit && <Grip />}
                {c.done && <Icon name="lock" size={14} className="col-lock" />}
                <span className="dot10" style={{ background: c.color }} />
                {renaming ? (
                  <form className="grow flex" onSubmit={(e) => (e.preventDefault(), saveRename(c))}>
                    <input
                      className="rename-input"
                      value={ui.renameDraft}
                      autoFocus
                      onChange={(e) => set({ renameDraft: e.target.value })}
                      onBlur={() => saveRename(c)}
                      aria-label="Nom de l’étape"
                    />
                  </form>
                ) : (
                  <h3 className="col-title">{c.label}</h3>
                )}
                <span className="col-count">{cards.length}</span>
                {edit && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-32 t-muted"
                    aria-label={`Options de l’étape ${c.label}`}
                    aria-expanded={menuOpen}
                    onClick={() => set({ colMenu: menuOpen ? null : c.iri, confirmDel: null })}
                  >
                    <Icon name="dots" size={16} />
                  </button>
                )}
              </div>

              {menuOpen && (
                <div key={String(ui.confirmDel === c.iri)} className="col-menu anim-pop">
                  {ui.confirmDel !== c.iri ? (
                    <>
                      {item(() => set({ renaming: c.iri, renameDraft: c.label, colMenu: null }), <Icon name="edit" size={15} />, 'Renommer')}
                      {canLeft && item(() => swap(c, -1), <Icon name="left" size={15} sw={2.2} />, 'Déplacer à gauche')}
                      {canRight && item(() => swap(c, 1), <Icon name="right" size={15} sw={2.2} />, 'Déplacer à droite')}
                      {!c.done && item(() => (total ? set({ confirmDel: c.iri }) : void a.removeStage(c, null)), <Icon name="trash" size={15} />, 'Supprimer l’étape', 't-danger')}
                    </>
                  ) : (
                    <>
                      <div className="confirm-text">
                        <span className="confirm-title">Supprimer « {c.label} » ?</span>
                        <span className="confirm-sub">{total > 1 ? `Ses ${total} cartes` : 'Sa carte'} iront dans :</span>
                      </div>
                      {stages.filter((x) => x !== c).map((x) => (
                        <button key={x.iri} type="button" className="menu-item menu-item-sm" onClick={() => void a.removeStage(c, x)}>
                          <Icon name="right" size={15} sw={2.2} />
                          <span className="grow ellipsis">{x.label}</span>
                          <span className="dot9" style={{ background: x.color }} />
                        </button>
                      ))}
                      <span className="menu-sep" aria-hidden="true" />
                      {item(() => void a.removeStage(c, null), <Icon name="trash" size={15} />, 'Supprimer aussi les cartes', 't-danger')}
                      {item(() => set({ confirmDel: null }), <Icon name="left" size={15} sw={2.2} />, 'Retour', 't-muted')}
                    </>
                  )}
                </div>
              )}

              {cards.map((t, i) => {
                const d = decorate(m, t, ui.justAdded)
                return (
                  <div
                    key={t.iri}
                    className={cx('kcard', d.isNew ? 'anim-new' : 'anim-card')}
                    draggable={edit}
                    onDragStart={(e) => {
                      drag.current = { card: t.iri }
                      e.dataTransfer.effectAllowed = 'move'
                      e.dataTransfer.setData('text/plain', t.title)
                    }}
                    onDragEnd={endDrag}
                    style={{ animationDelay: Math.min(i * 45, 400) + 'ms' }}
                  >
                    <div className="kcard-top">
                      <span className="kcard-proj"><span className="sq8" style={{ background: d.projColor }} /><span className="ellipsis">{d.projName}</span></span>
                      {d.prioHigh && <span className="pill pill-warn pill-sm">Urgent</span>}
                    </div>
                    <button type="button" className={cx('kcard-title', d.done && 'is-done')} onClick={() => set({ openId: t.iri })}>{t.title}</button>
                    <div className="kcard-foot"><DueMeta d={d} /><Avatar p={d.pe} size={28} /></div>
                  </div>
                )
              })}

              {edit && (ui.addingCard === c.iri ? (
                <form className="add-card anim-chip" onSubmit={(e) => void submitCard(e, c)}>
                  <input
                    className="add-card-input"
                    value={ui.cardDraft}
                    autoFocus
                    onChange={(e) => set({ cardDraft: e.target.value })}
                    onKeyDown={(e) => e.key === 'Escape' && (e.preventDefault(), set({ addingCard: null, cardDraft: '' }))}
                    aria-label={`Nouvelle carte dans ${c.label}`}
                    autoComplete="off"
                    placeholder="Titre de la carte… @pseudo #projet"
                  />
                  <div className="add-card-foot">
                    <span className="hint-xs">Entrée pour ajouter · Échap pour fermer</span>
                    <button type="submit" className="btn btn-accent btn-34">Ajouter</button>
                  </div>
                </form>
              ) : (
                <button type="button" className="ghost ghost-add" onClick={() => set({ addingCard: c.iri, cardDraft: '', colMenu: null })}>
                  <Icon name="plus" size={15} sw={2.4} />Ajouter une carte
                </button>
              ))}
            </div>
          )
        })}

        {edit && (ui.addingStage ? (
          <form className="stage-form anim-chip" onSubmit={submitStage} aria-label="Nouvelle étape">
            <label htmlFor="stage-name" className="label-13">Nom de la nouvelle étape</label>
            <input id="stage-name" className="input-field" value={ui.stageDraft} autoFocus onChange={(e) => set({ stageDraft: e.target.value })} autoComplete="off" placeholder="ex. À valider, En attente…" />
            <div className="wrap-6">
              {['À valider', 'En attente', 'Bloqué', 'Livré'].filter((l) => !stages.some((x) => norm(x.label) === norm(l))).map((l) => (
                <button key={l} type="button" className="pill-btn" onClick={() => set({ stageDraft: l })}>{l}</button>
              ))}
            </div>
            <div className="row-8">
              {STAGE_PALETTE.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  className="swatch swatch-28"
                  aria-label={`Couleur ${i + 1}`}
                  aria-pressed={ui.stageColor === c}
                  onClick={() => set({ stageColor: c })}
                  style={{ background: c, boxShadow: ui.stageColor === c ? `0 0 0 3px var(--surface),0 0 0 5px ${c}` : undefined }}
                />
              ))}
            </div>
            <div className="row-8">
              <button type="submit" className="btn btn-accent btn-42 grow">Créer l’étape</button>
              <button type="button" className="btn btn-outline btn-42" onClick={() => set({ addingStage: false, stageDraft: '' })}>Annuler</button>
            </div>
          </form>
        ) : (
          <button type="button" className="ghost ghost-stage" onClick={() => set({ addingStage: true, stageDraft: '', colMenu: null })}>
            <span className="ghost-stage-icon" aria-hidden="true"><Icon name="plus" size={18} sw={2.4} /></span>
            <span className="ghost-stage-title">Nouvelle étape</span>
            <span className="ghost-stage-sub">À valider, En attente, Livré…</span>
          </button>
        ))}
      </div>
    </div>
  )
}
