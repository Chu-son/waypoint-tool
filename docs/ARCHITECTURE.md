# システムアーキテクチャガイド (Architecture Overview)

本ドキュメントは、ROS Waypoint Tool のシステム構成、ディレクトリ構造、モジュール間相互作用、およびデータフローに関するリファレンスです。

## 1. プロジェクト全体構成 (Directory Structure)

本リポジトリは、TauriWebView (React/TypeScript)、Rust バックエンド、および Python プラグイン SDK から構成されています。

```
waypoint-tool/
├── docs/                      # プロジェクトドキュメント
│   ├── ARCHITECTURE.md        # [本ファイル] アーキテクチャガイド
│   ├── COMPONENT_CATALOG.md   # UI・Canvasコンポーネントカタログ
│   ├── DEVELOPMENT_GUIDE.md   # 開発者ガイド・セットアップ手順
│   ├── TESTING.md             # テスト方針（振る舞い検証・実ストア・境界モック）
│   ├── RULES.md               # 開発ルール・ショートカット管理
│   ├── STATE_MACHINE.md       # 状態機械・モード遷移・選択権限仕様書
│   ├── REQUIREMENTS.md        # システム要件定義
│   ├── USER_GUIDE.md          # 利用マニュアルへの案内（本文は manual/）
│   ├── manual/                # 利用マニュアル（章ごとに NN-slug/README.md と images/）
│   └── PLUGIN_GUIDE.md        # プラグイン開発仕様書
├── src/                       # フロントエンド (React + TypeScript)
│   ├── api/                   # バックエンド IPC 通信モジュール
│   ├── components/            # UI および PixiJS Canvas コンポーネント
│   │   ├── canvas/            # PixiJS 描画キャンバスとレイヤー群
│   │   ├── common/            # アプリ共通機能 (ShortcutManager 等)
│   │   └── ui/                # UI コンポーネント (共通要素・各機能パネル)
│   ├── hooks/                 # 再利用可能な React Hooks
│   ├── services/              # ストア・API を組み合わせるユースケース
│   ├── stores/                # Zustand 状態管理 (Slices 構成)
│   ├── test/                  # テスト共通基盤 (ストアリセット・fixtures・PixiJS モック)
│   ├── types/                 # TypeScript 型定義
│   └── utils/                 # 座標変換・幾何計算などの純粋関数
│       ├── design/            # デザインスタイル（Carbon / Linear / Fluent 2 / Material 3）の色と形、UI サイズ
│       └── i18n/              # 表示言語と画面の文言の辞書（messages/ja.ts・en.ts）
├── src-tauri/                 # バックエンド (Rust / Tauri Core)
│   └── src/
│       ├── commands/          # Tauri IPC コマンド群
│       ├── io/                # ファイル読み書き (YAML/JSON エクスポート等)
│       ├── map/               # Map / PGM データ処理（layer_decode: デコード・分類・キャッシュ、blending: 合成、blend_preview: プレビュー）
│       ├── models/            # データ構造定義
│       ├── plugins/           # 外部プラグイン (Python/WASM) プロセス実行・通信（python_env: Python の選択・同梱 Python・環境の列挙）
│       ├── process.rs         # 外部プログラムの起動と標準入出力の同時読み書き・中止（Windows はコンソールを開かず、Job Object で子プロセスごと終了）
│       └── tiles.rs           # 背景地図タイルの取得とディスクキャッシュ
└── python_sdk/                # プラグイン用 Python SDK & 標準ジェネレータープラグイン
    └── wpt_plugin/            # 幾何計算・通信用 SDK パッケージ
```

### 1.1 フロントエンドの依存方向（層規約）

`src/` 配下のモジュールは、以下の **一方向** にのみ依存できます（左が下位層）。上位層から下位層への import のみ許可し、逆方向・循環参照は禁止です。

```
types  ←  utils  ←  api  ←  services  ←  stores  ←  hooks  ←  components
```

| 層 | 役割 | 依存してはならないもの |
|---|---|---|
| `types/` | ドメイン型・永続化型 | 他のすべての層（型の再エクスポートも含む） |
| `utils/` | **純粋関数**（幾何計算・ツリー操作・変換） | `stores/`, `components/`, React。DOM / PixiJS に依存する処理は `components/canvas/` 側へ置く |
| `api/` | Tauri IPC・ダイアログのアダプタ（本番実装 / Mock 実装） | `stores/`, `components/` |
| `services/` | ストアや API を組み合わせるユースケース（例：破棄確認ガード、ワークフローアクション） | `components/` |
| `stores/` | Zustand スライス・マイグレーション | `components/` |
| `hooks/` | 再利用可能な React Hooks | — |
| `components/` | UI・Canvas | `@tauri-apps/*` の直接 import（必ず `src/api` を経由） |

- slice から `AppState` を参照する際は `import type` を使い、実行時の循環を作らない。
- これらの規約は ESLint（`no-restricted-imports`, `import-x/no-cycle`）で検出します。既存違反は warning として残っており、リファクタリングで順次解消します。

---

## 2. システム層と連携モジュール (Data Flow & Architecture)

本アプリケーションは **「UI (React)」「状態 (Zustand)」「描画 (PixiJS)」「バックエンド (Rust)」** の 4 層が疎結合に連携する設計になっています。

```mermaid
graph TD
    subgraph Frontend [Tauri WebView / React]
        UI[UI Components / Panels]
        Store[Zustand AppStore]
        Canvas[PixiJS MapCanvas & Layers]
        ACL[Anti-Corruption Layer: projectMigration / storageMigration]
    end

    subgraph Backend [Tauri Core / Rust]
        IPC[Tauri IPC Commands]
        FileIO[File I/O & Export Engine]
        PluginExec[Plugin Process Executer]
    end

    subgraph External [External Operations]
        Python[Python Plugins]
        FS[(Local File System)]
        LS[(Browser LocalStorage)]
    end

    UI -->|Action Dispatch| Store
    Store -->|State Selector| UI
    Store -->|Render State| Canvas
    Canvas -->|Pointer / Edit Event| Store

    UI -->|Invoke Command| IPC
    Store -->|Save StrictProjectData| IPC
    IPC -->|Load Raw JSON| ACL
    ACL -->|StrictProjectData| Store
    LS -->|Persisted State| ACL
    ACL -->|Normalized State| Store
    IPC --> FileIO
    IPC --> PluginExec
    FileIO --> FS
    PluginExec -->|Stdio JSON| Python
```

### コンポーネント・レイヤー間の役割分担

1. **状態管理の単一真実源 (Zustand AppStore)**:
   - アプリケーション全体の全状態（マップ画像、Waypointデータ、パネル開閉状態、選択要素、Undo/Redo履歴等）を保持します。
   - `src/stores/slices/` にて機能ごとに分割（`mapSlice`, `nodeSlice`, `pluginSlice`, `projectSlice`, `uiSlice` 等）管理されています。

2. **UI レイヤー (React)**:
   - `appStore` の状態をサブスクライブし、表示およびユーザー入力を受け付けます。
   - キャンバス上の複雑な描画・インタラクションロジックは保持せず、操作結果を `appStore` のアクション呼出に変換します。

3. **描画エンジン (PixiJS Canvas)**:
   - `src/components/canvas/MapCanvas.tsx` をエントリポイントとし、キャンバスビューポートとインフラ描画を提供します。
   - `layers/` 配下の独立した描画レイヤー（`WaypointLayer`, `PathLayer`, `FootprintLayer`, `GridLayer`, `PluginLayer` 等）が `appStore` を参照し WebGL メッシュとして描画します。

