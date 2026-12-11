export type Violation = { propertyPath: string; message: string }

export class ApiError extends Error {
  status: number
  violations: Violation[]

  constructor(status: number, message: string, violations: Violation[] = []) {
    super(message)
    this.status = status
    this.violations = violations
  }
}

/** JSON-LD call to the Symfony API (proxied by Vite in dev). */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...init,
    headers: {
      Accept: 'application/ld+json',
      ...(init.body ? { 'Content-Type': method === 'PATCH' ? 'application/merge-patch+json' : 'application/ld+json' } : {}),
      ...init.headers,
    },
  })

  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    throw new ApiError(res.status, data?.detail ?? data?.description ?? res.statusText, data?.violations ?? [])
  }
  return data as T
}
