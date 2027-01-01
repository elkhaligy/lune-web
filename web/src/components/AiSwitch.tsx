import { BorderBeam } from 'border-beam'
import { Sparkles } from 'lucide-react'

const AI_GRADIENT = 'bg-gradient-to-br from-violet-500 via-fuchsia-500 to-sky-400'

interface AiSwitchProps {
  enabled: boolean
  reducedMotion: boolean
  onChange: (enabled: boolean) => void
}

/** One card that is the whole switch: it lights up, beam and all, while AI is on. */
export function AiSwitch({ enabled, reducedMotion, onChange }: AiSwitchProps) {
  const fade = `transition-opacity duration-300 ${enabled ? 'opacity-100' : 'opacity-0'}`

  return (
    <BorderBeam
      size="md"
      colorVariant="colorful"
      theme="dark"
      borderRadius={16}
      strength={0.65}
      duration={3.2}
      active={enabled && !reducedMotion}
    >
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="AI translation"
        onClick={() => onChange(!enabled)}
        className="relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-2xl bg-white/[0.06] p-3 text-left ring-1 ring-white/10 outline-none transition-[background-color,transform] duration-200 hover:bg-white/[0.1] focus-visible:ring-2 focus-visible:ring-violet-300 active:scale-[0.98]"
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-gradient-to-r from-violet-500/20 via-fuchsia-500/8 to-transparent ${fade}`}
        />

        <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-xl shadow-[0_6px_18px_rgba(168,85,247,0.45)] ${AI_GRADIENT} ${fade}`}
          />
          <Sparkles
            className={`relative h-[18px] w-[18px] transition-colors duration-300 ${
              enabled ? 'text-white' : 'text-white/45'
            }`}
          />
        </span>

        <span className="relative min-w-0 flex-1">
          <span className="block text-sm font-bold text-white">AI translation</span>
          <span
            key={String(enabled)}
            className="lune-animated block truncate text-xs text-white/55"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-word-fade-in 280ms cubic-bezier(0.2, 0.9, 0.2, 1)',
            }}
          >
            {enabled ? 'Understands each line' : 'Google Translate only'}
          </span>
        </span>

        <span
          aria-hidden="true"
          className="relative h-7 w-12 shrink-0 rounded-full bg-black/40 ring-1 ring-white/12 ring-inset"
        >
          <span className={`absolute inset-0 rounded-full ${AI_GRADIENT} ${fade}`} />
          <span
            className={`lune-animated absolute top-[3px] left-[3px] h-[22px] w-[22px] rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.4)] ${
              reducedMotion
                ? ''
                : 'transition-transform duration-300 ease-[cubic-bezier(0.3,1.35,0.5,1)]'
            } ${enabled ? 'translate-x-5' : ''}`}
          />
        </span>
      </button>
    </BorderBeam>
  )
}
