# Custom UI 機能 ガイド (Custom UI Guide)

本ドキュメントは、Waypoint Toolにおける Custom UI（専用ツール化・ホワイトラベル化・ワークフロー型UI）機能の設定仕様、記述フォーマット、および拡張方法に関するリファレンスです。

---

## 1. 概要 (Overview)

Custom UI機能を利用することで、Waypoint Toolのコア機能（マップ管理、Waypoint編集、幾何計算、プラグイン実行、エクスポート等）を維持したまま、**外部設定ファイル（`custom-ui.config.json`）を配置するだけで、アプリケーション名、ロゴ、テーマカラー、左右パネルの構成、ツールバー、およびワークフロー型ガイド画面を上書き・専用ツール化**できます。

### 主なカスタマイズ可能領域
* **ブランディング**: アプリ名、ウィンドウタイトル、アプリアイコン、ロゴ画像、About画面
* **テーマ**: CSS変数によるコーポレートカラー設定、外部CSSファイルの動的注入
* **レイアウト & フィルタリング**: 左右パネルのタブ構成・デフォルト幅・分割表示、ツールバー/メニュー項目の表示・非表示
* **ワークフローガイド**: 初心者・現場オペレーター向けのステップバイステップ案内画面（自動モード連動・パラメータ簡略化・ワンクリックアクション）
* **カスタムWebパネル**: ユーザー自作のHTMLファイルや外部Webダッシュボードのタブ埋め込み

---

## 2. 設定ファイルの配置と切り替え (Config File Placement & Presets)

### 2.1 設定ファイルの種類と役割
| ファイル名 | 役割 | 起動時の挙動 | Git管理 |
|---|---|---|---|
| **`custom-ui.config.json`** | 本番配布用設定 | 起動時に自動適用 | 必要に応じて管理 |
| **`custom-ui.dev.json`** | ローカル開発用設定 | 起動時は標準モード（メニューで手動切替） | **無視 (`.gitignore`)** |
| **`custom-ui.sample.json`** | 公式サンプル設定 | 起動時は標準モード（メニューで手動切替） | `examples/`へのシンボリックリンク |

### 2.2 起動時とメニューからの切り替え
- **本番自動適用 (`custom-ui.config.json`)**:
  起動時、以下の優先順位で探索され、見つかった場合に自動適用されます。
  1. ユーザー設定ディレクトリ (`~/.config/waypoint-tool/custom-ui.config.json` 等)
  2. アプリケーション実行ファイルと同階層 (ポータブル配布・AppImage・macOS bundle)
  3. カレントワーキングディレクトリ / ソースツリー直下 (開発環境)

- **開発・サンプルプリセットの切り替え (Helpメニュー)**:
  `custom-ui.dev.json` または `custom-ui.sample.json` が配置されている場合、起動直後はスタンダードUI（標準モード）で立ち上がります。
  上部メニューの **「Help」➔「Switch to Custom UI (dev / sample)」** をクリックすることで、即座に該当設定を読み込んで Custom UI モードに切り替えられます。
  - `custom-ui.dev.json` が存在する場合は `dev` が最優先で切り替え対象になります。
  - `custom-ui.dev.json` が存在しない場合は `custom-ui.sample.json` が切り替え対象になります。
  - 任意の外部設定ファイルを読み込みたい場合は **「Help」➔「Load Custom UI Config...」** からファイルダイアログで開くことができます。

> [!TIP]
> **モード切替**:
> Custom UIモードが適用されている場合でも、TopMenuの **「Help」→「✓ Custom UI Mode (Switch to Standard)」** をクリックすることで、即座にフル機能の通常モードと相互に行き来が可能です。

---

## 3. 設定ファイルスキーマ (`custom-ui.config.json`)

すべての設定ブロックは**オプショナル（省略可能）**であり、カスタマイズしたい部分のみを記述できます。
エディタでの入力補完用に `$schema: "./schema/custom-ui-config.schema.json"` を指定できます。

