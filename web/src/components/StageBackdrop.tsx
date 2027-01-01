import { useState } from 'react'

/**
 * The quiet stage's calm near-black sky, which takes on the colour of the
 * playlist being looked at and eases back to violet afterwards.
 */
export function StageBackdrop({
  color,
  reducedMotion,
}: {
  color: string | null
  reducedMotion: boolean
}) {
  // Keep the last colour while it fades out.
  const [shown, setShown] = useState(color)
  if (color && color !== shown) setShown(color)

  return (
    <div
      aria-hidden="true"
      className="lune-animated pointer-events-none absolute inset-0 bg-[radial-gradient(90%_55%_at_50%_0%,#2a1d52_0%,#0d0a1a_70%)]"
      style={{
        animation: reducedMotion ? 'none' : 'lune-word-fade-in 500ms ease-out both',
      }}
    >
      <div
        className="absolute inset-0"
        style={{
          background: shown
            ? `radial-gradient(75% 70% at 50% 35%, ${shown} 0%, transparent 75%)`
            : 'none',
          opacity: color ? 0.4 : 0,
          transition: reducedMotion ? 'none' : 'opacity 600ms ease',
        }}
      />
    </div>
  )
}
