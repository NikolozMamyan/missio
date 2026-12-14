import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api, ApiError } from '../api/client'
import type { ApiComment, ApiProject, ApiSection, ApiStage, ApiSubtask, ApiTask, InvitedMember, Iri, Role } from '../api/types'
import { K, type Model, type Person, type Proj, type Stg, type TaskVM } from './model'
import { useUi } from './ui'

type WithId = { '@id': Iri }
const path = (iri: Iri) => iri.replace(/^\/api/, '')
const json = (body: unknown) => JSON.stringify(body)

/* Deletions wait for the undo window; pending ones are flushed if the page is closed. */
const pendingDeletes = new Map<Iri, number>()
const flushDelete = (iri: Iri) => {
  window.clearTimeout(pendingDeletes.get(iri))
  pendingDeletes.delete(iri)
  return fetch('/api' + path(iri), { method: 'DELETE', credentials: 'same-origin', keepalive: true })
}
window.addEventListener('pagehide', () => pendingDeletes.forEach((_, iri) => void flushDelete(iri)))

export interface NewTask {
  title: string
  project?: Iri | null
  section?: Iri | null
  assignee?: Iri | null
  stage?: Iri | null
  dueDate?: string | null
  dueTime?: string | null
  urgent?: boolean
}

export interface Invitee {
  email: string
  handle: string
  fullName: string
}

