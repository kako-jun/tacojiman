import type { MapPanel, PanelConnections, PanelType } from '../types/GameState'

const WALKABLE: PanelType[] = ['path', 'rail', 'station', 'player_house']

function isWalkable(type: PanelType): boolean {
  return WALKABLE.includes(type)
}

function heuristic(
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function findPath(
  map: MapPanel[][],
  start: { x: number; y: number },
  goal: { x: number; y: number }
): Array<{ x: number; y: number }> {
  const startPanel = map[start.x]?.[start.y]
  const goalPanel = map[goal.x]?.[goal.y]
  if (!startPanel || !goalPanel) return []
  if (!isWalkable(startPanel.type) || !isWalkable(goalPanel.type)) return []

  type Node = { x: number; y: number; f: number }
  const key = (x: number, y: number) => `${x},${y}`

  const openSet: Node[] = [
    { x: start.x, y: start.y, f: heuristic(start, goal) },
  ]
  const cameFrom = new Map<string, { x: number; y: number }>()
  const gScore = new Map<string, number>()
  gScore.set(key(start.x, start.y), 0)
  const closedSet = new Set<string>()

  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f)
    const current = openSet.shift()!
    const currentKey = key(current.x, current.y)

    if (closedSet.has(currentKey)) continue
    closedSet.add(currentKey)

    if (current.x === goal.x && current.y === goal.y) {
      const path: Array<{ x: number; y: number }> = []
      let node: { x: number; y: number } = current
      while (!(node.x === start.x && node.y === start.y)) {
        path.unshift({ x: node.x, y: node.y })
        node = cameFrom.get(key(node.x, node.y))!
      }
      return path
    }

    const panel = map[current.x]?.[current.y]
    if (!panel) continue

    const neighbors: Array<{ x: number; y: number }> = []
    if (panel.connections.north)
      neighbors.push({ x: current.x, y: current.y - 1 })
    if (panel.connections.south)
      neighbors.push({ x: current.x, y: current.y + 1 })
    if (panel.connections.east)
      neighbors.push({ x: current.x + 1, y: current.y })
    if (panel.connections.west)
      neighbors.push({ x: current.x - 1, y: current.y })

    for (const neighbor of neighbors) {
      const neighborPanel = map[neighbor.x]?.[neighbor.y]
      if (!neighborPanel || !isWalkable(neighborPanel.type)) continue

      const tentativeG = (gScore.get(key(current.x, current.y)) ?? Infinity) + 1
      const neighborKey = key(neighbor.x, neighbor.y)
      if (tentativeG < (gScore.get(neighborKey) ?? Infinity)) {
        cameFrom.set(neighborKey, { x: current.x, y: current.y })
        gScore.set(neighborKey, tentativeG)
        const f = tentativeG + heuristic(neighbor, goal)
        openSet.push({ x: neighbor.x, y: neighbor.y, f })
      }
    }
  }

  return []
}

/**
 * 自宅まで A* で到達可能な path タイル全候補から
 * 「マップ4辺からの距離が最小」のパネル座標を返す。
 * 候補が複数ある場合は最初に見つかった先頭を返す（決定的）。
 * 候補がない場合は null を返す。
 */
export function findPathEdgePosition(
  map: MapPanel[][],
  goal: { x: number; y: number }
): { x: number; y: number } | null {
  const cols = map.length
  const rows = map[0]?.length ?? 0
  if (cols === 0 || rows === 0) return null

  let best: { x: number; y: number; distanceFromEdge: number } | null = null

  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const panel = map[x][y]
      if (!panel || panel.type !== 'path') continue
      // 自宅まで到達可能か
      const route = findPath(map, { x, y }, goal)
      if (route.length === 0 && !(x === goal.x && y === goal.y)) continue
      const distanceFromEdge = Math.min(x, cols - 1 - x, y, rows - 1 - y)
      if (best === null || distanceFromEdge < best.distanceFromEdge) {
        best = { x, y, distanceFromEdge }
      }
    }
  }

  if (best === null) return null
  return { x: best.x, y: best.y }
}

const WATER_TYPES: PanelType[] = ['water', 'river']

function isWaterWalkable(type: PanelType): boolean {
  return WATER_TYPES.includes(type)
}

