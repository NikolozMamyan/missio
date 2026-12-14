import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { api } from '../api/client'
import type { ApiProject, ApiSection, ApiStage, ApiSubtask, ApiTask, ApiUser, Collection, Iri, Me, Role } from '../api/types'
import { firstName } from '../lib/text'

export const K = {
  users: ['users'],
  stages: ['stages'],
  projects: ['projects'],
  sections: ['sections'],
  tasks: ['tasks'],
  subtasks: ['subtasks'],
  activities: (project: Iri) => ['activities', project],
  comments: (task: Iri) => ['comments', task],
} as const

export const fetchList = <T>(path: string) => api<Collection<T>>(path).then((d) => d.member)

export interface Person {
  iri: Iri
  id: number
  handle: string
  name: string
  full: string
  initials: string
  bg: string
  fg: string
  email: string
  invited: boolean
  role: Role
  isMe: boolean
  /** From another team, met in a shared project. */
  external: boolean
}

export interface Proj {
  iri: Iri
  id: number
  name: string
  tag: string
  color: string
  members: Iri[]
  createdBy: Iri | null
}

export interface Stg {
  iri: Iri
  id: number
  label: string
  color: string
  position: number
  done: boolean
  project: Iri | null
}

export interface Sect {
  iri: Iri
  id: number
  project: Iri
  name: string
  position: number
}

export interface TaskVM {
  iri: Iri
  id: number
  title: string
  project: Iri | null
  section: Iri | null
  stage: Iri
  assignee: Iri | null
  due: string | null
  time: string
  prio: boolean
  completedAt: string | null
  createdBy: Iri | null
  position: number
  subs: ApiSubtask[]
}

export interface Model {
  me: Person
  canEdit: boolean
  people: Person[]
  projects: Proj[]
  stages: Stg[]
  sections: Sect[]
  tasks: TaskVM[]
  person: (iri: Iri | null | undefined) => Person
  proj: (iri: Iri | null | undefined) => Proj | undefined
  stage: (iri: Iri) => Stg
  /** Stages of a project (null = tasks without a project), done last. */
  stagesOf: (project: Iri | null) => Stg[]
  firstStageOf: (project: Iri | null) => Stg | undefined
  doneStageOf: (project: Iri | null) => Stg | undefined
  isOpen: (t: TaskVM) => boolean
  /** Same rules as the API: the projects one belongs to, and one's own tasks without a project. */
  canSee: (p: Person, t: TaskVM) => boolean
  /** Rename / delete: team admins and the project's creator. */
  canManage: (p: Proj) => boolean
}

const UNKNOWN: Person = {
  iri: '', id: 0, handle: 'inconnu', name: 'Personne', full: 'Personne', initials: '?', bg: 'var(--sunken-2)', fg: 'var(--muted)',
  email: '', invited: false, role: 'member', isMe: false, external: false,
}

const POLL = 20_000

