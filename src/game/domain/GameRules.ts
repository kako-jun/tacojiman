/**
 * #43: ゲームスポーンルール・難易度上昇定数の純粋モジュール（PixiJS 非依存）。
 * 既存 EnemyManager 内の定数を切り出してテスト容易性を上げる。
 */

import type { EnemyType } from '../../types/GameState'

/** 敵タイプ → 出現重み（合計 1.0、takokong は対象外）。 */
export const ENEMY_SPAWN_WEIGHTS: Record<
  Exclude<EnemyType, 'takokong'>,
  number
> = {
  ground: 0.5,
  water: 0.25,
  air: 0.15,
  underground: 0.1,
}

/** スポーン間隔を再評価する周期（ms） */
export const SPAWN_RATE_UPGRADE_INTERVAL_MS = 15_000
/** スポーン間隔の減衰係数（小さくなる方向）。 */
export const SPAWN_RATE_DECAY = 0.8
/** スポーン間隔の下限（ms） */
export const SPAWN_INTERVAL_MIN_MS = 200

/** 最大敵数を再評価する周期（ms） */
export const MAX_ENEMIES_UPGRADE_INTERVAL_MS = 15_000
/** 1 段階あたりの最大敵数増加分 */
export const MAX_ENEMIES_INCREMENT = 5
/** 最大敵数の上限（CLAUDE.md 仕様「画面同時表示タコ上限50匹」） */
export const MAX_ENEMIES_CAP = 50

/**
 * 被弾した敵の加速倍率（CLAUDE.md 仕様「1回刺すと敵が加速する」理不尽要素）。
 * 適用範囲は通常攻撃（checkAttackHit）でダメージを受けて生き残った通常敵のみ
 * （ボム等のダメージ経路とタココングは対象外）。生き残るたびに乗算されるが、
 * 現行の通常敵は HP 2 のため実プレイでは最大1回までしか起こらない。
 * 仕様に数値はないため初期値として 1.5 を置く（調整はこの定数1か所）。
 */
export const HIT_SPEED_UP_FACTOR = 1.5

/** 初期 3 体の地上タコのスポーン間隔（ms） */
export const INITIAL_GROUND_SPAWN_INTERVAL_MS = 200

/**
 * マップ回転設定（#41）。
 * - direction: 1 = 反時計回り（rotation += 正方向）、-1 = 時計回り
 * - speed: 1 ms あたりのラジアン量。2π / (120000〜180000 ms) = 約 2〜3 分/周
 */
export interface RotationConfig {
  direction: 1 | -1
  speed: number
}

/** #41: ランダムな回転方向と速度（2〜3 分/周）を生成する。 */
export function createRotationConfig(
  rand: () => number = Math.random
): RotationConfig {
  const direction: 1 | -1 = rand() < 0.5 ? 1 : -1
  const durationMs = 120_000 + rand() * 60_000 // 2〜3 分
  const speed = (Math.PI * 2) / durationMs
  return { direction, speed }
}
