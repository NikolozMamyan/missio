export type Iri = string
export type Role = 'admin' | 'member' | 'guest'

export interface Collection<T> {
  member: T[]
  totalItems: number
}

export interface Me {
  '@id': Iri
  id: number
  email: string
  handle: string
  fullName: string
  initials: string
  role: Role
  emailNotifications: boolean
  team: { '@id': Iri; name: string }
}

export interface ApiUser {
  '@id': Iri
  id: number
  email: string
  handle: string
  fullName: string
  initials: string
  role: Role
  avatarBg: string
  avatarFg: string
  pending: boolean
  team: Iri
}

export interface ApiStage {
  '@id': Iri
  id: number
  label: string
  color: string
  position: number
  done: boolean
  /** Absent: the team's stages, used by tasks without a project. */
  project?: Iri
}

export interface ApiProject {
  '@id': Iri
  id: number
  name: string
  tag: string
  color: string
  members: Iri[]
  createdBy?: Iri | null
}

export interface ApiSection {
  '@id': Iri
  id: number
  project: Iri
  name: string
  position: number
}

// Null values are omitted by the API, hence the optional keys.
export interface ApiTask {
  '@id': Iri
  id: number
  title: string
  project?: Iri | null
  section?: Iri | null
  stage: Iri
  assignee?: Iri | null
  createdBy?: Iri | null
  dueDate?: string | null
  dueTime?: string | null
  urgent: boolean
  position: number
  createdAt: string
  completedAt?: string | null
}

export interface ApiSubtask {
  '@id': Iri
  id: number
  task: Iri
  title: string
  done: boolean
  position: number
}

export interface ApiActivity {
  '@id': Iri
  id: number
  project: Iri
  actor?: Iri | null
  type: string
  text: string
  quote?: string | null
  createdAt: string
}

export interface ApiComment {
  '@id': Iri
  id: number
  task: Iri
  author?: Iri | null
  body: string
  createdAt: string
}

export interface InvitedMember {
  user: Iri
  email: string
  handle: string
  /** Null for someone who already had an account: they just joined the projects. */
  inviteUrl: string | null
  emailSent: boolean
  existing?: boolean
}
