/**
 * Visual and motion tokens ported directly from Lune's design system
 * (`lib/ui/shared/theme/app_colors.dart` & `app_motion.dart`).
 */
export const APP_COLORS = {
  ink: '#1A1030',
  night: '#0B0716',
  text: '#FFFFFF',
  textSoft: 'rgba(255, 255, 255, 0.70)',
  textQuiet: 'rgba(255, 255, 255, 0.60)',
  translation: 'rgba(255, 255, 255, 0.78)',
  unsung: 'rgba(255, 255, 255, 0.42)',
  solid: '#FFFFFF',
  umbra: '#000000',
  glass: 'rgba(255, 255, 255, 0.08)',
  glassHovered: 'rgba(255, 255, 255, 0.14)',
  faint: 'rgba(255, 255, 255, 0.10)',
  track: 'rgba(255, 255, 255, 0.24)',
  selected: 'rgba(255, 255, 255, 0.24)',
  gleam: 'rgba(255, 255, 255, 0.54)',
  label: 'rgba(0, 0, 0, 0.60)',
  card: 'rgba(26, 16, 40, 0.95)',
  shadow: 'rgba(0, 0, 0, 0.50)',
} as const

export const APP_MOTION = {
  fastMs: 150,
  slowMs: 300,
  lineMs: 500,
  coverMs: 700,
  driftMs: 60_000,
  positionIntervalMs: 100,
  volumeShownMs: 1100,
  loadingMs: 900,
  moonTurnMs: 1400,
  sweepMs: 700,
  moonGlowMs: 3000,
  waveStiffness: 78,
  waveDampingRatio: 0.8,
  waveStepMs: 50,
  longestWaveSteps: 7,
  waveMotionBlurPerSpeed: 0.0045,
  waveMaxMotionBlurPx: 3.2,
  wakeMs: 600,
  settleCurve: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
  wakingCurve: 'cubic-bezier(0.34, 1.15, 0.4, 1)',
} as const
