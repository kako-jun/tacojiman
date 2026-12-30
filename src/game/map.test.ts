import { describe, expect, it } from 'vitest'
import type { MapPanel } from '../types/GameState'
import { createInitialGameState } from '../types/GameState'
import {
  createSeededRandom,
  findPath,
  findPathEdgePosition,
  findWaterGoalPanel,
  findWaterPath,
  generateMap,
} from './map'

describe('generateMap', () => {
  it('places the player house at the center', () => {
    const map = generateMap(19, 25, createSeededRandom(42))

    expect(map[9][12].type).toBe('player_house')
  })

  it('同じシードからは同じマップが生成される（決定的）', () => {
    const a = generateMap(43, 43, createSeededRandom(7))
    const b = generateMap(43, 43, createSeededRandom(7))

    expect(serializeMap(a)).toBe(serializeMap(b))
  })

  it('シードが異なればマップも異なる', () => {
    const layouts = [1, 2, 3].map((seed) =>
      serializeMap(generateMap(43, 43, createSeededRandom(seed)))
    )

    expect(new Set(layouts).size).toBe(layouts.length)
  })

  it('完了条件を満たせない極小マップでは無効なマップを返さず例外になる', () => {
    expect(() => generateMap(3, 3, createSeededRandom(1))).toThrow(
      /generateMap/
    )
    expect(generateMap(0, 0, createSeededRandom(1))).toEqual([])
  })
})

function serializeMap(map: MapPanel[][]): string {
  return map.map((col) => col.map((panel) => panel.type).join(',')).join('|')
}

// helpers
function p(
  x: number,
  y: number,
  type: MapPanel['type'],
  connections: Partial<MapPanel['connections']> = {}
): MapPanel {
  return {
    x,
    y,
    type,
    connections: {
      north: false,
      south: false,
      east: false,
      west: false,
      ...connections,
    },
  }
}

describe('findPath — 正常系', () => {
  it('直線経路が取得できる（返値が [中間, goal] になること）', () => {
    // x=0 -> x=1 -> x=2 の直線
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'path', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
    ])
  })

  it('L字経路が取得できる（折れ曲がった経路を正しく返すこと）', () => {
    // (0,0) east-> (1,0) south-> (1,1)
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true }), p(0, 1, 'river')],
      [
        p(1, 0, 'path', { west: true, south: true }),
        p(1, 1, 'path', { north: true }),
      ],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 1 })

    expect(result).toEqual([
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ])
  })

  it('返値に start は含まれない', () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 0 })

    expect(result.some((n) => n.x === 0 && n.y === 0)).toBe(false)
  })

  it('返値の末尾が goal である', () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'path', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result[result.length - 1]).toEqual({ x: 2, y: 0 })
  })

  it('start === goal のとき空配列を返す', () => {
    const map: MapPanel[][] = [[p(0, 0, 'path', {})]]
    const result = findPath(map, { x: 0, y: 0 }, { x: 0, y: 0 })

    expect(result).toEqual([])
  })
})

describe('findPath — 異常系 / 境界値 / null', () => {
  it('start が map 範囲外（負座標）のとき [] を返す', () => {
    const map: MapPanel[][] = [[p(0, 0, 'path', {})]]
    const result = findPath(map, { x: -1, y: 0 }, { x: 0, y: 0 })

    expect(result).toEqual([])
  })

  it('goal が map 範囲外のとき [] を返す', () => {
    const map: MapPanel[][] = [[p(0, 0, 'path', {})]]
    const result = findPath(map, { x: 0, y: 0 }, { x: 5, y: 5 })

    expect(result).toEqual([])
  })

  it('start パネルが non-walkable（water）のとき [] を返す', () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'water', { east: true })],
      [p(1, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 0 })

    expect(result).toEqual([])
  })

  it('goal パネルが non-walkable のとき [] を返す', () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'river', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 0 })

    expect(result).toEqual([])
  })
})

describe('findPath — 到達不能 / 孤立', () => {
  it('接続のない孤立 start から [] を返す（connections が全 false）', () => {
    const map: MapPanel[][] = [[p(0, 0, 'path', {}), p(0, 1, 'path', {})]]
    const result = findPath(map, { x: 0, y: 0 }, { x: 0, y: 1 })

    expect(result).toEqual([])
  })

  it('経路が存在しない（グラフ的に非連結）とき [] を返す', () => {
    // 2つのパネルが隣接しているが接続されていない
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: false })],
      [p(1, 0, 'path', { west: false })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 0 })

    expect(result).toEqual([])
  })
})

