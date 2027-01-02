# tacojiman（タコジマン）

[![CI](https://github.com/kako-jun/tacojiman/actions/workflows/ci.yml/badge.svg)](https://github.com/kako-jun/tacojiman/actions/workflows/ci.yml) [![License: All rights reserved](https://img.shields.io/badge/License-All%20rights%20reserved-lightgrey.svg)](LICENSE)

<p>
  <a href="https://nostalgic.llll-ll.com"><img src="https://api.nostalgic.llll-ll.com/visit?action=increment&id=github-ae48f137&format=image&theme=github" alt="Visitors" align="middle"></a>
  <a href="https://nostalgic.llll-ll.com/yokoso"><img src="https://api.nostalgic.llll-ll.com/yokoso?action=get&id=github-ae48f137&format=image" alt="Welcome" align="middle"></a>
</p>

朝の蛸島駅で繰り広げられる3分間の忍術バトルゲーム

公開: <https://tacojiman.llll-ll.com>

## 🎮 ゲーム概要

毎朝迎えに来る幼馴染のタコ型ロボット軍団から家を守る、タップ操作のみのアクションゲーム。
蜂の忍術使いの末裔であるプレイヤーが、布団の中から敵を迎撃します。

### 操作方法

- **短タップ**（敵の上）: 蜂忍術通常攻撃
- **長押し**: 押した場所を中心にズームイン。離すとズームアウト
- **連打**（ズーム中）: 連続攻撃
- **家タップ**: 選択中のボム忍術を発動（ストックがあれば）
- **SPACE**: ポーズ／再開

### 特徴

- **ワンタップ操作**: 画面タップのみのシンプル操作
- **3分間勝負**: 電車の駅間で楽しめる短時間プレイ
- **戦略的ズームシステム**: ズームイン・アウトによる戦略的ゲームプレイ
- **SFC風ドット絵**: 懐かしいドット絵と現代的な色彩理論の融合

## 🔧 開発・ビルド

```bash
# 依存関係のインストール
npm install

# 開発サーバー起動
npm run dev

# ビルド
npm run build

# テスト実行
npm test

# 型・lint・format確認
npm run typecheck
npm run lint
npm run format:check
```

## 🎯 プロジェクトの目的

- フラッピーバード級のシンプルで中毒性のあるゲームプレイ
- 蛸島の魅力を世界に発信
- 能登半島支援（利益の50%を寄付）

## 🚀 技術スタック

- **描画エンジン**: PixiJS v8 (TypeScript)
- **ビルド**: Vite v8
- **テスト**: Vitest v4
- **アセット**: 開発中は `PIXI.Graphics`、最終版は SFC風ドット絵（WebP形式）
- **プラットフォーム**: Web（itch.io + Steam）

## 📁 プロジェクト構造

```
tacojiman/
├── src/
│   ├── constants/    # 色・表示定数
│   ├── game/         # PixiJS非依存のゲームロジック
│   │   └── domain/   # スポーン規則・スコア・時間など純粋ドメイン層
│   ├── scenes/       # PixiJS Container ベースのシーン
│   └── types/        # GameState などのシリアライズ可能な型
├── assets/           # ゲームアセット
├── docs/             # アーキテクチャドキュメント
├── .claude/          # Claude Code設定
├── CLAUDE.md         # 詳細仕様書
└── README.md         # このファイル
```

> 旧 Phaser 実装は `legacy/phaser-src/` に退避していたが、PixiJS 移植完了に伴いリポジトリから削除済み（履歴は `git show e656fd6:...` で参照可能）。

## 🧱 PixiJS設計方針

`GameState` はプレーンなオブジェクトとして定義し、`GameScene.initWithState(state)` で任意局面から起動できる構成にしています。「状態生成 → PixiJS描画」の流れを保つことで、デバッグとテストを容易にしています（純粋ドメイン層は `src/game/domain/` に集約）。

表示は縦長ゲーム共通の 640×960 (2:3) を論理解像度にします。canvas は CSS で拡大せず、`src/main.ts` の `renderer.resize()` と `stage.scale` で viewport に収まる実 canvas サイズへ合わせます。

## 🌟 社会貢献

このゲームの利益の50%は能登半島の復興支援に寄付されます。
ゲームを楽しみながら、地域復興にも貢献できます。

## 📞 連絡先

- プロジェクト: [GitHub Repository]
- 配布: [itch.io] | [Steam]

---

**All Your Wake Are Belong To Us!** 🌅

## 📖 ドキュメント

詳細なゲーム仕様については [CLAUDE.md](./CLAUDE.md) を参照してください。

- [アーキテクチャ](docs/architecture.md)

## コントリビュート

不具合の報告と、不具合修正の Pull Request を歓迎します。送った場合、kako-jun がそれを利用・改変・再配布できることに同意したものとします。

## 作者

kako-jun

- <https://llll-ll.com>
- <https://github.com/kako-jun>

## ライセンス

Copyright (c) 2025 kako-jun. All rights reserved.

第三者の素材（コード・フォント・画像・データ）は、それぞれのライセンスに従います。以前に別のライセンスで公開された版は、そのライセンスで引き続き利用できます。
