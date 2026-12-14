import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Iri } from '../api/types'

export type Theme = 'auto' | 'light' | 'dark'

/** Screen state shared by the desktop and mobile layouts (the mockup's `M.S` minus the data). */
export interface UiState {
  theme: Theme
  // desktop
  nav: string // 'today' | 'mine' | 'delegated' | 'all' | project IRI
  view: 'list' | 'board'
  query: string
  draft: string
  mIdx: number
  mClosed: boolean
  openId: Iri | null
  showNew: boolean
  showInvite: boolean
  inviteProjects: Iri[]
  showTeam: boolean
  membersOf: Iri | null
  colMenu: Iri | null
  confirmDel: Iri | null
  renaming: Iri | null
  renameDraft: string
  addingCard: Iri | null
  cardDraft: string
  addingStage: boolean
  stageDraft: string
  stageColor: string
  dismissed: boolean
  justAdded: Iri | null
  // mobile
  mScreen: 'today' | 'project' | 'team' | 'profile'
  mFilter: 'all' | 'mine' | 'team'
  mShowDone: boolean
  sheet: boolean
  mDraft: string
  sDue: string | null | undefined // undefined = from the text, null = no due date
  sWho: Iri | null
  sProj: Iri | '' | null
  sPrio: boolean | null
  mProject: Iri | null
  mTab: 'tasks' | 'activity'
  mPicker: boolean
  addingIn: string | null
  addDraft: string
  addingGroup: boolean
  groupDraft: string
}

const savedView = (): UiState['view'] => {
  try {
    return localStorage.getItem('missio-view') === 'board' ? 'board' : 'list'
  } catch {
    return 'list'
  }
}

const savedTheme = (): Theme => {
  try {
    const t = localStorage.getItem('missio-theme')
    return t === 'light' || t === 'dark' ? t : 'auto'
  } catch {
    return 'auto'
  }
}

const initial = (): UiState => ({
  theme: savedTheme(),
  nav: 'today', view: savedView(), query: '', draft: '', mIdx: 0, mClosed: false,
  openId: null, showNew: false, showInvite: false, inviteProjects: [], showTeam: false, membersOf: null,
  colMenu: null, confirmDel: null, renaming: null, renameDraft: '', addingCard: null, cardDraft: '',
  addingStage: false, stageDraft: '', stageColor: '#E07B2E', dismissed: false, justAdded: null,
  mScreen: 'today', mFilter: 'all', mShowDone: false, sheet: false, mDraft: '',
  sDue: undefined, sWho: null, sProj: null, sPrio: null,
  mProject: null, mTab: 'tasks', mPicker: false, addingIn: null, addDraft: '', addingGroup: false, groupDraft: '',
})

interface Toast {
  id: number
  msg: string
  undo?: () => void
}

interface Ctx {
  ui: UiState
  set: (patch: Partial<UiState>) => void
  toast: Toast | null
  flash: (msg: string, undo?: () => void) => void
  runUndo: () => void
}

const UiContext = createContext<Ctx | null>(null)

export function UiProvider({ children }: { children: ReactNode }) {
  const [ui, setUi] = useState(initial)
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const set = useCallback((patch: Partial<UiState>) => setUi((u) => ({ ...u, ...patch })), [])

  const current = useRef<Toast | null>(null)
  const show = useCallback((t: Toast | null) => {
    current.current = t
    setToast(t)
  }, [])

  const flash = useCallback((msg: string, undo?: () => void) => {
    window.clearTimeout(timer.current)
    show({ id: (current.current?.id ?? 0) + 1, msg, undo })
    timer.current = window.setTimeout(() => show(null), undo ? 5200 : 3600)
  }, [show])

  const runUndo = useCallback(() => {
    const t = current.current
    show(null)
    t?.undo?.()
  }, [show])

  useEffect(() => {
    try {
      localStorage.setItem('missio-theme', ui.theme)
    } catch {
      /* private mode */
    }
    document.body.className = 'app theme-' + ui.theme
  }, [ui.theme])

  useEffect(() => {
    try {
      localStorage.setItem('missio-view', ui.view)
    } catch {
      /* private mode */
    }
  }, [ui.view])

  const value = useMemo(() => ({ ui, set, toast, flash, runUndo }), [ui, set, toast, flash, runUndo])
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>
}

export function useUi() {
  const ctx = useContext(UiContext)
  if (!ctx) throw new Error('useUi outside UiProvider')
  return ctx
}