```json
{
  "$schema": "./schema/custom-ui-config.schema.json",
  "brand": {
    "appName": "Roomba Route Creator",
    "windowTitle": "Roomba Route Creator - お掃除経路エディタ",
    "icon": "Bot",
    "logoUrl": "./assets/logo.svg",
    "about": {
      "title": "Roomba Route Creator v1.0",
      "description": "初心者向けお掃除ロボット経路設定ツール",
      "company": "Robotics Clean Solutions"
    }
  },
  "theme": {
    "preset": "roomba",
    "colors": {
      "primaryBase": "#10b981",
      "surfaceBase": "#080c0a"
    },
    "customCssPath": "./custom.css"
  },
  "layout": {
    "showWelcomeModal": false,
    "topMenu": {
      "hiddenItemIds": ["help_devtools", "file_export_maps"]
    },
    "toolPanel": {
      "visibleTools": ["select", "add_point", "add_rect_sweep"],
      "allowImport": false,
      "allowExport": true,
      "allowSettings": false
    },
    "leftPanel": {
      "defaultOpen": true,
      "defaultWidth": 340,
      "tabs": [
        { "type": "workflow", "id": "workflow", "title": "お掃除手順ガイド" },
        { "type": "builtin", "id": "project", "title": "詳細地点一覧" }
      ]
    },
    "rightPanel": {
      "defaultOpen": true,
      "defaultWidth": 320,
      "tabs": [
        { "type": "builtin", "id": "inspector", "title": "属性設定" },
        { "type": "builtin", "id": "layers", "title": "マップレイヤー" }
      ]
    }
  },
  "workflow": {
    "id": "cleaning_flow",
    "title": "お掃除ルート作成ワークフロー",
    "steps": [
      {
        "id": "step_1",
        "title": "1. 新規プロジェクト",
        "description": "新しいお掃除計画を開始します。",
        "actionButton": { "label": "初期化して開始", "action": "reset_project" }
      },
      {
        "id": "step_2",
        "title": "2. 間取りマップの読み込み",
        "description": "部屋のマップ画像を選択してください。",
        "actionButton": { "label": "マップファイルを開く", "action": "open_map_dialog" },
        "onEnter": { "actions": ["triggerFitToMaps"] }
      },
      {
        "id": "step_3",
        "title": "3. ロボットサイズの確認",
        "description": "お掃除ロボットの直径を設定します。",
        "controls": [
          {
            "type": "slider",
            "target": { "action": "setRobotFootprintRadius" },
            "label": "本体の半径 (m)",
            "min": 0.1,
            "max": 0.5,
            "step": 0.01,
            "default": 0.18
          }
        ],
        "onEnter": { "state": { "showFootprints": true } }
      }
    ]
  }
}
```

`onEnter` / `onLeave` の `state` で設定できるのは、`showFootprints` のような表示設定だけです。Undo の対象のプロジェクトデータ（レイヤー、エクスポート領域など）は無視して警告を出すので、`actions` で変更してください。

`layout.topMenu` でメニューを隠すときは、項目の ID（`hiddenItemIds`。例: `help_devtools`）を使うのが確実です。名前で隠す `hiddenMenuLabels` は、表示言語にかかわらず **英語の名前**（`"Edit"`、`"Show Grid (Axes)"` など）で書きます。

### 3.1 テーマ設定とプリセット (`theme`)

UI全体の見た目（デザインスタイル、ライト / ダーク、アクセント色、個別の色）をカスタマイズできます。Custom UI モードで `theme` があるときは、ユーザーの Appearance 設定のうちアクセントとライト / ダークの代わりに `theme` が使われます。

| キー | 意味 |
|---|---|
| `style` | デザインスタイルを固定する（`carbon` / `linear` / `fluent` / `material`）。省略するとユーザーが Appearance で選んだスタイルになる |
| `preset` | アクセント色（下の表）。省略すると `default` |
| `colorScheme` | `dark` / `light`。省略すると `dark`（`preset: "light"` のときだけ `light`） |
| `colors` | 色を個別に上書きする（`primaryBase`, `surfaceBase`, `textBase` など）。`primaryBase` を指定すると、アクセントの文字色も同じ色になる |
| `cssVariables` | CSS 変数を直接上書きする（例: `"--radius-group": "0"`）。最も優先される |
| `customCssPath` | 追加で読み込む CSS ファイル |

