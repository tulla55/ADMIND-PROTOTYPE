import type { ApiErrorBody, ErrorCode } from './types'

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly requestId: string
  readonly details?: Record<string, unknown>
  readonly status: number
  constructor(status: number, body: ApiErrorBody['error']) {
    super(body.message)
    this.status = status
    this.code = body.code
    this.requestId = body.requestId
    this.details = body.details
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
type Query = Record<string, string | number | boolean | string[] | undefined | null>

export interface Transport {
  (method: Method, path: string, query: Query, body?: unknown): Promise<{ status: number; body: unknown }>
}

const API_URL = import.meta.env.VITE_API_URL as string | undefined

function toSearch(query: Query) {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue
    sp.set(k, Array.isArray(v) ? v.join(',') : String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

/** Real HTTP transport, used when VITE_API_URL is set. */
const httpTransport: Transport = async (method, path, query, body) => {
  const res = await fetch(`${API_URL}/api/v1${path}${toSearch(query)}`, {
    method,
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

let transport: Transport = httpTransport
let ready: Promise<void> = Promise.resolve()

if (!API_URL) {
  // Lazy-load the mock backend so it never ships to production bundles that set VITE_API_URL.
  ready = import('@/mock/server').then((m) => {
    transport = m.mockTransport
  })
}

async function request<T>(method: Method, path: string, query: Query = {}, body?: unknown): Promise<T> {
  await ready
  let res: { status: number; body: unknown }
  try {
    res = await transport(method, path, query, body)
  } catch {
    throw new ApiError(0, { code: 'INTERNAL', message: 'network', requestId: 'local' })
  }
  if (res.status >= 400) {
    const b = res.body as ApiErrorBody | null
    throw new ApiError(res.status, b?.error ?? { code: 'INTERNAL', message: 'unknown', requestId: 'local' })
  }
  return res.body as T
}

export const api = {
  get: <T>(path: string, query?: Query) => request<T>('GET', path, query),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, {}, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, {}, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, {}, body),
  del: <T>(path: string) => request<T>('DELETE', path),
}

/** User-facing copy per error code. Server `message` is never shown. */
export const errorCopy: Record<ErrorCode, { title: string; body: string }> = {
  UNAUTHENTICATED: { title: 'Signed out', body: 'Your session ended. Sign in again to continue.' },
  FORBIDDEN: { title: 'No access', body: "Your role doesn't include this. Ask a workspace admin for access." },
  NOT_FOUND: { title: 'Not found', body: 'This item no longer exists or was moved.' },
  VALIDATION_FAILED: { title: 'Check the form', body: 'Some fields need attention.' },
  PROVIDER_NOT_CONNECTED: { title: 'Source not connected', body: 'Connect this source in DataHub to see this view.' },
  DATA_NOT_READY: { title: 'Data still processing', body: 'The latest sync is still running. Try again in a few minutes.' },
  RATE_LIMITED: { title: 'Too many requests', body: 'Wait a moment and try again.' },
  CONFLICT: { title: 'Already exists', body: 'Something with that name already exists.' },
  INTERNAL: { title: 'Something went wrong', body: "We couldn't load this. Try again; if it keeps failing, share the reference with support." },
}