4. **境界正規化・マイグレーションレイヤー (Anti-Corruption Layer: `src/stores/migrations/`)**:
   - プロジェクトファイル（`.wptroj`）読み込み時の `projectMigration.ts`、および設定ファイル（`waypoint-tool-storage`）復元時の `storageMigration.ts` を統括します。
   - **グローバル設定の保存先**: Zustand `persist` の保存先は `app_config_dir/settings.json`（Linux: `~/.config/com.chuson.waypoint-tool/settings.json`）。WebView の localStorage はオリジンごとに分かれ、`tauri dev`（`http://localhost:1420`）・リリース（`tauri://localhost`）・Docker で設定が別々になるため使わない。Rust の `load_user_settings` / `save_user_settings`（`src-tauri/src/commands/settings.rs`）が読み書きし、中身は解釈しない。書き込みは同じディレクトリの一時ファイルへ書いてから置き換える（途中終了でも壊れない）。不正な JSON は `settings.json.corrupt-<時刻>` に退避して既定値で起動する。
   - **水和は描画前に完了させる**: 読み込みが非同期のため `skipHydration: true` とし、`main.tsx` が `useAppStore.persist.rehydrate()` を待ってから描画する。`settingsStorage.ts` は読み込み完了前の書き込みを無視し（既定値でファイルを上書きしない）、同じ内容は書かず、書き込みを 1 本にまとめ、この build が知らないキーはそのまま書き戻す（新旧のビルドが同じファイルを共有するため）。終了時は `App.tsx` が `flushSettings()` を待つ。
   - 複数の起動方式を同時に動かした場合は、最後に保存したほうが残る。
   - 外部入力（旧バージョン形式、未定義プロパティ、キー名揺れ等）をエントリポイント境界で即座に検知し、最新の厳格なスキーマへと完全正規化・デフォルト値補完を実施します。
   - これにより、内部スライスやコンポーネント内に互換フォールバック（`||` や `??`）を散乱させないクリーンアーキテクチャを実現します。
   - 保存時のデータ構築（ストア → `StrictProjectData`）は `src/stores/serialization/projectSerializer.ts`（`buildProjectData`）が担います。
   - ノード／アノテーション共通の子リスト操作（削除・挿入）は純粋関数 `src/utils/treeOps.ts`（`detachFromTree` / `insertIntoTree`）に集約されています。
   - **ウェイポイントツリー（`WaypointTree`）は共通ツリー（`TreeView`）に載せ替えない**。レイヤーとアノテーションは `TreeView` を使うが、ウェイポイントは次の 3 点が共通コアの前提と合わないため、独自の実装を残す。
     - 挿入位置（`insertionTarget` = `{parentId, index}`）を表す「挿入バー」が、ツリーの行の間に挟まる 1 つの行として現れ、それ自体がドラッグできる。`TreeView` の行はすべて項目に対応する前提で、`computeDropTarget` も項目の前・後・中しか返さない。
     - 行の見た目が挿入位置の前後で変わる（`getNodesAfterInsertionTarget` によるグレーアウト）。また、番号は折りたたみに関係なく深さ優先の通し番号（`getFlattenedWaypointIds`）で、`generator` と `manual_group` には子を入れられない制約がある（`isInsertableContainer`）。
     - 折りたたむと挿入位置を可視の先祖へ逃がす（`escapeCollapsedInsertionTarget`）。展開状態が `useTreeInteractionState` のローカル状態で、ストアの `expandedTreeItems` とは別。
   - 共通化したのは、状態を持たない部品に限る。`useTreeItemSelection`（クリック・Ctrl・Shift の選択）、`useTreeReveal`（「ツリーで表示」: 先祖を開いて光らせる。開く処理は `expandItems(ids)` で受ける）、`treeOps`（移動・挿入）は 3 つのツリーが共有する。将来ウェイポイントを移行するなら、先に `TreeView` が「項目に対応しない行」と「行ごとのドロップ制約」を受け付けられるようにしてから、`insertionTarget` を `TreeModel` の外に置く形にする。

5. **バックエンド (Tauri / Rust Core)**:
   - ファイルシステムの直接アクセス、テンプレートエンジンによるエクスポート生成、ROS 形式マップのメタデータ解析を実施します。
   - テンプレートのレンダリングは `src-tauri/src/templating.rs` に集約されており、`TemplateEngine`（`handlebars` / `jinja`）に応じて Handlebars（後方互換）または MiniJinja（`{% for %}`/`{% if %}`、四則演算、`toyaml`/`deg`/`rad` 等のカスタムフィルタを追加した Jinja2 互換エンジン）でレンダリングする。`io::export_waypoints` / `io::infer_import_mapping` / `commands::export_pipeline::execute_export_package` の3箇所が共通してこれを呼ぶ。
   - `execute_export_package` は、テンプレートのレンダリングや YAML/JSON 直列化の前に、ウェイポイントと `globals` の整数を f64 に正規化する（`floatify`）。JS の `0.0` は IPC（JSON）で `0` になり整数として届くため、フロントエンドでは float を表現できないことによる。フロントエンドは一般設定 `exportIntegersAsFloat`（既定 `true`、設定ファイルとプロジェクトファイル `export_integers_as_float` の両方に保存）を `float_numbers` として、スキーマ上 integer 型のオプション名を `integer_keys`（`collectIntegerOptionKeys`）として渡す。`index` と `options`/`raw_options` 配下の `integer_keys` は整数のまま出力する。
   - `execute_export_package` のリクエストでは、大きなデータ（`waypoints`、スクリーンショット `map_image_b64`、非表示を含む全レイヤー `layers`）をトップレベルに 1 回だけ載せ、各アイテムはそれを参照するだけにする。waypoint アイテムは `include_map_image` で画像の添付を選び、マップアイテムは `region.layerVisibility` で描画するレイヤーを選ぶ。アイテムごとに持たせると、リクエストが「レイヤー画像 × リージョン数」に膨らみ、IPC の直列化とバックエンドのデコードがその分だけ重くなるため。レイヤー画像のデコードは 1 回のエクスポートにつき 1 回だけ行う。
   - テンプレートのコンテキストは `{ waypoints, globals, geo }`。`geo` は `useExportPlan` が `extractGeoForExport(geoMap)`（`src/utils/exportWaypointUtils.ts`）で作る、位置合わせ後のマップ原点（ワールド座標 (0,0)）の緯度経度・UTM・向きで、背景地図の有効/無効に依存せず常に渡す（`geoTransform.ts` の `mapOriginGeo`）。`geo` も `float_numbers` 有効時は float 化されるが、UTM のゾーン番号 `zone` だけは整数のまま残す。`geo` を持たない呼び出し（`#[serde(default)]`）では `null`。
   - プロジェクトファイルの永続化（`save_project` / `load_project`）は `serde_json::Value` を用いて**完全透過**に扱い、Rust 側での構造体不一致によるデータ消失を防ぎます。Option Schema の YAML 読み込み（`load_options_schema`）も同様に、型の正規化・検証はフロントエンド（`src/utils/optionSchema.ts`）を Single Source of Truth とし、Rust 側は「壊れた YAML を早期に弾く」構造チェックのみを行い、検証済みの生 JSON を返す。
   - 外部 Python プラグインプロセスを標準入出力 (`stdin` / `stdout`) で起動・同期通信します。

---

## 3. Zustand 状態管理スライス構造

`src/stores/appStore.ts` は以下のスライスを統合して構築されています。

