# tacojiman Architecture

## PixiJS Architecture

tacojiman runs on PixiJS v8. Migration from the original Phaser implementation
is complete; the legacy tree was removed (see `git show e656fd6:` for history).
The layering follows the same separation used in amanuma:

- `src/types/` defines serializable game state.
- `src/game/` contains PixiJS-independent game logic.
- `src/game/domain/` contains pure domain rules (spawn weights, scoring,
  time conversion, damage math, rotation config) that have no PixiJS imports.
- `src/scenes/` contains PixiJS `Container` based rendering.
- `src/constants/` contains shared display constants.

## GameState Contract

`GameState` must stay a plain object. It should not contain PixiJS display
objects, DOM nodes, timers, functions, or class instances. Scene code receives a
state snapshot and renders from that state.

`GameScene.initWithState(state)` is the entry point for starting from an
arbitrary game situation. Future features such as enemies, camera, bomb jutsu,
UI, and ending transitions should preserve this contract so tests and debug
screens can recreate any state directly.

Since #60, `initWithState` restores `state.phase` as given instead of forcing
`'playing'`: a snapshot can be started in any phase (`ready` / `paused` /
`playing` / `ending`), and a `paused` snapshot also restores the PAUSE overlay.
The normal game start therefore passes `phase: 'playing'` explicitly in
`main.ts` (`createInitialGameState()` itself stays at `'ready'`). Round-trip
coverage lives in `src/scenes/GameScene.test.ts`.

## Current Scope

The PixiJS port now covers the full gameplay loop:

- App bootstrapping with `PIXI.Application`.
- Title / game / ending scene flow with high score & progress level persistence.
- Serializable initial state generation and `initWithState` entry point.
- Map / enemy / clock / score / minimap / HP / bomb selection rendering.
- Pointer input (short tap / long press zoom / repeat-tap attack / house tap bomb).
- Enemy spawn rules, A\* routing for ground / water, takokong (boss) flow.
- 8 bomb jutsu effects and trap-style bombs (mines / sentries / decoys / multi-hit).
- Map rotation, screenshots, pause phase, sound (Howler.js).
- 317 tests across 17 files covering domain rules, scene helpers, and storage.

## Enemy Spawn System (#31)

Enemy spawning is driven by `spawnEnemies(state, deltaMS, randomSource?)` in
`src/game/EnemyManager.ts`. The function is pure aside from mutating the
following `GameState` fields (kept on `GameState` so save/restore works):

- `spawnTimer` — accumulated milliseconds since game start (for interval crossings).
- `initialEnemiesSpawned` / `initialEnemiesRemaining` / `initialEnemiesNextDelayMs` —
  the legacy 3-ground intro: one ground enemy per frame, 200 ms apart.
- `spawnIntervalMs` / `spawnRateUpgradeAccumMs` — base interval starts at 500 ms,
  decays by 0.8 every 15 s, floored at 200 ms.
- `maxEnemies` / `maxEnemiesUpgradeAccumMs` — starts at 40, grows by 5 every 15 s,
  capped at 50 (the CLAUDE.md spec limit for simultaneous on-screen enemies).
  `takokong` is excluded from this cap.
- `takokongSpawned` — boss flag, set once `elapsedMs + deltaMS >= 170_000`.

