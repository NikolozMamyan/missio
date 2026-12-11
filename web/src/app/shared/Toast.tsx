import { useUi } from '../ui'

const Tick = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9EF0D9" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
    <path d="M5 12.5l4.2 4.2L19 7" />
  </svg>
)

export function Toast({ variant }: { variant: 'desktop' | 'mobile' }) {
  const { toast, runUndo } = useUi()
  if (!toast) return null
  const undo = toast.undo && <button type="button" className="btn toast-undo" onClick={runUndo}>Annuler</button>

  if (variant === 'mobile') {
    return (
      <div className="m-toast-wrap">
        <p key={toast.id} className="m-toast anim-modal" aria-live="polite"><Tick />{toast.msg}{undo}</p>
      </div>
    )
  }
  return (
    <div className="toast-wrap">
      <div key={toast.id} className="toast anim-modal">
        <Tick />
        <p className="toast-text" aria-live="polite">{toast.msg}</p>
        {undo || <span aria-hidden="true" className="toast-pad" />}
      </div>
    </div>
  )
}
