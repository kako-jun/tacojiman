import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// GameScene は SoundManager（Howler）経由で音声ファイルを読みにいくため、
// テストでは無音のスタブに差し替える（音は phase 復元の検証対象外）。
vi.mock('../game/SoundManager', () => ({
  SoundManager: class {
    startAmbient = vi.fn()
    stopAmbient = vi.fn()
    playSe = vi.fn()
    playTakokongBgm = vi.fn()
    stopTakokongBgm = vi.fn()
    stopAll = vi.fn()
  },
}))

import { GameScene } from './GameScene'
import { createInitialGameState } from '../types/GameState'
import type { GameState } from '../types/GameState'

const ALL_PHASES: Array<GameState['phase']> = [
  'ready',
  'paused',
  'playing',
  'ending',
]

function makeSnapshot(phase: GameState['phase']): GameState {
  const state = createInitialGameState()
  state.phase = phase
  // phase 以外のフィールドも往復で保たれることを確認するための目印
  state.score = 1234
  state.elapsedMs = 45_000
  return state
}

function pauseOverlayVisible(scene: GameScene): boolean {
  return (scene as unknown as { pauseOverlayText: { visible: boolean } })
    .pauseOverlayText.visible
}

describe('GameScene.initWithState — phase 復元 (#60)', () => {
  beforeEach(() => {
    // initWithState が window.addEventListener('blur', ...) を登録する
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each(ALL_PHASES)(
    'phase=%s のスナップショットをその phase で復元する',
    (phase) => {
      const snapshot = makeSnapshot(phase)
      const scene = new GameScene()
      scene.initWithState(snapshot)

      const restored = scene.getState()
      expect(restored?.phase).toBe(phase)
      expect(restored?.score).toBe(1234)
      expect(restored?.elapsedMs).toBe(45_000)
    }
  )

  it.each(ALL_PHASES)(
    'phase=%s は getState → initWithState の往復でも保たれる',
    (phase) => {
      const first = new GameScene()
      first.initWithState(makeSnapshot(phase))
      const restoredOnce = first.getState()
      expect(restoredOnce).not.toBeNull()

      const second = new GameScene()
      second.initWithState(restoredOnce as GameState)
      const restoredTwice = second.getState()
      expect(restoredTwice?.phase).toBe(phase)
      expect(restoredTwice).toEqual(restoredOnce)
    }
  )

  it('createInitialGameState の ready を playing に書き換えない', () => {
    const scene = new GameScene()
    scene.initWithState(createInitialGameState())
    expect(scene.getState()?.phase).toBe('ready')
  })

  it('呼び出し側のスナップショット自体は変更しない', () => {
    const snapshot = makeSnapshot('ending')
    const scene = new GameScene()
    scene.initWithState(snapshot)
    expect(snapshot.phase).toBe('ending')
    expect(scene.getState()).toEqual(snapshot)
  })

  it('paused で復元するとポーズ表示が出て、playing では出ない', () => {
    const pausedScene = new GameScene()
    pausedScene.initWithState(makeSnapshot('paused'))
    expect(pauseOverlayVisible(pausedScene)).toBe(true)

    const playingScene = new GameScene()
    playingScene.initWithState(makeSnapshot('playing'))
    expect(pauseOverlayVisible(playingScene)).toBe(false)
  })
})
