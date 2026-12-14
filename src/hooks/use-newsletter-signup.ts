'use client'

import { useCallback, useState } from 'react'
import { trackGoal, GOALS } from '@/lib/analytics'
import { markSubscribed } from '@/lib/subscription'

export type SignupStatus = 'idle' | 'loading' | 'success' | 'error'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Email field state plus the /api/subscribe round trip, shared by the
// player's newsletter asks. `location` tags the signup goal in analytics.
export function useNewsletterSignup(location: string) {
  const [email, setEmailState] = useState('')
  const [status, setStatus] = useState<SignupStatus>('idle')

  const setEmail = useCallback((value: string) => {
    setEmailState(value)
    setStatus((s) => (s === 'error' ? 'idle' : s))
  }, [])

  const submit = useCallback(async () => {
    const value = email.trim()
    if (!EMAIL_PATTERN.test(value)) {
      setStatus('error')
      return false
    }
    setStatus('loading')
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: value }),
      })
      if (!res.ok) throw new Error()
      setStatus('success')
      markSubscribed()
      trackGoal(GOALS.newsletterSignup, { location })
      return true
    } catch {
      setStatus('error')
      return false
    }
  }, [email, location])

  return { email, setEmail, status, submit }
}