/**
 * 水タコ用 A*。
 * water と river を歩行可能タイルとして 4 方向に隣接探索する
 * （MapPanel.connections は無視して、隣接セルの type だけで判定する）。
 * 返値は start を含まず goal を末尾に持つルート、または到達不能なら []。
 */
export function findWaterPath(
  map: MapPanel[][],
  start: { x: number; y: number },
  goal: { x: number; y: number }
): Array<{ x: number; y: number }> {
  const startPanel = map[start.x]?.[start.y]
  const goalPanel = map[goal.x]?.[goal.y]
  if (!startPanel || !goalPanel) return []
  if (!isWaterWalkable(startPanel.type) || !isWaterWalkable(goalPanel.type))
    return []

  type Node = { x: number; y: number; f: number }
  const key = (x: number, y: number) => `${x},${y}`

  const openSet: Node[] = [
    { x: start.x, y: start.y, f: heuristic(start, goal) },
  ]
  const cameFrom = new Map<string, { x: number; y: number }>()
  const gScore = new Map<string, number>()
  gScore.set(key(start.x, start.y), 0)
  const closedSet = new Set<string>()

  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f)
    const current = openSet.shift()!
    const currentKey = key(current.x, current.y)
    if (closedSet.has(currentKey)) continue
    closedSet.add(currentKey)

    if (current.x === goal.x && current.y === goal.y) {
      const path: Array<{ x: number; y: number }> = []
      let node: { x: number; y: number } = current
      while (!(node.x === start.x && node.y === start.y)) {
        path.unshift({ x: node.x, y: node.y })
        node = cameFrom.get(key(node.x, node.y))!
      }
      return path
    }

    const neighbors: Array<{ x: number; y: number }> = [
      { x: current.x, y: current.y - 1 },
      { x: current.x, y: current.y + 1 },
      { x: current.x + 1, y: current.y },
      { x: current.x - 1, y: current.y },
    ]
    for (const neighbor of neighbors) {
      const neighborPanel = map[neighbor.x]?.[neighbor.y]
      if (!neighborPanel || !isWaterWalkable(neighborPanel.type)) continue
      const tentativeG = (gScore.get(currentKey) ?? Infinity) + 1
      const neighborKey = key(neighbor.x, neighbor.y)
      if (tentativeG < (gScore.get(neighborKey) ?? Infinity)) {
        cameFrom.set(neighborKey, { x: current.x, y: current.y })
        gScore.set(neighborKey, tentativeG)
        const f = tentativeG + heuristic(neighbor, goal)
        openSet.push({ x: neighbor.x, y: neighbor.y, f })
      }
    }
  }

  return []
}

/**
 * 自宅 (goal) に隣接する water または river パネルのうち、
 * water/river ネットワークで goal に最寄りのものを返す。
 * 候補がない場合は water/river の中で goal にユークリッド最寄りのものを返す。
 */
export function findWaterGoalPanel(
  map: MapPanel[][],
  goal: { x: number; y: number }
): { x: number; y: number } | null {
  const cols = map.length
  const rows = map[0]?.length ?? 0

  // まず goal に隣接（4方向）の water/river を探す
  const adjacent: Array<{ x: number; y: number }> = []
  for (const [dx, dy] of [
    [0, -1],
    [0, 1],
    [1, 0],
    [-1, 0],
  ]) {
    const nx = goal.x + dx
    const ny = goal.y + dy
    const panel = map[nx]?.[ny]
    if (panel && isWaterWalkable(panel.type)) {
      adjacent.push({ x: nx, y: ny })
    }
  }
  if (adjacent.length > 0) return adjacent[0]

  // 隣接にいない場合は水パネル全体で goal にユークリッド最寄りを返す
  let best: { x: number; y: number; d: number } | null = null
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const panel = map[x][y]
      if (!panel || !isWaterWalkable(panel.type)) continue
      const d = Math.abs(x - goal.x) + Math.abs(y - goal.y)
      if (best === null || d < best.d) best = { x, y, d }
    }
  }
  return best === null ? null : { x: best.x, y: best.y }
}

const CLOSED: PanelConnections = {
  north: false,
  south: false,
  east: false,
  west: false,
}

const DIRS = [
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
] as const

