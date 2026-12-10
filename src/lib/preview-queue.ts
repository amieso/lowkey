// Decides when off-screen grid previews may load.
//
// Cards on screen always load at once, in parallel. Cards further ahead load
// only while nothing on screen is still waiting for its first frame, nearest
// first and a few at a time. So the rows you scroll to are ready, without
// taking bandwidth from the ones you're looking at.

const MAX_AHEAD = 6
// A card that can't get its first frame must not hold up the rest for good.
const URGENT_PATIENCE_MS = 4000
const SLOT_EXPIRY_MS = 15000

type Waiter = { distance: () => number; start: () => void }

const waiting = new Map<string, Waiter>()
const loading = new Map<string, { onScreen: boolean; since: number }>()
let retry: ReturnType<typeof setTimeout> | undefined

function pump() {
  clearTimeout(retry)
  if (waiting.size === 0) return
  const now = performance.now()
  let ahead = 0
  for (const { onScreen, since } of loading.values()) {
    if (onScreen && now - since < URGENT_PATIENCE_MS) {
      retry = setTimeout(pump, 500)
      return
    }
    if (!onScreen && now - since < SLOT_EXPIRY_MS) ahead++
  }
  const nearest = [...waiting].sort(([, a], [, b]) => a.distance() - b.distance())
  for (const [id, waiter] of nearest.slice(0, MAX_AHEAD - ahead)) {
    waiting.delete(id)
    // Holds the slot until the card reports in through trackLoading.
    loading.set(id, { onScreen: false, since: now })
    waiter.start()
  }
}

// Batches the burst of calls a scroll or a page load produces.
let scheduled = false
function schedule() {
  if (scheduled) return
  scheduled = true
  setTimeout(() => {
    scheduled = false
    pump()
  }, 30)
}

/** Queue an off-screen card; `start` runs when it's its turn. Returns cancel. */
export function queueAhead(id: string, distance: () => number, start: () => void) {
  waiting.set(id, { distance, start })
  schedule()
  return () => {
    waiting.delete(id)
  }
}

/** Report a mounted player that has no first frame yet. Returns "done". */
export function trackLoading(id: string, onScreen: boolean) {
  loading.set(id, { onScreen, since: loading.get(id)?.since ?? performance.now() })
  schedule()
  return () => {
    loading.delete(id)
    schedule()
  }
}

// Chrome refuses new media players past ~75 per page, and the grid is longer
// than that. Keep the most recently seen players so scrolling back is instant,
// and drop the ones not seen for longest.
const MAX_MOUNTED = 56
const MAX_MOUNTED_PHONE = 16

const mounted = new Map<string, () => boolean>() // least recently seen first

/**
 * Register a mounted player, or mark it as seen again by re-registering.
 * `evict` unmounts it, or returns false if it can't go right now.
 */
export function keepMounted(id: string, evict: () => boolean) {
  mounted.delete(id)
  mounted.set(id, evict)
  const max = window.innerWidth < 640 ? MAX_MOUNTED_PHONE : MAX_MOUNTED
  for (const [oldId, evictOld] of [...mounted]) {
    if (mounted.size <= max) break
    if (oldId !== id && evictOld()) mounted.delete(oldId)
  }
}

export function forgetMounted(id: string) {
  mounted.delete(id)
}
