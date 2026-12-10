'use client'

import { useState, useEffect } from 'react'

const STORAGE_KEY = 'lowkey_intro_seen'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

// Storage access throws where the browser blocks it (some embedded WebViews).
function readSeen() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) !== null
  } catch {
    return false
  }
}

/**
 * The same decision as the hook, as an inline script for the server HTML: it
 * hides the element before it while the page is still parsing, so a visitor who
 * gets no intro sees the page at first paint instead of a black cover that
 * waits for hydration. Keep in step with the hook.
 */
export const SKIP_COVER_SCRIPT = `try{if((sessionStorage.getItem('${STORAGE_KEY}')!==null&&!/[?&]intro\\b/.test(location.search))||matchMedia('${REDUCED_MOTION}').matches)document.currentScript.previousElementSibling.style.display='none'}catch(e){}`

/**
 * Should the homepage intro play? Once per session — and never for a
 * visitor whose OS asks for reduced motion: the supercut is a rapid-cut
 * montage, so for them the page skips the intro and reveals the grid
 * directly (the same path a returning visitor gets).
 */
export function useFirstVisit() {
  const [isLoading, setIsLoading] = useState(true)
  const [shouldShowIntro, setShouldShowIntro] = useState(false)

  useEffect(() => {
    const seen = readSeen()
    const reducedMotion = window.matchMedia(REDUCED_MOTION).matches
    // `?intro` replays it, for working on the supercut.
    const replay = new URLSearchParams(window.location.search).has('intro')
    setShouldShowIntro((!seen || replay) && !reducedMotion)
    setIsLoading(false)
  }, [])

  const markAsSeen = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, 'true')
    } catch {}
    setShouldShowIntro(false)
  }

  return { shouldShowIntro, isLoading, markAsSeen }
}
