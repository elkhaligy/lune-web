import type { Lyrics } from '@/models/lyrics'
import type { CoverPalette, Track } from '@/models/track'

/**
 * Original, royalty-free French demo track so users can try Lune Web
 * immediately without configuring a Spotify Developer app first.
 */
export const DEMO_COVER_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#1E1442"/>
        <stop offset="52%" stop-color="#4A276E"/>
        <stop offset="100%" stop-color="#14294A"/>
      </linearGradient>
      <radialGradient id="halo" cx="50%" cy="44%" r="42%">
        <stop offset="0%" stop-color="#F7ECFF" stop-opacity="0.9"/>
        <stop offset="45%" stop-color="#C8A2FF" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#1E1442" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="600" height="600" fill="url(#bg)"/>
    <circle cx="300" cy="264" r="210" fill="url(#halo)"/>
    <circle cx="300" cy="264" r="118" fill="#FFFFFF"/>
    <circle cx="332" cy="248" r="108" fill="#1C1238"/>
    <circle cx="145" cy="140" r="3" fill="#FFFFFF" opacity="0.7"/>
    <circle cx="468" cy="168" r="2.5" fill="#FFFFFF" opacity="0.55"/>
    <circle cx="182" cy="448" r="2" fill="#FFFFFF" opacity="0.45"/>
    <circle cx="436" cy="422" r="3.5" fill="#FFFFFF" opacity="0.65"/>
  </svg>`,
)}`

export const DEMO_TRACK: Track = {
  id: 'demo:clair-de-nuit',
  title: 'Clair de Nuit',
  artist: 'Lune Demo',
  album: 'Première Éclipse',
  durationSeconds: 52,
  isAdvertisement: false,
  coverUrl: DEMO_COVER_DATA_URL,
}

export const DEMO_PALETTE: CoverPalette = [
  { r: 108, g: 64, b: 162 },
  { r: 44, g: 76, b: 138 },
  { r: 158, g: 82, b: 142 },
  { r: 52, g: 38, b: 108 },
]

export const DEMO_LYRICS: Lyrics = {
  isTimed: true,
  isTranslated: true,
  language: 'fr',
  lines: [
    {
      text: 'Sous la lune claire, la ville respire doucement',
      startSeconds: 0.5,
      translation: 'Under the bright moon, the city breathes softly',
      wordStarts: [
        { letter: 0, seconds: 0.5 },
        { letter: 5, seconds: 1.0 },
        { letter: 8, seconds: 1.4 },
        { letter: 13, seconds: 2.0 },
        { letter: 21, seconds: 2.7 },
        { letter: 24, seconds: 3.1 },
        { letter: 30, seconds: 3.7 },
        { letter: 38, seconds: 4.5 },
      ],
    },
    {
      text: "Les ombres dansent sur l'eau calme du canal",
      startSeconds: 6.2,
      translation: 'Shadows dance on the calm water of the canal',
      wordStarts: [
        { letter: 0, seconds: 6.2 },
        { letter: 4, seconds: 6.7 },
        { letter: 11, seconds: 7.4 },
        { letter: 19, seconds: 8.1 },
        { letter: 23, seconds: 8.6 },
        { letter: 29, seconds: 9.2 },
        { letter: 35, seconds: 9.8 },
        { letter: 38, seconds: 10.3 },
      ],
    },
    {
      text: "J'écoute le vent porter les mots de l'été",
      startSeconds: 11.8,
      translation: 'I listen to the wind carry the words of summer',
      wordStarts: [
        { letter: 0, seconds: 11.8 },
        { letter: 9, seconds: 12.6 },
        { letter: 12, seconds: 13.0 },
        { letter: 17, seconds: 13.6 },
        { letter: 24, seconds: 14.3 },
        { letter: 28, seconds: 14.8 },
        { letter: 33, seconds: 15.3 },
        { letter: 36, seconds: 15.8 },
      ],
    },
    {
      text: 'Chaque lumière raconte une histoire silencieuse',
      startSeconds: 17.5,
      translation: 'Each light tells a quiet story',
      wordStarts: [
        { letter: 0, seconds: 17.5 },
        { letter: 7, seconds: 18.2 },
        { letter: 15, seconds: 19.0 },
        { letter: 23, seconds: 19.8 },
        { letter: 27, seconds: 20.4 },
        { letter: 36, seconds: 21.3 },
      ],
    },
    {
      text: 'On suit le rythme sans jamais regarder en arrière',
      startSeconds: 23.2,
      translation: 'We follow the rhythm without ever looking back',
      wordStarts: [
        { letter: 0, seconds: 23.2 },
        { letter: 3, seconds: 23.6 },
        { letter: 8, seconds: 24.1 },
        { letter: 11, seconds: 24.5 },
        { letter: 18, seconds: 25.2 },
        { letter: 23, seconds: 25.8 },
        { letter: 30, seconds: 26.6 },
        { letter: 39, seconds: 27.4 },
        { letter: 42, seconds: 27.8 },
      ],
    },
    {
      text: 'Un souffle nouveau traverse les rues endormies',
      startSeconds: 29.4,
      translation: 'A new breath crosses the sleeping streets',
      wordStarts: [
        { letter: 0, seconds: 29.4 },
        { letter: 3, seconds: 29.9 },
        { letter: 11, seconds: 30.7 },
        { letter: 19, seconds: 31.6 },
        { letter: 28, seconds: 32.4 },
        { letter: 32, seconds: 32.9 },
        { letter: 37, seconds: 33.5 },
      ],
    },
    {
      text: 'Les étoiles veillent jusqu’au lever du jour',
      startSeconds: 35.5,
      translation: 'The stars keep watch until the break of day',
      wordStarts: [
        { letter: 0, seconds: 35.5 },
        { letter: 4, seconds: 36.1 },
        { letter: 12, seconds: 37.0 },
        { letter: 21, seconds: 37.9 },
        { letter: 30, seconds: 38.8 },
        { letter: 36, seconds: 39.4 },
        { letter: 39, seconds: 39.9 },
      ],
    },
    {
      text: 'Et la mélodie reste suspendue dans la nuit',
      startSeconds: 41.8,
      translation: 'And the melody stays suspended in the night',
      wordStarts: [
        { letter: 0, seconds: 41.8 },
        { letter: 3, seconds: 42.3 },
        { letter: 6, seconds: 42.8 },
        { letter: 14, seconds: 43.7 },
        { letter: 20, seconds: 44.5 },
        { letter: 30, seconds: 45.6 },
        { letter: 35, seconds: 46.2 },
        { letter: 38, seconds: 46.8 },
      ],
    },
  ],
}