export function useActions(m: Model) {
  const qc = useQueryClient()
  const { flash, set } = useUi()

  return useMemo(() => {
    const setList = <T extends WithId>(key: QueryKey, fn: (l: T[]) => T[]) => qc.setQueryData<T[]>(key, (l) => (l ? fn(l) : l))
    const replace = <T extends WithId>(key: QueryKey, item: T) => setList<T>(key, (l) => l.map((x) => (x['@id'] === item['@id'] ? item : x)))
    const fail = (e: unknown) => {
      flash(e instanceof ApiError ? e.message : 'Action impossible, vérifie ta connexion.')
      void qc.invalidateQueries()
    }
    const refreshActivity = () => void qc.invalidateQueries({ queryKey: ['activities'] })

    /** Optimistic PATCH on a list item. */
    async function patch<T extends WithId>(key: QueryKey, iri: Iri, body: Partial<T>) {
      await qc.cancelQueries({ queryKey: key })
      setList<T>(key, (l) => l.map((x) => (x['@id'] === iri ? { ...x, ...body } : x)))
      try {
        const saved = await api<T>(path(iri), { method: 'PATCH', body: json(body) })
        replace(key, saved)
        return saved
      } catch (e) {
        fail(e)
        throw e
      }
    }

    /** The server adds the assignee of a project task to the project: refresh its members. */
    const syncMembers = (t: ApiTask) => {
      const pr = m.proj(t.project)
      if (pr && t.assignee && !pr.members.includes(t.assignee)) void qc.invalidateQueries({ queryKey: K.projects })
    }

    const patchTask = (t: TaskVM | Iri, body: Partial<ApiTask>) =>
      patch<ApiTask>(K.tasks, typeof t === 'string' ? t : t.iri, body).then((r) => {
        refreshActivity()
        syncMembers(r)
        return r
      })

    /** A project always has an open stage: recreate "À faire" if all were deleted. */
    async function openStage(project: Iri | null): Promise<Iri> {
      const first = m.firstStageOf(project)
      if (first) return first.iri
      const s = await api<ApiStage>('/stages', { method: 'POST', body: json({ label: 'À faire', color: '#9C9AA3', project: project ?? undefined }) })
      void qc.invalidateQueries({ queryKey: K.stages })
      return s['@id']
    }

    async function createTask(data: NewTask) {
      try {
        const t = await api<ApiTask>('/tasks', {
          method: 'POST',
          body: json({ assignee: m.me.iri, ...data, stage: data.stage ?? (await openStage(data.project ?? null)) }),
        })
        await qc.cancelQueries({ queryKey: K.tasks })
        setList<ApiTask>(K.tasks, (l) => [t, ...l.filter((x) => x['@id'] !== t['@id'])])
        set({ justAdded: t['@id'] })
        refreshActivity()
        syncMembers(t)
        return t
      } catch (e) {
        fail(e)
        return null
      }
    }

    /** Saves a new stage order (the done stage stays last); `undo` makes it undoable. */
    async function reorderStages(order: Stg[], undo?: { prev: Stg[]; label: string }) {
      const pos = new Map((qc.getQueryData<ApiStage[]>(K.stages) ?? []).map((x) => [x['@id'], x.position]))
      const changed = order.flatMap((st, i) => (pos.get(st.iri) !== i ? [{ st, i }] : []))
      if (!changed.length) return
      setList<ApiStage>(K.stages, (l) => l.map((x) => ({ ...x, position: order.findIndex((o) => o.iri === x['@id']) })))
      try {
        await Promise.all(changed.map(({ st, i }) => api(path(st.iri), { method: 'PATCH', body: json({ position: i }) })))
      } catch (e) {
        fail(e)
        return
      }
      if (undo) flash(`Étape « ${undo.label} » déplacée`, () => void reorderStages(undo.prev))
    }

    return {
      patchTask,

      async toggle(t: TaskVM, ctx: 'd' | 'm' | 'p' = 'd') {
        const wasOpen = m.isOpen(t)
        const prevStage = t.stage
        const target = wasOpen ? m.doneStageOf(t.project)?.iri : await openStage(t.project)
        if (!target) return
        await patchTask(t, { stage: target })
        if (!wasOpen) return
        if (ctx === 'm') flash('Bien joué, une de moins !')
        else if (ctx === 'p') flash('Bravo ! L’équipe est notifiée.')
        else flash(`« ${t.title} » est bouclée.`, () => void patchTask(t, { stage: prevStage }))
      },

      createTask,

      deleteTask(t: TaskVM) {
        const snapshot = qc.getQueryData<ApiTask[]>(K.tasks)
        const item = snapshot?.find((x) => x['@id'] === t.iri)
        setList<ApiTask>(K.tasks, (l) => l.filter((x) => x['@id'] !== t.iri))
        set({ openId: null })
        pendingDeletes.set(t.iri, window.setTimeout(() => {
          flushDelete(t.iri).then(refreshActivity, fail)
        }, 5400))
        flash('Tâche supprimée', () => {
          window.clearTimeout(pendingDeletes.get(t.iri))
          pendingDeletes.delete(t.iri)
          if (item) setList<ApiTask>(K.tasks, (l) => [item, ...l])
        })
      },

      async assign(t: TaskVM, p: Person, undoable = false) {
        if (t.assignee === p.iri) return
        const prev = t.assignee
        await patchTask(t, { assignee: p.iri })
        const msg = p.isMe ? `Tu reprends « ${t.title} »` : `« ${t.title} » confiée à @${p.handle}`
        flash(msg, undoable ? () => void patchTask(t, { assignee: prev }) : undefined)
      },

      /** Drops `t` in `stage`; `order` lists the column's cards top to bottom, `t` included. */
      async placeCard(t: TaskVM, stage: Stg, order: Iri[]) {
        const before = new Map((qc.getQueryData<ApiTask[]>(K.tasks) ?? []).map((x) => [x['@id'], x]))
        const changes = order.flatMap((iri, position) => {
          const x = before.get(iri)
          if (!x) return []
          const body: Partial<ApiTask> = { position }
          if (iri === t.iri && x.stage !== stage.iri) body.stage = stage.iri
          return x.position !== position || body.stage ? [{ iri, body, undo: { position: x.position, stage: x.stage } as Partial<ApiTask> }] : []
        })
        if (!changes.length) return
        const apply = async (list: { iri: Iri; body: Partial<ApiTask> }[]) => {
          await qc.cancelQueries({ queryKey: K.tasks })
          setList<ApiTask>(K.tasks, (l) => l.map((x) => ({ ...x, ...list.find((c) => c.iri === x['@id'])?.body })))
          try {
            const saved = await Promise.all(list.map((c) => api<ApiTask>(path(c.iri), { method: 'PATCH', body: json(c.body) })))
            saved.forEach((s) => replace(K.tasks, s))
            refreshActivity()
          } catch (e) {
            fail(e)
            void qc.invalidateQueries({ queryKey: K.tasks })
          }
        }
        await apply(changes)
        const undo = () => void apply(changes.map((c) => ({ iri: c.iri, body: c.undo })))
        flash(t.stage !== stage.iri ? `« ${t.title} » → ${stage.label}` : 'Carte déplacée', undo)
      },
      async moveCard(t: TaskVM, stage: Stg) {
        if (t.stage === stage.iri) return
        const prev = t.stage
        await patchTask(t, { stage: stage.iri })
        flash(`« ${t.title} » → ${stage.label}`, () => void patchTask(t, { stage: prev }))
      },

      /* subtasks & comments */
      async toggleSub(s: ApiSubtask) {
        await patch<ApiSubtask>(K.subtasks, s['@id'], { done: !s.done })
      },
      async addSub(t: TaskVM, title: string) {
        try {
          const s = await api<ApiSubtask>('/subtasks', { method: 'POST', body: json({ task: t.iri, title, position: t.subs.length }) })
          await qc.cancelQueries({ queryKey: K.subtasks })
          setList<ApiSubtask>(K.subtasks, (l) => [...l, s])
        } catch (e) {
          fail(e)
        }
      },
      async deleteSub(s: ApiSubtask) {
        setList<ApiSubtask>(K.subtasks, (l) => l.filter((x) => x['@id'] !== s['@id']))
        await api(path(s['@id']), { method: 'DELETE' }).catch(fail)
      },
      async addComment(t: TaskVM, body: string) {
        try {
          const c = await api<ApiComment>('/comments', { method: 'POST', body: json({ task: t.iri, body }) })
          setList<ApiComment>(K.comments(t.iri), (l) => [...l, c])
          refreshActivity()
          const said = [...body.matchAll(/(?<![\w@])@([a-z0-9._-]+)/gi)].map((x) => x[1].toLowerCase())
          const named = [...new Set(said)].filter((h) => m.people.some((p) => p.handle.toLowerCase() === h && !p.isMe))
          flash(named.length ? `Commentaire envoyé · ${named.map((h) => '@' + h).join(', ')} prévenu${named.length > 1 ? 's' : ''} par e-mail` : 'Commentaire envoyé')
          return true
        } catch (e) {
          fail(e)
          return false
        }
      },

      async deleteComment(t: TaskVM, c: ApiComment) {
        try {
          await api(`/comments/${c.id}`, { method: 'DELETE' })
          setList<ApiComment>(K.comments(t.iri), (l) => l.filter((x) => x['@id'] !== c['@id']))
          flash('Commentaire supprimé')
        } catch (e) {
          fail(e)
        }
      },

      /* projects & sections */
      async createProject(name: string, color: string, members: Iri[], tag: string) {
        try {
          const p = await api<ApiProject>('/projects', { method: 'POST', body: json({ name, color, members, tag }) })
          await qc.cancelQueries({ queryKey: K.projects })
          setList<ApiProject>(K.projects, (l) => [...l, p])
          return p
        } catch (e) {
          fail(e)
          return null
        }
      },
      async renameProject(p: Iri, name: string) {
        await patch<ApiProject>(K.projects, p, { name }).catch(() => undefined)
      },
      async deleteProject(p: Iri, name: string) {
        try {
          await api(path(p), { method: 'DELETE' })
          set({ nav: 'today', query: '' })
          // Its tasks become "Sans projet" and its stages go with it.
          await Promise.all([K.projects, K.tasks, K.stages, K.sections].map((queryKey) => qc.invalidateQueries({ queryKey })))
          flash(`Projet « ${name} » supprimé · ses tâches sont maintenant sans projet`)
        } catch (e) {
          fail(e)
        }
      },
      async addToProject(p: Proj, who: Person) {
        try {
          await api(`/projects/${p.id}/members/${who.id}`, { method: 'PUT' })
          await qc.invalidateQueries({ queryKey: K.projects })
          refreshActivity()
          flash(`${who.full} a rejoint « ${p.name} »`)
          return true
        } catch (e) {
          fail(e)
          return false
        }
      },
      async removeFromProject(p: Proj, who: Person) {
        try {
          await api(`/projects/${p.id}/members/${who.id}`, { method: 'DELETE' })
          if (who.isMe) set({ nav: 'today', query: '', openId: null, mScreen: 'today', mProject: null })
          await Promise.all([K.projects, K.tasks, K.stages, K.sections, K.subtasks].map((queryKey) => qc.invalidateQueries({ queryKey })))
          refreshActivity()
          flash(who.isMe ? `Tu as quitté « ${p.name} »` : `${who.full} a été retiré·e de « ${p.name} »`)
          return true
        } catch (e) {
          fail(e)
          return false
        }
      },
      async createSection(project: Iri, name: string) {
        try {
          const s = await api<ApiSection>('/sections', { method: 'POST', body: json({ project, name }) })
          await qc.cancelQueries({ queryKey: K.sections })
          setList<ApiSection>(K.sections, (l) => [...l, s])
          return s
        } catch (e) {
          fail(e)
          return null
        }
      },

      /* stages */
      async renameStage(s: Stg, label: string) {
        await patch<ApiStage>(K.stages, s.iri, { label }).catch(() => undefined)
      },
      async createStage(label: string, color: string, project: Iri | null) {
        try {
          await api<ApiStage>('/stages', { method: 'POST', body: json({ label, color, project: project ?? undefined }) })
          await qc.invalidateQueries({ queryKey: K.stages }) // the server also moves "Terminé"
          flash(`Étape « ${label} » ajoutée`)
        } catch (e) {
          fail(e)
        }
      },
      reorderStages,
      async removeStage(s: Stg, target: Stg | null) {
        const cards = m.tasks.filter((t) => t.stage === s.iri)
        set({ colMenu: null, confirmDel: null })
        try {
          if (target) await Promise.all(cards.map((t) => api(path(t.iri), { method: 'PATCH', body: json({ stage: target.iri }) })))
          await api(path(s.iri), { method: 'DELETE' })
          await Promise.all([qc.invalidateQueries({ queryKey: K.stages }), qc.invalidateQueries({ queryKey: K.tasks })])
          let msg = `Étape « ${s.label} » supprimée`
          if (cards.length && target) msg += ` · ${cards.length} ${cards.length > 1 ? 'cartes déplacées' : 'carte déplacée'} dans « ${target.label} »`
          else if (cards.length) msg += ` avec ${cards.length} ${cards.length > 1 ? 'cartes' : 'carte'}`
          flash(msg)
        } catch (e) {
          fail(e)
        }
      },

      /* team */
      async invite(invitees: Invitee[], role: Role, projects: Iri[]) {
        const res = await api<{ invited: InvitedMember[] }>('/team/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: json({ invitees, role, projects }),
        })
        await Promise.all([qc.invalidateQueries({ queryKey: K.users }), qc.invalidateQueries({ queryKey: K.projects })])
        refreshActivity()
        return res.invited
      },
      async reinvite(p: Person) {
        try {
          return await api<InvitedMember>(`/team/members/${p.id}/invitation`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
        } catch (e) {
          fail(e)
          return null
        }
      },
      async removeMember(p: Person) {
        try {
          await api(`/team/members/${p.id}`, { method: 'DELETE' })
          await Promise.all([qc.invalidateQueries({ queryKey: K.users }), qc.invalidateQueries({ queryKey: K.tasks }), qc.invalidateQueries({ queryKey: K.projects })])
          flash(p.invited ? `Invitation de ${p.email} annulée` : `${p.full} a quitté tes projets · son compte Missio est conservé`)
        } catch (e) {
          fail(e)
        }
      },
    }
  }, [qc, m, flash, set])
}

export type Actions = ReturnType<typeof useActions>
