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
import { createInitialGameState, TILE_SIZE } from '../types/GameState'
import type { GameState } from '../types/GameState'
import { findPath } from '../game/map'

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

/** パネル中心の mapLayer ローカル座標（GameScene.panelToPixel と同じ式） */
function panelCenter(
  state: GameState,
  panel: { x: number; y: number }
): { x: number; y: number } {
  const offsetX = -(state.map.length * TILE_SIZE) / 2
  const offsetY = -(state.map[0].length * TILE_SIZE) / 2
  return {
    x: panel.x * TILE_SIZE + TILE_SIZE / 2 + offsetX,
    y: panel.y * TILE_SIZE + TILE_SIZE / 2 + offsetY,
  }
}

/** initWithState が敵ピクセル座標から逆算する開始パネル（GameScene と同じ式） */
function startPanelOf(
  state: GameState,
  enemy: GameState['enemies'][number]
): { x: number; y: number } {
  const offsetX = -(state.map.length * TILE_SIZE) / 2
  const offsetY = -(state.map[0].length * TILE_SIZE) / 2
  return {
    x: Math.floor((enemy.x - offsetX) / TILE_SIZE),
    y: Math.floor((enemy.y - offsetY) / TILE_SIZE),
  }
}

function goalPanelOf(state: GameState): { x: number; y: number } {
  const goal = state.map.flat().find((p) => p.type === 'player_house')
  if (!goal) throw new Error('player_house panel not found')
  return { x: goal.x, y: goal.y }
}

/** initWithState が A* で再構築するはずの route */
function rebuiltRouteOf(state: GameState, enemyIndex: number) {
  const enemy = state.enemies[enemyIndex]
  return findPath(state.map, startPanelOf(state, enemy), goalPanelOf(state))
}

/**
 * 敵・仕掛けを populated にしたスナップショット。
 * 敵は家まで 2 手以上の A* route が立つ歩行可能パネル上に置き、route には
 * 再構築で必ず上書きされる番兵値を入れる。これにより、initWithState が
 * クローンせず呼び出し側のオブジェクトを直接使えば、route の書き換えが
 * 呼び出し側に漏れて検出できる。
 */
