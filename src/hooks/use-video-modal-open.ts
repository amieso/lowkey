'use client'

import { useSyncExternalStore } from 'react'

// VideoBackdrop sets `data-video-modal` on <html> while a video (or the partner
// card) covers the page. This reads it reactively, so page chrome that keeps
// itself busy (timers, springs) can go quiet while it can't be seen.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-video-modal'] })
  return () => observer.disconnect()
}

const getSnapshot = () => document.documentElement.dataset.videoModal !== undefined
const getServerSnapshot = () => false

export function useVideoModalOpen() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
