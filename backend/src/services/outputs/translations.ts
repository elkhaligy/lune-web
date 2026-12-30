export interface TranslateSongOutput {
  readonly sourceLanguage: string
  readonly dialect: string
  readonly translations: readonly string[]
  readonly cached: boolean
  readonly provider: string
}

export interface LookupWordOutput {
  readonly meaning: string
  readonly lemma: string
  readonly partOfSpeech: string
  readonly note: string
  readonly cached: boolean
  readonly provider: string
}
