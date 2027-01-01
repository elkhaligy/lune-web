import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from 'zustand'
import { authBloc } from '@/blocs/authBloc'
import { lyricsBloc } from '@/blocs/lyricsBloc'
import { playbackBloc } from '@/blocs/playbackBloc'
import { playlistsBloc } from '@/blocs/playlistsBloc'
import { wordsBloc } from '@/blocs/wordsBloc'
import { AccountMenu } from '@/components/AccountMenu'
import { CoverArt } from '@/components/CoverArt'
import { LineControls } from '@/components/LineControls'
import { LiquidBackground } from '@/components/LiquidBackground'
import { LyricsPanel } from '@/components/LyricsPanel'
import { MobileBottomDock } from '@/components/MobileBottomDock'
import { MobileCoverModal } from '@/components/MobileCoverModal'
import { MobileVinylHeader } from '@/components/MobileVinylHeader'
import { MyWordsWall } from '@/components/MyWordsWall'
import { type OverlayOrigin } from '@/components/panelGradient'
import { PlaylistsWall } from '@/components/PlaylistsWall'
import { SeekBar } from '@/components/SeekBar'
import { SongControls } from '@/components/SongControls'
import { SpotifyConnectionStage } from '@/components/SpotifyConnectionStage'
import { StageBackdrop } from '@/components/StageBackdrop'
import { TopBar } from '@/components/TopBar'
import { WordCard } from '@/components/WordCard'
import type { AccountUser } from '@/models/auth'
import type { PlaylistSummary, PlaylistTrack } from '@/models/playlist'
import type { CoverPalette, Track } from '@/models/track'
import { containsArabic, isRightToLeftText } from '@/models/textScript'
import { cleanWord, type WordAnchor, type WordOccurrence } from '@/models/word'

/**
 * Isolated Type 3 slice for the progress bar so 10fps `positionSeconds` ticks
 * only re-render `SeekBar` and never the rest of `PlayerScreen`.
 */
function PlaybackSeekSection() {
  const positionSeconds = useStore(playbackBloc, (state) => state.screenData.positionSeconds)
  const durationSeconds = useStore(playbackBloc, (state) => state.screenData.durationSeconds)
  const seek = useStore(playbackBloc, (state) => state.seek)

  const handleSeek = useCallback((seconds: number) => void seek(seconds), [seek])

  return (
    <SeekBar
      positionSeconds={positionSeconds}
      durationSeconds={durationSeconds}
      onSeek={handleSeek}
    />
  )
}

/**
 * Isolated Type 3 slice for the Rising Vinyl Moon mobile header so 10fps
 * `positionSeconds` arc updates never re-render the rest of `PlayerScreen`.
 */
function MobileVinylHeaderSection({
  track,
  user,
  isPlaying,
  savedWordsCount,
  reducedMotion,
  onOpenCover,
  onOpenPlaylists,
  onOpenWords,
  onOpenAccount,
}: {
  track: Track
  user: AccountUser | null
  isPlaying: boolean
  savedWordsCount: number
  reducedMotion: boolean
  onOpenCover: () => void
  onOpenPlaylists: (origin: OverlayOrigin) => void
  onOpenWords: (origin: OverlayOrigin) => void
  onOpenAccount: () => void
}) {
  const positionSeconds = useStore(playbackBloc, (state) => state.screenData.positionSeconds)
  const durationSeconds = useStore(playbackBloc, (state) => state.screenData.durationSeconds)
  const seek = useStore(playbackBloc, (state) => state.seek)

  const handleSeek = useCallback((seconds: number) => void seek(seconds), [seek])

  return (
    <MobileVinylHeader
      track={track}
      user={user}
      isPlaying={isPlaying}
      positionSeconds={positionSeconds}
      durationSeconds={durationSeconds}
      savedWordsCount={savedWordsCount}
      reducedMotion={reducedMotion}
      onSeek={handleSeek}
      onOpenCover={onOpenCover}
      onOpenPlaylists={onOpenPlaylists}
      onOpenWords={onOpenWords}
      onOpenAccount={onOpenAccount}
    />
  )
}