値の優先順位は **`cssVariables` > `colors` > `preset` > スタイル自身の値** です。

#### アクセントのプリセット (`preset`)

アクセントはすべてのスタイルで共通です。スタイルの面（背景・パネル・グループ）の色はそのままで、ボタン・フォーカス枠・選択などのアクセントだけが替わります（Linear スタイルだけは、ダークの面にもアクセントに合わせたわずかな色味がつきます）。

| プリセット名 | 表示名 | メイン色 (Primary) | ダークのホバー色 | ライトのホバー色 |
|---|---|---|---|---|
| **`default`** / **`dark`** | Style Default（スタイル標準） | スタイルによる（Carbon は `#0f62fe`、Linear は `#5e6ad2`） | スタイルによる | スタイルによる |
| **`indigo`** | Indigo | `#5e6ad2` | `#6f7be8` | `#4b55c0` |
| **`roomba`** / **`emerald`** | Emerald | `#10b981` | `#34d399` | `#059669` |
| **`ocean`** | Ocean | `#0ea5e9` | `#38bdf8` | `#0284c7` |
| **`amber`** | Amber | `#f59e0b` | `#fbbf24` | `#d97706` |
| **`purple`** | Purple | `#8b5cf6` | `#a78bfa` | `#7c3aed` |
| **`midnight`** | Midnight | `#06b6d4` | `#22d3ee` | `#0891b2` |
| **`light`** | Style Default のライト | `default` と同じ | — | スタイルによる |

> [!IMPORTANT]
> **以前の版の設定ファイルについて**: 以前は見た目が Linear だけでした。`style` を書いていない設定ファイルは、今はユーザーが選んだスタイル（既定は Carbon）で表示されます。以前と同じ見た目にするには `"style": "linear"` を指定してください。また、以前の `default`（と `dark` / `light`）は Indigo を意味していましたが、今はスタイル標準のアクセントです。Linear 以外のスタイルで Indigo を使うには `"preset": "indigo"` を指定してください（Linear では `default` が Indigo です）。

#### 色を上書きするときの注意

- **グループや入力欄の境界を消さない**: スタイルによって、グループの区切りを枠線で見せるもの（Linear / Fluent 2）と面の明るさの段差で見せるもの（Carbon / Material 3）があります。`surfacePanel` や `surfaceBase` を上書きするときは、グループや入力欄がまだ見分けられるかを確かめてください。
- **文字のコントラスト**: `textBase` は背景に対して 4.5:1 以上にしてください。アクセントの上の文字（`textInverse`）は、`colors` で指定しなければ白か黒が自動で選ばれます。
- **キャンバスの背景**: ROS の占有グリッド（白い領域 = 254）を見やすくするため、キャンバスはライト / ダークにかかわらずダークチャコール（`CANVAS_SURFACE_BASE` = `#090a0c`）のままです。`colors.surfaceBase` を明示したときだけ、その色になります。

色・トークンの詳しい規約は [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) を参照してください。

```json
{
  "theme": {
    "style": "linear",
    "preset": "emerald",
    "colors": {
      "surfaceBase": "#080c0a"
    },
    "colorScheme": "dark"
  }
}
```

### 3.2 ステップ定義と複数アクションボタン (`actionButtons`)
各ステップでは、`actionButtons`（複数ボタン配置）または `actionButton`（単一ボタン）、および `controls`（パラメータ入力）を定義できます。

