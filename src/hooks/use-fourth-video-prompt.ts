'use client'

import { useEffect, useRef, useState } from 'react'
import { hasSubscribed } from '@/lib/subscription'

// Session-scoped dismissal of the player's newsletter asks: closing either
// the pill or the signup chapter hides both for the rest of the visit.
export const SIGNUP_DISMISSED_KEY = 'lowkey_player_capture_dismissed'
const OPEN_COUNT_KEY = 'lowkey_player_opens'
const PROMPT_ON_OPEN = 4

let fallbackCount = 0

export function signupDismissed(): boolean {
  try {
    return sessionStorage.getItem(SIGNUP_DISMISSED_KEY) !== null
  } catch {
    return false
  }
}

export function dismissSignup(): void {
  try {
    sessionStorage.setItem(SIGNUP_DISMISSED_KEY, '1')
  } catch {
    // Still hidden for this open; it may come back on the next one.
  }
}

// True for the session's fourth video open, unless the browser already
// subscribed or dismissed the ask. Counts real expansions (clicks, arrow
// navigation, deep links), once each, so re-renders never double-count.
export function useFourthVideoPrompt(expanded: boolean): boolean {
  const counted = useRef(false)
  const [prompt, setPrompt] = useState(false)

  useEffect(() => {
    if (!expanded) {
      counted.current = false
      setPrompt(false)
      return
    }
    if (counted.current) return
    counted.current = true

    let count: number
    try {
      count = Number(sessionStorage.getItem(OPEN_COUNT_KEY)) + 1
      sessionStorage.setItem(OPEN_COUNT_KEY, String(count))
    } catch {
      count = ++fallbackCount
    }
    setPrompt(count === PROMPT_ON_OPEN && !hasSubscribed() && !signupDismissed())
  }, [expanded])

  return prompt
}