function randInt(rand: () => number, min: number, max: number): number {
  if (max <= min) return min
  return min + Math.floor(rand() * (max - min + 1))
}

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/**
 * シード付き乱数源（mulberry32）。
 * テストや再現デバッグ用に、同じシードからは同じマップが生成される。
 * ゲーム本編は generateMap のデフォルト（Math.random）で毎回異なるマップになる。
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type Grid = PanelType[][]

function inBounds(grid: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < grid.length && y < (grid[0]?.length ?? 0)
}

/**
 * 水・川に囲まれた領域を除き、rice_field / path / rail / station を通る
 * ランダム化 BFS で start から goal までの経路を探す。
 * 隣接セルの探索順を rand でシャッフルするため、同じ入口でも経路が蛇行する。
 * 見つからなければ null。
 */
function bfsRoute(
  grid: Grid,
  start: { x: number; y: number },
  goal: { x: number; y: number },
  rand: () => number
): Array<{ x: number; y: number }> | null {
  const key = (x: number, y: number) => `${x},${y}`
  const traversable = (x: number, y: number): boolean => {
    if (!inBounds(grid, x, y)) return false
    if (x === goal.x && y === goal.y) return true
    const type = grid[x][y]
    return type !== 'water' && type !== 'river'
  }
  if (!traversable(start.x, start.y)) return null

  const cameFrom = new Map<string, { x: number; y: number }>()
  const visited = new Set<string>([key(start.x, start.y)])
  const queue: Array<{ x: number; y: number }> = [{ ...start }]

  while (queue.length > 0) {
    const current = queue.shift()!
    if (current.x === goal.x && current.y === goal.y) {
      const route: Array<{ x: number; y: number }> = []
      let node = current
      while (!(node.x === start.x && node.y === start.y)) {
        route.unshift({ ...node })
        node = cameFrom.get(key(node.x, node.y))!
      }
      route.unshift({ ...start })
      return route
    }
    for (const dir of shuffled(DIRS, rand)) {
      const nx = current.x + dir.x
      const ny = current.y + dir.y
      const nk = key(nx, ny)
      if (visited.has(nk) || !traversable(nx, ny)) continue
      visited.add(nk)
      cameFrom.set(nk, { ...current })
      queue.push({ x: nx, y: ny })
    }
  }
  return null
}

function carvePath(grid: Grid, route: Array<{ x: number; y: number }>): void {
  for (const pos of route) {
    if (grid[pos.x][pos.y] === 'rice_field') {
      grid[pos.x][pos.y] = 'path'
    }
  }
}

const LAND_NETWORK: PanelType[] = ['path', 'rail', 'station', 'player_house']
const WATER_NETWORK: PanelType[] = ['water', 'river']

function componentOf(
  grid: Grid,
  start: { x: number; y: number },
  network: PanelType[]
): Set<string> {
  const seen = new Set<string>()
  if (!inBounds(grid, start.x, start.y)) return seen
  if (!network.includes(grid[start.x][start.y])) return seen
  const queue = [{ ...start }]
  seen.add(`${start.x},${start.y}`)
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const dir of DIRS) {
      const nx = current.x + dir.x
      const ny = current.y + dir.y
      const nk = `${nx},${ny}`
      if (!inBounds(grid, nx, ny) || seen.has(nk)) continue
      if (!network.includes(grid[nx][ny])) continue
      seen.add(nk)
      queue.push({ x: nx, y: ny })
    }
  }
  return seen
}

/**
 * 生成直後のグリッドが完了条件を満たすか検証する。
 * - 家を含む陸ネットワークに、マップ端の全 path・全 rail と station が含まれる
 *   （川で分断された rail 区間が孤立したまま残らないこと）
 * - マップ端の path が 3 辺以上に存在する（複数辺からの入口）
 * - water / river は全体で 1 つの水ネットワークになり、river が存在する
 * - station が rail と隣接する
 */
