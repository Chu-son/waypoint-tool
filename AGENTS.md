# AIエージェント向けガイドライン (AGENTS & AI Assistants)

このファイルは、本プロジェクトにおいてAIエージェント（Antigravity、Cursor、Windsurf、GitHub Copilot等）が自律的または支援的にコーディングを行うためのプロンプト・コンテキストファイルです。
AIとして本プロジェクトのコードを変更・提案する際は、**必ずこのガイドラインを起点として振る舞いを決定してください。**

## 1. System Overview (システムアーキテクチャの前提)

本プロジェクトのコアとなるドメイン・技術スタックは以下の通りです。AIによるコード変更は、このアーキテクチャの原則に沿う必要があります。

- **Frontend**: Tauri WebView 内で動作する React + TypeScript
  - 状態管理: **Zustand** (`src/stores/appStore.ts`) に集約し、Prop Drilling を避けること。
  - 描画エンジン: **PixiJS** (`src/components/canvas/MapCanvas.tsx`)。UI (React) と描画 (PixiJS) の疎結合を保つこと。
- **Backend**: Tauri (Rust)
- **Plugin System**: 外部プロセス（Python/WASM等）と標準入出力 (JSON) 経由で通信する。

## 2. Documentation Index & AI Instructions (必須のドキュメント参照)

**ドキュメントの重複・保守コスト増加を防ぐため、本ファイルには具体的なルールを記載していません。**
AIエージェントは、これから実行するタスクの内容に応じて、**実装案を提示したりコードを修正する前に、必ず対象となる以下のドキュメントを自身のツール（`read_file` 等）で読み込んでください。**

- 📖 **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**
  - **いつ読むか**: 新規モジュールやレイヤーを追加・変更する時、モジュール間のデータフローやシステム構成を確認する時。
  - **目的**: 全体ディレクトリツリー構造、Zustand スライス構造、データ連携仕様の確認。
- 📖 **[docs/COMPONENT_CATALOG.md](./docs/COMPONENT_CATALOG.md)**
  - **いつ読むか**: UIコンポーネントや Canvas レヤーを再利用・追加・修正する時。既存コンポーネントの Props や役割を調べる時。
  - **目的**: UI部品、パネル、モーダル、PixiJS レイヤー、主要ストア・ユーティリティの一覧と使用方法の確認。
- 📖 **[docs/RULES.md](./docs/RULES.md)**
  - **いつ読むか**: UIコンポーネントを追加・修正する時。**キーボードショートカットを追加・変更する時**。**画面の文言を追加・変更する時**。**画面・操作・設定を変える時**（利用マニュアルの更新）。
  - **目的**: ディレクトリ分割ルールの確認。ショートカット変更時にHelp（Shortcut一覧）を追従更新する義務の確認。文言を辞書（日本語・英語）に置く規則と用語集（§8）の確認。利用マニュアル（`docs/manual/`）と撮影シナリオを同じ PR で直す義務（§9）の確認。
- 📖 **[docs/STATE_MACHINE.md](./docs/STATE_MACHINE.md)**
  - **いつ読むか**: 新規モードやツールを追加する時、選択挙動やEscapeキー処理、過渡対話（ドラッグ・回転等）を実装・修正する時。
  - **目的**: 5つの直交軸、10のプライマリモード、ActiveSelection単一権限、Tier 1〜Tier 7 Escape順序律、不変条件の確認。
- 📖 **[docs/DEVELOPMENT_GUIDE.md](./docs/DEVELOPMENT_GUIDE.md)**
  - **いつ読むか**: 開発環境のセットアップやテスト実行を行う時、命名規則を確認する時。
  - **目的**: 命名規則（CamelCase vs PascalCase, Rustのsnake_case等）、lint / format / CI コマンドの確認。マニュアルの画面の撮り直し（`npm run docs:shots`）と生成（`npm run docs:gen`）の手順の確認。
- 📖 **[docs/TESTING.md](./docs/TESTING.md)**
  - **いつ読むか**: テストを追加・修正する時。リファクタリングを始める前。
  - **目的**: 振る舞い検証の原則、ストアのモック禁止、境界のみのモック、`src/test/` 共通ヘルパーの使い方、リファクタリング手順の確認。
- 📖 **[docs/PERFORMANCE.md](./docs/PERFORMANCE.md)**
  - **いつ読むか**: キャンバスのレイヤー・ツリー・ストアの頻繁に更新される箇所、Tauri コマンド、エクスポートやブレンドの処理を追加・変更する時。性能改善を検討する時。
  - **目的**: 性能を保つための規約（`draw` の安定参照、パンの命令的更新、`IO_LOCK` による直列化、IPC の重複排除等）と、トレードオフがあるため保留中の改善候補の確認。
- 📖 **[docs/PLUGIN_GUIDE.md](./docs/PLUGIN_GUIDE.md)**
  - **いつ読むか**: ジェネレーター機能（Pythonプラグイン）の修正や追加を行う時。インタラクションヒントを触る時。
  - **目的**: プラグインと本体の通信仕様（JSON）、`manifest.json` の構造、Python SDKの使い方の確認。
- 📖 **[docs/REQUIREMENTS.md](./docs/REQUIREMENTS.md)**
  - **いつ読むか**: 機能の全体的な要件や仕様の意図を確認したい時。
- 📖 **[docs/DESIGN_SYSTEM.md](./docs/DESIGN_SYSTEM.md)**
  - **いつ読むか**: UIコンポーネントを新規追加・修正・リファクタリングする時。スタイリング方針を確認する時。
  - **目的**: コンポーネント設計方針、デザイントークン使用ガイド、Raw Tailwindカラー禁止ルールの確認。

## 3. 開発時のスタンス・ツール使用規約

- 常に「Single Source of Truth」を意識し、状態管理は `appStore.ts` を正として扱ってください。
- ドキュメントの内容に違反する提案はしないでください。分からないことがあれば、推測する前に該当するドキュメントを検索・参照してください。
- **【厳守】ファイル作成・編集におけるシェルコマンド（`cat`, `echo`, `sed` 等）の禁止**:
  - 新規ファイルの作成には必ず専用のファイル作成ツール（`write_to_file`）を使用し、既存ファイルの編集には必ずファイル編集ツール（`replace_file_content`）を使用すること。
  - `run_command` 経由で `cat << 'EOF' > ...` や `echo ... > ...` を実行することは、ユーザーに長大なコマンド承認の手間と認知的負荷を強いるため**厳禁**とする。
  - `run_command` はテスト実行（`npm test`）、ビルド確認、依存解決など、コマンドライン実行が不可欠なタスクのみに使用を限定すること。
- **変更完了前の検証**: コードを変更したら `npm run check`（型チェック・lint・フォーマット・カバレッジ付きテスト）が通ることを確認すること。Rust を変更した場合は `cargo fmt --check` / `cargo clippy --all-targets -- -D warnings` / `cargo test` も実行する。