function makeRichSnapshot(phase: GameState['phase']): GameState {
  const state = makeSnapshot(phase)
  const goal = goalPanelOf(state)
  let start: { x: number; y: number } | null = null
  for (const panel of state.map.flat()) {
    if (panel.x === goal.x && panel.y === goal.y) continue
    const route = findPath(
      state.map,
      { x: panel.x, y: panel.y },
      { x: goal.x, y: goal.y }
    )
    if (route.length >= 2) {
      start = { x: panel.x, y: panel.y }
      break
    }
  }
  if (start === null) throw new Error('no panel with a route to the house')
  const center = panelCenter(state, start)
  state.enemies = [
    {
      id: 'enemy-ground-1',
      type: 'ground',
      hp: 2,
      speed: 1,
      x: center.x,
      y: center.y,
      routeProgress: 0.25,
      route: [{ x: 0, y: 0 }],
    },
    {
      id: 'enemy-air-1',
      type: 'air',
      hp: 1,
      speed: 2,
      x: center.x,
      y: center.y,
      routeProgress: 0,
      route: [],
    },
  ]
  state.mines = [
    {
      id: 'mine-1',
      x: center.x,
      y: center.y,
      triggerRange: 30,
      explosionRange: 60,
      damage: 1,
    },
  ]
  state.sentries = [
    {
      id: 'sentry-1',
      x: center.x + TILE_SIZE,
      y: center.y,
      remainingMs: 5_000,
      fireCooldownMs: 1_000,
      range: 100,
      damage: 1,
    },
  ]
  state.decoys = [
    {
      id: 'decoy-1',
      x: center.x,
      y: center.y + TILE_SIZE,
      remainingMs: 5_000,
      lureRange: 120,
    },
  ]
  state.multiHitBombs = [
    {
      id: 'multi-hit-1',
      x: center.x,
      y: center.y,
      range: 80,
      damage: 1,
      remainingHits: 3,
      nextHitInMs: 200,
      hitIntervalMs: 200,
    },
  ]
  state.takokongState = {
    active: false,
    hp: 10,
    maxHp: 42,
    barrierActive: false,
    barrierUntilMs: 0,
    defeated: false,
  }
  state.screenshots = ['data:image/png;base64,dummy']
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
    // 敵が populated なスナップショットを使う: init 中の A* route 再構築が
    // 呼び出し側の enemy.route を書き換え得るため、クローンしていない実装
    // （state を直接代入する実装）ではこのテストが落ちる。
    const snapshot = makeRichSnapshot('ending')
    const beforeInit = structuredClone(snapshot)
    // 前提確認: 再構築後の route は番兵値と異なり、書き換えが検出可能である
    expect(rebuiltRouteOf(snapshot, 0).length).toBeGreaterThanOrEqual(2)
    expect(rebuiltRouteOf(snapshot, 0)).not.toEqual(snapshot.enemies[0].route)

    const scene = new GameScene()
    scene.initWithState(snapshot)

    // スナップショット全体が init 前と深く等しい（route の番兵値もそのまま）
    expect(snapshot).toEqual(beforeInit)
    expect(snapshot.enemies[0].route).toEqual([{ x: 0, y: 0 }])
    expect(snapshot.enemies[1].route).toEqual([])
    // 復元側では route が再構築されている
    expect(scene.getState()?.enemies[0].route).toEqual(
      rebuiltRouteOf(beforeInit, 0)
    )
  })

  it('敵・仕掛け入りのスナップショットも往復で保たれ、route 再構築が特徴づけられる', () => {
    const snapshot = makeRichSnapshot('playing')
    const expectedRoute = rebuiltRouteOf(snapshot, 0)
    const goal = goalPanelOf(snapshot)

    const first = new GameScene()
    first.initWithState(snapshot)
    const restoredOnce = first.getState()
    expect(restoredOnce).not.toBeNull()

    // route は番兵値ではなく A* で再構築され、末尾が家になる
    expect(restoredOnce?.enemies).toHaveLength(2)
    expect(restoredOnce?.enemies[0].route).toEqual(expectedRoute)
    expect(restoredOnce?.enemies[0].route.at(-1)).toEqual(goal)
    expect(restoredOnce?.enemies[1].route).toEqual(expectedRoute)
    // route 以外の敵・仕掛けフィールドは往復でそのまま保たれる
    expect(restoredOnce?.enemies[0]).toMatchObject({
      id: 'enemy-ground-1',
      type: 'ground',
      hp: 2,
      routeProgress: 0.25,
    })
    expect(restoredOnce?.mines).toEqual(snapshot.mines)
    expect(restoredOnce?.sentries).toEqual(snapshot.sentries)
    expect(restoredOnce?.decoys).toEqual(snapshot.decoys)
    expect(restoredOnce?.multiHitBombs).toEqual(snapshot.multiHitBombs)
    expect(restoredOnce?.takokongState).toEqual(snapshot.takokongState)
    expect(restoredOnce?.screenshots).toEqual(snapshot.screenshots)

    const second = new GameScene()
    second.initWithState(restoredOnce as GameState)
    expect(second.getState()).toEqual(restoredOnce)
  })

  it('paused で復元するとポーズ表示が出て、playing では出ない', () => {
    const pausedScene = new GameScene()
    pausedScene.initWithState(makeSnapshot('paused'))
    expect(pauseOverlayVisible(pausedScene)).toBe(true)

    const playingScene = new GameScene()
    playingScene.initWithState(makeSnapshot('playing'))
    expect(pauseOverlayVisible(playingScene)).toBe(false)
  })

  it('同じインスタンスを paused → playing で再初期化するとポーズ表示が消える', () => {
    // main.ts は同じ GameScene インスタンスを使い回して再初期化する
    const scene = new GameScene()
    scene.initWithState(makeSnapshot('paused'))
    expect(pauseOverlayVisible(scene)).toBe(true)

    scene.initWithState(makeSnapshot('playing'))
    expect(scene.getState()?.phase).toBe('playing')
    expect(pauseOverlayVisible(scene)).toBe(false)
  })
})
