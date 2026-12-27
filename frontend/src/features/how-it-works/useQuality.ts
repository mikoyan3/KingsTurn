// Bare "design N" numbers here are sections of docs/thesis/how-it-works-page.md.
import { useState } from 'react'
import { useToast } from '@/shared/components/useToast.ts'
import { adapterName, qualityFor } from './adapter.ts'
import type { Quality } from './sceneContract.ts'
import { UI } from './words.ts'

/** A long sentence, and the switch itself holds the page up just where the message is shown. */
const SLOW_MESSAGE_MS = 6000

interface PictureQuality {
  /** `null` until the first scene is about to be made: nobody has looked at the adapter before. */
  quality: Quality | null
  /** The quality a new scene starts in: the one the page is in, or else the adapter's. */
  pickStartQuality: () => Quality
  /** The scene reports that full quality is too slow. */
  onSlow: () => void
  /** The reader's own choice. */
  choose: (quality: Quality) => void
}

/**
 * The quality of the picture (design 4.4, 14.1): chosen by the graphics adapter's name, corrected once
 * when the scene is too slow, and the reader's own from the first press of the pill until the page is
 * left.
 */
export function useQuality(): PictureQuality {
  const [quality, setQuality] = useState<Quality | null>(null)
  const [isChosenByReader, setIsChosenByReader] = useState(false)
  const toast = useToast()

  return {
    quality,
    pickStartQuality: () => {
      const start = quality ?? qualityFor(adapterName() ?? '')
      setQuality(start)
      return start
    },
    onSlow: () => {
      if (isChosenByReader || quality === 'light') return
      setQuality('light')
      toast(UI.settings.slow, SLOW_MESSAGE_MS)
    },
    choose: (chosen) => {
      setIsChosenByReader(true)
      setQuality(chosen)
    },
  }
}