- **`mapSlice.ts`**: レイヤースタック。ロード済みマップ `mapSources`（画像・解像度・原点/姿勢・占有閾値。同じマップの全インスタンスで共有）、マップインスタンス `mapLayers`（`sourceId`・名前・表示・不透明度・ブレンド・使用領域 `clip`）、カスタムレイヤー `customLayers`、そして両者を通した **レイヤーツリー**（`rootLayerIds` と `layerGroups[id].children_ids`。最上位が先頭。入れ子は深さ 8 まで）。平らな積み順は `layerOrderOf(state)`（`utils/layerTree.ts`。ツリーが同じ参照のあいだは結果もメモ化される）で導出する。`duplicateMapLayer`（同じマップの別インスタンスを直上に追加）、`updateMapSource`（姿勢・閾値の編集）に加え、ツリー操作として `moveLayerItems`（前・後・中への移動）・`groupLayerItems` / `ungroupLayerGroup` / `removeLayerGroup` / `renameLayerGroup`・`setLayerGroupVisible` / `setLayerItemsVisible`・`duplicateLayerItems`、グループの一括位置調整 `transformLayerGroup`（`utils/layerGroupTransform.ts` の剛体変換を子孫に適用。共有姿勢の source は 1 回だけ動かし、Undo 1 回で戻す。動かした合計は `layerGroups[id].pose_offset`（原点まわりの回転 + 平行移動の剛体変換。`composeOffset` で合成し、`transformBetweenOffsets` で「入力した合計」を移動量に直す）に積み、Inspector の ΔX/ΔY/ΔYaw に出す）を持つ。位置調整の前の確認（非表示のレイヤーの警告、グループ外と共有するマップの扱い）は `services/poseEditGuards.ts`。ツリーの変更は純関数 `utils/layerTree.ts` が行う。UI のコマンド（確認ダイアログつきの削除・グループ化・解除）は `services/layerCommands.ts`、アノテーションは `services/annotationCommands.ts`。アクティブマップ設定、フットプリント全体表示トグル (`showFootprints`) も含む。手描きレイヤーの描画で使う塗りの値のパレット `mapEditPalette`（2 枠。各枠は 0〜255 か `null`）もここに持ち、`setMapEditPaletteSlot` は Undo 1 回で戻る（値が変わらなければ記録しない）。プロジェクトファイルの `map_edit_palette` に保存し、読込時は `utils/mapEditTools.ts` の `normalizeMapEditPalette` が 2 枠・0〜255 の整数にそろえる（古いファイルは 2 枠とも空）。
- **`layerVisibilitySlice.ts`**: レイヤー表示セット `layerVisibilitySets`（名前付きの表示 ON/OFF スナップショット）と、最後に適用・保存したセット `activeLayerVisibilitySetId`。保存・現在の表示での上書き・名前変更・削除・適用を持つ。セットが持つのはレイヤーとグループの id ごとの **自身の** ON/OFF だけで、積み順・不透明度・ブレンドは持たない（積み順の単一情報源はレイヤーツリー）。セットに項目がないレイヤー（保存後に追加）は「未決定」で、適用しても現在の表示を保つ。ただし祖先のグループがセットで OFF と決まっているレイヤーは、見えないので未決定に数えない。存在しない id の項目は無視する。判定は純関数 `utils/layerVisibilitySets.ts`（`undecidedLayerIds` / `differsFromSet` / `resolveSetVisibility` / `effectiveLayerVisibility`）に置く。保存・上書き・名前変更・削除・適用は、それぞれ Undo 1 回で戻せる（手動の表示切替も Undo の対象）。適用は、表示か選択中のセットが変わるときだけ記録する。プロジェクトファイルの `layer_visibility_sets` / `active_layer_visibility_set_id` に保存し、読込時は `projectMigration.ts` が存在しないレイヤーの項目と不正な値を取り除く。
- **`waypointSuppressionSlice.ts`**: ウェイポイントの抑制セット `waypointSuppressionSets`（名前付きの抑制状態。「ルートの切り替え」に使う）と、最後に適用・保存したセット `activeWaypointSuppressionSetId`。操作と考え方はレイヤー表示セットと同じで、セットが持つのはノード id ごとの **自身の** `suppressed` だけ。ジェネレーターの子はセットに載せない（再生成で id が変わるため。子のフラグはジェネレーターのスタッシュで引き継ぐ）。項目のないノードは「未決定」で、適用しても今のフラグを保つ。ただし祖先のグループをセットが抑制しているノードは未決定に数えない。判定と適用は純関数 `utils/waypointSuppressionSets.ts`（`currentWaypointSuppression` / `undecidedWaypointIds` / `differsFromWaypointSet` / `nodesWithSuppressionSet`）に置き、エクスポートもストアを変えずにこれでセットを当てる。保存・上書き・名前変更・削除・適用はそれぞれ Undo 1 回。プロジェクトファイルの `waypoint_suppression_sets` / `active_waypoint_suppression_set_id` に保存し、読込時は存在しないノードとジェネレーターの子の項目を取り除く。プロジェクトの取り込みでは、ウェイポイントと一緒に取り込み、キーを新しいノード id に付け替える（`idRemap.remapNodes`）。セット名の重複回避は `utils/uniqueSetName.ts` を両方のセットで共有する。
- **`attributeCardSlice.ts`**: 手で動かした属性カードの位置 `attributeCardOffsets`（ノード id ごと。ウェイポイントからの画面ピクセル。載っていないカードは自動配置）と、ドラッグ中のカード `attributeCardDrag`。表示のための値なので、エクスポートやプラグインに渡る `nodes` には持たせない。一括リセット `resetAttributeCards`（選択分）/ `resetAllAttributeCards` は Undo 1 回。保存しない一時的な状態として、全項目を表示中のカード `expandedAttributeCardIds` とマウスの下のウェイポイント `hoveredWaypointId` を持つ。表示するカード `attributeCardTarget` と詳しさ `attributeCardDensity`（`full` / `minimized` / `auto`。`auto` はウェイポイントの最近傍距離の中央値 × ズームで決める）はアプリ設定（`storageMigration.ts`）。カードに表示する属性 `visibleAttributes`（`uiSlice`）はプロジェクトファイルの `visible_attributes` に保存し、読込時にスキーマにない属性を取り除く。
- **`bulkAttributeSlice.ts`**: 複数の要素の属性（カスタムオプションと、アノテーションの色・表示・ラベル表示・線分の長さ）の一括編集と、属性のコピー／貼り付け。`setNodesOptions(ids, patch)` / `setAnnotationsAttributes(ids, patch)` は、`patch` に書いた項目だけを上書きし（`undefined` は未設定に戻す）、ほかは変えないマージで、Undo 1 回（変化がなければ記録しない）。対象は `utils/bulkAttributes.ts` の `waypointAttributeTargets` / `annotationAttributeTargets` が決める（グループ・ジェネレーターは中の要素を指し、ジェネレーターの子を含む。パイプラインの生成物は再実行で上書きされるので除く）。`copyAttributes` は 1 つの要素の属性の写し（`AttributeSnapshot`）を `attributeClipboard` に置き、`pasteAttributes` は写しのうち値を入れていた項目（`keys` で絞れる）をマージする。ウェイポイントへはオプションだけ、スキーマにないオプションは貼らない。`attributeClipboard` はアプリ内だけの一時的な状態（システムクリップボードは使わず、保存せず、Undo の対象外。プロジェクトの読込・新規作成で消す）。「項目を選んで貼り付け」のダイアログの対象は `attributePasteDialog`（`ModalType` の `paste_attributes`）。UI からは `services/attributeCommands.ts`（除いた要素や項目があったときだけ通知する）を通す。
- **`nodeSlice.ts`**: Waypoint ノードおよびジェネレーターノードの追加・削除・編集・一括操作・Undo/Redo。グループ／ジェネレーターの一括移動 `transformNodeGroup` と基準位置の解除 `clearNodeBasePose`（どちらも `stores/groupMove.ts` に委ねる。5.3.3）。
- **`annotationSlice.ts`**: アノテーションオブジェクト（Point, OrientedPoint, Line, Rect, Circle）およびアノテーショングループ（`AnnotationGroup`）の追加・更新・削除・グループ解除(Explode)・ツリー順序管理・選択・表示トグル・ドラッグ配置モード。グループの一括移動 `transformAnnotationGroup` と `clearAnnotationBasePose`（`stores/groupMove.ts` に委ねる）。
- **`groupMove.ts`**（スライスではない）: ウェイポイントとアノテーションのグループの一括移動。1 回のプラグイン実行の出力はスライスをまたぐ（ジェネレーター・アノテーショングループ・プラグインレイヤー）ので、移動後の状態を純関数 `planGroupMove` で作り、`commitGroupMove` が履歴 1 回で反映する。ドメインごとの変換は `utils/waypointGroupTransform.ts` / `utils/annotationGroupTransform.ts`、共通の幾何は `utils/rigidTransform.ts`、プラグイン入力の変換は `utils/pluginInputTransform.ts`。
- **`pluginSlice.ts`**: 利用可能なプラグイン一覧、アクティブプラグイン設定、実行パラメータ・プレビュー状態、統合ジェネレーター実行・同期再生成パイプライン (`executeGeneratorPlugin`)。バインディング解決・結果パースは純粋関数（`utils/pluginBindings.ts`, `utils/pluginResult.ts`）に分離。インスペクターで記憶したプラグインごとの初期値 `pluginParamPresets`（`savePluginParamPreset` / `clearPluginParamPreset`。値が変わらなければ dirty にしない）もここに持ち、プロジェクトファイルの `plugin_param_presets` に保存する（Undo の対象外。読込時は `utils/pluginParamPresets.ts` の `normalizePluginParamPresets` が整える）。
- **`pathCalculatorSlice.ts`**: 経路計算プラグイン（障害物回避ルーティング等）の選択・パラメータ・計算結果、デバウンス付き再計算 (`recalculatePath`)。
- **`projectSlice.ts`**: プロジェクトメタデータ、Custom Option Schema（ウェイポイント属性 `options` とプロジェクト全体変数 `globals`。いずれも `src/utils/optionSchema.ts` の再帰的な `TypeSpec`（scalar / `list` / `object` / `map` / `union` / `any` / `ref`）で型定義される）、エクスポートテンプレート設定（テンプレートごとに `engine: 'handlebars' | 'jinja'` を持つ。保存先は `scope` で、`global`（省略時も）は PC のアプリ設定、`local` はプロジェクトの `export_templates`。エクスポートプロファイルが参照する global のテンプレートは、プロジェクトの `export_template_snapshots` に写しとして保存し、同じ ID のテンプレートが無い PC では `scope: 'snapshot'` として復元して使う。写しはアプリ設定に保存せず、プロファイルが参照している間だけ保存し直す。同じ ID の global がある PC ではそれを使い（写しを「このプロジェクト専用にする」で local にしたものも同じ。ID は重複させない）、出力が違えば `exportTemplateSnapshotMismatchIds` に記録してエクスポート画面に注記する。判定と合成は `utils/exportTemplateScope.ts`）、ロボットフットプリント設定 (`robotFootprint`)、条件付き書式設定 (`conditionalStyles`, `conditionalStylesEnabled`)、プロジェクト保存・ロード統括（`projectMigration.ts` と連携）。`node.options` には明示的に入力された値だけを保持し（スキーマの `default` とは区別する）、既定値の補完は `src/utils/optionValues.ts` の `resolveWithDefaults` が表示・エクスポート時に行う。
  - **生スキーマと実効スキーマの使い分け**: ストアの `optionsSchema` は、`{ type: 'ref', ref: <definitions内の名前> }` を保ったままの**生スキーマ**である。保存（`projectSerializer.ts`）とスキーマ編集（`OptionSchemaTab` とその子コンポーネント群）はこの生スキーマをそのまま読み書きする。一方、値の表示・編集（`CustomOptionsGroup` / `AnnotationCustomOptionsGroup` / `OptionValueEditor`）、条件付き書式の評価（`WaypointLayer` 等の各描画レイヤー）、エクスポート（`useExportPlan.ts`）、ウェイポイントのインポート（`WaypointImportPanel.tsx`）は、`src/utils/optionSchema.ts` の `resolveOptionsSchema` を通した**実効スキーマ**（`ref` を再帰的に解決し、`definitions` を持たない形）を使う。`resolveOptionsSchema` は入力スキーマのオブジェクト同一性で結果をメモ化するため、`definitions` を持たないスキーマではそのまま同じ参照を返す。
  - **プリセットの解決順序**: `TypeSpec.presets`（名前付きの値の候補）は、`ref` 自身には持たせず参照先の `definitions` に集約する設計のため、`resolveTypeSpec`/`expandSchemaRefs` が ref を解決する際にそのまま実効スキーマへ引き継がれる。値はプリセットへの参照 `{ "$preset": name }` として保存され、`src/utils/optionValues.ts` の `resolvePresets` が list/object/map/union の中に入れ子で現れるものも含めて再帰的に実際の値へ解決する。`resolveWithDefaults` は「プリセット参照の解決 → スキーマ既定値の補完」の順で適用するため、既定値そのものがプリセット参照でも解決される。エクスポートでは `raw_options`（プリセットのみ解決・既定値は補わない）と `options`（両方解決）の双方でこの順序が守られる。 **既定値のグローバル連動**: `FieldDef.default_global` を持つフィールドの `default` は、`applyGlobalDefaultLinks` が参照先グローバルの現在値（プリセット解決後）で導出してスキーマ上に実体化する。実体化は `normalizeOptionsSchema` の末尾と `projectSlice.setOptionsSchema` で行うため、ストア上のスキーマは常に同期済みで、`resolveWithDefaults`・必須判定・Inspector・エクスポートは既存の `default` の読み方のまま連動を反映する。
  - **プリセットの使用件数・一括置換のスコープ**: `src/utils/optionPresets.ts` は、スキーマ上の型ノードの位置を `scope` 文字列（`options.<name>`, `globals.<name>`, `definitions.<name>`、およびその下の `.item`/`.value_type`/`.fields.<name>`/`.variants.<value>.fields.<name>`）で識別し、`ref` は参照先の `definitions` のスコープへ折りたたむ。これにより、同じ `definitions` の型を複数フィールドから参照していても、プリセットの使用件数・一括置換・Apply 時の削除追従は1つのスコープに集約される。`OptionSchemaTab` はこの scope 文字列を `TypeSpecEditor` の再帰と並行して構築し、`isAppliedAndUnchanged`（ローカルの編集内容が直近の Apply/Import 済みスキーマと参照レベルで一致しているか）が真のときだけ、実際のノード値と突き合わせた使用件数を表示する。
