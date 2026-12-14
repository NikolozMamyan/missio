import { useSyncExternalStore } from 'react'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

let deferred: InstallPrompt | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

/** Registers the service worker (production build only) and keeps the browser's install prompt for our own button. */
export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as InstallPrompt
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    emit()
  })
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined))
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** iPhone / iPad Safari: no install prompt, the user goes through Share → "Sur l’écran d’accueil". */
export const isIosBrowser = () => /iPhone|iPad|iPod/.test(navigator.userAgent) && !isStandalone()

export function useInstall() {
  const canInstall = useSyncExternalStore(subscribe, () => deferred !== null)
  const install = async () => {
    const p = deferred
    if (!p) return
    await p.prompt()
    await p.userChoice.catch(() => undefined)
    deferred = null
    emit()
  }
  return { canInstall, install }
}