/**
 * Isolated Type 3 slice for the floating Playlists overlay so browsing,
 * filtering, and paginating playlists never re-renders the main lyrics player.
 */
function PlaylistsOverlaySection({
  palette,
  origin,
  reducedMotion,
  onReconnect,
}: {
  palette: CoverPalette
  origin: OverlayOrigin | null
  reducedMotion: boolean
  onReconnect: () => void
}) {
  const screenData = useStore(playlistsBloc, (state) => state.screenData)
  const uiState = useStore(playlistsBloc, (state) => state.uiState)
  const closeDrawer = useStore(playlistsBloc, (state) => state.closeDrawer)
  const refreshPlaylists = useStore(playlistsBloc, (state) => state.refreshPlaylists)
  const loadMorePlaylists = useStore(playlistsBloc, (state) => state.loadMorePlaylists)
  const selectPlaylist = useStore(playlistsBloc, (state) => state.selectPlaylist)
  const backToPlaylists = useStore(playlistsBloc, (state) => state.backToPlaylists)
  const loadMoreTracks = useStore(playlistsBloc, (state) => state.loadMoreTracks)
  const setFilterQuery = useStore(playlistsBloc, (state) => state.setFilterQuery)
  const setTrackSearchQuery = useStore(playlistsBloc, (state) => state.setTrackSearchQuery)
  const stopTrackScan = useStore(playlistsBloc, (state) => state.stopTrackScan)
  const resumeTrackScan = useStore(playlistsBloc, (state) => state.resumeTrackScan)
  const playPlaylist = useStore(playlistsBloc, (state) => state.playPlaylist)
  const playTrack = useStore(playlistsBloc, (state) => state.playTrack)
  const playSelectedPlaylist = useStore(playlistsBloc, (state) => state.playSelectedPlaylist)

  const handleRefresh = useCallback(() => void refreshPlaylists(), [refreshPlaylists])
  const handleLoadMorePlaylists = useCallback(() => void loadMorePlaylists(), [loadMorePlaylists])
  const handleSelectPlaylist = useCallback(
    (playlist: PlaylistSummary) => void selectPlaylist(playlist),
    [selectPlaylist],
  )
  const handleLoadMoreTracks = useCallback(() => void loadMoreTracks(), [loadMoreTracks])
  const handlePlayPlaylist = useCallback(
    (playlist: PlaylistSummary) => void playPlaylist(playlist),
    [playPlaylist],
  )
  const handlePlayTrack = useCallback((item: PlaylistTrack) => void playTrack(item), [playTrack])
  const handlePlaySelectedPlaylist = useCallback(
    () => void playSelectedPlaylist(),
    [playSelectedPlaylist],
  )

  return (
    <PlaylistsWall
      isOpen={uiState.isOpen}
      status={uiState.status}
      error={uiState.error}
      playlists={screenData.playlists}
      hasMorePlaylists={screenData.nextPlaylistsOffset !== null}
      isLoadingMorePlaylists={uiState.isLoadingMorePlaylists}
      selectedPlaylist={screenData.selectedPlaylist}
      tracksStatus={uiState.tracksStatus}
      tracksError={uiState.tracksError}
      tracks={screenData.tracks}
      filteredTracks={screenData.filteredTracks}
      totalTracksCount={screenData.totalTracksCount}
      hasMoreTracks={screenData.nextTracksOffset !== null}
      isLoadingMoreTracks={uiState.isLoadingMoreTracks}
      filterQuery={uiState.filterQuery}
      trackSearchQuery={uiState.trackSearchQuery}
      trackScanStatus={uiState.trackScanStatus}
      trackScanNotice={uiState.trackScanNotice}
      activeTrackId={screenData.activeTrackId}
      playingUri={uiState.playingUri}
      playError={uiState.playError}
      palette={palette}
      origin={origin}
      reducedMotion={reducedMotion}
      onClose={closeDrawer}
      onRefresh={handleRefresh}
      onLoadMorePlaylists={handleLoadMorePlaylists}
      onSelectPlaylist={handleSelectPlaylist}
      onBackToPlaylists={backToPlaylists}
      onLoadMoreTracks={handleLoadMoreTracks}
      onFilterChange={setFilterQuery}
      onTrackSearchChange={setTrackSearchQuery}
      onStopTrackScan={stopTrackScan}
      onResumeTrackScan={resumeTrackScan}
      onPlayPlaylist={handlePlayPlaylist}
      onPlayTrack={handlePlayTrack}
      onPlaySelectedPlaylist={handlePlaySelectedPlaylist}
      onReconnect={onReconnect}
    />
  )
}