- **`importSlice.ts`**: 他のプロジェクトから取り込む内容（`buildProjectImportPlan` の結果）の適用 `applyProjectImport`。設定・テンプレート・プロファイル・マップとレイヤーツリーの構成（Undo の対象外）を先に反映し、その後で履歴スナップショットを取ってウェイポイント・アノテーション・カスタムレイヤー・エクスポート領域・表示セット・背景地図を反映する。このため Undo 1 回で戻るのはデータだけで、設定を巻き戻すことはない（マップの追加が Undo の対象外なのは `addMapLayer` と同じ）。アクティブなエクスポートプロファイルと選択状態は変えない。オプションスキーマは検証と確認が要るため、スライスではなく `services/optionSchemaApply.ts` が先に適用する。
  - **インポートのデータの流れ**: ファイル選択と読み込み時の正規化（`services/importFiles.ts`。プロジェクトは `migrateAndNormalizeProjectData` を通す）→ 純粋関数で差分と取り込み計画を作る（`utils/diff/`, `utils/import/`。現在のプロジェクトは `buildProjectData(state)` で `StrictProjectData` にそろえ、同じ型同士で比べる）→ `services/projectImport.ts` が計画を適用（スキーマ → `importSlice.applyProjectImport`）。取り込むデータの ID は常に新しく振り直し、それを指す参照（`children_ids` / `parent_id` / `group_id` / マップのソース・レイヤー順 / 表示セット / エクスポートプロファイルの `sourceId`・`visibilitySetId` / 実行 ID）も一緒に付け替える。取り込み先のスキーマに無いプリセットへの参照は、取り込み元の値へ展開する。テンプレートの取り込み候補は、取り込み元の `export_templates` と、`export_template_snapshots` のうち今の PC に同じ ID が無いもの（`importableTemplates`）。写しも Local テンプレートとして取り込む。