function validateGrid(grid: Grid, center: { x: number; y: number }): boolean {
  const cols = grid.length
  const rows = grid[0]?.length ?? 0
  if (cols === 0 || rows === 0) return false

  const land = componentOf(grid, center, LAND_NETWORK)
  let edgePaths = 0
  const edgeSides = new Set<string>()
  let stations = 0
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      const type = grid[x][y]
      const isEdge = x === 0 || y === 0 || x === cols - 1 || y === rows - 1
      if (type === 'path' && isEdge) {
        edgePaths++
        if (x === 0) edgeSides.add('west')
        if (x === cols - 1) edgeSides.add('east')
        if (y === 0) edgeSides.add('north')
        if (y === rows - 1) edgeSides.add('south')
        if (!land.has(`${x},${y}`)) return false
      }
      if (type === 'rail' && !land.has(`${x},${y}`)) return false
      if (type === 'station') {
        stations++
        if (!land.has(`${x},${y}`)) return false
        const hasRailNeighbor = DIRS.some(
          (d) =>
            inBounds(grid, x + d.x, y + d.y) &&
            grid[x + d.x][y + d.y] === 'rail'
        )
        if (!hasRailNeighbor) return false
      }
    }
  }
  if (edgePaths === 0 || edgeSides.size < 3 || stations !== 1) return false

  let firstWater: { x: number; y: number } | null = null
  let waterCount = 0
  let riverCount = 0
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (grid[x][y] === 'water') {
        waterCount++
        firstWater ??= { x, y }
      }
      if (grid[x][y] === 'river') riverCount++
    }
  }
  if (waterCount === 0 || riverCount === 0 || firstWater === null) return false
  const waterComponent = componentOf(grid, firstWater, WATER_NETWORK)
  if (waterComponent.size !== waterCount + riverCount) return false

  // 畑が少なくとも 1 つ存在する
  let fieldCount = 0
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (grid[x][y] === 'field') fieldCount++
    }
  }
  return fieldCount >= 1
}

/** 辺（0=東 1=西 2=北 3=南）・深さ（端から何セル内側か）・辺沿い座標からセルを引く */
function edgeCell(
  side: number,
  depth: number,
  along: number,
  cols: number,
  rows: number
): { x: number; y: number } {
  switch (side) {
    case 0:
      return { x: cols - 1 - depth, y: along }
    case 1:
      return { x: depth, y: along }
    case 2:
      return { x: along, y: depth }
    default:
      return { x: along, y: rows - 1 - depth }
  }
}