/**
 * Isolated Type 3 slice for the equal-height Liquid Glass Split bottom dock.
 */
function MobileDockSection({
  isPlaying,
  sweepCount,
  sweepDirection,
  reducedMotion,
  onPrevious,
  onTogglePlay,
  onNext,
}: {
  isPlaying: boolean
  sweepCount: number
  sweepDirection: -1 | 1
  reducedMotion: boolean
  onPrevious: () => void
  onTogglePlay: () => void
  onNext: () => void
}) {
  const isLooping = useStore(lyricsBloc, (state) => state.screenData.loopedLineIndex !== null)
  const isTimed = useStore(lyricsBloc, (state) => Boolean(state.screenData.lyrics?.isTimed))
  const showTranslation = useStore(lyricsBloc, (state) => state.uiState.showTranslation)
  const toggleLoop = useStore(lyricsBloc, (state) => state.toggleLoop)
  const toggleTranslation = useStore(lyricsBloc, (state) => state.toggleTranslation)

  return (
    <MobileBottomDock
      isPlaying={isPlaying}
      sweepCount={sweepCount}
      sweepDirection={sweepDirection}
      isLooping={isLooping}
      showTranslation={showTranslation}
      isTimed={isTimed}
      reducedMotion={reducedMotion}
      onPrevious={onPrevious}
      onTogglePlay={onTogglePlay}
      onNext={onNext}
      onToggleLoop={toggleLoop}
      onToggleTranslation={toggleTranslation}
    />
  )
}

/**
 * Isolated Type 3 slice for desktop LineControls below SongControls so
 * line-loop / translation toggles never re-render the rest of the player column.
 */
function DesktopLineControlsSection() {
  const isLooping = useStore(lyricsBloc, (state) => state.screenData.loopedLineIndex !== null)
  const isTimed = useStore(lyricsBloc, (state) => Boolean(state.screenData.lyrics?.isTimed))
  const hasLyrics = useStore(lyricsBloc, (state) => Boolean(state.screenData.lyrics))
  const showTranslation = useStore(lyricsBloc, (state) => state.uiState.showTranslation)
  const stepLine = useStore(lyricsBloc, (state) => state.stepLine)
  const toggleLoop = useStore(lyricsBloc, (state) => state.toggleLoop)
  const toggleTranslation = useStore(lyricsBloc, (state) => state.toggleTranslation)

  const handlePreviousLine = useCallback(() => stepLine(-1), [stepLine])
  const handleNextLine = useCallback(() => stepLine(1), [stepLine])

  if (!hasLyrics) return null

  return (
    <LineControls
      isTimed={isTimed}
      isLooping={isLooping}
      showTranslation={showTranslation}
      onPreviousLine={handlePreviousLine}
      onNextLine={handleNextLine}
      onToggleLoop={toggleLoop}
      onToggleTranslation={toggleTranslation}
    />
  )
}

/**
 * Isolated Type 3 slice for the lyrics panel so 60fps `sungShare` ticks
 * stay inside `LyricsPanel` (where `memo`ized rows repaint only the active line).
 */