describe('findPath — 同値分割（PanelType の walkable 境界）', () => {
  it("'path' は walkable として経由できる", () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'path', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result.length).toBeGreaterThan(0)
  })

  it("'rail' は walkable として経由できる", () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'rail', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result.length).toBeGreaterThan(0)
  })

  it("'station' は walkable として経由できる", () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'station', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result.length).toBeGreaterThan(0)
  })

  it("'player_house' は walkable として goal になれる", () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'player_house', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 0 })

    expect(result).toEqual([{ x: 1, y: 0 }])
  })

  it("'other_house' は non-walkable として経由されない", () => {
    // (0,0) -> (1,0)[other_house] -> (2,0) の直線だが other_house は通れない
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'other_house', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result).toEqual([])
  })

  it("'river' は non-walkable として経由されない", () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'river', { west: true, east: true })],
      [p(2, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 2, y: 0 })

    expect(result).toEqual([])
  })
})

describe('findPath — 事故パターン', () => {
  it('1ステップ経路（start の隣が goal）で cameFrom 復元が壊れないこと', () => {
    const map: MapPanel[][] = [
      [p(0, 0, 'path', { east: true })],
      [p(1, 0, 'path', { west: true })],
    ]
    const result = findPath(map, { x: 0, y: 0 }, { x: 1, y: 0 })

    expect(result).toEqual([{ x: 1, y: 0 }])
  })
})

describe('generateMap — connections 構造検証（drawMap の描画前提）', () => {
  const seeded = () => generateMap(43, 43, createSeededRandom(42))
  const center = { x: 21, y: 21 }

  it('player_house が四方の隣接 path と接続していること', () => {
    const map = seeded()
    const panel = map[center.x][center.y]

    expect(panel.type).toBe('player_house')
    expect(map[center.x][center.y - 1].type).toBe('path')
    expect(map[center.x][center.y + 1].type).toBe('path')
    expect(map[center.x - 1][center.y].type).toBe('path')
    expect(map[center.x + 1][center.y].type).toBe('path')
    expect(panel.connections).toEqual({
      north: true,
      south: true,
      east: true,
      west: true,
    })
  })

  it('rail パネルが隣接 rail への connections を持つこと', () => {
    const map = seeded()
    let found = false
    forEachPanel(map, (panel) => {
      if (panel.type !== 'rail') return
      for (const dir of DIR_NAMES) {
        const neighbor = neighborOf(map, panel, dir)
        if (neighbor?.type === 'rail' && panel.connections[dir]) {
          found = true
        }
      }
    })
    expect(found).toBe(true)
  })

  it('station パネルが隣接 rail への connections を持つこと', () => {
    const map = seeded()
    const station = allPanels(map).find((p) => p.type === 'station')

    expect(station).toBeDefined()
    const railDirs = DIR_NAMES.filter(
      (dir) => neighborOf(map, station!, dir)?.type === 'rail'
    )
    expect(railDirs.length).toBeGreaterThan(0)
    for (const dir of railDirs) {
      expect(station!.connections[dir]).toBe(true)
    }
  })

  it('water / river パネルが水ネットワークの connections を持つこと', () => {
    const map = seeded()
    for (const type of ['water', 'river'] as const) {
      const panels = allPanels(map).filter((p) => p.type === type)
      expect(panels.length).toBeGreaterThan(0)
      const connected = panels.some((panel) =>
        DIR_NAMES.some((dir) => {
          const neighbor = neighborOf(map, panel, dir)
          return (
            panel.connections[dir] &&
            (neighbor?.type === 'water' || neighbor?.type === 'river')
          )
        })
      )
      expect(connected).toBe(true)
    }
  })

  it('other_house / rice_field / field パネルが connections を持たないこと', () => {
    // field はシードによって出現しない場合があるため複数シードを走査する
    const seen = new Set<string>()
    for (const seed of [42, 1, 2, 3, 4, 5]) {
      const map = generateMap(43, 43, createSeededRandom(seed))
      forEachPanel(map, (panel) => {
        if (
          panel.type === 'other_house' ||
          panel.type === 'rice_field' ||
          panel.type === 'field'
        ) {
          seen.add(panel.type)
          expect(panel.connections).toEqual({
            north: false,
            south: false,
            east: false,
            west: false,
          })
        }
      })
    }
    expect(seen).toEqual(new Set(['other_house', 'rice_field', 'field']))
  })
})

const DIR_NAMES = ['north', 'south', 'east', 'west'] as const
type DirName = (typeof DIR_NAMES)[number]
const DIR_DELTA: Record<DirName, { x: number; y: number }> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
}