Separately, `checkAttackHit` applies hit acceleration (#66): a normal enemy
that survives a hit has its `speed` multiplied by `HIT_SPEED_UP_FACTOR`
(CLAUDE.md spec: "1回刺すと敵が加速する"). Bomb damage paths do not
accelerate. Takokong is exempt — it takes 42 hits, and compounding
acceleration would break the boss fight.

`randomSource` defaults to `Math.random` and is threaded into every per-type
spawn helper for test determinism.

## Takokong Boss State (#37)

The boss fight is governed by `TakokongState` on `GameState`. Spawn is forced
once `elapsedMs >= 170_000` and the state captures `hp` (42) / `maxHp`,
`barrierActive`, `barrierExpiresAt`, and `active`. While `active`, the camera
is locked to `scale = 1` and zoom input is ignored, the HP bar is drawn in the
upper UI, and a 10 s countdown text appears at center. Barrier ticking lives in
the pure helper `tickTakokongBarrier`, and a separate `tickTakokongCountdown`
exposes remaining seconds independent of whether the boss is alive yet. Once
the takokong is removed (defeat or reaching the house) the scene resets zoom,
stops the boss BGM, and clears the boss UI.

## Trap-Style Bombs (#38)

In addition to the 8 instant bomb jutsu effects, four bomb types persist on the
field as `GameState` arrays:

- `mines` — Muddy lays a triggered explosion. `triggerMineIfHit` decides if any
  enemy entered the trigger radius; on hit, `applyCircularDamage` resolves
  range damage and the mine is removed.
- `sentries` — A stationary turret that picks the nearest enemy in range via
  `pickSentryTarget` and fires every `fireCooldownMs`, decaying `remainingMs`
  to expire after its lifetime.
- `decoys` — Bunshin spawns lures; `pickDecoyTarget` flags enemies inside
  `lureRange`, and `advanceEnemies` overrides the route so the enemy walks
  toward the decoy instead of the house.
- `multiHitBombs` — Dainsleif chains multiple AoE hits via `tickMultiHitBomb`,
  which both fires the current pulse and produces the next pending state.

All four are advanced once per frame in `GameScene.tickBombEntities`.

## Storage Layer (#39)

`src/game/storage.ts` persists three keys on `localStorage`: `tacojiman:progress`
(progress level 0–10 and total plays), `tacojiman:high_score`, and
`tacojiman:player_name`. JSON parse failures are demoted to `console.warn` and
the default value is returned. Missing `localStorage` (SSR / non-jsdom test
env) is treated as read-default / write-noop. `computeProgressBackground`
linearly interpolates the title scene background from night to dawn based on
the progress level.

`src/game/RankingClient.ts` sends scores to Nostalgic Ranking via plain GET
requests. Network failures, 404s, and timeouts are intentionally swallowed
(return `null` / `false`) so gameplay is never blocked. The endpoint is taken
from `VITE_NOSTALGIC_RANKING_ID`; when unset, submission is skipped.

## Screenshot Manager (#42)

`src/game/ScreenshotManager.ts` is a pure module of three helpers
(`shouldTakeScreenshot`, `computeNextScreenshotAt`, `isScreenshotLimitReached`)
plus the constants `SCREENSHOT_INTERVAL_MS = 60_000` and `SCREENSHOT_MAX_COUNT
= 3`. The actual canvas capture is injected by `main.ts` via
`GameScene.setCaptureCallback`, which keeps the scene free of direct
`PIXI.Application` references and lets the module remain trivially testable.

## Domain Layer (#43)

`src/game/domain/` extracts pure rules out of scenes and managers:

- `GameRules.ts` — spawn weights, interval / max-enemy decay constants, and
  `createRotationConfig` (random direction + 2–3 min/rotation speed for #41).
- `DamageCalculator.ts` / `ScoreCalculator.ts` — bomb damage and per-defeat
  score lookups.
- `TimeManager.ts` — `elapsedMs` → in-game clock conversion.
- `HomeReachPenalty.ts` (#28 / #29) — when an enemy reaches `player_house`,
  computes `scoreLoss` (ground=1 / water=2 / air=3 / underground=4 /
  takokong=10), `hpLoss` (takokong=3, others=1), and a `gameOver` flag
  (`newPlayerHp <= 0`). `score` and `playerHp` are both clamped at 0.
  `GameScene.onEnemyReachedHome` consumes this result, mutates
  `state.score` / `state.playerHp`, and forces `phase = 'ending'` +
  `onEnding(...)` when `gameOver` is true (one-shot guarded by the
  existing `phase !== 'ending'` check).

These modules import nothing from PixiJS and are covered by dedicated tests.

## Map Intro Animation (#53 #57)

`drawMap` in `src/scenes/GameScene.ts` paints the map in two stacked layers
inside `mapLayer`:

- **`mapGraphics`** — a single Graphics holding only the background fill,
  drawn as a **circle** (`circle(0, 0, MAP_RADIUS_PX)`) rather than a rect
  (#57). The earlier "rect sized to cover the view diagonal" approach was
  rolled back: padding-only background expansion created a visual region
  with no underlying tile data, forcing spawn / walkability logic to
  special-case the padded area. The circular approach keeps the data and
  view consistent: tiles exist or don't.
- **`tilesContainer`** + **`tileGraphicsList: Graphics[]`** — one Graphics per
  map panel (#53). Each tile draws in its own local coordinate system (origin
  at tile center), with `g.x` / `g.y` placed at the tile's world-center
  (relative to `mapLayer`). This lets `scale` animate around the tile center
  without needing pivot manipulation. Tiles whose center lies outside
  `MAP_RADIUS_PX` are skipped in the draw loop (`cx² + cy² > r²`), giving
  the map a stepped circular silhouette against the black backdrop.

### Circular map geometry (#57)

The view is 640×960 px, so the half-diagonal is `sqrt(320² + 480²) ≈ 576.9`
px. Any rotation of `mapLayer` exposes up to that much radius at the four
corners. To keep the background painted over the whole view at every
rotation, the map needs a radius of at least ≈ 577 px.

The chosen geometry:

| constant           | value | derivation                               |
| ------------------ | ----- | ---------------------------------------- |
| `MAP_COLS`         | 43    | wraps the inner 19×25 playable area      |
| `MAP_ROWS`         | 43    | square map so radius is consistent       |
| `TILE_SIZE`        | 28 px | unchanged                                |
| `MAP_RADIUS_TILES` | 21.5  | half of `MAP_COLS` / `MAP_ROWS`          |
| `MAP_RADIUS_PX`    | 602   | `21.5 × 28`; comfortably covers 576.9 px |

`createInitialGameState` now calls `generateMap(43, 43)` and sets
`player.panelX = player.panelY = 21` (= `floor(MAP_COLS / 2)`). The center
`(21, 21)` is the `player_house` tile and, in `mapLayer` local coords, sits
exactly at `(0, 0)` because `drawMap` subtracts `width/2, height/2`.

### Random map generation (#65)

`generateMap(cols, rows, rand = Math.random)` no longer returns a fixed
layout: it procedurally generates a new Noto-peninsula-style map per call
(the earlier fixed layout from #57 is gone). `rand` follows the codebase's
existing injectable-random pattern; `createSeededRandom(seed)` (mulberry32)
makes generation reproducible in tests.

Generation order (per attempt, in `tryGenerateGrid`):

1. **Sea / river** — a `water` strip (2–3 tiles thick) along one random
   edge, with a single `river` running inland from it, stopping short of
   the house surroundings (Manhattan distance > 4 from the center).
2. **Rail / station** — one straight `rail` line offset from the house
   row/column; a single `station` replaces one rail tile that has a rail
   neighbour. Rail never overwrites water/river, so it may be split by the
   river — step 3 reconnects it.
3. **Paths** — the four house neighbours are always `path`. A randomized
   BFS route (water/river are impassable, neighbour order shuffled by
   `rand`) is carved from the station to the house, guaranteeing the rail
   network joins the path network, then one route per remaining edge from
   an edge entry tile to the house, plus two short branches grown from
   existing path.
4. **Scatter** — up to 3 `other_house` tiles and 3 small `field` clusters
   are placed on remaining `rice_field` away from the house.

`field` （畑） was added to `PanelType` for this issue, with only a drawing
colour (`PANEL_COLORS.field`). Air-enemy landing behaviour was deliberately
**not** changed: the existing circular-edge air spawn (#57) stays as is, so
the type addition does not widen into spawn rules.

Connections are network-based: `path` / `rail` / `station` /
`player_house` form one land network (so ground enemies can ride the
railway, per spec), and `water` / `river` form one water network. Other
types have no connections.

Before returning, `validateGrid` checks the completion invariants —
every edge `path`, every `rail` tile and the `station` are in the house's
land component (a rail segment split by the river must not stay orphaned),
edge `path` tiles span at least 3 edges, and all `water` / `river` tiles
form a single water component — and regenerates with the advanced random
stream (up to 100 attempts) if any check fails. If no attempt passes
(only possible for degenerate sizes/random streams), `generateMap`
throws instead of silently returning an invalid map.

Two deliberate scope decisions around the unified land network:

- Player keyboard movement stays restricted to `path` / `player_house`
  tiles (`tryMovePlayer` checks the target type in addition to
  `connections`), so the connection change widens enemy routing only.
- A ground enemy crossing the `station` tile is briefly inside the
  existing station invincibility area (`checkAttackHit` has always
  skipped enemies on `station` / `other_house` tiles). That rule is kept
  as is; the crossing is rare and the alternative would special-case the
  invincibility rule.

Tests in `map.test.ts` assert the same invariants, plus
seed determinism/diversity and the ground/water/underground spawn
preconditions, across multiple seeds and both 43×43 and 19×25 sizes.

### Enemy spawn / path implications (#57)

- **ground** — `findPathEdgePosition` only considers `path` tiles.
  Since #65 the edge spawn tile is whichever edge entry the random
  generation produced (all edge `path` tiles are guaranteed reachable to
  the house), not a fixed `(0, centerY)`.
- **water** — `findWaterGoalPanel` and water-network discovery only walk
  `water` / `river` tiles. Since #65 those form a single connected
  network (edge sea strip + one river), so a far water tile can always
  route to the water goal panel.
- **underground** — spawn is constrained to `UNDERGROUND_HOUSE_RADIUS = 3`
  tiles around the player house. That always lies inside the circle, so
  off-screen spawns are not possible from this path.
- **air** — samples a uniform angle in `[0, 2π)` and places the enemy at
  `(cos θ, sin θ) * (MAP_RADIUS_PX + AIR_SPAWN_MARGIN)`, i.e. just outside
  the circular map edge. The enemy then flies in a straight line toward
  `(0, 0)` (existing `advanceEnemies` path). This matches the circular
  silhouette so air enemies appear to break in from the edge of the
  visible map rather than materializing in a corner of the underlying
  rectangular grid.

`playMapIntroAnimation()` runs once per `GameScene` instance, gated by an
`introPlayed: boolean` flag (re-`init` calls during the same scene do not
replay the intro to avoid flicker). For each tile it computes the radial
distance from the home (`0,0`):

```
d = sqrt(g.x^2 + g.y^2)
delay = (d / TILE_SIZE) * 0.05  // 50 ms per tile of distance
```

Then `gsap.to` tweens `scale 0→1` (`back.out(2)`) and `alpha 0→1`
(`power2.out`) with `duration: 0.4`. Tiles closer to the home pop in first;
the wavefront expands outward.

Rotation is **not** paused during the intro — the dramatic effect of tiles
materializing while the map already spins is intentional. `tilesContainer` is
a child of `mapLayer`, so each tile's `scale` is local and unaffected by the
rotation transform of the parent.

## Tap Feedback Effects (post-#46)

`src/scenes/EffectManager.ts` is a child container of `mapLayer` (so its
contents inherit map rotation and translation), with three visual feedback
families layered on top of the rendering loop:

- `showAttackRange(x, y, radius)` — translucent red disc + stroke that pops
  from 0.6× to 1.0× in 0.18 s and fades over 0.45 s. Called from
  `GameScene.attackAt` on every short tap with `ATTACK_RANGE` (the same fixed
  mapLayer-local distance used by `checkAttackHit`; zoom does **not** widen
  the hit area per CLAUDE.md, so the ring matches the actual hit circle).
  Graphics are symmetric, so they ride with the map rotation and stay pinned
  to the world tap point — this is correct behavior since enemies also ride
  the map.
- `showEnemyBurst(x, y, isTakokong?)` — central flash + expanding ring + 8
  radial particles per defeat. Takokong defeats render with 1.8× scale, 14
  particles, and pink palette to distinguish boss kills. Same symmetric-on-
  rotation rationale as the attack ring.
- Floating texts (`showScoreGain`, `showMiss`, `showMultiHit`,
  `showScoreLoss`, `showPerfectPierce`) are placed inside a per-label
  `Container` wrapper. The wrapper position lives in mapLayer-local coords
  (so it sticks to the world target), but each frame
  `effectManager.update(mapLayer.rotation)` sets
  `wrapper.rotation = -parentRotation`. Because the rise tween (`y -= riseBy`)
  runs in the wrapper's local frame, both the text orientation AND the
  rise direction stay aligned with screen-up regardless of map rotation.
  The `MULTI HIT` aggregate label uses `x{count}` (ASCII) instead of `× {count}`
  to avoid text-renderer fallback splits, with `wordWrap: false` enforced.

`AttackHitResult` now carries `defeatedDetails: DefeatedEnemyDetail[]` (id /
x / y / type / score, score includes the zoom multiplier and any takokong
bonus). `GameScene.attackAt` iterates these and emits `score-gain` plus
`showEnemyBurst` per defeated enemy at the enemy position (rather than once
at the tap position). The aggregate `MULTI HIT` label is placed at the
centroid of the defeated enemies, offset by `-24` in mapLayer-local y (the
wrapper re-orients it to true screen-up).

The `zoomMultiplier` passed into `checkAttackHit` is the live camera scale
**as a fractional value** in `[1.0, 3.0]` (1.0 at the home view, 3.0 at full
long-press zoom, any in-flight interpolated value in between). The
multiplier itself is never exposed in the HUD — there is no "x1" / "x2"
label to render. To keep accumulated `state.score` an integer regardless of
mid-animation kills, `checkAttackHit` applies
`calculateFinalScore(baseScore, zoomMultiplier)` (= `Math.floor(base *
mul)`) per defeated enemy. Takokong adds the integer
`TAKOKONG_DEFEAT_BONUS` outside the floor so the bonus is not eroded by
fractional multipliers (`calculateFinalScore(takokong.score, mul) +
TAKOKONG_DEFEAT_BONUS`). The flooring happens **per kill** (not on the
aggregate), so e.g. two simultaneous kills at mul=1.5 yield `4 + 4 = 8`,
not `floor(3*2*1.5) = 9` — matching the way kills are surfaced one-by-one
in `defeatedDetails`. Consequently `DefeatedEnemyDetail.score` is always an
integer, ready for any future per-kill display (e.g. "+3 ×1.2") without
further rounding.

Bomb / mine / sentry / multi-hit-bomb score-gain emits still fire once at
the explosion epicenter rather than per defeated enemy — those effects
already have loud area visuals, and `applyBombDamage` does not currently
surface per-enemy positions. Aligning them is a follow-up if needed.

`LONG_PRESS_THRESHOLD_MS` was reduced from 300 → 180 ms in
`src/game/PointerInput.ts` so zoom engages faster on touch while staying
above the typical short-tap duration to avoid false long-press triggers.

## Long-Press Zoom Smoothing

`CameraController.updateZoom` interpolates `scale` **in log space when
zooming in** (`toScale > fromScale`): `scale = fromScale * (toScale /
fromScale)^eased`. With a linear interpolation (1 → 3 with easeInOut), the
last 10 % of `t` only moves scale from ~2.9 to 3.0, but at that point each
unit of scale change covers a much larger swath of pixels — the resulting
"tail" of the animation visibly hitches even though the eased value is
monotonic. Geometric (log) interpolation gives roughly constant perceived
zoom velocity across the full animation. Zoom-**out** (`toScale <=
fromScale`) deliberately keeps the linear path so the "fast at first, eases
to a stop" feel of returning to the home view is preserved. Pivot always
uses linear interpolation (pixel-domain motion already feels uniform).

`CameraController.followZoom` is used by `GameScene.handlePointerMove` for
the long-press tracking case. Calling `startZoomIn` on every pointer move
would reset `elapsedMs` to 0 and rebuild `fromScale` / `fromPivot` from the
in-flight values, producing a series of restarted easings that visibly
stutter at high zoom (small re-eased deltas applied to large on-screen
distances). `followZoom` instead mutates only `toPivot` of an existing
`camera.zoom`, preserving the animation's `elapsedMs` and original `from*`
anchors. If no zoom is active, it delegates to `startZoomIn` — and when the
camera has already reached the target scale, it uses a shorter duration
(`LONG_PRESS_FOLLOW_PIVOT_DURATION_MS = 80`) so a brief finger-pause
followed by another swipe doesn't restart a full 300 ms ramp every time.
`toScale` is fixed to `LONG_PRESS_TARGET_SCALE = 3.0` inside `followZoom`;
variable-depth zoom is intentionally not exposed (YAGNI).

## Pause Phase (#45)

`GameState.phase` is extended with `'paused'`. `togglePausePhase` flips between
`'playing'` and `'paused'`, and the `KeyboardManager` exposes
`consumePauseToggle()` so `GameScene.update` reacts to a single SPACE press
per tick. While paused the scene early-returns from gameplay updates and shows
the central "PAUSE" overlay text.