function LyricsSection({
  savedWordSet,
  targetLanguage,
  reducedMotion,
}: {
  savedWordSet: ReadonlySet<string>
  targetLanguage: string
  reducedMotion: boolean
}) {
  const trackId = useStore(lyricsBloc, (state) => state.screenData.trackId)
  const lyrics = useStore(lyricsBloc, (state) => state.screenData.lyrics)
  const singing = useStore(lyricsBloc, (state) => state.screenData.singing)
  const isWordTimed = useStore(lyricsBloc, (state) => state.screenData.isWordTimed)
  const loopedLineIndex = useStore(lyricsBloc, (state) => state.screenData.loopedLineIndex)
  const uiState = useStore(lyricsBloc, (state) => state.uiState)
  const selectLine = useStore(lyricsBloc, (state) => state.selectLine)
  const setManualScrolling = useStore(lyricsBloc, (state) => state.setManualScrolling)
  const retryLyrics = useStore(lyricsBloc, (state) => state.retryLyrics)
  const retryTranslation = useStore(lyricsBloc, (state) => state.retryTranslation)
  const lookUpWord = useStore(wordsBloc, (state) => state.lookUpWord)

  const handleRetryLyrics = useCallback(() => void retryLyrics(), [retryLyrics])
  const handleRetryTranslation = useCallback(() => void retryTranslation(), [retryTranslation])
  const songLanguage = lyrics?.language ?? ''
  const handleWordTap = useCallback(
    (
      token: string,
      line: string,
      lineStartSeconds: number | null,
      anchor: WordAnchor,
      prevLine?: string,
      nextLine?: string,
    ) =>
      void lookUpWord(
        token,
        line,
        lineStartSeconds,
        anchor,
        songLanguage,
        prevLine,
        nextLine,
      ),
    [lookUpWord, songLanguage],
  )

  return (
    <LyricsPanel
      trackKey={trackId ?? ''}
      status={uiState.status}
      error={uiState.error}
      lyrics={lyrics}
      singing={singing}
      isWordTimed={isWordTimed}
      isTranslating={uiState.isTranslating}
      translationError={uiState.translationError}
      showTranslation={uiState.showTranslation}
      targetLanguage={targetLanguage}
      loopedLineIndex={loopedLineIndex}
      isManualScrolling={uiState.isManualScrolling}
      reducedMotion={reducedMotion}
      savedWordSet={savedWordSet}
      cleanWordToken={cleanWord}
      onSelectLine={selectLine}
      onManualScrollChange={setManualScrolling}
      onRetryLyrics={handleRetryLyrics}
      onRetryTranslation={handleRetryTranslation}
      onWordTap={handleWordTap}
    />
  )
}

/**
 * Isolated Type 3 slice for the quiet stage: loads playlists so one tap starts music.
 */
function ConnectionStageSection({
  status,
  reducedMotion,
  onOpenPlaylists,
}: {
  status: 'idle' | 'noDevice'
  reducedMotion: boolean
  onOpenPlaylists: (origin: OverlayOrigin) => void
}) {
  const playlists = useStore(playlistsBloc, (state) => state.screenData.playlists)
  const playingUri = useStore(playlistsBloc, (state) => state.uiState.playingUri)
  const playError = useStore(playlistsBloc, (state) => state.uiState.playError)
  const loadShelf = useStore(playlistsBloc, (state) => state.loadShelf)
  const playPlaylist = useStore(playlistsBloc, (state) => state.playPlaylist)
  const previewPlaylist = useStore(playlistsBloc, (state) => state.previewPlaylist)
  const handlePreview = useCallback(
    (playlist: PlaylistSummary | null) => void previewPlaylist(playlist),
    [previewPlaylist],
  )

  useEffect(() => {
    if (status === 'noDevice') void loadShelf()
  }, [status, loadShelf])

  const handlePlay = useCallback(
    (playlist: PlaylistSummary) => void playPlaylist(playlist),
    [playPlaylist],
  )

  return (
    <SpotifyConnectionStage
      status={status}
      reducedMotion={reducedMotion}
      onOpenPlaylists={onOpenPlaylists}
      playlists={playlists}
      playingUri={playingUri}
      playError={playError}
      onPlayPlaylist={handlePlay}
      onPreviewPlaylist={handlePreview}
    />
  )
}

/**
 * Isolated Type 3 slice so hovering a playlist only redraws the sky behind it.
 */
function StageBackdropSection({ reducedMotion }: { reducedMotion: boolean }) {
  const color = useStore(playlistsBloc, (state) => state.screenData.previewColor)
  return <StageBackdrop color={color} reducedMotion={reducedMotion} />
}

