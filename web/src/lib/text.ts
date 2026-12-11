export const norm = (x?: string | null) =>
  String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export const pl = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

export const firstName = (full: string) => full.trim().split(/\s+/)[0] ?? full

export function hello() {
  const h = new Date().getHours()
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'
}

export function dateStr() {
  const d = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return d.charAt(0).toUpperCase() + d.slice(1)
}

/** "lea.martin@x.fr" → { handle: 'lea', full: 'Lea Martin', initials: 'LM' } */
export function fromEmail(email: string) {
  const local = email.split('@')[0]
  const parts = local.split(/[._\-+0-9]+/).filter(Boolean)
  const words = parts.length ? parts : [local]
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
  return {
    base: norm(words[0]).replace(/[^a-z]/g, '') || 'invite',
    second: words[1] ? norm(words[1]).charAt(0) : '',
    full: words.map(cap).join(' '),
    initials: (words[0].charAt(0) + (words[1] ? words[1].charAt(0) : words[0].charAt(1) || '')).toUpperCase(),
  }
}