export function useModel(me: Me): Model | null {
  const users = useQuery({ queryKey: K.users, queryFn: () => fetchList<ApiUser>('/users'), refetchInterval: POLL })
  const stages = useQuery({ queryKey: K.stages, queryFn: () => fetchList<ApiStage>('/stages'), refetchInterval: POLL })
  const projects = useQuery({ queryKey: K.projects, queryFn: () => fetchList<ApiProject>('/projects'), refetchInterval: POLL })
  const sections = useQuery({ queryKey: K.sections, queryFn: () => fetchList<ApiSection>('/sections'), refetchInterval: POLL })
  const tasks = useQuery({ queryKey: K.tasks, queryFn: () => fetchList<ApiTask>('/tasks'), refetchInterval: POLL })
  const subtasks = useQuery({ queryKey: K.subtasks, queryFn: () => fetchList<ApiSubtask>('/subtasks'), refetchInterval: POLL })

  return useMemo(() => {
    if (!users.data || !stages.data || !projects.data || !sections.data || !tasks.data || !subtasks.data) return null

    const people: Person[] = users.data.map((u) => {
      const isMe = u['@id'] === me['@id']
      return {
        iri: u['@id'], id: u.id, handle: u.handle, name: firstName(u.fullName), full: u.fullName, initials: u.initials,
        bg: isMe ? 'var(--me-bg)' : u.avatarBg, fg: isMe ? 'var(--me-fg)' : u.avatarFg,
        email: u.email, invited: u.pending, role: u.role, isMe, external: u.team !== me.team['@id'],
      }
    })
    // "Moi" first, like in the mockups.
    people.sort((a, b) => Number(b.isMe) - Number(a.isMe))
    const meP = people.find((p) => p.isMe) ?? { ...UNKNOWN, iri: me['@id'], id: me.id, handle: me.handle, full: me.fullName, name: firstName(me.fullName), initials: me.initials, isMe: true }

    const subsByTask = new Map<Iri, ApiSubtask[]>()
    for (const s of subtasks.data) {
      const l = subsByTask.get(s.task) ?? []
      l.push(s)
      subsByTask.set(s.task, l)
    }

    const stg: Stg[] = stages.data
      .map((s) => ({ iri: s['@id'], id: s.id, label: s.label, color: s.color, position: s.position, done: s.done, project: s.project ?? null }))
      .sort((a, b) => Number(a.done) - Number(b.done) || a.position - b.position)
    const doneIris = new Set(stg.filter((s) => s.done).map((s) => s.iri))

    const tk: TaskVM[] = tasks.data.map((t) => ({
      iri: t['@id'], id: t.id, title: t.title, project: t.project ?? null, section: t.section ?? null, stage: t.stage,
      assignee: t.assignee ?? null, due: t.dueDate ?? null, time: t.dueTime ?? '', prio: t.urgent,
      completedAt: t.completedAt ?? null, createdBy: t.createdBy ?? null, position: t.position, subs: subsByTask.get(t['@id']) ?? [],
    }))
      // Same order as the API: position, then newest first.
      .sort((x, y) => x.position - y.position || y.id - x.id)

    const byIri = new Map(people.map((p) => [p.iri, p]))
    const pj: Proj[] = projects.data.map((p) => ({ iri: p['@id'], id: p.id, name: p.name, tag: p.tag, color: p.color, members: p.members, createdBy: p.createdBy ?? null }))
    const pjByIri = new Map(pj.map((p) => [p.iri, p]))
    const stByIri = new Map(stg.map((s) => [s.iri, s]))
    const team = stg.filter((s) => s.project === null)
    // A project without stages of its own (not created through the API) uses the team's.
    const stagesOf = (p: Iri | null) => {
      const own = p ? stg.filter((s) => s.project === p) : team
      return own.length ? own : team
    }

    return {
      me: meP,
      canEdit: me.role !== 'guest',
      people,
      projects: pj,
      stages: stg,
      sections: sections.data.map((s) => ({ iri: s['@id'], id: s.id, project: s.project, name: s.name, position: s.position })),
      tasks: tk,
      person: (iri) => (iri && byIri.get(iri)) || UNKNOWN,
      proj: (iri) => (iri ? pjByIri.get(iri) : undefined),
      stage: (iri) => stByIri.get(iri) ?? stg[0],
      stagesOf,
      firstStageOf: (p) => stagesOf(p).find((s) => !s.done),
      doneStageOf: (p) => stagesOf(p).find((s) => s.done),
      isOpen: (t) => !doneIris.has(t.stage),
      canSee: (p, t) => {
        const pr = t.project ? pjByIri.get(t.project) : undefined
        if (t.project) return !!pr?.members.includes(p.iri)
        return p.role !== 'guest' && (t.assignee === p.iri || t.createdBy === p.iri)
      },
      canManage: (p) => me.role === 'admin' || (me.role !== 'guest' && p.createdBy === me['@id']),
    }
  }, [me, users.data, stages.data, projects.data, sections.data, tasks.data, subtasks.data])
}