```json
{
  "id": "step_environment",
  "title": "4. 環境設定",
  "description": "アノテーションのポイント配置、障害物のアノテーション矩形配置、ノイズ消去のレイヤー配置を設定します。",
  "actionButtons": [
    {
      "label": "障害物ポイント配置",
      "action": "set_annotation_tool",
      "args": { "tool": "point", "defaultColor": "#ef4444", "defaultName": "障害物" },
      "variant": "secondary",
      "icon": "MapPin",
      "description": "進入不可地点をポイントで配置"
    },
    {
      "label": "障害物矩形エリア配置",
      "action": "set_annotation_tool",
      "args": { "tool": "rect", "defaultColor": "#ef4444", "defaultName": "進入禁止エリア" },
      "variant": "secondary",
      "icon": "Square",
      "description": "進入禁止矩形エリアを配置"
    },
    {
      "label": "ノイズ消去レイヤー配置",
      "action": "start_map_edit",
      "args": { "subTool": "circle", "fillValue": 0, "brushSize": 15, "layerName": "ノイズ消去" },
      "variant": "secondary",
      "icon": "Eraser",
      "description": "マップ上のゴミや不要なピクセルを消去"
    }
  ],
  "buttonsLayout": "column"
}
```

### 3.2 アノテーションツールの制限とグループ連携 (`allowedAnnotationTools` / `groupName` / `saveToVariable`)
アノテーション配置アクションでは、利用可能な描画ツールの制限や、専用のアノテーショングループ作成・変数保持が可能です。

```json
{
  "label": "障害物ポイント配置",
  "action": "set_annotation_tool",
  "args": { "tool": "point", "defaultColor": "#ef4444", "defaultName": "障害物" },
  "groupName": "障害物ポイント",
  "allowedAnnotationTools": ["point"],
  "saveToVariable": "obstacle_points_group",
  "variant": "secondary",
  "icon": "MapPin",
  "description": "進入不可地点をポイントで配置（専用グループに格納）"
}
```
* **`allowedAnnotationTools`**: `["point", "rect"]` 等を指定すると、キャンバス上部のアノテーションツールバーに指定されたツールのみが表示されます。
* **`groupName`**: 指定した名称のアノテーショングループを自動生成・アクティブ化し、配置したオブジェクトを所属させます。
* **`saveToVariable`**: 作成されたグループや実行結果を変数ストレージに保存し、後続ステップから参照できるようにします。

### 3.3 プラグイン入力スロットの埋め込みとラベル上書き (`showPluginInputs` / `pluginInputsConfig`)
`pluginTarget` を設定したステップで `"showPluginInputs": true` を指定すると、対象プラグインの入力スロットをステップパネル内に直接埋め込めます。また、`pluginInputsConfig` を使用してスロットの表示名や説明文を直感的な文言に上書きできます。

```json
{
  "id": "step_cleaning_area",
  "title": "5. 清掃エリアの指定と可能範囲計算",
  "description": "マップ上で清掃を行いたい矩形領域を指定し、清掃可能範囲を計算します。",
  "pluginTarget": "drivable_area_layer_generator",
  "showPluginInputs": true,
  "pluginInputsConfig": [
    {
      "id": "sweep_rect",
      "label": "清掃対象エリア (矩形ドラッグ)",
      "description": "マップ上で掃除を行いたい範囲をドラッグして囲んでください"
    }
  ],
  "actionButtons": [
    {
      "label": "清掃可能範囲を計算 (カスタムレイヤー)",
      "action": "run_active_plugin",
      "variant": "primary",
      "icon": "Layers"
    }
  ]
}
```

### 3.4 ワークフロー変数の参照とプラグイン再生成 (Regeneration)
* **ワークフロー変数参照 (`$var` / `$fromAnnotationGroup`)**:
  後続ステップの `interactionData` や `properties` で `{ "$var": "変数名" }` や `{ "$fromAnnotationGroup": "$var:obstacle_points_group" }` を指定することで、前のステップで設定・配置されたグループ内の最新ポイント群や数値を自動解決してプラグインに渡せます。
* **プラグインの再生成 (Regeneration)**:
  パラメータを変更して再実行したり、前後のステップを行き来してやり直した場合でも、同一ステップによる生成物（レイヤーやウェイポイント列）は二重生成されずに既存のものが上書き更新（再生成）されます。
* **進捗MAX保持とプロジェクト永続化**:
  前のステップに戻っても、一度到達したステップのチェックマークは維持されます。また、プロジェクト保存（`.wptroj`）時にはワークフロー進捗と変数が完全保存・復元されます。
