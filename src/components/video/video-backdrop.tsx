'use client'

import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// A single dimmed backdrop shown while a video is expanded. Lives at the grid
// level (not per-card) so navigating between videos never unmounts it — it only
// fades in on open and out on close, avoiding a flicker during the swap.
export function VideoBackdrop({ show, onClose }: { show: boolean; onClose: () => void }) {
  // Lets fully covered page chrome (the header's blur stack) switch off its
  // GPU-heavy effects while the modal is open.
  useEffect(() => {
    if (!show) return
    document.documentElement.dataset.videoModal = ''
    return () => {
      delete document.documentElement.dataset.videoModal
    }
  }, [show])

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          data-video-solo-keep=""
          // No backdrop-blur: a viewport-sized blur gets recomposited on every
          // frame the expanded video paints above it (GPU-heavy, worse at 2x
          // DPR). The fill is dense enough that the unblurred page behind
          // doesn't ghost through.
          className="fixed inset-0 z-[120] bg-background/[0.98]"
        />
      )}
    </AnimatePresence>
  )
}
