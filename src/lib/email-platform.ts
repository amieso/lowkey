// Client for Lowkey's own email platform (the multi-workspace sender that
// replaced Resend). Every call is scoped to the Lowkey workspace by its API
// key. Configured when EMAIL_PLATFORM_URL and EMAIL_PLATFORM_API_KEY are set.

const baseUrl = process.env.EMAIL_PLATFORM_URL?.replace(/\/$/, '')
const apiKey = process.env.EMAIL_PLATFORM_API_KEY

export const emailPlatformConfigured = Boolean(baseUrl && apiKey)

async function call<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const error = new Error(data.error || `${path} failed with ${res.status}`) as Error & { status?: number }
    error.status = res.status
    throw error
  }
  return data as T
}

export interface SubscribeResult {
  id: string
  subscribed: boolean
  /** true for a brand-new subscriber */
  created: boolean
  /** true when a previously unsubscribed address opted in again */
  resubscribed: boolean
}

export function addSubscriber(email: string): Promise<SubscribeResult> {
  return call('/api/v1/subscribers', { email })
}

export function unsubscribe(email: string): Promise<{ subscribed: false }> {
  return call('/api/v1/subscribers/unsubscribe', { email })
}

export function sendEmail(message: {
  to: string
  subject: string
  html: string
  text?: string
  replyTo?: string
  listUnsubscribe?: boolean
}): Promise<{ id: string }> {
  return call('/api/v1/emails', message)
}
