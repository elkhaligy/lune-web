export interface TranslateSongInput {
  readonly title: string
  readonly artist: string
  readonly targetLanguage: string
  readonly lines: readonly string[]
  readonly clientAddress: string
  readonly userId?: string
}

export interface LookupWordInput {
  readonly word: string
  readonly line: string
  readonly prevLine?: string
  readonly nextLine?: string
  readonly songLanguage?: string
  readonly targetLanguage: string
  readonly clientAddress: string
  readonly userId?: string
}
