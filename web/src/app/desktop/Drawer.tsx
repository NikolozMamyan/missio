import { useQuery } from '@tanstack/react-query'
import { useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { ApiComment } from '../../api/types'
import { Avatar } from '../../components/Avatar'
import { Icon, Tick } from '../../components/Icon'
import { ago } from '../../lib/dates'
import { cx } from '../../lib/text'
import type { Actions } from '../actions'
import { fetchList, K, type Model } from '../model'
import { applySuggestion, suggestions } from '../parse'
import { RichText } from '../shared/RichText'
import { useUi } from '../ui'
import { decorate } from './task'

export function Drawer({ m, a }: { m: Model; a: Actions }) {
  const { ui, set } = useUi()
  const t = m.tasks.find((x) => x.iri === ui.openId)
  const [title, setTitle] = useState(t?.title ?? '')
  const [subDraft, setSubDraft] = useState('')
  const [comment, setComment] = useState('')
  const [mIdx, setMIdx] = useState(0)
  const [mClosed, setMClosed] = useState(false)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const commentRef = useRef<HTMLTextAreaElement>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  // Grow the title field to show long titles in full.
  useLayoutEffect(() => {
    const el = titleRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  }, [title, ui.openId])
  // The comment box grows with its text (up to a few lines, then scrolls).
  useLayoutEffect(() => {
    const el = commentRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 160) + 'px'
  }, [comment])
  const comments = useQuery({
    queryKey: K.comments(ui.openId ?? ''),
    queryFn: () => fetchList<ApiComment>('/comments?task=' + encodeURIComponent(ui.openId ?? '')),
    enabled: !!t,
  })
  if (!t) return null

  const d = decorate(m, t, null)
  const edit = m.canEdit
  const close = () => set({ openId: null })

  const saveTitle = () => {
    const v = title.trim()
    if (v && v !== t.title) void a.patchTask(t, { title: v })
    else setTitle(t.title)
  }
  const addSub = (e: FormEvent) => {
    e.preventDefault()
    const v = subDraft.trim()
    if (!v) return
    setSubDraft('')
    void a.addSub(t, v)
  }
  const send = async (e?: FormEvent) => {
    e?.preventDefault()
    const v = comment.trim()
    if (v && (await a.addComment(t, v))) setComment('')
  }
  // "@" button: starts a mention where the cursor is and opens the list.
  const startMention = () => {
    const el = commentRef.current
    const at = el?.selectionStart ?? comment.length
    const before = comment.slice(0, at)
    const next = before + (before && !/\s$/.test(before) ? ' @' : '@') + comment.slice(at)
    setComment(next)
    setMClosed(false)
    setMIdx(0)
    requestAnimationFrame(() => {
      el?.focus()
      const pos = next.length - (comment.length - at)
      el?.setSelectionRange(pos, pos)
    })
  }
  // "@" autocomplete in the comment field (mentioned members get an e-mail).
  const found = mClosed ? null : suggestions(m, comment)
  const sg = found?.sym === '@' ? { ...found, items: found.items.filter(({ p }) => m.canSee(p, t)) } : null
  const idx = sg ? Math.min(mIdx, sg.items.length - 1) : 0
  const pick = (key: string) => (setComment(applySuggestion(comment, '@', key)), setMIdx(0))
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!sg?.items.length) {
      // Enter sends, Shift+Enter goes to the next line.
      // On touch screens Enter goes to the line: the send button is right there.
      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !matchMedia('(hover: none)').matches) (e.preventDefault(), void send())
      return
    }
    const n = sg.items.length
    if (e.key === 'ArrowDown') (e.preventDefault(), setMIdx((idx + 1) % n))
    else if (e.key === 'ArrowUp') (e.preventDefault(), setMIdx((idx - 1 + n) % n))
    else if (e.key === 'Enter' || e.key === 'Tab') (e.preventDefault(), pick(sg.items[idx].p.handle))
    else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), setMClosed(true))
  }

  return (
    <>
      <button type="button" className="scrim anim-fade" onClick={close} aria-label="Fermer le détail" />
      <aside className="drawer anim-drawer" aria-label="Détail de la tâche">
        <div className="drawer-top">
          {edit ? (
            <label className="proj-chip proj-select">
              <span className="sq9" style={{ background: d.projColor }} />
              <select
                value={t.project ?? ''}
                onChange={(e) => void a.patchTask(t, { project: e.target.value || null, section: null })}
                aria-label="Projet"
              >
                <option value="">Sans projet</option>
                {m.projects.map((p) => <option key={p.iri} value={p.iri}>{p.name}</option>)}
              </select>
            </label>
          ) : (
            <span className="proj-chip"><span className="sq9" style={{ background: d.projColor }} />{d.projName}</span>
          )}
          <button type="button" className="icon-btn icon-btn-40" onClick={close} aria-label="Fermer"><Icon name="close" size={18} sw={2.2} /></button>
        </div>

        {edit ? (
          <textarea
            className="drawer-title title-input"
            ref={titleRef}
            value={title}
            rows={1}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, ''))}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
            aria-label="Titre de la tâche"
          />
        ) : (
          <h2 className="drawer-title">{t.title}</h2>
        )}

        <div className="stack-10">
          <span className="field-label">Étape</span>
          <div role="group" aria-label="Étape" className="wrap-6">
            {m.stagesOf(t.project ?? null).map((x) => {
              const on = t.stage === x.iri
              return (
                <button key={x.iri} type="button" disabled={!edit} className={cx('status-pill', on && 'is-on')} aria-pressed={on} onClick={() => void a.patchTask(t, { stage: x.iri })}>
                  <span className="dot8" style={{ background: x.color }} />{x.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="stack-12">
          <span className="field-label">Attribuée à</span>
          <div className="wrap-12">
            {m.people.filter((p) => t.project || !p.external).map((p) => {
              const on = t.assignee === p.iri
              return (
                <button
                  key={p.iri}
                  type="button"
                  disabled={!edit}
                  className={cx('assign', on && 'is-on')}
                  aria-pressed={on}
                  title={`${p.full} · @${p.handle}${p.invited ? ' (invitation envoyée)' : ''}`}
                  onClick={() => void a.assign(t, p)}
                >
                  <Avatar p={p} size={44} title="" />
                  <span className="assign-name">{p.isMe ? 'Moi' : p.name}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="grid-2">
          <label className="info-box">
            <span className="info-label">Échéance</span>
            <span className="info-row">
              <input
                type="date"
                className="info-input"
                value={t.due ?? ''}
                disabled={!edit}
                onChange={(e) => void a.patchTask(t, { dueDate: e.target.value || null })}
                aria-label="Date d’échéance"
              />
              <input
                type="time"
                className="info-input info-time"
                value={t.time}
                disabled={!edit || !t.due}
                onChange={(e) => void a.patchTask(t, { dueTime: e.target.value || null })}
                aria-label="Heure"
              />
            </span>
          </label>
          <button type="button" disabled={!edit} className={cx('info-box prio-box', t.prio && 'is-urgent')} onClick={() => void a.patchTask(t, { urgent: !t.prio })}>
            <span className="info-label">Priorité · clique pour changer</span>
            <span className="info-value">{t.prio ? 'Urgent' : 'Normale'}</span>
          </button>
        </div>

        <div className="stack-10">
          <div className="card-head">
            <span className="field-label">Sous-tâches</span>
            <span className="t-muted fs-125">{t.subs.length ? d.subCount : ''}</span>
          </div>
          {t.subs.map((s) => (
            <div key={s['@id']} className="sub-line">
              <button type="button" className="sub-row" disabled={!edit} onClick={() => void a.toggleSub(s)}>
                <span className={cx('sub-check', s.done && 'is-done chk-pop')}>{s.done && <Tick size={12} sw={3.4} />}</span>
                <span className={cx('sub-text', s.done && 'is-done')}>{s.title}</span>
              </button>
              {edit && (
                <button type="button" className="icon-btn icon-btn-32 t-muted sub-del" aria-label={`Supprimer ${s.title}`} onClick={() => void a.deleteSub(s)}>
                  <Icon name="close" size={14} sw={2.2} />
                </button>
              )}
            </div>
          ))}
          {!t.subs.length && !edit && <span className="t-muted fs-13">Aucune sous-tâche pour l’instant.</span>}
          {edit && (
            <form onSubmit={addSub} className="field">
              <input className="field-input" value={subDraft} onChange={(e) => setSubDraft(e.target.value)} placeholder="Ajouter une sous-tâche…" aria-label="Nouvelle sous-tâche" />
            </form>
          )}
        </div>

        <div className="stack-8">
          <label htmlFor="comment" className="field-label">Commentaires{comments.data?.length ? ` · ${comments.data.length}` : ''}</label>
          {comments.data && !comments.data.length && <span className="t-muted fs-13">Aucun commentaire pour l’instant.</span>}
          {comments.data?.map((c) => {
            const p = m.person(c.author)
            const mine = c.author === m.me.iri
            return (
              <div key={c['@id']} className="comment anim-chip">
                <Avatar p={p} size={28} title={p.full} />
                <div className="comment-body">
                  <span className="comment-meta">
                    <span className="grow"><strong>{p.isMe ? 'Toi' : p.name}</strong> · {ago(c.createdAt)}</span>
                    {mine && (confirmDel === c['@id'] ? (
                      <span className="row-8">
                        <button type="button" className="link-btn t-danger" onClick={() => void a.deleteComment(t, c)}>Supprimer</button>
                        <button type="button" className="link-btn" onClick={() => setConfirmDel(null)}>Annuler</button>
                      </span>
                    ) : (
                      <button type="button" className="icon-btn icon-btn-24 t-muted comment-del" aria-label="Supprimer mon commentaire" onClick={() => setConfirmDel(c['@id'])}>
                        <Icon name="trash" size={13} />
                      </button>
                    ))}
                  </span>
                  <span className="comment-text"><RichText m={m} text={c.body} /></span>
                </div>
              </div>
            )
          })}
          <form className="field comment-form" onSubmit={(e) => void send(e)}>
            <textarea
              ref={commentRef}
              id="comment"
              rows={1}
              className="field-input comment-input"
              value={comment}
              onChange={(e) => (setComment(e.target.value), setMClosed(false), setMIdx(0))}
              onKeyDown={onKey}
              autoComplete="off"
              placeholder="Écris un commentaire…"
            />
            <button type="button" className="icon-btn icon-btn-36 t-muted comment-at" onClick={startMention} aria-label="Mentionner quelqu’un" title="Mentionner quelqu’un (il reçoit un e-mail)">@</button>
            <button type="submit" className="icon-btn icon-btn-36 comment-send" disabled={!comment.trim()} aria-label="Envoyer le commentaire" title="Envoyer (Entrée)">
              <Icon name="send" size={16} />
            </button>
            {sg && sg.items.length > 0 && (
              <div className="sugg-pop sugg-pop-up anim-pop" role="listbox" aria-label="Mentionner">
                <span className="pop-label">Mentionner</span>
                {sg.items.map(({ p }, i) => (
                  <button
                    key={p.iri}
                    type="button"
                    role="option"
                    aria-selected={i === idx}
                    className={cx('menu-item sugg-item', i === idx && 'is-on')}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(p.handle)}
                  >
                    <Avatar p={p} size={30} title="" className="av-sugg" />
                    <span className="sugg-text">
                      <span className="sugg-primary">@{p.handle}</span>
                      <span className="sugg-secondary ellipsis">{p.full}{p.invited ? ' · invitation envoyée' : ''}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </form>
          <span className="t-muted fs-12 comment-hint">Entrée pour envoyer · Maj+Entrée pour aller à la ligne · @ pour prévenir quelqu’un par e-mail</span>
        </div>

        {edit && (
          <div className="drawer-actions">
            <button type="button" className={cx('btn btn-50 grow', d.done ? 'btn-soft' : 'btn-accent')} onClick={() => void a.toggle(t)}>
              <Icon name="check" size={18} sw={2.6} />{d.done ? 'Rouvrir la tâche' : 'Marquer comme terminée'}
            </button>
            <button type="button" className="btn btn-outline btn-square-50 t-danger" onClick={() => a.deleteTask(t)} aria-label="Supprimer la tâche">
              <Icon name="trash" size={18} />
            </button>
          </div>
        )}
      </aside>
    </>
  )
}