* **Custom UI レイアウトの優先適用**:
  Custom UI モード時は、アプリ設定に保存されたパネル配置よりも `custom-ui.config.json` の `layout`（`tabs` / `defaultWidth` / `defaultOpen`）が優先して適用されます。Custom UI のパネル配置は保存されず、通常モードの配置には影響しません。`tabs` を指定した側は、そのタブが先頭のカラムに並びます（ユーザーはレールの右クリックで 2 カラムに分けることもできます）。
  なお `viewMode`（`tabs` / `split`）は非推奨です。指定しても無視されます。

---

## 4. パネルタブの種類と指定方法

左右パネル（`leftPanel.tabs` / `rightPanel.tabs`）では、以下のタブタイプを指定できます。

| type | 説明 | 主なパラメータ |
|---|---|---|
| `builtin` | 既存の標準パネル（Waypoints, Layers, Inspector, Plugins） | `id: 'project' \| 'layers' \| 'inspector' \| 'plugins'` |
| `workflow` | ワークフロー案内パネル | `id: 'workflow'`, `title` |
| `html_file` | ローカルHTMLファイルを `iframe` 埋め込み | `id`, `title`, `src: './my_panel.html'` |
| `html_inline` | インラインHTML/CSS文字列を描画 | `id`, `title`, `html`, `css` |
| `url` | 外部Web URLを `iframe` 埋め込み | `id`, `title`, `url: 'http://localhost:8080'` |

---

## 5. ワークフローアクション一覧 (Workflow Actions)

| アクション名 | 説明 | 主な引数 (`args` / ボタンプロパティ) |
|---|---|---|
| `reset_project` | プロジェクトを新規初期化 | なし |
| `open_project_dialog` | プロジェクトファイル（`.wptroj`）読み込みダイアログを開く | なし |
| `save_project` | プロジェクトファイル（`.wptroj`）保存ダイアログを開く | なし |
| `open_map_dialog` | ファイル選択ダイアログを開き、ROSマップ/画像マップを読み込み | なし |
| `open_export_modal` | ウェイポイントエクスポートモーダルを開く | なし |
| `open_export_maps_modal` | マップ画像一括出力モーダルを開く | なし |
| `open_import_modal` | ウェイポイントインポートモーダルを開く | なし |
| `open_settings_modal` | 設定モーダルを開く | `{ tab: "robot" \| "general" \| "options" \| "plugins" }` |
| `set_annotation_tool` | アノテーション配置モードを開始（ツール制限・グループ指定・変数保存対応） | `{ tool?, defaultColor?, defaultName?, allowedTools?, groupName?, saveToVariable? }` |
| `start_map_edit` | マップ編集モードを開始（手動レイヤー自動確保） | `{ subTool: "select" \| "circle" \| "rect" \| "line" \| "polyline" \| "freehand", fillValue: 0 \| 255, brushSize?: number, layerName?: string }`（未知の `subTool` は無視） |
| `stop_map_edit` | マップ編集モードを終了 | なし |
| `set_robot_footprint` | ロボットのフットプリントパラメータを変更 | `{ type?, radius?, length?, width?, offset_x?, offset_y? }` |
| `setRobotFootprintRadius` | ロボットの円形Footprint半径を変更 | `{ value: number }` |
| `set_active_plugin` | 指定プラグインをアクティブに切り替え | `{ pluginId: string }` |
| `run_plugin` | 指定プラグイン（またはアクティブプラグイン）を実行（変数解決・再生成対応） | `{ pluginId?: string, properties?: object, interactionData?: object, stepId?: string, saveToVariable?: string }` |
| `run_active_plugin` | アクティブなプラグインを実行 | `run_plugin` と同様 |
| `ensureCustomLayer` / `ensure_custom_layer` | カスタムレイヤーが存在しない場合に新規作成 | `{ layerName: string, is_reference?: boolean }` |
| `triggerFitToMaps` | キャンバスのズーム/パンをロード済みマップ全体にフィット | なし |
