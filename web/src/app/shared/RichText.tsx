import type { Model } from '../model'

/** Comment text with "@pseudo" of team members highlighted. */
export function RichText({ m, text }: { m: Model; text: string }) {
  const handles = new Set(m.people.map((p) => p.handle.toLowerCase()))
  const parts = text.split(/((?<![\w@])@[a-z0-9._-]+)/gi)
  return (
    <>
      {parts.map((part, i) => {
        const h = part.startsWith('@') ? part.slice(1).replace(/[._-]+$/, '').toLowerCase() : ''
        if (!h || !handles.has(h)) return part
        const p = m.people.find((x) => x.handle.toLowerCase() === h)
        return <span key={i} className={p?.isMe ? 'mention mention-me' : 'mention'} title={p?.full}>{part}</span>
      })}
    </>
  )
}