function tryGenerateGrid(cols: number, rows: number, rand: () => number): Grid {
  const centerX = Math.floor(cols / 2)
  const centerY = Math.floor(rows / 2)
  const center = { x: centerX, y: centerY }
  const grid: Grid = Array.from({ length: cols }, () =>
    Array.from({ length: rows }, (): PanelType => 'rice_field')
  )
  const set = (x: number, y: number, type: PanelType) => {
    if (inBounds(grid, x, y)) grid[x][y] = type
  }
  const manhattanToCenter = (x: number, y: number) =>
    Math.abs(x - centerX) + Math.abs(y - centerY)

  grid[centerX][centerY] = 'player_house'

  // ── 海（water）と川（river）────────────────────────────
  // 端の一辺に帯状の水域を作り、そこから内陸へ川を 1 本つなぐ。
  const waterSide = Math.floor(rand() * 4)
  const alongLen = waterSide <= 1 ? rows : cols
  const thickness = randInt(rand, 2, 3)
  for (let depth = 0; depth < thickness; depth++) {
    for (let along = 0; along < alongLen; along++) {
      const cell = edgeCell(waterSide, depth, along, cols, rows)
      if (manhattanToCenter(cell.x, cell.y) > 1) set(cell.x, cell.y, 'water')
    }
  }
  const riverAlong = randInt(rand, 3, Math.max(3, alongLen - 4))
  const riverMaxDepth = thickness + randInt(rand, 6, 10)
  for (let depth = thickness; depth <= riverMaxDepth; depth++) {
    const cell = edgeCell(waterSide, depth, riverAlong, cols, rows)
    // 家の周囲（マンハッタン 4 以内）には踏み込まない
    if (manhattanToCenter(cell.x, cell.y) <= 4) break
    set(cell.x, cell.y, 'river')
  }

  // ── 鉄道（rail）と駅（station）────────────────────────
  // 家の行・列から離れた直線を 1 本引き、水・川は上書きしない（途切れた
  // 区間は後の駅→家ルートで陸ネットワークとして接続を保証する）。
  const horizontal = rand() < 0.5
  const railDim = horizontal ? rows : cols
  const railCenter = horizontal ? centerY : centerX
  let railLine = railCenter + randInt(rand, 4, 7) * (rand() < 0.5 ? -1 : 1)
  railLine = Math.max(2, Math.min(railDim - 3, railLine))
  if (Math.abs(railLine - railCenter) < 4) {
    railLine = railCenter + 4 <= railDim - 3 ? railCenter + 4 : railCenter - 4
  }
  // 小さいマップでは ±4 補正が範囲外に出るため、補正後にもクランプする
  railLine = Math.max(0, Math.min(railDim - 1, railLine))
  const railSpan = horizontal ? cols : rows
  const railCells: Array<{ x: number; y: number }> = []
  for (let along = 2; along <= railSpan - 3; along++) {
    const x = horizontal ? along : railLine
    const y = horizontal ? railLine : along
    if (!inBounds(grid, x, y)) continue
    const type = grid[x][y]
    if (type === 'water' || type === 'river' || type === 'player_house')
      continue
    grid[x][y] = 'rail'
    railCells.push({ x, y })
  }
  // 駅は rail の上に置く（両隣のどちらかが rail のセルを選ぶ）
  const stationCandidates = railCells.filter((cell) =>
    DIRS.some((d) => grid[cell.x + d.x]?.[cell.y + d.y] === 'rail')
  )
  let station: { x: number; y: number } | null = null
  if (stationCandidates.length > 0) {
    station = stationCandidates[Math.floor(rand() * stationCandidates.length)]
    grid[station.x][station.y] = 'station'
  }

  // ── 家の周囲は path（従来前提の維持）────────────────────
  for (const dir of DIRS) {
    const x = centerX + dir.x
    const y = centerY + dir.y
    if (inBounds(grid, x, y) && grid[x][y] === 'rice_field') {
      grid[x][y] = 'path'
    }
  }

  // ── 道路（path）──────────────────────────────────────
  // 駅→家ルートを先に確保し、鉄道が陸ネットワークにつながることを保証する。
  if (station !== null) {
    const route = bfsRoute(grid, station, center, rand)
    if (route !== null) carvePath(grid, route)
  }
  // 水辺以外の 3 辺から、それぞれ家までのルートを引く。
  const entrySides = shuffled(
    [0, 1, 2, 3].filter((side) => side !== waterSide),
    rand
  )
  for (const side of entrySides) {
    const sideAlongLen = side <= 1 ? rows : cols
    for (let attempt = 0; attempt < 8; attempt++) {
      const along = Math.min(
        randInt(rand, 2, Math.max(2, sideAlongLen - 3)),
        sideAlongLen - 1
      )
      const entry = edgeCell(side, 0, along, cols, rows)
      if (!inBounds(grid, entry.x, entry.y)) continue
      const entryType = grid[entry.x][entry.y]
      if (entryType === 'water' || entryType === 'river') continue
      if (entryType === 'rice_field') grid[entry.x][entry.y] = 'path'
      const route = bfsRoute(grid, entry, center, rand)
      if (route !== null) {
        carvePath(grid, route)
        break
      }
      if (entryType === 'rice_field') grid[entry.x][entry.y] = 'rice_field'
    }
  }
  // 既存 path から伸ばす分岐（始点が家に接続済みなので到達可能性は保たれる）
  const pathCells = (): Array<{ x: number; y: number }> => {
    const cells: Array<{ x: number; y: number }> = []
    for (let x = 0; x < cols; x++) {
      for (let y = 0; y < rows; y++) {
        if (grid[x][y] === 'path') cells.push({ x, y })
      }
    }
    return cells
  }
  for (let branch = 0; branch < 2; branch++) {
    const cells = pathCells()
    if (cells.length === 0) break
    let pos = cells[Math.floor(rand() * cells.length)]
    const steps = randInt(rand, 4, 8)
    for (let step = 0; step < steps; step++) {
      const dir = DIRS[Math.floor(rand() * DIRS.length)]
      const nx = pos.x + dir.x
      const ny = pos.y + dir.y
      if (!inBounds(grid, nx, ny)) continue
      const type = grid[nx][ny]
      if (type === 'water' || type === 'river' || type === 'player_house')
        continue
      if (type === 'rice_field') grid[nx][ny] = 'path'
      pos = { x: nx, y: ny }
    }
  }

  // ── 民家（other_house）と畑（field）の散布 ──────────────
  // 畑は PanelType 追加のみに留める: 描画色は足すが、空タコの着地先など
  // スポーン仕様は変更しない（影響範囲を広げない判断。PR 参照）。
  let houses = 0
  for (let attempt = 0; attempt < 60 && houses < 3; attempt++) {
    const x = randInt(rand, 0, cols - 1)
    const y = randInt(rand, 0, rows - 1)
    if (grid[x][y] !== 'rice_field' || manhattanToCenter(x, y) <= 3) continue
    grid[x][y] = 'other_house'
    houses++
  }
  for (let cluster = 0; cluster < 3; cluster++) {
    const cx = randInt(rand, 0, cols - 1)
    const cy = randInt(rand, 0, rows - 1)
    if (grid[cx][cy] !== 'rice_field' || manhattanToCenter(cx, cy) <= 2)
      continue
    let pos = { x: cx, y: cy }
    const size = randInt(rand, 2, 4)
    for (let i = 0; i < size; i++) {
      if (
        grid[pos.x][pos.y] === 'rice_field' &&
        manhattanToCenter(pos.x, pos.y) > 2
      ) {
        grid[pos.x][pos.y] = 'field'
      }
      const dir = DIRS[Math.floor(rand() * DIRS.length)]
      const nx = pos.x + dir.x
      const ny = pos.y + dir.y
      if (inBounds(grid, nx, ny)) pos = { x: nx, y: ny }
    }
  }
  // クラスタ配置が確率で全滅したマップでも畑が必ず出るよう補充する
  let fieldCount = 0
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (grid[x][y] === 'field') fieldCount++
    }
  }
  for (let attempt = 0; attempt < 200 && fieldCount < 4; attempt++) {
    const x = randInt(rand, 0, cols - 1)
    const y = randInt(rand, 0, rows - 1)
    if (grid[x][y] !== 'rice_field' || manhattanToCenter(x, y) <= 2) continue
    grid[x][y] = 'field'
    fieldCount++
  }
  // 最終段は決定的スキャンにする（退化した乱数源でも field の出現を保証する）
  for (let x = 0; x < cols && fieldCount < 4; x++) {
    for (let y = 0; y < rows && fieldCount < 4; y++) {
      if (grid[x][y] !== 'rice_field' || manhattanToCenter(x, y) <= 2)
        continue
      grid[x][y] = 'field'
      fieldCount++
    }
  }

  return grid
}