function allPanels(map: MapPanel[][]): MapPanel[] {
  return map.flat()
}

function forEachPanel(map: MapPanel[][], fn: (panel: MapPanel) => void): void {
  for (const panel of allPanels(map)) fn(panel)
}

function neighborOf(
  map: MapPanel[][],
  panel: MapPanel,
  dir: DirName
): MapPanel | undefined {
  const delta = DIR_DELTA[dir]
  return map[panel.x + delta.x]?.[panel.y + delta.y]
}

/** connections を辿って start から到達できるセル集合（findPath と同じ接続意味論） */
function reachableViaConnections(
  map: MapPanel[][],
  start: { x: number; y: number }
): Set<string> {
  const seen = new Set<string>([`${start.x},${start.y}`])
  const queue = [{ ...start }]
  while (queue.length > 0) {
    const current = queue.shift()!
    const panel = map[current.x][current.y]
    for (const dir of DIR_NAMES) {
      if (!panel.connections[dir]) continue
      const delta = DIR_DELTA[dir]
      const nx = current.x + delta.x
      const ny = current.y + delta.y
      const key = `${nx},${ny}`
      if (!map[nx]?.[ny] || seen.has(key)) continue
      seen.add(key)
      queue.push({ x: nx, y: ny })
    }
  }
  return seen
}

describe('generateMap — ランダム生成の完了条件（#65）', () => {
  const cases: Array<{ cols: number; rows: number; seeds: number[] }> = [
    { cols: 43, rows: 43, seeds: [1, 2, 3, 4, 5, 6, 7, 8] },
    { cols: 19, rows: 25, seeds: [11, 12, 13] },
  ]

  for (const { cols, rows, seeds } of cases) {
    describe(`${cols}x${rows}`, () => {
      const center = {
        x: Math.floor(cols / 2),
        y: Math.floor(rows / 2),
      }
      for (const seed of seeds) {
        it(`seed=${seed}: 端の全 path・駅・水域の到達可能性が保証される`, () => {
          const map = generateMap(cols, rows, createSeededRandom(seed))

          expect(map[center.x][center.y].type).toBe('player_house')

          // 陸: 家から connections で到達できる集合に、端の全 path と station が入る
          const land = reachableViaConnections(map, center)
          const edgePaths = allPanels(map).filter(
            (p) =>
              p.type === 'path' &&
              (p.x === 0 || p.y === 0 || p.x === cols - 1 || p.y === rows - 1)
          )
          expect(edgePaths.length).toBeGreaterThan(0)
          // 端 path は 3 辺以上に存在する（複数辺からの入口）
          const edgeSides = new Set(
            edgePaths.flatMap((p) => [
              ...(p.x === 0 ? ['west'] : []),
              ...(p.x === cols - 1 ? ['east'] : []),
              ...(p.y === 0 ? ['north'] : []),
              ...(p.y === rows - 1 ? ['south'] : []),
            ])
          )
          expect(edgeSides.size).toBeGreaterThanOrEqual(3)
          // 全 rail が家の陸ネットワークに含まれる（川で分断された区間の孤立なし）
          for (const rail of allPanels(map).filter((p) => p.type === 'rail')) {
            expect(land.has(`${rail.x},${rail.y}`)).toBe(true)
          }
          // 畑が必ず存在する
          expect(allPanels(map).some((p) => p.type === 'field')).toBe(true)
          for (const edge of edgePaths) {
            expect(land.has(`${edge.x},${edge.y}`)).toBe(true)
            // findPath でも実際に家まで経路が返る
            expect(
              findPath(map, { x: edge.x, y: edge.y }, center).length
            ).toBeGreaterThan(0)
          }

          // 駅: ちょうど 1 つ、鉄道とつながり、家まで findPath が返る
          const stations = allPanels(map).filter((p) => p.type === 'station')
          expect(stations).toHaveLength(1)
          expect(land.has(`${stations[0].x},${stations[0].y}`)).toBe(true)
          expect(
            findPath(map, { x: stations[0].x, y: stations[0].y }, center).length
          ).toBeGreaterThan(0)
          expect(allPanels(map).some((p) => p.type === 'rail')).toBe(true)

          // 水: water/river 全体が 1 つのネットワーク（川とつながっている）
          const waters = allPanels(map).filter(
            (p) => p.type === 'water' || p.type === 'river'
          )
          expect(waters.some((p) => p.type === 'river')).toBe(true)
          expect(waters.some((p) => p.type === 'water')).toBe(true)
          const waterNet = reachableViaConnections(map, waters[0])
          expect(waterNet.size).toBe(waters.length)
        })

        it(`seed=${seed}: スポーン前提（地上・水・地下）が成立する`, () => {
          const map = generateMap(cols, rows, createSeededRandom(seed))

          // 地上: 端 path のスポーン候補が取れる
          expect(findPathEdgePosition(map, center)).not.toBeNull()

          // 水: 水ゴールが存在し、最遠の水域からそこへ水路がつながる
          const waterGoal = findWaterGoalPanel(map, center)
          expect(waterGoal).not.toBeNull()
          const waters = allPanels(map).filter(
            (p) => p.type === 'water' || p.type === 'river'
          )
          const farthest = waters.reduce((a, b) =>
            Math.abs(a.x - center.x) + Math.abs(a.y - center.y) >=
            Math.abs(b.x - center.x) + Math.abs(b.y - center.y)
              ? a
              : b
          )
          if (!(farthest.x === waterGoal!.x && farthest.y === waterGoal!.y)) {
            expect(
              findWaterPath(map, { x: farthest.x, y: farthest.y }, waterGoal!)
                .length
            ).toBeGreaterThan(0)
          }

          // 地下: 家からマンハッタン 3 以内に rice_field が残っている
          expect(
            allPanels(map).some(
              (p) =>
                p.type === 'rice_field' &&
                Math.abs(p.x - center.x) + Math.abs(p.y - center.y) <= 3
            )
          ).toBe(true)
        })
      }
    })
  }
})