/**
 * Type 1 main screen: emits user events to blocs and draws the state they emit.
 * Desktop (`lg:`) shows the classic 2-column cover + lyrics split; mobile (`< lg`)
 * shows the Rising Vinyl Moon header + hero lyrics + equal-height Liquid Glass Split dock.
 */
export function PlayerScreen() {
  const mode = useStore(authBloc, (state) => state.screenData.mode)
  const targetLanguage = useStore(authBloc, (state) => state.screenData.targetLanguage)
  const disconnect = useStore(authBloc, (state) => state.disconnect)
  const accountUser = useStore(authBloc, (state) => state.screenData.accountUser)
  const canSignIn = useStore(authBloc, (state) => state.screenData.googleAuthAvailable)
  const isSigningIn = useStore(authBloc, (state) => state.uiState.isGoogleSigningIn)
  const authError = useStore(authBloc, (state) => state.uiState.error)
  const signInWithGoogle = useStore(authBloc, (state) => state.signInWithGoogle)
  const signOutGoogleAccount = useStore(authBloc, (state) => state.signOutGoogleAccount)
  const setTargetLanguage = useStore(authBloc, (state) => state.setTargetLanguage)
  const aiEnabled = useStore(authBloc, (state) => state.screenData.aiEnabled)
  const canUseAi = useStore(authBloc, (state) => state.screenData.canUseAi)
  const setAiEnabled = useStore(authBloc, (state) => state.setAiEnabled)

  const activeTrack = useStore(playbackBloc, (state) => state.screenData.track)
  const isPlaying = useStore(playbackBloc, (state) => state.screenData.isPlaying)
  const volume = useStore(playbackBloc, (state) => state.screenData.volume)
  const palette = useStore(playbackBloc, (state) => state.screenData.palette)
  const sweepCount = useStore(playbackBloc, (state) => state.screenData.sweepCount)
  const sweepDirection = useStore(playbackBloc, (state) => state.screenData.sweepDirection)
  const playbackStatus = useStore(playbackBloc, (state) => state.uiState.status)
  const playbackError = useStore(playbackBloc, (state) => state.uiState.error)
  const playbackNotice = useStore(playbackBloc, (state) => state.uiState.notice)
  const showVolumeRing = useStore(playbackBloc, (state) => state.uiState.showVolumeRing)
  const reducedMotion = useStore(playbackBloc, (state) => state.uiState.reducedMotion)
  const togglePlayback = useStore(playbackBloc, (state) => state.togglePlayback)
  const skipPrevious = useStore(playbackBloc, (state) => state.skipPrevious)
  const skipNext = useStore(playbackBloc, (state) => state.skipNext)
  const changeVolume = useStore(playbackBloc, (state) => state.changeVolume)

  const savedWords = useStore(wordsBloc, (state) => state.screenData.savedWords)
  const songGroups = useStore(wordsBloc, (state) => state.screenData.songGroups)
  const activeLookup = useStore(wordsBloc, (state) => state.screenData.activeLookup)
  const isLookupSavedInContext = useStore(
    wordsBloc,
    (state) => state.screenData.isLookupSavedInContext,
  )
  const lookupSeenInSongsCount = useStore(
    wordsBloc,
    (state) => state.screenData.lookupSeenInSongsCount,
  )
  const wordsStatus = useStore(wordsBloc, (state) => state.uiState.status)
  const wordsViewMode = useStore(wordsBloc, (state) => state.uiState.viewMode)
  const wordsSearchQuery = useStore(wordsBloc, (state) => state.uiState.searchQuery)
  const wordsJumpingKey = useStore(wordsBloc, (state) => state.uiState.jumpingKey)
  const wordsJumpError = useStore(wordsBloc, (state) => state.uiState.jumpError)
  const exportNotice = useStore(wordsBloc, (state) => state.uiState.exportNotice)
  const openWall = useStore(wordsBloc, (state) => state.openWall)
  const closeWall = useStore(wordsBloc, (state) => state.closeWall)
  const toggleSaveActiveWord = useStore(wordsBloc, (state) => state.toggleSaveActiveWord)
  const closeLookup = useStore(wordsBloc, (state) => state.closeLookup)
  const forgetWord = useStore(wordsBloc, (state) => state.forgetWord)
  const jumpToOccurrence = useStore(wordsBloc, (state) => state.jumpToOccurrence)
  const setWordsSearchQuery = useStore(wordsBloc, (state) => state.setSearchQuery)
  const setWordsViewMode = useStore(wordsBloc, (state) => state.setViewMode)
  const exportWords = useStore(wordsBloc, (state) => state.exportWords)

  const isPlaylistsOpen = useStore(playlistsBloc, (state) => state.uiState.isOpen)
  const openPlaylists = useStore(playlistsBloc, (state) => state.openDrawer)

  const [isMobileCoverOpen, setIsMobileCoverOpen] = useState(false)
  const [isAccountOpen, setIsAccountOpen] = useState(false)
  const [playlistsOrigin, setPlaylistsOrigin] = useState<OverlayOrigin | null>(null)
  const [wordsOrigin, setWordsOrigin] = useState<OverlayOrigin | null>(null)

  useEffect(() => {
    if (!mode) return
    lyricsBloc.getState().open()
    playbackBloc.getState().open(mode)
    playlistsBloc.getState().open(mode)
    return () => {
      lyricsBloc.getState().close()
      playbackBloc.getState().close()
      playlistsBloc.getState().close()
    }
  }, [mode])

  const savedWordSet = useMemo(
    () => new Set(savedWords.map((entry) => entry.word)),
    [savedWords],
  )

  const handleVolumeChange = useCallback((delta: number) => void changeVolume(delta), [changeVolume])
  const handlePrevious = useCallback(() => void skipPrevious(), [skipPrevious])
  const handleTogglePlay = useCallback(() => void togglePlayback(), [togglePlayback])
  const handleNext = useCallback(() => void skipNext(), [skipNext])
  const handleOpenCover = useCallback(() => setIsMobileCoverOpen(true), [])
  const handleCloseCover = useCallback(() => setIsMobileCoverOpen(false), [])
  const handleOpenPlaylists = useCallback(
    (origin: OverlayOrigin) => {
      setPlaylistsOrigin(origin)
      void openPlaylists()
    },
    [openPlaylists],
  )
  const handleOpenWords = useCallback(
    (origin: OverlayOrigin) => {
      setWordsOrigin(origin)
      openWall()
    },
    [openWall],
  )
  const handleOpenAccount = useCallback(() => setIsAccountOpen(true), [])
  const handleCloseAccount = useCallback(() => setIsAccountOpen(false), [])
  const handleLanguageChange = useCallback(
    (language: string) => {
      setTargetLanguage(language)
      void lyricsBloc.getState().retryTranslation()
    },
    [setTargetLanguage],
  )
  const handleAiChange = useCallback(
    (enabled: boolean) => {
      setAiEnabled(enabled)
      void lyricsBloc.getState().retryTranslation()
    },
    [setAiEnabled],
  )
  const handleJumpToOccurrence = useCallback(
    (occurrence: WordOccurrence, key: string) => void jumpToOccurrence(occurrence, key),
    [jumpToOccurrence],
  )

  const modalSeekSlot = useMemo(() => <PlaybackSeekSection />, [])

  const isWallOpen = wordsStatus === 'wallOpen'
  const isOverlayOpen = isWallOpen || isPlaylistsOpen
  const isReady = playbackStatus === 'ready' && activeTrack !== null

  return (
    <div
      style={{
        animation: reducedMotion
          ? 'none'
          : 'lune-page-enter 480ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
      }}
      className="lune-animated relative flex h-full w-full flex-col overflow-hidden"
      // A click outside the word card closes it and still does its own job.
      onClick={activeLookup ? closeLookup : undefined}
    >
      <LiquidBackground palette={palette} reducedMotion={reducedMotion} />
      {playbackStatus === 'noDevice' && <StageBackdropSection reducedMotion={reducedMotion} />}

      <TopBar
        mode={mode}
        user={accountUser}
        savedWordsCount={savedWords.length}
        trackKey={activeTrack?.id ?? ''}
        hideOnMobile={isReady}
        reducedMotion={reducedMotion}
        onOpenPlaylists={handleOpenPlaylists}
        onOpenWords={handleOpenWords}
        onOpenAccount={handleOpenAccount}
      />

      {isReady && (
        <MobileVinylHeaderSection
          track={activeTrack}
          user={accountUser}
          isPlaying={isPlaying}
          savedWordsCount={savedWords.length}
          reducedMotion={reducedMotion}
          onOpenCover={handleOpenCover}
          onOpenPlaylists={handleOpenPlaylists}
          onOpenWords={handleOpenWords}
          onOpenAccount={handleOpenAccount}
        />
      )}

      {playbackNotice && (
        <div className="pointer-events-none fixed top-16 inset-x-0 z-30 flex justify-center px-4">
          <div
            key={playbackNotice}
            role="status"
            style={{
              animation: reducedMotion
                ? 'none'
                : 'lune-notice-in 320ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
            }}
            className="lune-animated pointer-events-auto rounded-full bg-[#1A1028]/90 px-4 py-2 text-xs font-medium text-white shadow-lg ring-1 ring-white/15 backdrop-blur-md"
          >
            {playbackNotice}
          </div>
        </div>
      )}

      <div
        className="lune-animated relative z-10 flex min-h-0 flex-1 flex-col"
        style={{
          filter: isOverlayOpen ? 'blur(8px)' : 'none',
          opacity: isOverlayOpen ? 0.35 : 1,
          transition: reducedMotion
            ? 'none'
            : 'filter 450ms cubic-bezier(0.2, 0.9, 0.2, 1), opacity 450ms cubic-bezier(0.2, 0.9, 0.2, 1)',
        }}
      >
        <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col lg:flex-row lg:items-center lg:gap-12 lg:px-10 lg:pb-6">
          {playbackStatus === 'noDevice' || playbackStatus === 'idle' ? (
            <ConnectionStageSection
              status={playbackStatus}
              reducedMotion={reducedMotion}
              onOpenPlaylists={handleOpenPlaylists}
            />
          ) : playbackStatus === 'error' ? (
            <div
              key="playback-error"
              role="alert"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : 'lune-error-in 380ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
              }}
              className="lune-animated flex flex-1 flex-col items-center justify-center px-6 text-center"
            >
              <h2 className="font-display text-2xl text-white">Spotify connection issue</h2>
              <p className="mt-2 max-w-md text-sm text-white/70">{playbackError}</p>
              <button
                type="button"
                onClick={disconnect}
                className="mt-6 cursor-pointer rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#1A1030] transition-transform hover:scale-105"
              >
                Reconnect Spotify
              </button>
            </div>
          ) : playbackStatus === 'advertisement' ? (
            <div
              key="playback-ad"
              style={{
                animation: reducedMotion
                  ? 'none'
                  : 'lune-stage-rise 380ms cubic-bezier(0.2, 0.9, 0.2, 1) both',
              }}
              className="lune-animated flex flex-1 flex-col items-center justify-center px-6 text-center"
            >
              <h2 className="font-display text-2xl text-white/85">Advertisement playing</h2>
              <p className="mt-2 text-sm text-white/60">
                Lyrics will return as soon as the music resumes.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop left column (hidden on mobile) */}
              <section className="hidden shrink-0 flex-col items-center justify-center gap-5 lg:flex lg:w-[380px]">
                <CoverArt
                  coverUrl={activeTrack?.coverUrl ?? ''}
                  trackKey={activeTrack?.id ?? ''}
                  title={activeTrack?.title ?? ''}
                  isPlaying={isPlaying}
                  volume={volume}
                  showVolumeRing={showVolumeRing}
                  reducedMotion={reducedMotion}
                  onVolumeChange={handleVolumeChange}
                />

                <div
                  key={activeTrack?.id ?? ''}
                  className="lune-animated w-full max-w-[340px] text-left"
                  style={{
                    animation: reducedMotion
                      ? 'none'
                      : 'lune-song-text-in 400ms cubic-bezier(0.2, 0.9, 0.2, 1)',
                  }}
                >
                  <h1
                    dir={isRightToLeftText(activeTrack?.title ?? '') ? 'rtl' : 'ltr'}
                    className={`font-display truncate text-2xl text-white ${
                      containsArabic(activeTrack?.title ?? '') ? 'font-display-arabic' : ''
                    }`}
                  >
                    {activeTrack?.title}
                  </h1>
                  <p
                    dir={isRightToLeftText(activeTrack?.artist ?? '') ? 'rtl' : 'ltr'}
                    className="mt-0.5 truncate text-sm font-medium text-white/65"
                  >
                    {activeTrack?.artist}
                  </p>
                </div>

                <PlaybackSeekSection />

                <SongControls
                  isPlaying={isPlaying}
                  sweepCount={sweepCount}
                  sweepDirection={sweepDirection}
                  reducedMotion={reducedMotion}
                  onPrevious={handlePrevious}
                  onTogglePlay={handleTogglePlay}
                  onNext={handleNext}
                />

                <DesktopLineControlsSection />
              </section>

              {/* Hero lyrics stage */}
              <section className="min-h-0 flex-1 self-stretch">
                <LyricsSection
                  savedWordSet={savedWordSet}
                  targetLanguage={targetLanguage}
                  reducedMotion={reducedMotion}
                />
              </section>
            </>
          )}
        </main>

        {/* Mobile equal-height Liquid Glass Split bottom dock */}
        {isReady && (
          <MobileDockSection
            isPlaying={isPlaying}
            sweepCount={sweepCount}
            sweepDirection={sweepDirection}
            reducedMotion={reducedMotion}
            onPrevious={handlePrevious}
            onTogglePlay={handleTogglePlay}
            onNext={handleNext}
          />
        )}
      </div>

      {isReady && (
        <MobileCoverModal
          isOpen={isMobileCoverOpen}
          track={activeTrack}
          isPlaying={isPlaying}
          volume={volume}
          showVolumeRing={showVolumeRing}
          reducedMotion={reducedMotion}
          seekSlot={modalSeekSlot}
          onVolumeChange={handleVolumeChange}
          onClose={handleCloseCover}
        />
      )}

      {activeLookup && (
        <WordCard
          lookup={activeLookup}
          isSavedInContext={isLookupSavedInContext}
          seenInSongsCount={lookupSeenInSongsCount}
          savedCount={savedWords.length}
          palette={palette}
          reducedMotion={reducedMotion}
          onToggleSave={toggleSaveActiveWord}
          onClose={closeLookup}
        />
      )}

      {isAccountOpen && (
        <AccountMenu
          user={accountUser}
          mode={mode}
          targetLanguage={targetLanguage}
          canSignIn={canSignIn}
          canUseAi={canUseAi}
          aiEnabled={aiEnabled}
          onAiChange={handleAiChange}
          isSigningIn={isSigningIn}
          error={authError}
          reducedMotion={reducedMotion}
          onLanguageChange={handleLanguageChange}
          onSignIn={() => void signInWithGoogle()}
          onSignOut={() => void signOutGoogleAccount()}
          onDisconnect={disconnect}
          onClose={handleCloseAccount}
        />
      )}

      <MyWordsWall
        isOpen={isWallOpen}
        words={savedWords}
        songGroups={songGroups}
        viewMode={wordsViewMode}
        searchQuery={wordsSearchQuery}
        jumpingKey={wordsJumpingKey}
        jumpError={wordsJumpError}
        exportNotice={exportNotice}
        palette={palette}
        origin={wordsOrigin}
        reducedMotion={reducedMotion}
        onSearchChange={setWordsSearchQuery}
        onViewModeChange={setWordsViewMode}
        onJumpToOccurrence={handleJumpToOccurrence}
        onForgetWord={forgetWord}
        onExport={exportWords}
        onClose={closeWall}
      />

      <PlaylistsOverlaySection
        palette={palette}
        origin={playlistsOrigin}
        reducedMotion={reducedMotion}
        onReconnect={disconnect}
      />
    </div>
  )
}