export function generateMap(
  cols: number,
  rows: number,
  rand: () => number = Math.random
): MapPanel[][] {
  if (cols <= 0 || rows <= 0) return []
  const center = {
    x: Math.floor(cols / 2),
    y: Math.floor(rows / 2),
  }

  let grid = tryGenerateGrid(cols, rows, rand)
  // 完了条件を満たさなければ、乱数列を進めて引き直す
  for (
    let attempt = 1;
    attempt < 100 && !validateGrid(grid, center);
    attempt++
  ) {
    grid = tryGenerateGrid(cols, rows, rand)
  }
  // 引き直し上限でも満たせないサイズ・乱数列では、無効なマップを
  // 黙って返さず明示的に失敗させる（「全シードで保証」の形を保つ）
  if (!validateGrid(grid, center)) {
    throw new Error(
      `generateMap: 完了条件を満たすマップを生成できませんでした (${cols}x${rows})`
    )
  }

  const map: MapPanel[][] = grid.map((col, x) =>
    col.map(
      (type, y): MapPanel => ({
        x,
        y,
        type,
        connections: { ...CLOSED },
      })
    )
  )
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      map[x][y].connections = getConnections(map, x, y)
    }
  }
  return map
}

function getConnections(
  map: MapPanel[][],
  x: number,
  y: number
): PanelConnections {
  const panel = map[x][y]
  if (!isConnectable(panel.type)) return { ...CLOSED }
  return {
    north: isSameNetwork(map[x]?.[y - 1]?.type, panel.type),
    south: isSameNetwork(map[x]?.[y + 1]?.type, panel.type),
    east: isSameNetwork(map[x + 1]?.[y]?.type, panel.type),
    west: isSameNetwork(map[x - 1]?.[y]?.type, panel.type),
  }
}

function isConnectable(type: PanelType): boolean {
  return LAND_NETWORK.includes(type) || WATER_NETWORK.includes(type)
}

function isSameNetwork(
  other: PanelType | undefined,
  current: PanelType
): boolean {
  if (other === undefined) return false
  if (LAND_NETWORK.includes(current)) return LAND_NETWORK.includes(other)
  if (WATER_NETWORK.includes(current)) return WATER_NETWORK.includes(other)
  return false
}