describe('PlayerState 初期化', () => {
  // #57: 円形マップ化に伴い MAP_COLS=MAP_ROWS=43 に拡張。centerX=centerY=21。
  it('player.panelX が 21（centerX = floor(MAP_COLS/2)）であること', () => {
    const state = createInitialGameState()

    expect(state.player.panelX).toBe(21)
  })

  it('player.panelY が 21（centerY = floor(MAP_ROWS/2)）であること', () => {
    const state = createInitialGameState()

    expect(state.player.panelY).toBe(21)
  })

  it('player.direction が south であること', () => {
    const state = createInitialGameState()

    expect(state.player.direction).toBe('south')
  })

  it('player.isMoving が false であること', () => {
    const state = createInitialGameState()

    expect(state.player.isMoving).toBe(false)
  })

  it('player の初期位置 (21, 21) が player_house パネルであること', () => {
    const state = createInitialGameState()

    expect(state.map[state.player.panelX][state.player.panelY].type).toBe(
      'player_house'
    )
  })

  it('player_house が east 方向の隣接 path と接続していること', () => {
    const state = createInitialGameState()

    // map[22][21] は centerY 行の path（east 隣接）
    expect(state.map[22][21].type).toBe('path')
    expect(
      state.map[state.player.panelX][state.player.panelY].connections.east
    ).toBe(true)
  })

  it('player_house が west 方向の隣接 path と接続していること', () => {
    const state = createInitialGameState()

    // map[20][21] は centerY 行の path（west 隣接）
    expect(state.map[20][21].type).toBe('path')
    expect(
      state.map[state.player.panelX][state.player.panelY].connections.west
    ).toBe(true)
  })
})

describe('EnemyState.route 初期化', () => {
  it('createInitialGameState の各敵に route: [] が存在すること', () => {
    const state = createInitialGameState()

    for (const enemy of state.enemies) {
      expect(Array.isArray(enemy.route)).toBe(true)
      expect(enemy.route).toEqual([])
    }
  })
})

describe('実際のマップでの統合確認', () => {
  it('generateMap(19, 25) でマップ端の path パネルから家まで findPath が非空の経路を返すこと', () => {
    const map = generateMap(19, 25, createSeededRandom(11))
    const center = { x: 9, y: 12 }
    const edge = findPathEdgePosition(map, center)

    expect(edge).not.toBeNull()
    const result = findPath(map, edge!, center)
    expect(result.length).toBeGreaterThan(0)
    expect(result[result.length - 1]).toEqual(center)
  })

  it('generateMap で生成した実マップの path から player_house まで経路が見つかる', () => {
    const map = generateMap(19, 25, createSeededRandom(12))

    const goal = { x: 9, y: 12 }
    expect(map[goal.x][goal.y].type).toBe('player_house')
    expect(map[goal.x][goal.y].connections.north).toBe(true)

    // 家の隣接 path（北）から家まで 1 ステップで到達できる
    const result = findPath(map, { x: 9, y: 11 }, goal)
    expect(result).toEqual([goal])
  })
})