- **`interactionSlice.ts`**: 状態機械および対話管理（10種の排他ツールモード `AppModeState`、単一真実源の選択モデル `ActiveSelection`、モーダルスタック `modalStack`、階層型エスケープパイプライン、キャンバス過渡ジェスチャーのアボート登録機構）。
- **`uiSlice.ts`**: ツール選択（Move / Add Waypoint 等）、サイドバーパネルのドック配置（`dockLayout`：左右それぞれ 2 カラム。カラムごとの所属タブ・アクティブタブ・表示/非表示・幅。アプリ設定にのみ永続化し、`isDirty` は立てない。Custom UI 中は保存しない `customPanelLayout` を使う。操作は `utils/dockLayout.ts` の純関数: `clickPanelTab` / `movePanelTab` / `reorderPanelTab` / `setPanelGroupWidth` / `activateTab`（表示中なら何もしない）/ `resetPanelLayout`。開閉は `isLeftPanelOpen` / `isRightPanelOpen` でセッション限り）、モーダル表示状態、ズーム/パン位置、長時間処理の処理中表示（`startLoading` / `updateLoading` / `stopLoading` / `runWithLoading`。使い方は [COMPONENT_CATALOG.md](./COMPONENT_CATALOG.md) の `LoadingOverlay`）。
  - **外観**（アプリ設定にのみ永続化し、Undo の対象外）: `designStyle`（`utils/design/types.ts` の `DesignStyleId`。既定は `carbon`）、`themeMode`（`dark` / `light`）、`themePreset`（アクセント。`'default'` はスタイル標準のアクセント）、`uiScale`（`utils/design/uiScale.ts` の `UI_SCALES` のどれか。`setUiScale` / `stepUiScale`）。値から CSS 変数を作るのは `utils/design/resolveDesign.ts`、`:root` に書き込むのは `ThemeInjector`。`stores/migrations/storageMigration.ts` は、`STORAGE_VERSION` 5 未満の設定の `designStyle` を `carbon` にし、復元のたびに `uiScale` を選択肢に丸める。
  - **表示言語**（アプリ設定にのみ永続化し、Undo の対象外）: `language`（`'system'` / `'ja'` / `'en'`。`setLanguage`。既定は `'system'` で、`navigator.language` が `ja` で始まれば日本語）。`utils/i18n/translate.ts` はストアを import しないため、`appStore.ts` が復元直後と変更のたびに `setCurrentLanguage` で言語を伝え、`<html lang>` も合わせる。コンポーネントは `hooks/useT.ts` で購読する。規則は [RULES.md](./RULES.md) §8。
  - **Inspector の開閉**: `collapsedInspectorGroups`（畳んだ `InspectorGroup` の ID の配列。`toggleInspectorGroupCollapsed`）。アプリ設定にのみ永続化する。
- **`geoMapSlice.ts`**: 背景地図（OSM / 衛星画像）の設定 `geoMap`（有効/無効、ベースマップ ID とカスタム URL、不透明度、ワールド原点の地理座標、位置合わせ `alignment`）。`geoMap` 全体が Undo の対象で、変更は `patchGeoMap` に集約して記録する。キャンバスのドラッグ（`useGeoMapAlign`）とパネルの数値入力・微調整は、それぞれの操作の境界（`useHistoryGesture`・`historyEditHandlers`）で 1 回の操作が Undo 1 回になる。プロジェクトファイルの `geo_map` に保存し、読込時は `migrations/geoMapNormalization.ts` で検証・補完する。
- **`historySlice.ts`**: 履歴スタック管理（Undo / Redo、トランザクション、`pushHistorySnapshot`）。履歴は次の 4 つの共通の仕組みでできている。**Undo したい状態が増えたら、`HISTORY_FIELDS` に 1 行足す**（型・記録・変化の検出・復元がすべて追従する）。
  - **一覧**（`stores/history/historyModel.ts` の `HISTORY_FIELDS`）: Undo の対象の状態を 1 か所で宣言する。設定画面の項目が Undo されないのは、一覧に載っていないから。記録は値の参照を持つだけで複製しないので、ストアの値を直接書き換えてはいけない。`mapLayers` / `mapSources` の戻し方は `mergeById`（同じ id があるものだけ記録の版に戻す。マップの追加・削除は Undo しないという方針を表す）。選択と `insertionTarget` は Undo で戻すが、変化の検出には含めない。
  - **ガード**（`stores/history/historyGuard.ts`）: 一覧の値を記録せずに変える `set` を検出する（テストでは失敗、開発ビルドでは警告、本番では何もしない）。Undo の対象外の変更（読込・リセット・マップの追加/複製/削除など）は `withoutHistory` / `setWithoutHistoryOf` で明示する。
  - **トランザクション**: `beginHistoryTransaction` / `endHistoryTransaction` / `cancelHistoryTransaction` / `runInHistoryTransaction`。複数回の `set` を Undo 1 回にまとめる。最も外側の `end` で何も変わっていなければ記録を消し、Redo の履歴も戻す。`cancel` は開始前の状態に戻す。
  - **操作の境界**: キャンバスのドラッグ等は `useHistoryGesture`（`begin` / `end`。Esc・Undo・アンマウント等の中断では自動で `cancel`）、値を連続して変える入力部品は `onEditStart` / `onEditEnd` と `historyEditHandlers`（`stores/history/historyEditHandlers.ts`）。
  - **規約**: 記録はストアのアクションで、変更の前に 1 回行う（`get().pushHistorySnapshot()` の直後に変更の `set` を 1 回。トランザクションの中では記録は何もしない）。対象がない・変化がないときは記録せずに何もしない。判定は `utils/shallowChanges.ts` の共通ヘルパーで行う（`changesAny` / `shallowEqual` / `updateById`。値は直接書き換えないので、1 段下まで比べれば足りる）。`src/components` と `src/hooks` から `pushHistorySnapshot` を使うことは ESLint で禁止している。
- **`workflowSlice.ts`**: ワークフローステップ管理（動的UIでのステップ進行、ステップ実行状態・変数の追跡）。
- **`customUiSlice.ts`**: 動的UI定義（プリセット検出、カスタムUI設定ロード、レイアウトオーバーライド）。

---

## 4. カスタムレイヤー vs アノテーションの概念と役割分担 (Raster vs Vector)

本アプリケーションでは、矩形・円形・直線（Line）などの幾何図形を配置できる2つの機能（カスタムレイヤーとアノテーション）が存在します。幾何学的データ構造や操作性（リサイズ・回転・端点操作ハンドル）は共通化されていますが、その用途と出力形式が異なります。

| 概念 | アノテーション (Annotation) | カスタムレイヤー (CustomLayer) |
|---|---|---|
| **基本設計** | **ベクターメタデータ (Vector ROI / Metadata)** | **ラスターマップ合成 (Raster Occupancy Grid)** |
| **主な用途** | ナビゲーション関心領域、仮想壁・進入禁止ライン、プラグイン幾何入力 | マップ上の障害物追加/消去、壁・実寸線などのピクセル書き込み |
| **主な属性** | `name`, `color`, `visible`, `group_id` | `fillValue` (0:黒/障害物, 255:白/自由空間), `opacity`, `blend_mode` |
| **出力結果** | ベクターデータ (JSON / YAML / メタデータ) | ラスター画像 (PGM / PNG / Base64 Occupancy Grid) |
| **Lineの役割** | 仮想壁、境界線、進入禁止ラインなどの幾何データ | マップ画像上に引く実寸幅の障害物壁・白線などのピクセル描画 |

---

## 5. システム不変条件 (System Invariants)

システム全体の整合性と拡張性を維持するため、以下の不変条件がアーキテクチャ全体に義務付けられています。

### 5.1 コンテナ受入不変条件 (Container Acceptance Invariant)
- ツリー構造において、子ノード（`children_ids`）を保持できるのは `manual_group` および `group` のみとする。
- `generator`（外部プラグインによる自動生成管理）および `manual`（単一の葉ノード）に対する子ノードの挿入・ドラッグ＆ドロップ投入は、ドメイン境界（Store アクション `moveNodesInTree`, `addNodes` 等）で厳格に遮断・拒絶（Reject）する。
- 自動生成ノードを手動編集したい場合は、明示的な「グループ展開（Explode / `ungroupNode`）」アクションを通じて `manual_group` へ変換することを必須とする。

### 5.2 経路走査の正準 DFS 規約 (Canonical Traversal Standard)
- ウェイポイントの走査順序（番号順）を扱うすべての機能（`PathLayer`, `PathRouter`, `ExportModal`, 経路長計算等）は、独自走査ループの実装を禁止し、共通関数 `getFlattenedWaypointIds`（`src/utils/treeUtils.ts`）による深さ優先探索（DFS）を単一の真実（Single Source of Truth）とする。
- ルートとして扱う機能（経路の線 `PathLayer`、経路計算、エクスポート、番号、経路長、フットプリント、「直前のウェイポイント」）は、抑制したウェイポイント（自身または上のグループ・ジェネレーターが `suppressed`）を除いた `getActiveWaypointIds` を使う。順番は `getFlattenedWaypointIds` と同じで、抑制の判定を呼び出し側で書き足さない。抑制・非表示の継承を含めた判定は `src/utils/waypointFlags.ts` に集約する。
- ツリーの操作（範囲選択・移動・挿入・全体表示）は、抑制に関係なく全ノードを `getFlattenedNodeIds` で扱う。

### 5.3 マップ原点の 2D 剛体変換規約 (Rigid 2D Map Origin Transform)
- ROS のマップ原点 `origin: [x, y, yaw]` に対し、世界座標 $(x_w, y_w)$ とピクセル座標 $(c, r)$ の相互変換は、必ず $Yaw$ 回転行列 $R(\theta)$ を含む 2D 剛体変換式を一貫適用する。
- フロントエンドの描画・ラスタライズと、Rust バックエンド（`blending.rs` 等）の双方でこの数学的変換式を統一する。

### 5.3.1 背景地図の座標変換規約 (Geo Base Map Transform)
- 緯度経度 ⇔ ワールド座標の変換は `src/utils/geo/geoTransform.ts` に集約する。ワールド座標 = R(yaw)·(UTM − 原点のUTM) + (dx, dy)（X 右 / Y 上、m）。回転行列は 5.3 のマップ原点と同じ向き（反時計回りが正）。
- UTM は必ず原点と同じゾーン・半球に固定して計算する（ゾーン境界をまたいでも連続に扱うため）。UTM の縮尺係数 (0.9996) は無視して m をそのままワールドの m とみなす。
- タイルの配置は、タイル左上・右上・左下の 3 隅をワールド座標へ写して Sprite の位置・回転・スケールを求める（Web Mercator と UTM はどちらも等角なので、タイル 1 枚の範囲では相似変換として扱える）。
- 背景地図は `MapCanvas` のワールドコンテナ内で最背面（`layer-stack-group` より前）に描画する。タイルの取得は `BackendAPI.fetchMapTile` → Rust `tiles.rs` が担い、フロント側は `canvas/utils/tileCache.ts`（同時取得数の制限・LRU・失敗時の再試行間隔）で保持する。

### 5.3.2 レイヤースタックの規約 (Layer Stack)
- **ソースとインスタンスの分離**: マップの画像・メタデータは `MapSource` に 1 つだけ持ち、`ProjectMapLayer`（インスタンス）は `sourceId` で参照する。複製は同じ `sourceId` を指す新インスタンスを作るだけで、画像は複製しない。占有閾値は source の属性なので、どのインスタンスから編集しても全複製に反映される。姿勢（`info.origin`）も既定では source の属性として全複製で共有されるが、インスタンスの `origin_override` に値を入れると共有を解除でき、そのインスタンスだけの姿勢になる（`null` が共有）。`resolveMapLayers`（`layerStack.ts`）が解決済みレイヤーの `info.origin` を差し替えるため、描画・エクスポート・Rust 側は共有か独立かを意識しない。姿勢の変更は `setMapLayerOrigin`、共有の切り替えは `setMapLayerPoseLinked` が担い、いずれも姿勢が動いたインスタンスの clip を `moveClipWithPose`（`mapClip.ts`）で地図に追従させる（矩形は軸平行のまま中心を剛体変換し、90° の奇数倍の回転では幅と高さを入れ替える）。姿勢編集は Undo の対象外（clip と同様に履歴へは戻さない既存方針）。インスタンスを消して参照が 0 になった source は同時に削除する。
- **積み順の単一情報源はレイヤーツリー**: マップインスタンス・カスタムレイヤー・グループを、`rootLayerIds` と各グループの `children_ids`（最上位が先頭）で持つ。平らな `layerOrder` は持たず、`layerOrderOf(state)`（ツリーを深さ優先で平らにしたレイヤー id 列）で導出する。レイヤーに `z_index` は持たせない。合成用の z は `stackZIndexes` が導出し（下が 0）、描画は `LayerStack`、エクスポート／プレビュー／プラグインへの入力は `prepareLayersForExport` が同じ順序で処理するため、Rust 側はグループを意識しない。ツリーは「存在するレイヤーをちょうど 1 回ずつ含み、グループは深さ 8 まで、空でも残る」ことを不変条件とし、Undo/Redo 復元時と読込時は `normalizeLayerTree` で整える。
- **グループの表示は実効表示**: グループの `visible` は自身のフラグだけで、子の `visible` は書き換えない。レイヤーが描かれるのは「自分 AND 祖先すべてが表示」のとき（`idsHiddenByGroups` が、非表示のグループの下にある id を返す）。描画（`LayerStack`）・プレビュー（`useBlendedPreview` の同期キーは積み順と、グループで隠れる id）・プラグインへの入力・エクスポート（`prepareLayersForExport`、`exportPackage.layerVisibilityFor`）は、すべて実効表示を使う。アノテーションのグループも同じ意味（`utils/annotationVisibility.ts`）。
- **使用領域 (clip)**: インスタンスは任意でワールド座標 (m) の矩形の和集合を持つ（半開区間 [x, x+w) × [y, y+h)。辺を共有する 2 矩形は重ならず隙間も生じない）。領域外のピクセルは合成に参加しない。フロントエンドは Pixi マスク（`clipMask.ts`）、Rust は `blending.rs` の `LayerClip::contains` で同じ判定を行い、`blend_layers_to_image`（プレビュー・統合エクスポート）と `occupancy.rs`（プラグインへ渡す占有格子）の両方に適用する。キャンバス上での編集は専用モード `map_clip_edit`（`useMapClipEdit` + `MapClipEditLayer`）が担い、`useHistoryGesture` でドラッグ全体を Undo 1 回にまとめる（背景地図の位置合わせの `useGeoMapAlign` と同じ方式）。Undo はマップを id ごとに戻す（`mergeById`）ので、後から追加したマップは影響を受けない。
- **ブレンドの構成（Rust）**: レイヤー画像は `layer_decode::decode_layer`（base64 → 画像 → 画素ごとに「データなし／Unknown／Free／Obstacle」へ一度だけ分類した `ClassifiedLayer`）を通してから、`blending.rs` の `blend_layers_to_cells` で合成する。結果の `BlendedCells` から、RGBA 画像（PNG 出力）・グレー値（PGM 出力、`to_luma8`）・プレビュー用バイト列を作る。プレビュー（`blend_map_preview`）とエクスポート（`export_maps` / `execute_export_package`）は同じ合成を使い、エクスポートは `decode_drawn_layers` で、いずれかのリージョンで描かれるレイヤーだけをデコードする。`blend_map_preview` の応答は JSON ではなく、ヘッダ（幅・高さ・origin・解像度）＋ 1 セル 1 バイトのセル値（`BlendPreviewResult::into_bytes`。フロントは `api/backend/blendPreviewCodec.ts` の `parseBlendPreview` で読み、`cellsToRgba` で色を付ける）。呼び出しには増える番号 `request_id` を付け、新しい要求が届くと古い要求は途中で打ち切られる。`DecodeCache`（managed state）が分類済みレイヤーを保持するかは、アプリ全体の設定 `enableBlendCache`（General タブ。プロジェクトには保存しない）で決まる。性能上の規約は `docs/PERFORMANCE.md` を参照。
- **エクスポートと表示セット**: エクスポート項目（`ExportTargetItem.visibilitySetId`）は、描画するレイヤーを表示セットで決める（未指定は書き出し時点の表示状態）。`useExportPlan` は非表示のレイヤーも含めて `prepareLayersForExport(state, { includeHidden: true })` で 1 回だけ準備し、`exportPackage.ts` が項目ごとにセット（または現在の表示）から各レイヤーの ON/OFF を求め（セットが決めるのはグループを含む自身のフラグで、`effectiveLayerVisibility` で祖先を掛け合わせた実効表示にしてから渡す）、`ExportRegion` 相当の `layerVisibility` として Rust へ渡す（Rust 側は、`false` のレイヤーを合成から外す）。実行前に、削除済みのセットを指す項目、同じ出力先に複数のマップが書かれる項目は中止し、セットが覆わないレイヤー（参照レイヤーを除く）があれば確認を挟む。同じ領域を別のセットで出すときは、出力パスに `{{set}}` を含めてファイル名を分ける。
- **エクスポートのマップ一覧ファイル**: マップ出力の項目は `ExportTargetItem.mapList`（ファイル名と既存ファイルの扱い）を持てる。`resolveMapListFiles`（`exportTemplateEngine.ts`）が、有効な項目のマップを「出力フォルダ + 一覧のファイル名」（大文字小文字を区別しない）ごとに 1 つへ集約する。一覧に書く名前は出力ファイル名（ROS Standard は `.yaml`、Image Only は `.png`）で、同名は 1 度だけ。ツリーのプレビューには出る（`buildExportTreePreview` に連結）が、`buildExportPackageItems` には渡さず、`executeExportPackage` の `map_lists`（`path` / `entries` / `append`）として Rust へ渡す。Rust 側（`export_pipeline.rs`）は、`append` なら既存の行を残して未記載の名前だけを足し（`merge_map_list`。バックアップは作らない）、そうでなければプロファイルの競合設定（上書き／`.bak`）に従って作り直す。追記の一覧は既存でも競合として数えない。同じ一覧に書く項目の間で既存ファイルの扱いが食い違うときは、実行前に中止する。
- **プロジェクトファイル**: `map_sources` / `map_layers`（インスタンス）/ `layer_root_ids` / `layer_groups`（各グループは任意の `pose_offset: {x, y, yaw}` を持つ。無ければ移動していない）を保存する。旧版で読めるよう、平らな `layer_order`（`layerOrderOf`）も書き続ける。`layer_root_ids` を持たない旧形式は、`stores/migrations/layerTreeNormalization.ts` が `layer_order` をそのままルートの並びにし、グループなしのツリーにする。`map_sources` を持たない旧形式は `stores/migrations/mapStackNormalization.ts` が、旧マップ 1 枚 = source 1 + インスタンス 1（旧レイヤー id を引き継ぐ）に変換し、積み順は「カスタムレイヤー（上）→ マップ」とする。

### 5.3.3 グループの基準位置と一括移動の規約 (Group Base Pose)
- **基準位置**: ウェイポイントのグループ／ジェネレーター（`WaypointNode.base_pose`）とアノテーションのグループ（`AnnotationGroup.base_pose`）は、任意の基準位置 `Pose2D {x, y, yaw}` を持つ。未設定のあいだは中身の外接矩形の中心（向き 0）を実効値とし（`effectiveNodeBasePose` / `effectiveAnnotationBasePose`。中身が空なら null で、移動もできない）、中身の編集に追従する。最初の一括移動で保存し、以後は中身と一緒にだけ動く。入れ子のグループは保存済みのものだけ動かし、未設定は未設定のまま残す。Inspector・キャンバスのマーカー・ストアは同じ関数で実効値を求める。
- **レイヤーグループとの違い**: レイヤーグループは「動かした累積量」（`pose_offset`）を持ち、ウェイポイント／アノテーションは「基準位置」を持つ。式（`composePose`）と型（`Pose2D`）は共有するが、表示の意味は違う。
- **一括移動**: 剛体変換を子孫すべてに不変更新でかける（履歴スナップショットはノードを参照で持つため、経路上のオブジェクトはすべて作り直す）。ウェイポイントは z を保ち、向きは四元数に z 軸回転を掛ける（`rotateQuaternionAboutZ`）。範囲を置き換えたジェネレーターの `source_snapshot` も入れ子まで動かす（「元に戻す」と `waypoint_range` の再実行が移動後の位置になる）。
- **プラグインの出力**: 同じ `source_execution_id` を持つ出力（ジェネレーター・アノテーショングループ・プラグインレイヤーの原点）は一緒に動かす。再実行が移動に付いてくるかは manifest から `moveFollowing` が決める（`full`: 位置を決める入力がすべて座標入力か、固定の範囲 / `partial`: 参照入力・地図・選択も読む / `none`: 動く入力がない）。`full` / `partial` では保存済みの入力 `interaction_data`（manifest の入力型が座標のものだけ。参照や補完済みの画像はそのまま）とベースラインも動かし、移動を手動編集とみなさない。`none`、パイプラインの出力、プラグインが読み込まれていないものは入力もベースラインも変えず、ウェイポイントでは移動が手動編集として残る（再生成時に既存の差分の当て直しで戻せる）。同じ実行の出力が共有する入力オブジェクトは 1 回だけ変換して全員に配る。
- **キャンバスのドラッグ**: 選択がグループ／ジェネレーターの中身全体と一致するとき（`wholeGroupSelected`）は、ドラッグを `transformNodeGroup` の平行移動に回す（履歴はドラッグ開始時に 1 回。Esc で開始前の状態に戻す）。それ以外の選択は従来どおり点だけを動かす。
- **境界**: プロジェクトファイルとクリップボードから読む `base_pose` は `utils/basePoseNormalization.ts` が検証し、不正な値を落とす（`source_snapshot` の中も）。プラグインへ渡す `context` は変えない（変わるのは入力の座標値だけ）。

### 5.4 ツリー変形時の挿入境界射影規約 (Adjacent Boundary Projection Standard)
- ツリー変形（ノード削除、Group作成・解除、ノード移動、複製等）を行うすべての Store アクションは、直前ノードに基づく共通写像関数 `mapInsertionTarget`（`src/utils/treeUtils.ts`）を介して `insertionTarget` を安全に追従・更新しなければならない。
- 複数ノードの追加はループによる個別 `addNode` 呼び出しを禁止し、単一トランザクション・単一履歴スナップショットで完結する `addNodes` 一括登録 API を使用すること。

---

## 6. 状態遷移および対話アーキテクチャ (State Machine & Interaction Architecture)

複雑なツールモードや過渡操作の競合を防ぐため、本アプリケーションは状態機械（State Machine）を中心に設計されています。
ユーザー操作（Action）、状態機械コア（State）、および画面UI表示（View）が3層で協調し、Single Source of Truth に基づく決定論的な振る舞いを保証します。

詳細な設計仕様、直交5軸の定義、ウェイポイント操作モデル、UI表示マトリクス、完全な状態遷移マトリクス、Mermaid状態遷移図、および不変条件カタログについては、公式仕様書 📖 **[docs/STATE_MACHINE.md](./STATE_MACHINE.md)** を参照してください。

### 6.1 「状態（State）× 操作（Action）× UI表示（View）」の3層協調アーキテクチャ

```mermaid
graph TD
    subgraph UserInput ["1. ユーザー操作 (User Input)"]
        UI_Key["キーボード (P, V, Esc, Del, Tab, 0-9)"]
        UI_Mouse["マウス / ポインタ (Click, Drag, Shift+Drag)"]
        UI_TreeBtn["ツリーボタン (+, 削除, 目アイコン)"]
    end

    subgraph StateCore ["2. 状態機械コア (State Machine Core)"]
        Axis_Mode["プライマリモード (AppModeState: 10種)<br>【入力解釈の前提ルール】"]
        Axis_Sel["選択権限 (ActiveSelection: 単一真実源)<br>【操作対象の排他的特定】"]
        Axis_Gest["キャンバス過渡ジェスチャー (Transient Gesture)<br>【PointerDown〜Upの短命状態】"]
        Axis_Hist["履歴トランザクション (HistorySnapshot)<br>【Undo/Redo & ロールバック】"]
    end

    subgraph ViewPresentation ["3. 画面UI表示 (View Presentation)"]
        V_Canvas["中央キャンバス (MapCanvas)<br>・カーソル形状 / ノード選択枠<br>・スナップ補助線 / 矩形選択オーバーレイ"]
        V_Left["左ペイン (Objects / Layers)<br>・ツリー選択ハイライト<br>・点滅する挿入バー (InsertionTarget)"]
        V_Right["右ペイン (Inspector)<br>・単一/複数ノード設定<br>・アノテーション / レイヤー設定"]
        V_Status["下部ステータスバー (StatusBar)<br>・モード名 / カーソル世界座標 / 選択数"]
    end

    UI_Key -->|Shortcut / Key Event| Axis_Mode
    UI_Mouse -->|Pointer Event| Axis_Gest
    UI_TreeBtn -->|Command Action| Axis_Sel

    Axis_Mode -->|解釈規則の決定| Axis_Gest
    Axis_Gest -->|確定 / ロールバック| Axis_Hist
    Axis_Gest -->|選択ノード特定| Axis_Sel

    Axis_Mode -. モード通知 .-> V_Canvas
    Axis_Mode -. ツール名表示 .-> V_Status
    Axis_Sel -->|属性バインド| V_Right
    Axis_Sel -->|ハイライト更新| V_Left
    Axis_Sel -->|選択枠描画| V_Canvas
    Axis_Gest -->|ラバーバンド / スナップ描画| V_Canvas
```

### 6.2 画面レイアウトと各UI領域の表示責務マップ (UI Presentation Layout)

```mermaid
graph TB
    subgraph AppWindow ["ROS Waypoint Tool メイン画面"]
        TopBar["上部バー: TopMenu & ToolPanel<br>【モード切替アイコン (Select/Add/Annot/Layer)、Undo/Redo、Save】"]
        
        subgraph MiddleArea ["中央ワークスペース (Split Pane)"]
            LeftPane["左ペイン: ObjectsPanel / LayerPanel<br>・Objects タブ: 階層ツリー、選択ハイライト、挿入バー (青いライン)<br>・Layers タブ: マップ/レイヤー一覧、アノテーション一覧、可視性"]
            CenterCanvas["中央キャンバス: MapCanvas (PixiJS)<br>・背景マップ / ウェイポイントノード / パスライン<br>・カーソル形状 (矢印 / 十字 / ハンドル)<br>・スナップ補助線 / 矩形選択オーバーレイ枠"]
            RightPane["右ペイン: Inspector (PanelRegistry)<br>・未選択: ProjectPropertiesPanel (ロボット寸法・設定)<br>・ノード選択: PropertiesPanel (座標X/Y/Z/Yaw, Anchor)<br>・アノテーション: AnnotationInspector (色・寸法・頂点)<br>・レイヤー: CustomLayerInspector (ブラシサイズ・黒白値)<br>・プラグイン: PluginParamsPanel (引数UI)"]
        end
        
        BottomBar["下部バー: StatusBar<br>【現在のモード名 (Select/Add/Edit)、マウス世界座標、選択ノード数、直前基準ノード】"]
    end

    TopBar -->|ツール選択| CenterCanvas
    LeftPane -->|ツリー選択| RightPane
    CenterCanvas -->|クリック / ドラッグ選択| RightPane
    CenterCanvas -->|クリック / ドラッグ選択| LeftPane
    CenterCanvas -->|マウス移動| BottomBar
```

### 6.3 コアコンセプトの要約
1. **5つの直交状態軸**:
   - `Modal Stack`（最上位モーダル）
   - `DOM Text Focus`（文字入力専有）
   - `Primary Tool Mode`（10種の完全排他モード `AppModeState`）
   - `Canvas Transient Gestures`（短命ドラッグ・描画操作）
   - `Selection Authority`（単一真実源 `ActiveSelection`）
2. **4フェーズ同期ライフサイクルパイプライン**:
   - `transitionToMode` 単一チョークポイントにおいて、`Phase 1: Guard` → `Phase 2: OnExit（過渡アボート強制ロールバック・同期リスナー通知）` → `Phase 3: State Mutation（状態更新・非互換選択クリア）` → `Phase 4: OnEnter（新モード初期化・同期リスナー通知）` を決定論的に実行。
3. **委譲型過渡アボートとポインタ喪失保護 (Inversion of Control)**:
   - ストアはキャンバスの具体実装を知らず、`registerCanvasAbortHandler` 経由で登録された破棄関数を呼ぶのみの疎結合構造。
   - キャンバスは `pointercancel`, `lostpointercapture`, `window.blur` を監視し、OS/ブラウザレベルでのポインタ喪失時にも即座に安全なロールバックを実行。
4. **階層型エスケープ・パイプライン**:
   - `Tier 1（最前面モーダル）` → `Tier 2（入力フォーカス）` → `Tier 3（過渡ジェスチャーロールバック）` → `Tier 4（スナップ精密入力クリア）` → `Tier 5（選択解除）` → `Tier 6（モード復帰）` → `Tier 7（アイドル）` の順序律で段階的にキャンセルを実行。
5. **決定論的 Inspector 解決**:
   - モードと `ActiveSelection` に基づき、右ペインに表示すべき Inspector を一意かつ決定論的にルーティング（純粋関数解決）。
