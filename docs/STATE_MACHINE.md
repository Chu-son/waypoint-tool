# 状態機械および対話アーキテクチャ仕様書 (State Machine & Interaction Architecture)

本ドキュメントは、ROS Waypoint Tool における状態管理、モード遷移、ポインタ過渡対話（Transient Gestures）、単一真実源の選択権限モデル、階層型エスケープ・パイプライン、およびUI画面表示の連動に関する包括的なアーキテクチャ仕様書です。

今後新しいツールモード、編集機能、選択対象、UIパネル、またはショートカットを追加する開発者は、本仕様書に定義された原則と不変条件を必ず遵守してください。

---

## 1. 概要と設計思想 (Overview & Philosophy)

GUI/CAD/ベクター編集ツールにおいては、オブジェクト選択、ウェイポイント配置、アノテーション描画、ラスターマップ編集、プラグイン対話など、多種多様な操作モードが存在します。これらを単純な独立フラグ（`isEditing`, `isAdding`, `isMapEdit` 等）の組み合わせで管理すると、**状態の組み合わせ爆発（State Combinatorial Explosion）**が発生し、以下のような深刻な不具合を引き起こします：

1. **モードの多重起動と衝突**: アノテーション描画中にウェイポイント配置キーが発火し、意図しないデータが作成される。
2. **選択権限の散乱**: ウェイポイントとアノテーションが同時に選択状態になり、右ペインの Inspector がどちらを表示・更新すべきか判定不能になる。
3. **過渡対話の中断失敗**: ノードをドラッグ中に Escape を押しても初期位置に戻らず中途半端な座標で確定してしまう、あるいはドラッグ中にモーダルが開いてキャンバス操作がスタックする。
4. **不自然な Escape 挙動**: テキスト入力中に Escape を押すと作業中のモード全体が強制終了してしまう。

本アーキテクチャでは、**第一原理（First Principles）**に基づき、状態空間を **5つの直交する独立次元（Orthogonal Axes）** に分解し、各次元の不変条件（Invariants）を数学的・型安全に定義することで、上記の問題を原理的に排除しています。

---

## 2. 状態・操作・UI表示の3層協調と5つの直交状態次元

### 2.1 「状態（State）× 操作（Action）× UI表示（View）」の3層協調アーキテクチャ

ユーザーの物理的操作（マウス・キーボード・ツリー操作）がどのように解釈され、状態機械の各次元を遷移させ、画面の各UIコンポーネント（Canvas, Inspector, Tree, StatusBar）へフィードバックされるかの全体アーキテクチャです。

```mermaid
graph TD
    subgraph UserInput ["1. ユーザー操作 (User Input)"]
        UI_Key["キーボード (P, V, Esc, Del, Tab, 0-9)"]
        UI_Mouse["マウス / ポインタ (Click, Drag, Shift+Drag)"]
        UI_TreeBtn["ツリーボタン (+, 削除, 目アイコン)"]
    end

    subgraph StateCore ["2. 状態機械コア (State Machine Core)"]
        Axis_Mode["プライマリモード (AppModeState: 11種)<br>【入力解釈の前提ルール】"]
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

1. **ユーザー操作層 (Action / User Input)**: キーボード・マウス・ボタン等の物理イベントを受け付けます。
2. **状態機械コア (State Machine Core)**: 入力を解釈し、5つの直交次元および履歴トランザクションを矛盾なく更新します。
3. **画面UI表示層 (View Presentation)**: 状態機械の最新値のみを参照（Single Source of Truth）し、キャンバス、ツリー、インスペクタ、ステータスバーへ決定論的に描画します。

---

### 2.2 5つの直交状態次元 (The 5 Orthogonal State Axes)

アプリケーションの状態は、互いに干渉しない5つの独立した次元の直積集合としてモデル化されます。

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       5つの直交状態次元 (Orthogonal Axes)                      │
├─────────────────────────────────────────────────────────────────────────────┤
│  [Axis 1: Modal Stack]        Normal (Empty) ──[Open]──> ModalActive (Stack)│
│                               (最上位オーバーレイ / LIFOスタック)              │
│                                                                             │
│  [Axis 2: DOM Text Focus]     Unfocused ──[Click Input]──> InlineEditing    │
│                               (入力要素へのDOMフォーカス / キー専有)           │
│                                                                             │
│  [Axis 3: Primary Tool Mode]  Select | WaypointAdd | GeneratorAdd | ...     │
│                               (11の排他的な第一級ツールモード: AppModeState)    │
│                                                                             │
│  [Axis 4: Transient Gesture]  Idle | Panning | Dragging | Rotating | ...    │
│                               (PointerDown〜Up/Abort の物理的短命状態)        │
│                                                                             │
│  [Axis 5: Selection Authority] None | Nodes | Annotations | Layers    │
│                               (単一権限の排他コンテナ: ActiveSelection)       │
└─────────────────────────────────────────────────────────────────────────────┘
```

#### Axis 1: モーダルスタック (Modal Stack)
- **管理スライス**: `interactionSlice.ts` (`modalStack: ModalType[]`)
- **状態定義**: 空配列 `[]`（モーダルなし）または `[ModalType, ...]`（開いているモーダルの LIFO スタック）。
- **対象モーダル**: `'settings' | 'export' | 'import' | 'export_maps' | 'shortcuts' | 'welcome' | 'plugin_data' | 'paste_attributes'`（`paste_attributes` は「項目を選んで属性を貼り付け」。開いているかは `attributePasteDialog !== null`）
- **性質**: 最上位のグローバルオーバーレイです。モーダルが開いている間は、キャンバスのポインタ操作やグローバルショートカットはすべて遮断されます。
- **例外規則**: 初回起動時の `welcome` モーダル（`isInitialLaunch: true`）は、プロジェクト作成またはマップ読み込みが完了するまで Escape による破棄が禁止されます。
- **処理中の保護**: ブロッキングなローディングタスク（`activeLoadingTasks` に `blocking !== false` があるとき。`LoadingOverlay` が表示される間）は、`Modal` が Escape を処理せず閉じません。エクスポート等の実行中にモーダルが閉じるのを防ぐためです。同じ間、`ShortcutManager` も Escape を含むすべてのグローバルショートカット（保存・読込・Undo 等）を無視します。ファイル系の処理はワーカースレッドで動き画面は応答し続けるため、実行途中に別の保存や読込が割り込んだり、Escape（Tier 1）で処理を始めたモーダルが閉じたりしないようにしています。
- **モーダル内のメニュー**: モーダルの中で開いたメニュー（統合エクスポートの出力ツリーで、フォルダのパターンを選ぶメニュー）が開いている間、Escape はそのメニューだけを閉じ、モーダルには届きません（window の capture 段階で受けて伝播を止める）。Escape でモーダルが閉じると、保存していない編集が消えるためです。

#### Axis 2: DOM テキストフォーカス (DOM Text Focus)
- **状態定義**: `Unfocused` または `<input>` / `<textarea>` / `<select>` / `contentEditable` 要素へのフォーカス中。
- **性質**: ユーザーが文字列や数値を入力している過渡状態です。すべての文字・数字キー、Backspace、Delete、矢印キー等はDOM要素にローカルに専有され、キャンバスのツール切替ショートカット等は完全に遮断されます。
- **脱出規則**: Escape キー押下により `document.activeElement.blur()` が実行され、入力フォーカスのみが解除されます。

#### Axis 3: プライマリ対話モード (Primary Tool Mode: 完全排他)
- **管理スライス**: `interactionSlice.ts` (`appMode: AppModeState`)
- **性質**: アプリケーションの「現在の主たる操作意図」を決定する**11の排他的な第一級状態**です。Discriminated Union（判別共用体）として定義され、複数のモードが同時に存在することは型レベルおよびランタイムで不可能です。

#### Axis 4: キャンバス過渡ジェスチャー (Canvas Transient Gestures: 短命状態)
- **管理コンポーネント**: `src/components/canvas/MapCanvas.tsx`
- **性質**: 各プライマリモード配下で、ポインタ（マウス/タッチ）が押下されてから離される（または中断される）までの物理的な過渡操作です。
- **状態一覧**:
  - `idle`: ポインタ未押下
  - `pan_map`: 中ドラッグまたは余白左ドラッグによる視点移動
  - `drag_node`: ノードのドラッグ移動（初期座標保持・ロールバック可能）
  - `set_yaw`: ノードの向き角調整ドラッグ
  - `drag_attribute_card`: 属性カードのドラッグ移動（`useAttributeCardDrag`。離すまで `attributeCardDrag` に仮の位置を持つだけなので、中断すると元の位置に戻る）。4px 未満しか動かずに離したらクリックとして扱い、Inspector を前面に出す。同じカードを 400ms 以内に 2 回クリックすると、そのカードの全項目表示（`expandedAttributeCardIds`）を切り替える。ドラッグはクリックに数えない。表示するカードが「選択中＋ホバー」のときは、`interactionMode` が `none` のあいだだけ、マウスの下（20px 以内）のウェイポイントを `hoveredWaypointId` に入れる。マウスがそのカードの上にあるあいだは保ち、キャンバスの外に出ると消す。選択とは独立した表示だけの状態で、Escape の対象ではない
  - `marquee_select`: Shift+ドラッグによる矩形範囲選択（AABB包含ノードの一括選択）
  - `draw_shape`: アノテーションまたはマップ編集の図形ラバーバンド描画
  - `transform_shape`: 図形やROIのハンドルドラッグ変形
  - `precision_snapping`: スナップ拘束・数値キー入力中
- **アボート機構**: ジェスチャーは `useHistoryGesture` で履歴トランザクションの中で動かします。フックはマウント時に `registerCanvasAbortHandler` に登録され、`begin` から `end` までの間に Escape・Undo・モード切替・ポインタ喪失・アンマウントが起きると、 `cancelHistoryTransaction` で開始前の状態に戻して履歴を破棄し、続けて `onAbort`（プレビューなど UI の後始末）を呼びます。
- **対象のジェスチャー**: ウェイポイントのドラッグ（グループ含む）・向き変更・追加、アノテーションの移動・変形、図形の描画・移動・リサイズ・回転、エクスポート領域の作成・移動・リサイズ、使用領域のドラッグ（`useMapClipEdit`）、背景地図の位置合わせ（`useGeoMapAlign`）。トランザクションは入れ子にできるので、パネルの入力中にキャンバスでドラッグしても、どちらも効きます。

#### Axis 5: 選択ドメイン単一権限 (Selection Authority: 排他的単一真実源)
- **管理スライス**: `interactionSlice.ts` (`selection: ActiveSelection`)
- **性質**: 右ペインの Inspector 表示および一括編集の対象となる単一の権限コンテナです。ノード、アノテーション、レイヤー（マップ・カスタムレイヤー・グループ）のいずれか1種類のみが権限を保持でき、他のドメインとの同時選択は排他的に排除されます（同じドメインの中の複数選択は可）。

---

## 3. 11のプライマリ対話モード仕様 (11 Primary Tool Modes)

`src/types/mode.ts` にて定義される `AppModeState` は以下の11のバリアントを持ちます。

```typescript
export type AppModeState =
  | { mode: 'select' }
  | {
      mode: 'waypoint_add';
      snapInput: string;
      lockedWaypointId: string | null;
      forcedAxis: 'X' | 'Y' | null;
      forcedSign: 1 | -1 | null;
    }
  | {
      mode: 'generator_add';
      pluginId: string | null;
    }
  | {
      mode: 'annotation_edit';
      subTool: AnnotationToolType;
      targetGroupId: string | null;
    }
  | {
      mode: 'custom_layer_edit';
      subTool: 'rect' | 'circle' | 'freehand' | 'line';
      targetLayerId: string;
      fillValue: number;
      brushSize: number;
    }
  | { mode: 'export_region_edit' }
  | {
      mode: 'generator_input_edit';
      nodeId: string;
      inputKey: string;
    }
  | {
      mode: 'element_paste';
      field: ElementCopyField;
      value: number;
      coordSystem: ElementCopyCoordSystem;
      previewNodeId: string | null;
    }
  | { mode: 'measure' }
  | { mode: 'geo_map_align' }
  | { mode: 'map_clip_edit'; layerId: string };
```

### 3.1 各モードの詳細仕様

| モード名 (`mode`) | ペイロード | トリガー操作 | キャンバス挙動 | 右ペイン Inspector | 脱出契機 |
|---|---|---|---|---|---|
| **`select`** | なし | `V` キー / 選択ツールクリック / 他モード完了 | クリックで要素選択、ドラッグで移動、Shift+ドラッグで矩形範囲選択 | 選択ドメイン（`ActiveSelection`）に応じた Inspector | -（ベース状態） |
| **`waypoint_add`** | `snapInput`: 精密入力文字列<br>`lockedWaypointId`: スナップ対象ID<br>`forcedAxis`: 拘束軸<br>`forcedSign`: 拘束方向 | `P` キー / ウェイポイント追加ツールクリック | クリックでノード配置、ドラッグでYaw角調整、数字キーで精密距離入力 | 配置中ノードの設定 / 直前選択 | `V` キー / 配置完了 / Esc (Tier 6) |
| **`generator_add`** | `pluginId`: 配置するジェネレータID | ジェネレータ追加ツール / プラグイン一覧の配置クリック | クリックで生成起点ノード配置、ドラッグでYaw角調整。今の入力が `waypoint` なら、クリックした位置のルート直下の手動ウェイポイント（画面上 16px 以内で最も近いもの）のルートでの番号を入れる（座標は入れない。無ければ何もしない）。`annotation` / `custom_layer` の入力はキャンバスでは何もしない | ジェネレータパラメータパネル (`inspector` タブ強制) | `V` キー / 配置完了 / Esc (Tier 6) |
| **`annotation_edit`** | `subTool`: `point` \| `oriented_point` \| `line` \| `rect` \| `circle` \| `select`<br>`targetGroupId`: 所属グループID | アノテーションタブで編集開始 / サブツール選択 | ドラッグでベクターROI図形ラバーバンド描画、頂点ドラッグ変形 | アノテーション Inspector (`inspector` タブ強制) | 完了ボタン / 他ツール切替 / Esc (Tier 6) |
| **`custom_layer_edit`**| `subTool`: `select` \| `rect` \| `circle` \| `freehand` \| `line` \| `polyline`<br>`targetLayerId`: 編集対象レイヤーID<br>`fillValue`: 占有値 (0〜255)<br>`brushSize`: ブラシ半径 | カスタムレイヤー編集開始 / サブツール選択 | 描画ツール：ドラッグで図形を描く（既存の図形の上でも描画になり、図形は選ばない。描き終えた図形も選ばない）。`select`：編集対象レイヤーの図形を選んで移動・変形し、空いた所のクリックで選択解除（ドラッグはパン）。どちらでも、編集対象以外の手描きレイヤーの図形には反応しない。`polyline`：クリックで頂点を足し、ダブルクリックか Enter で確定、Backspace で最後の頂点を取り消す（`useMapEditPolyline` がローカルに受け、グローバルの削除には届かない）。最初のクリックから確定までが 1 つのジェスチャー（Undo 1 回）で、確定前の下書きは Esc（Tier 3）・Undo・サブツールの切り替え・モードの終了で破棄する。下書きの間はポインタをキャプチャしない（キャプチャを失うとジェスチャーが中断されるため。中ボタンのパンも同様） | カスタムレイヤー Inspector (`inspector` タブ強制) | 完了ボタン / 他ツール切替 / Esc（図形を選んでいれば Tier 5 でその選択だけを外し、レイヤーは選んだまま。次の Esc で Tier 6） |
| **`export_region_edit`**| なし | エクスポート矩形ツールクリック | ドラッグでエクスポート矩形領域の作成、バウンディングボックス変形 | エクスポート設定 Inspector | 完了 / 他ツール切替 / Esc (Tier 6) |
| **`generator_input_edit`**| `nodeId`: 入力を編集するジェネレーターのID<br>`inputKey`: 空いた所の押下で置き直す入力（`activeTool` は `generator_input`） | ジェネレーターの Inspector で、座標の入力（`point` / `points` / `point_list` / `rectangle`）の「キャンバスで編集」 | 対象ジェネレーターの座標の入力だけに反応する。入力を掴んでドラッグで移動（POINT は向きを保つ）、POINT の向きハンドルで向きを変更、矩形は角・回転ハンドル・内側のドラッグで変形・回転・平行移動、POINTS の点は右クリックで削除。空いた所の左押下で `inputKey` の入力を置き直す（POINT は押した位置に置きドラッグで向き、POINTS は点を追加、矩形はドラッグで描き直し）。パンは中ボタン。重なったウェイポイント・アノテーション・属性カードは選択も移動もしない（右クリックメニューも開かない）。入力の値はライブの `pluginInteractionData` だけを変え、保存値（`generator_params.interaction_data`）に入るのは Inspector の再生成のとき。ドラッグ中の Esc・ポインタの喪失はドラッグ開始前の値へ戻す。他のジェネレーターの入力・基準位置のマーカーは描かない | ジェネレーターの Inspector のまま（`nodes` 選択を保つ）。編集中の入力を枠で示し、保存値と違う入力に「未適用」を出す。基準位置の欄は出さない | 「完了」ボタン / `V` キー / 他ツール切替 / Esc（ドラッグ中は Tier 3 で開始前の値へ戻し、それ以外は Tier 5 を飛ばして Tier 6。ジェネレーターは選んだまま）/ 選択が対象ジェネレーター 1 つでなくなる・ジェネレーターが消える（ストアの購読で検知） |
| **`element_paste`** | `field`: コピー対象 (`x`\|`y`\|`z`\|`yaw`)<br>`value`: コピー値<br>`coordSystem`: 座標系<br>`previewNodeId`: ホバー中ノードID | Inspector で要素コピーボタン押下 | ノードホバーで適用プレビュー表示、クリックで個別適用 | 貼り付け対象ノードの Inspector | 完了 / クリア操作 / Esc（貼り付け先を選んでいれば Tier 5 でその選択を外すだけ。もう一度押すと Tier 6）。ステータスバーは貼り付け先を選んでいるあいだも「要素コピー中」を出し、Esc の案内は「選択を解除」 |
| **`measure`** | なし | `M` キー / TOOLS メジャーアイコンクリック | 2点クリックまたは2オブジェクトクリックで実寸距離[m]を計測、リアルタイム距離バッジ描画、アノテーション保存フラグ | 現在の選択に応じた表示 / 上部バナー | `V` キー / 完了 / Esc（1 点目を置いたあとは Tier 3 で取り消し、それ以外は Tier 6）。ステータスバーは「距離計測」 |
| **`geo_map_align`** | なし（`activeTool` は `geo_align`） | レイヤーパネルの Geo Base Map カードの「Align on canvas」 | 左ドラッグで背景地図を平行移動、Shift+左ドラッグで地図の原点まわりに回転（ドラッグ全体が Undo 1 回）。ウェイポイント等の選択・編集は受け付けない。地図の原点位置にマーカーを描画 | 現在の選択に応じた表示 | 「Done aligning」 / `V` キー / 他ツール切替 / Esc（ドラッグ中は Tier 3 で開始前の位置へ復元、その後 Tier 6） |
| **`map_clip_edit`** | `layerId`: 使用領域を編集するマップレイヤーID（`activeTool` は `map_clip`） | レイヤーパネルのマップカード「Use Area」の「Draw on canvas」 | 空いた所を左ドラッグで使用領域を矩形で描画（既存の領域は置き換え）、Shift+左ドラッグで領域を追加、領域の 8 つのハンドルで大きさを変更（ドラッグ全体が Undo 1 回。クリックのみは何もしない）。対象マップは領域で切り抜かず全体を表示し、領域を半透明の枠で示す。ウェイポイント等の選択・編集は受け付けない | 現在の選択に応じた表示 | 「Done drawing」 / Use Area をオフ / `V` キー / 他ツール切替 / Esc（ドラッグ中は Tier 3 で開始前の領域へ復元、その後 Tier 6） |

#### `generator_input_edit` のキー操作・Undo・再生成

- **キー操作**: 対象ジェネレーターは編集の対象として選んだままにするので、選択に効くキー（`Delete` / `Backspace`、`Ctrl+X` / `Ctrl+V` / `Ctrl+D`）とメニューの「切り取り」「貼り付け」「複製」「選択項目の削除」はモード中は効かない。
- **Undo / Redo**: 入力（`pluginInteractionData`）はプロジェクトの履歴に入らない。そのためモード中の `undo` / `redo`（ショートカット・メニューとも）は、入力編集だけの履歴（`pluginSlice.generatorInputUndo` / `generatorInputRedo`）を戻す・やり直す。キャンバスのドラッグ 1 回、または Inspector で 1 つの入力へ続けて打った値（間にドラッグを挟むまで）が 1 段。モードに入る・抜けるときに空にする（同じジェネレーターの別の入力へ切り替えるときは続ける）。プロジェクトの履歴を戻すと、まだ再生成していない入力が保存値で上書きされうるため、モード中は戻さない。
- **完了とキャンセル**: キャンバス上部のバナー（`GeneratorInputEditOverlay`）と Inspector の「完了」、`Esc`（Tier 6）は入力を残して抜ける。バナーの「キャンセル」（`cancelGeneratorInputEdit`）は、モードに入ったときの入力（`generatorInputEditOrigin`。Undo と同じく別の入力への切り替えでは取り直さない）に戻してから抜ける。
- **カーソルと他のオブジェクト**: カーソルはポインタの下の入力で決まる（点・矩形の中は `move`、向き・回転のハンドルは `grab`、矩形の角は画面上の対角線に沿ったリサイズ、何もない所は置き直しの `crosshair`）。React の再描画を避けるため、キャンバスの要素の `style.cursor` へ直接設定し、モードを抜けると外す。アノテーションのレイヤーはモード中 `interactiveChildren=false` にし、反応もポインタのカーソルも出さない。
- **抜けたあとの入力**: `select` へ戻っても `pluginInteractionData` は消さない（Inspector の再生成で使う）。別のノードを選ぶと Inspector が保存値を読み直す。
- **再生成**: 座標の入力が保存値と違う値で再生成したときは、ジェネレーターの `base_pose` を外し、基準位置を新しい出力の中心に戻す（一括移動で付いた基準位置は、置き直した出力にはもう合わないため）。同じ入力で再生成したときは保つ。

### 3.2 モード遷移の 4フェーズ同期ライフサイクルパイプライン

すべてのモード変更は、単一のチョークポイント `useAppStore.getState().transitionToMode(transition)` を通過し、以下の4フェーズを決定論的順序で実行します：

```mermaid
sequenceDiagram
    autonumber
    participant Caller as 呼出元 (UI / Shortcut / Plugin / Project)
    participant Store as interactionSlice (transitionToMode)
    participant Handlers as Canvas / Gesture Handlers
    participant Listeners as Mode Transition Listeners
    participant State as Zustand AppState

    Caller->>Store: transitionToMode(targetMode)
    
    rect rgb(240, 248, 255)
    note over Store: 【Phase 1: Guard / Validation】<br>遷移の妥当性検証・同一モードへの冗長遷移判定
    end

    rect rgb(255, 240, 240)
    note over Store,Handlers: 【Phase 2: OnExit (旧モード終了・過渡破棄)】<br>① abortCanvasGestures() で過渡ジェスチャー（ドラッグ・描画等）を強制ロールバック<br>② 登録された onExit(currentMode, nextMode) リスナーを同期呼出<br>③ スナップ入力バッファ等のモード一時状態をクリア
    end

    rect rgb(240, 255, 240)
    note over Store,State: 【Phase 3: State Mutation (状態の同期更新)】<br>① appMode を normalizedMode に更新<br>② selection の整合性検証・非互換ドメイン自動クリア<br>③ レガシー互換フラグ (activeTool, isMapEditMode 等) を同期更新
    end

    rect rgb(255, 255, 240)
    note over Store,Listeners: 【Phase 4: OnEnter (新モード開始・初期化)】<br>① 新モード固有UI初期化 (例: activateTab('inspector'))<br>② 登録された onEnter(newMode, prevMode) リスナーを同期呼出
    end

    Store-->>Caller: 遷移完了
```

### 3.3 同期ライフサイクル購読機構 (`subscribeModeTransition`)

React の `useEffect` はブラウザ描画後の非同期実行であるため、モード切替瞬間の同期的クリーンアップには不適です。
描画エンジン（PixiJS）や特定コンポーネントがモード遷移を同期的かつ決定論的に捕捉できるよう、`interactionSlice` は `subscribeModeTransition` を提供します：

```typescript
const unsubscribe = useAppStore.getState().subscribeModeTransition({
  onExit: (currentMode, targetMode) => {
    // 旧モードの即時リソース解放・クリーンアップ
  },
  onEnter: (newMode, previousMode) => {
    // 新モードの即時セットアップ
  },
});
```

---

## 4. 選択権限モデルと Inspector 決定論的解決 (Selection Model)

### 4.1 `ActiveSelection` による排他的単一真実源

項目の選択（ノード・アノテーション・レイヤー）で Inspector タブへ切り替えるかどうかは、`uiSlice.autoFocusInspector`（既定オン、localStorage に保存）で決まる。オフのときは、選択してもパネルは今のタブのまま（選択自体は変わる）。ツリーの行の右クリックは、まだ選んでいない行を選ぶが、設定にかかわらず Inspector へは切り替えない（`setSelection(selection, { focusInspector: false })`。切り替えると、行と同じカラムのパネルが隠れて右クリックメニューが消えるため）。切り替えは `activateTab('inspector')` で行い、Inspector がすでに画面に出ているとき（別カラムに置いている場合を含む）は何もしないため、他のカラムのタブは動かない。Inspector が空のとき（`PropertiesPanel` の「No item selected.」）に切り替えのトグルを置く。ツールのモード（`generator_add` / `annotation_edit` / `custom_layer_edit`）は Inspector で操作するため、設定にかかわらず Inspector を強制する。

右ペインの Inspector やキャンバス上の選択ハイライトは、`interactionSlice.ts` の `selection: ActiveSelection` を単一の真実源とします。

```typescript
export type ActiveSelection =
  | { type: 'none' }
  | { type: 'nodes'; ids: string[] }
  | { type: 'annotations'; ids: string[] }
  | { type: 'layers'; ids: string[]; selectedObjectId: string | null };
```

- **`layers`**: レイヤーツリーの項目（マップインスタンス・カスタムレイヤー・グループ。混在できる）の複数選択です。`selectedObjectId` は、手描きレイヤーを 1 つだけ選んでいるときに編集中のベクターオブジェクトを指します。マップでもグループでもない ID を 1 つだけ選んだ場合（新規プラグインレイヤーの `'new'`）は、カスタムレイヤーとして扱います（`utils/layerSelection.ts` の `selectedCustomLayerId` / `layerItemKind`）。
- **Select への遷移と選択**: `custom_layer_edit`（ベクター編集）から `select` へ戻るときだけ、そのレイヤーの選択を外します。すでに `select` のままレイヤーを選んだ場合（Inspector が手描きレイヤー用にツールを Select へ切り替える場合を含む）は選択を保ちます。`waypoint_add` への遷移は `layers` / `annotations` の選択を外します。
- **相互排他律**: `nodes` を選択した瞬間に `selectedAnnotationIds` や `layers` の選択は自動的にクリアされます。同様に、`annotations` を選択した瞬間は `selectedNodeIds` が空配列になります。
- **履歴（Undo / Redo）の統合**: `pushHistorySnapshot()` は `selection` の状態をスナップショットに保存します。Undo または Redo を実行すると、変更されたオブジェクトだけでなく**その瞬間の選択状態（`selection`）も原子的かつ完全に復元**されます。

### 4.2 Inspector の決定論的ルーティング (Deterministic Inspector Resolution)

右ペインの Inspector は、優先順位に基づいて決定論的に描画コンポーネントを決定します。

```mermaid
graph TD
    Start[Inspector 描画要求] --> CheckMode{プライマリモードが<br>特定Inspectorを要求するか?}
    CheckMode -->|generator_add| PluginInspector[プラグイン・ジェネレータ設定パネル]
    CheckMode -->|custom_layer_edit| LayerEditInspector[カスタムレイヤー描画プロパティ]
    CheckMode -->|annotation_edit| AnnotEditInspector[アノテーション編集プロパティ]
    CheckMode -->|いいえ (select / waypoint_add)| CheckSelection{ActiveSelection.type}

    CheckSelection -->|"layers (1 つ: マップ / 手描き / プラグイン / グループ、複数: まとめ)"| LayerInspector[レイヤー Inspector<br>MapLayerInspector / CustomLayerInspector /<br>LayerGroupInspector / LayerMultiInspector]
    CheckSelection -->|annotations| AnnotInspector[アノテーション Inspector]
    CheckSelection -->|nodes (単一または複数)| NodeInspector[ウェイポイント / グループノード Inspector]
    CheckSelection -->|none| ProjectInspector[プロジェクト設定 / 未選択表示]
```

この決定論的パイプラインにより、複数の要素が同時に Inspector の表示権を奪い合う競合（Race Condition）を完全に排除しています。

**基準位置のマーカー**: Inspector がウェイポイントのグループ／ジェネレーター（`nodes` 選択の先頭がそれで、残りがすべてその子孫）か、アノテーションのグループ（`annotations` 選択が 1 つでグループ）を表示しているあいだだけ、キャンバスにその基準位置のマーカー（`BasePoseMarkerLayer`）を描きます。判定は `basePoseTarget`（`stores/groupMove.ts`）の 1 か所で、`generator_add` / `custom_layer_edit` / `annotation_edit` のように専用の Inspector を出すモード、ジェネレーターの入力を編集する `generator_input_edit`（キャンバスで動かすのは入力で、基準位置ではない）、パイプラインの出力（`PipelineInspector`）では描きません。

---

## 5. 階層型エスケープ・パイプライン (Tier 1〜Tier 7 Cancellation Ladder)

Escape キーが押下された際、単一のグローバルディスパッチャ `handleGlobalEscape()` が実行されます。
このパイプラインは、**「局所性（Locality）が最も高い（破壊的影響が最小で、可逆性の高い）状態から順に取り消す」** という数学的順序律に従います。

$$\text{Tier 1} \to \text{Tier 2} \to \text{Tier 3} \to \text{Tier 4} \to \text{Tier 5} \to \text{Tier 6} \to \text{Tier 7}$$

### 5.1 階層型エスケープ決定フローチャート (Mermaid)

```mermaid
flowchart TD
    Start(["[Esc] キー押下"]) --> CheckTier1{"Tier 1: 最前面モーダルが<br>開いているか？<br>(modalStack.length > 0)"}
    
    CheckTier1 -- Yes --> ActionTier1["最前面のモーダルを閉じる<br>(popModal)<br>※初回Welcomeは保護"]
    ActionTier1 --> End(["処理完了 (消費)"])
    
    CheckTier1 -- No --> CheckTier2{"Tier 2: 入力欄にフォーカスが<br>あるか？<br>(input, textarea, contentEditable)"}
    CheckTier2 -- Yes --> ActionTier2["フォーカスを解除 (blur)<br>入力内容を確定してキャンバスへ復帰"]
    ActionTier2 --> End
    
    CheckTier2 -- No --> CheckTier3{"Tier 3: キャンバス過渡対話中か？<br>(ドラッグ移動, Yaw回転, 矩形選択, 描画)"}
    CheckTier3 -- Yes --> ActionTier3["ジェスチャーを即座に中断 (Abort)<br>・ノードをドラッグ開始前座標へロールバック<br>・履歴ドラフトトランザクションを破棄<br>・選択矩形枠や仮ノードを削除"]
    ActionTier3 --> End
    
    CheckTier3 -- No --> CheckTier4{"Tier 4: スナップ入力中・拘束中か？<br>(snapInput != '' または 軸拘束有効)"}
    CheckTier4 -- Yes --> ActionTier4["① 数値入力文字列をクリア<br>② (次のEscで) 軸拘束・ロックを解除"]
    ActionTier4 --> End
    
    CheckTier4 -- No --> CheckTier5{"Tier 5: オブジェクト選択中か？<br>(selection.type != 'none')"}
    CheckTier5 -- Yes --> ActionTier5["選択を全解除<br>(setSelection({ type: 'none' }))<br>右ペインを ProjectPropertiesPanel へ復帰"]
    ActionTier5 --> End
    
    CheckTier5 -- No --> CheckTier6{"Tier 6: 特殊モード中か？<br>(appMode.mode != 'select')"}
    CheckTier6 -- Yes --> ActionTier6["モードを解除して通常選択へ復帰<br>(transitionToMode({ mode: 'select' }))"]
    ActionTier6 --> End
    
    CheckTier6 -- No --> ActionTier7["Tier 7: 完全アイドル状態<br>何もしない (No-op / false 返却)"]
    ActionTier7 --> End
```

### 5.2 各 Tier の詳細仕様と責任範囲

1. **Tier 1: 最前面モーダル（Modal Stack Top）**
   - 判定: `modalStack.length > 0` または各モーダルの開閉フラグが true。
   - 動作: 最前面のモーダル1つのみをスタックからポップ（`popModal()`）して閉じます。共通 `Modal` コンポーネント側も、開いているインスタンスの積み順を持ち、最前面の 1 つだけが `onClose` します（重ねたモーダルが 1 回の Escape で全部閉じることはありません）。
   - 例外: 初回起動時の Welcome モーダル（`isInitialLaunch: true`）は Escape では閉じず、処理を終了（`return true`）します。
2. **Tier 2: DOM テキストフォーカス（DOM Text Editing Focus）**
   - 判定: `document.activeElement` が `<input>`, `<textarea>`, `<select>`, または `isContentEditable`。
   - 動作: `activeElement.blur()` を実行してテキスト編集モードを抜け、キャンバスへ操作権を戻します。入力中の値は確定（Commit）されます。
3. **Tier 3: キャンバス過渡ジェスチャー（Canvas Transient Gestures Abort）**
   - 判定: `registerCanvasAbortHandler` で登録された過渡ハンドラがアクティブ（ドラッグ中、回転中、矩形選択中、図形描画中など）。
   - 動作: 最新のハンドラから逆順（LIFO）で呼出し。`useHistoryGesture` のジェスチャーは、開始前の状態へ `cancelHistoryTransaction` で戻し、そのトランザクションの履歴を破棄します。
4. **Tier 4: スナップ・精密数値入力拘束（Snapping & Precision Input Constraints）**
   - 判定: `appMode.mode === 'waypoint_add'` において、精密距離入力文字列 `snapInput` が存在するか、または軸拘束（`forcedAxis` / `forcedSign` / `lockedWaypointId`）が有効。
   - 動作: `snapInput` があればまず数値をクリア（`''`）します。数値が空で拘束があれば拘束を解除します。2段階で段階的にクリアされます。
5. **Tier 5: オブジェクト選択解除（Mutually Exclusive Selection Clear）**
   - 判定: `selection.type !== 'none'`。
   - 動作: `setSelection({ type: 'none' })` を呼び出し、ノードやアノテーションの選択を全解除します。
   - 例外: 選択が編集の対象を兼ねるモードでは、選択を外さずに次の Tier へ進みます。`custom_layer_edit` は選んだ図形の選択だけを外し（レイヤーは選んだまま）、`generator_input_edit` は何も外しません（Tier 6 でモードを抜け、ジェネレーターは選んだまま）。
6. **Tier 6: 特殊対話モードからの脱出（Mode Exit to Select）**
   - 判定: `appMode.mode !== 'select'`。
   - 動作: `transitionToMode({ mode: 'select' })` を呼び出し、安全にデフォルトの選択ツールモードへ復帰します。
7. **Tier 7: 完全アイドル（Idle No-op）**
   - 判定: 上記の全条件に該当しない（モーダルなし、フォーカスなし、ジェスチャーなし、数値入力なし、選択なし、すでに `select` モード）。
   - 動作: 何もしません（`return false`）。OSやブラウザのデフォルト挙動を妨げません。

---

## 6. 状態遷移図とマトリクス (State Transition Diagram & Matrix)

### 6.1 8大プライマリ対話モードの遷移と相互関係図 (Primary Tool Modes)

アプリケーションに存在する11の排他的な第一級ツールモードと、その切り替えトリガー・脱出条件です。

```mermaid
stateDiagram-v2
    [*] --> SelectMode : アプリ起動

    note right of SelectMode
        デフォルト状態
        ・ノード選択 / 一括ドラッグ移動
        ・Shift+ドラッグ矩形選択 (Marquee)
        ・余白ドラッグでマップスクロール (Pan)
    end note

    note right of WaypointAddMode
        [P] ウェイポイント連続配置
        ・直前ノードからの自動スナップ
        ・精密距離数値入力 (0-9)
    end note

    note right of GeneratorAddMode
        プラグインによる生成ノード配置
        ・パラメータ設定パネル表示
    end note

    note right of AnnotationEditMode
        ベクターアノテーション編集
        ・点 / 線 / 矩形 / 円の描画・変形
    end note

    note right of CustomLayerEditMode
        マップ占有グリッドのラスタ編集
        ・矩形 / 円 / 線 / フリーハンド描画
    end note

    note right of ExportRegionEditMode
        エクスポート矩形領域の編集
        ・バウンディングボックスの四隅変形
    end note

    note right of GeneratorInputEditMode
        生成済みジェネレーターの入力をキャンバスで編集
        ・POINT / POINTS / 矩形の移動・向き・置き直し
        ・他のウェイポイント等には反応しない
    end note

    note right of ElementPasteMode
        座標要素 (X/Y/Yaw) の個別貼り付け待機
    end note

    SelectMode --> WaypointAddMode : [P] キー / ツールバー [+] アイコン
    WaypointAddMode --> SelectMode : [V] キー / Esc (Tier 6)

    SelectMode --> GeneratorAddMode : プラグインリストから起動
    GeneratorAddMode --> SelectMode : [V] キー / Esc (Tier 6) / 配置完了

    SelectMode --> AnnotationEditMode : アノテーションツール選択
    AnnotationEditMode --> SelectMode : 完了ボタン / [V] キー / Esc (Tier 6)

    SelectMode --> CustomLayerEditMode : カスタムレイヤー編集開始
    CustomLayerEditMode --> SelectMode : 完了ボタン / [V] キー / Esc (Tier 6)

    SelectMode --> ExportRegionEditMode : エクスポート領域ツール選択
    ExportRegionEditMode --> SelectMode : [V] キー / Esc (Tier 6)

    SelectMode --> GeneratorInputEditMode : Inspector の「キャンバスで編集」
    GeneratorInputEditMode --> SelectMode : 完了ボタン / [V] キー / Esc (Tier 6) / 選択の変更

    SelectMode --> ElementPasteMode : 右クリックメニュー「要素をコピー」
    ElementPasteMode --> SelectMode : 貼り付け完了 / Esc (Tier 6)
```

### 6.2 詳細過渡対話ステートチャート (Detailed Transient Gestures)

各モード内部における、ポインタのドラッグやジェスチャーによる短命な過渡状態の遷移です。

```mermaid
stateDiagram-v2
    [*] --> SelectMode

    state SelectMode {
        [*] --> SelectIdle
        SelectIdle --> Panning : Middle Drag / Void Drag
        Panning --> SelectIdle : Pointer Up
        SelectIdle --> DraggingNodes : Left Drag on Node
        DraggingNodes --> SelectIdle : Pointer Up (Commit) / Esc (Rollback)
        note right of DraggingNodes
            選択がグループ／ジェネレーターの中身全体なら
            グループの一括移動（基準位置・入力も動く）。
            Esc は開始前の状態へ戻す
        end note
        SelectIdle --> RotatingYaw : Drag Yaw Handle
        RotatingYaw --> SelectIdle : Pointer Up (Commit) / Esc (Rollback)
        SelectIdle --> MarqueeSelecting : Shift + Left Drag
        MarqueeSelecting --> SelectIdle : Pointer Up (Select Hit Nodes) / Esc (Abort)
    }

    state WaypointAddMode {
        [*] --> SnappingIdle
        SnappingIdle --> SettingYaw : Left Click (Add Node)
        SettingYaw --> SnappingIdle : Pointer Up (Commit) / Esc (Delete Node)
        SnappingIdle --> PrecisionInput : Type Number / Arrow Key
        PrecisionInput --> SnappingIdle : Enter (Commit) / Esc (Clear Input)
    }

    state AnnotationEditMode {
        [*] --> AnnotIdle
        AnnotIdle --> DrawingAnnot : Left Drag
        DrawingAnnot --> AnnotIdle : Pointer Up (Create) / Esc (Abort)
    }

    state CustomLayerEditMode {
        [*] --> RasterIdle
        RasterIdle --> PaintingRaster : Left Drag
        PaintingRaster --> RasterIdle : Pointer Up (Rasterize) / Esc (Abort)
    }

    state GeneratorAddMode {
        [*] --> GenIdle
        GenIdle --> SettingGenYaw : Left Click (Add Generator)
        SettingGenYaw --> GenIdle : Pointer Up (Commit) / Esc (Delete Gen)
    }

    state ElementPasteMode {
        [*] --> PasteHover
        PasteHover --> PasteHover : Left Click on Node (Apply Value)
    }

    state ExportRegionEditMode {
        [*] --> RegionIdle
        RegionIdle --> DrawingRegion : Left Drag
        DrawingRegion --> RegionIdle : Pointer Up (Create) / Esc (Abort)
        RegionIdle --> ResizingRegion : Drag Corner Handle
        ResizingRegion --> RegionIdle : Pointer Up (Commit) / Esc (Abort)
    }

    state GeneratorInputEditMode {
        [*] --> InputIdle
        InputIdle --> DraggingInput : Left Drag on an Input (move / turn / resize / rotate)
        InputIdle --> PlacingInput : Left Press on Empty Space (place again / add / draw)
        DraggingInput --> InputIdle : Pointer Up (Commit, one input-undo step) / Esc (Abort: value before the drag)
        PlacingInput --> InputIdle : Pointer Up (Commit, one input-undo step) / Esc (Abort: value before the drag)
    }

    SelectMode --> WaypointAddMode : Press 'P' / Click Add Tool
    WaypointAddMode --> SelectMode : Press 'V' / Esc (Tier 6)
    SelectMode --> GeneratorAddMode : Click Add Generator / Select Plugin
    GeneratorAddMode --> SelectMode : Press 'V' / Esc (Tier 6)
    SelectMode --> AnnotationEditMode : Activate Annotation Tool
    AnnotationEditMode --> SelectMode : Switch Tool / Esc (Tier 6)
    SelectMode --> CustomLayerEditMode : Edit Custom Layer
    CustomLayerEditMode --> SelectMode : Switch Tool / Esc (Tier 6)
    SelectMode --> ExportRegionEditMode : Click Export Region Tool
    ExportRegionEditMode --> SelectMode : Switch Tool / Esc (Tier 6)
    SelectMode --> GeneratorInputEditMode : Edit an Input on Canvas (Inspector)
    GeneratorInputEditMode --> SelectMode : Done / Esc (Tier 6) / Selection Changed
    SelectMode --> ElementPasteMode : Copy Element (X/Y/Yaw)
    ElementPasteMode --> SelectMode : Esc (Tier 6) / Done
```

### 6.3 状態遷移マトリクス (State Transition Matrix)

| 現在のモード (`appMode`) | トリガーイベント | 遷移先モード (`appMode`) | 副次アクション・副作用 |
|---|---|---|---|
| 任意 | モーダルオープン (`pushModal`) | （モード維持） | 最前面モーダル表示、ショートカット・キャンバス対話遮断 |
| 任意 | 入力欄クリック | （モード維持） | DOM フォーカス、キー入力をローカル専有 |
| **`select`** | `P` キー押下 | **`waypoint_add`** | スナップ拘束を初期化、`activeTool = 'add_point'` |
| **`select`** | プラグイン配置要求 | **`generator_add`** | `activePluginId` 設定、Inspector タブへ切替 |
| **`select`** | アノテーションツール選択 | **`annotation_edit`** | `subTool` 設定、アノテーション Inspector へ切替 |
| **`select`** | カスタムレイヤー編集要求 | **`custom_layer_edit`**| レイヤーID設定、`isMapEditMode = true` |
| **`select`** | エクスポート矩形ツール選択 | **`export_region_edit`**| `activeTool = 'add_export_region'` |
| **`select`** | ジェネレーターの Inspector で「キャンバスで編集」 | **`generator_input_edit`**| `nodeId` / `inputKey` 設定、ジェネレーターだけを選択、`activeTool = 'generator_input'`、入力編集の履歴を空に |
| **`select`** | 要素コピー（X/Y/Yaw等） | **`element_paste`** | `elementCopyState` 格納、貼り付け待機 |
| **`waypoint_add`** | `V` キー押下 / 配置完了 | **`select`** | `activeTool = 'select'`、スナップ入力破棄 |
| **`generator_add`** | 配置完了 / `V` キー押下 | **`select`** | `activeTool = 'select'`、配置ノードを選択状態に設定 |
| **`annotation_edit`** | 完了ボタン / ツール切替 (`V` 等) | **`select`** | `isAnnotationEditMode = false`、アノテーション選択維持 |
| **`custom_layer_edit`**| 完了ボタン / ツール切替 (`V` 等) | **`select`** | `isMapEditMode = false`、ラスター画像確定 |
| **`export_region_edit`**| 完了 / ツール切替 (`V` 等) | **`select`** | `activeTool = 'select'`、矩形領域確定 |
| **`generator_input_edit`**| 完了ボタン / `V` キー / 選択の変更 / ジェネレーターの削除 | **`select`** | 編集した入力（`pluginInteractionData`）を残す、入力編集の履歴を空に、ジェネレーターの選択を維持（選択の変更時はその選択） |
| **`element_paste`** | 完了 / クリア操作 | **`select`** | `elementCopyState = null` |
| 非 `select` モード | Escape (Tier 6 到達時) | **`select`** | モードを `select` に復帰、過渡状態破棄 |

---

## 7. システム不変条件カタログ (System Invariants Catalog)

システム全体の整合性・信頼性を保つため、以下の5大不変条件がアーキテクチャ全体に義務付けられています。

### 7.1 モード完全排他不変条件 (Mode Mutual Exclusivity Invariant)
- **定義**: いかなる瞬間においても、`AppModeState` に定義された11のプライマリモードのうち2つ以上が同時にアクティブになってはならない。
- **強制手法**: Discriminated Union 型による型レベル保証、および `transitionToMode` による原子的切替。旧ブール値フラグ（`isMapEditMode`, `isAnnotationEditMode` 等）を直接変更してモードを並立させることは禁止。

### 7.2 選択単一真実源不変条件 (Selection Single Authority Invariant)
- **定義**: 右ペインの Inspector 表示権および主たる選択対象（`selection: ActiveSelection`）は、ノード、アノテーション、レイヤーのうち常に1つのドメインのみに属さなければならない。
- **強制手法**: `setSelection` 呼出による他ドメイン選択IDの自動クリア。複数ドメインのオブジェクトを同時に選択状態にすることはアーキテクチャ違反。

### 7.2.1 抑制・非表示のウェイポイントの選択可否 (Suppressed / Hidden Pickability)
- **定義**: キャンバスで選べるかどうか（クリック・Shift+ドラッグの矩形選択・`Ctrl+A` の全選択）は `isWaypointCanvasSelectable`（`src/utils/waypointFlags.ts`）だけで決める。
  - 非表示のウェイポイントは描かないので選べない。`View > Highlight Suppressed / Hidden Waypoints` がオンのあいだだけ、描いて選べる。
  - 抑制したウェイポイントは、`View > Allow Selecting Suppressed Waypoints` がオンのときだけ選べる。オフにした時点で、選択中の抑制済みのノードを選択から外す。
  - ツリーではいつでも選べる（プロパティの編集や抑制の解除のため）。抑制・非表示を切り替える操作そのものは選択を変えない。
- **強制手法**: 選べないマーカーは `eventMode="none"` で描き、ポインタは下の背景に届く。矩形選択と全選択は `waypointCanvasSelectableTest` で絞る。

### 7.3 過渡ジェスチャーの原子的ロールバックとポインタ喪失保護不変条件 (Gesture Atomicity & Pointer Loss Protection Invariant)
- **定義**: ポインタ押下から離脱までの物理的ジェスチャー（ドラッグ、回転、描画等）は、離脱（PointerUp）の瞬間まで未確定（Uncommitted）とし、中断（Escape等）やポインタ喪失（`pointercancel`, `lostpointercapture`, ウィンドウフォーカス喪失 `blur`）が発生した場合は必ず操作直前の状態へ完全ロールバックしなければならない（`useHistoryGesture` が `cancelHistoryTransaction` で行う）。
- **強制手法**: `registerCanvasAbortHandler` へのアボート処理登録義務、キャンバスコンテナにおける `pointercancel` / `lostpointercapture` / `window.blur` リスナーの常時監視、および中断時の履歴ドラフト破棄。

### 7.4 単一トランジションチョークポイント不変条件 (Unified Transition Choke Point Invariant)
- **定義**: ショートカット、ツールバー、メニュー、プラグイン対話、Escapeキー、Undo/Redo、プロジェクト読込・リセットを含むすべての状態・モード変更要求は、例外なく単一のチョークポイント（`transitionToMode` または `abortCanvasGestures`）を通過しなければならない。
- **強制手法**: `transitionToMode` の OnExit フェーズにおける過渡ジェスチャー自動アボート、`projectSlice` および `historySlice` での `abortCanvasGestures` 同期実行、直接の `set({ appMode: ... })` 代入の禁止。

### 7.5 エスケープ局所性順序不変条件 (Escape Locality Ladder Invariant)
- **定義**: Escape キー入力は、常に「局所性が高く、可逆的で、破壊的影響が最小の状態」から段階的に取り消されなければならず、上位スコープ（モードやプロジェクト）を誤って巻き込んではならない。
- **強制手法**: 単一の `handleGlobalEscape()` ディスパッチャによる厳格な Tier 1〜Tier 7 評価順序。各コンポーネントが勝手に Escape イベントを `stopPropagation()` してパイプラインを破壊することを禁止。

---

## 8. ウェイポイント操作の体系的整理 (Waypoint Manipulation Model)

ウェイポイントの生成・選択・編集・削除は、CADツールにおける「空間的直感操作」と「構造的・決定論的コマンド」の調和に基づいて設計されています。

### 8.1 モード依存の空間対話 vs 普遍的名詞-動詞コマンド

CADやグラフィックツールには歴史的に2つの操作パラダイムが存在します。本ツールはこれらを明確に分離・統合しています。

1. **空間対話モデル（モーダル / 動詞-名詞）**:
   - `waypoint_add` モード（`P` キー）においてアクティブになります。
   - 「ウェイポイントを配置する」という動詞を前提とし、キャンバス上を連続クリック・ドラッグ（Yaw角設定）・数字キー入力（スナップ精密距離）で次々と座標を配置していきます。
   - 直前ノードからの自動スナップ補助線や距離バブルが表示され、ルートを素早く直感的に連続敷設する際の認知負荷を最小化します。
2. **普遍的名詞-動詞コマンド（非モーダル / 名詞-動詞）**:
   - `select` モード（`V` キー）を基底とします。
   - 「まず操作対象ノードを選択（名詞）」し、その後に「移動」「Yaw回転」「削除（Deleteキー）」「プロパティ変更（右ペイン）」などの動詞を実行する業界標準のモデルです。
   - 意図せぬ副作用を防ぎ、複数ノードの一括操作やプロパティの精密数値編集を保証します。

### 8.2 空間追加（Spatial Add）とツリー直接追加（Tree Add）の二重経路

ウェイポイントの追加には、ユーザーの意図に応じた2つの直交経路が用意されています。

```
[経路A: 空間追加 (Spatial Add)]
キャンバス上で幾何学的に位置・角度を決めたい場合:
[P] キー ──> WaypointAddMode ──> クリック/ドラッグで座標・Yaw決定 ──> 連続配置 ──> [V] / Esc

[経路B: ツリー直接追加 (Tree Add)]
ツリー階層構造の論理的位置に即座にノードを作りたい場合:
Objects ツリーで挿入バー (insertionTarget) 確認 ──> [+] ボタンクリック ──> 即座にノード生成 (モード維持)
```

- **空間追加（Spatial Add: `waypoint_add`）**: マップキャンバス上の幾何学的位置関係や経路スナップを視覚的に確認しながら直感的に配置。マウスドラッグで即座に向き角（Yaw）を決定でき、距離バブルと数字キー入力により精密寸法（例: `2.50 m`）でのオフセット配置が可能です。配置完了と同時に自動選択され、連続して次のノードを配置できます。
- **ツリー直接追加（Tree Add: 左ペイン `[+]` ボタン）**: 画面モードを `waypoint_add` に切り替えることなく、現在の挿入位置（点滅する青い挿入バー `insertionTarget`）に即座に新規ノードを1点生成します。座標は直前ノードのオフセットまたはデフォルト位置に設定され、ツリー階層構造の論理的組み立てや、後からインスペクタで座標を直接入力したい場合に最適です。

### 8.3 削除メカニズムと挿入境界の自動追従 (`mapInsertionTarget`)

ノード削除（`Delete` / `Backspace` キー、右クリックメニュー、またはツリーのゴミ箱アイコン）は、単一ノードだけでなく複数選択されたノード群を一括削除可能です。

削除処理における最大の技術的課題は、「ノードが消えた後に次のノードを追加する位置（`insertionTarget`）がどこになるか」です。本アーキテクチャでは、**ツリー変形時の挿入境界射影規約（不変条件 5.4）**に基づき、共通写像関数 `mapInsertionTarget`（`src/utils/treeUtils.ts`）によって挿入位置が安全に追従・射影されます：
1. 削除対象ノードが `insertionTarget` であった場合、その直前ノード（先行兄弟ノード）へ自動的に再配置されます。
2. 先行兄弟ノードが存在しない場合、親グループコンテナの先頭位置へ射影されます。
3. 削除は単一の履歴スナップショット（`pushHistorySnapshot`）として原子的トランザクションで記録されるため、`Ctrl+Z` で選択状態ごと完全に復元（Undo）可能です。

### 8.4 ウェイポイント・ライフサイクル状態図 (Waypoint Lifecycle)

ノードの生成から選択、移動、回転、プロパティ編集、そして削除に至る完全なライフサイクルです。

```mermaid
stateDiagram-v2
    [*] --> NonExistent : ノード未存在

    state "作成フェーズ (Creation)" as CreationPhase {
        state "空間追加 (Spatial Add: [P])" as SpatialAdd {
            [*] --> SnappingWait : スナップ補助線・距離バブル表示
            SnappingWait --> PrecisionInput : 数字キー (0-9) 入力
            PrecisionInput --> SnappingWait : Esc (入力クリア)
            PrecisionInput --> SettingYaw : Enter 押下
            SnappingWait --> SettingYaw : キャンバス左クリック
            state SettingYaw {
                [*] --> DraggingHeading : マウス移動でYaw向きを決定
                DraggingHeading --> [*] : Pointer Up (ノード生成確定)
                DraggingHeading --> AbortYaw : Esc (仮ノード削除 & 破棄)
            }
            AbortYaw --> SnappingWait
        }
        state "ツリー直接追加 (Tree Add)" as TreeAdd {
            [*] --> TreeDirectAdd : ツリーの [+] ボタン押下
            TreeDirectAdd --> [*] : 挿入バー位置へ即座に生成
        }
    }

    state "通常運用フェーズ (Manipulation in Select Mode)" as ManipulationPhase {
        state "非選択 (Unselected)" as ExistsUnselected
        state "選択中 (Selected)" as ExistsSelected {
            [*] --> SelectedIdle : Inspector に座標・属性表示
            SelectedIdle --> DraggingNode : ノード左ドラッグ
            DraggingNode --> SelectedIdle : Pointer Up (移動確定) / Esc (初期位置ロールバック)
            SelectedIdle --> RotatingYaw : Heading ハンドルドラッグ
            RotatingYaw --> SelectedIdle : Pointer Up (回転確定) / Esc (初期角度ロールバック)
            SelectedIdle --> EditingProperty : 右ペインで名前/座標の数値を編集
        }
        ExistsUnselected --> ExistsSelected : 左クリック / Shift+ドラッグ矩形選択
        ExistsSelected --> ExistsUnselected : 余白クリック / Esc (Tier 5)
    }

    state "削除フェーズ (Deletion)" as DeletionPhase {
        state "ノード破棄処理" as Deleting
    }

    NonExistent --> SpatialAdd : [P] キー押下
    NonExistent --> TreeAdd : [+] ボタン押下
    SpatialAdd --> ExistsSelected : 生成完了と同時に自動選択
    TreeAdd --> ExistsUnselected : 生成完了 (非選択)
    SpatialAdd --> NonExistent : Esc (Tier 6 / モード解除)

    ExistsSelected --> Deleting : [Delete] / [Backspace] 押下 / ゴミ箱クリック
    ExistsUnselected --> Deleting : ツリーのゴミ箱クリック
    Deleting --> NonExistent : ノード破棄 & 挿入バーが直前ノードへ自動追従 (mapInsertionTarget)
```

---

## 9. 画面レイアウトとUI表示対応マトリクス (UI Presentation Matrix)

### 9.1 画面レイアウトと各UI領域の表示責務マップ (UI Presentation Layout)

画面の5大構成要素（Top, Left, Center, Right, Bottom）が、現在の「モード」と「選択対象」に応じてどのように連携・表示を切り替えるかのマッピングです。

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

---

### 9.2 全状態 × 操作 × 各UI表示の完全対応マトリクス

現在のモード（`appMode`）および選択状態（`selection`）に応じて、画面の各構成要素が何を表示し、ポインタやキー入力にどう応答するかの完全な対応表です。

| プライマリモード (`appMode`) | 選択ドメイン (`selection`) | 中央キャンバス表示 (Canvas) | 左ペイン表示 (Objects/Layers) | 右ペイン表示 (Inspector) | 下部ステータスバー (StatusBar) | Escape 押下時の挙動 |
|---|---|---|---|---|---|---|
| **`select`** | `none` | ・通常カーソル (`default`)<br>・ノードは通常色<br>・背景ドラッグでマップパン | ・全ノード通常表示<br>・青い挿入バーのみ表示 | ・**`ProjectPropertiesPanel`**<br>（プロジェクトメタデータ、ロボット寸法設定等） | ・モード: `Select`<br>・選択: `None`<br>・カーソル座標表示 | 何もしない<br>(Tier 7: No-op) |
| **`select`** | `nodes` (1個) | ・ノードに選択枠表示<br>・Heading調整ハンドル表示<br>・ノードドラッグで移動 | ・該当ノード行が青くハイライト<br>・インライン名前変更可能 | ・**`PropertiesPanel` (単一ノード)**<br>（名前、X/Y/Z/Yaw数値入力、Anchor設定） | ・モード: `Select`<br>・選択: `Node: [名前]` | ノード選択を解除<br>(Tier 5 → `none`) |
| **`select`** | `nodes` (複数) | ・複数ノードが選択色<br>・一括ドラッグ移動可能<br>・バウンディングボックス | ・選択ノード行がすべてハイライト | ・**`PropertiesPanel` (複数ノード)**<br>（Transform とカスタムオプションの一括編集。共通の値は表示し、違う値は Mixed。Mixed でも入力・「すべて既定値に戻す」ができ、構造体は「値を入れて上書き」。グループ・ジェネレーターの中のウェイポイントも対象。属性のコピー／貼り付け） | ・モード: `Select`<br>・選択: `N nodes selected` | ノード選択を一括解除<br>(Tier 5 → `none`) |
| **`select`**<br>(Shiftドラッグ中) | (過渡状態) | ・クロスヘアカーソル<br>・**半透明青の選択矩形枠**を描画 | ・直前の選択状態を維持 | ・直前のインスペクタを維持 | ・モード: `Select (Marquee)` | 矩形選択を即座に破棄<br>(Tier 3 Abort) |
| **`waypoint_add`** | (配置待機中) | ・十字カーソル (`crosshair`)<br>・直前ノードからの**スナップ補助線**<br>・距離数値バブル (`2.50 m`) | ・ツリーの次挿入位置に**点滅する挿入バー**を表示 | ・直前のインスペクタまたは<br>`PropertiesPanel` | ・モード: `Add Waypoint`<br>・ヒント: `Click to place, Tab to cycle` | ①寸法入力クリア<br>②拘束解除<br>③`select`復帰 |
| **`waypoint_add`**<br>(Yaw設定中) | (過渡状態) | ・クリック地点に仮ノード表示<br>・マウス方向へ伸びる**向き矢印** | ・仮ノードがリスト末尾に一時表示 | ・配置中ノードの座標プレビュー | ・ヒント: `Release to confirm Yaw` | 仮ノードを削除し待機へ<br>(Tier 3 Abort) |
| **`annotation_edit`** | `none` or `annotations` | ・描画カーソル (`crosshair`)<br>・ベクター図形の頂点ハンドル<br>・ドラッグで図形ラバーバンド描画 | ・Layers タブが自動選択<br>・アノテーションツリーがアクティブ | ・**`AnnotationInspector`**<br>（図形タイプ、線幅、塗り色、頂点リスト） | ・モード: `Annotation Edit`<br>・サブツール: `Rect / Line / Point` | ①描画ジェスチャー破棄<br>②図形の選択解除（レイヤーは選んだまま）<br>③`select`復帰 |
| **`custom_layer_edit`**| `layers`（手描きレイヤー 1 つ） | ・ブラシカーソル（円/矩形）<br>・描画プレビューオーバーレイ | ・Layers タブが自動選択<br>・対象カスタムレイヤーが選択 | ・**`CustomLayerInspector`**<br>（FillValue: 0黒/255白、ブラシサイズ、消しゴム） | ・モード: `Custom Layer Edit`<br>・描画値: `Obstacle / Free` | ①描画ジェスチャー破棄<br>②選択解除<br>③`select`復帰 |
| **`generator_add`** | `none` or `nodes` | ・プラグインプレビュー点列のオーバーレイ描画 | ・Objects タブ表示 | ・**`PluginParamsPanel`**<br>（プラグイン引数入力UI、実行ボタン） | ・モード: `Generator Add`<br>・プラグイン名表示 | `select` モードへ復帰<br>(Tier 6) |
| **`generator_input_edit`** | `nodes`（対象ジェネレーター 1 つ） | ・対象ジェネレーターの座標の入力だけを描く（編集中の入力をはっきり、他の入力は薄く）<br>・POINT（と向きを持つ POINTS の点）に向きハンドル<br>・ウェイポイント・アノテーション・属性カードは押しても反応しない<br>・基準位置のマーカーは描かない | ・ジェネレーターの行を選択表示 | ・**`GeneratorNodePanel`**<br>（編集中の入力を枠で示し「完了」ボタン、保存値と違う入力に「未適用」、基準位置の欄は出さない） | ・モード: `ジェネレーターの入力を編集`<br>・ヒント: 入力のドラッグ／置き直し／右クリックで削除／中ボタンでパン | ①入力のドラッグ中ならドラッグ前の値へ戻す<br>②`select`復帰（ジェネレーターは選んだまま） |
| **`export_region_edit`**| (領域選択中) | ・エクスポート矩形領域のバウンディングボックスと四隅ハンドル | ・Layers タブのエクスポート領域リストがハイライト | ・エクスポート領域のプロパティ（出力解像度、範囲サイズ） | ・モード: `Export Region Edit` | 矩形変形中止 → `select` 復帰 |

---

## 10. ユーザーメンタルモデルとアクション決定フローチャート (User Mental Model & Action Flowchart)

ユーザーが自身の作業目的（ゴール）から、どのような操作・ショートカット・モードを選択すべきかを導く決定モデルです。

### 10.1 ユーザーメンタルモデルの4本柱

1. **空間直感操作（Direct Spatial Manipulation）**:
   - マップキャンバス上の視覚情報（マップ画像、ウェイポイント、軌道ライン、スナップ線）を見ながら、マウスやポインタで直接位置・角度を指定します。
2. **構造的編集（Structural Tree Manipulation）**:
   - 左ペインの階層ツリーにより、ルートの実行順序、グループ化、挿入位置（点滅する挿入バー）を論理的に整理します。
3. **パラメトリック編集（Parametric Inspection）**:
   - 右ペインのインスペクタにより、座標値（X, Y, Z, Yaw）やロボット寸法、カスタムメタデータをミリ単位・ミリラジアン単位で厳密に数値管理します。
4. **多層安全弁（Multi-tiered Safety Valve）**:
   - 操作中の過渡ジェスチャーは Escape（Tier 3）で直ちに初期位置へロールバック可能。確定後の操作も `Ctrl+Z`（Undo）で完全可逆的に巻き戻すことができます。

### 10.2 目的別ユーザーアクション決定フローチャート

```mermaid
flowchart TD
    UserGoal(["ユーザーの目的 (Goal)"]) --> Q1{"何を行いたいか？"}
    
    Q1 -->|"ウェイポイントを連続配置したい"| ActP["[P] キー押下 (WaypointAddMode)<br>・キャンバスクリックで位置指定<br>・ドラッグでYaw向き決定<br>・数字キーで精密距離指定<br>・完了時は [V] または [Esc]"]
    Q1 -->|"ツリーの特定位置に1点ノードを作りたい"| ActTree["左ペインの挿入バーを確認し<br>ツリーの [+] ボタンをクリック<br>(モード遷移なしで即座に生成)"]
    Q1 -->|"既存ノードの配置・向きを直したい"| ActMove["[V] キーで SelectMode<br>・ノードクリックで選択<br>・ドラッグで位置移動<br>・HeadingハンドルでYaw回転"]
    Q1 -->|"ノードの数値プロパティを編集したい"| ActProp["ノードを選択し<br>右ペイン Inspector (PropertiesPanel) で<br>X/Y/Z/Yaw や Anchor 設定を編集"]
    Q1 -->|"不要なノードを削除したい"| ActDel["ノードを選択して<br>[Delete] または [Backspace] 押下<br>(mapInsertionTarget により次挿入位置が自動追従)"]
    Q1 -->|"障害物描画やROIアノテーションを行いたい"| ActLayers["左ペインで Layers タブ選択<br>・カスタムレイヤー編集 (ブラシ/矩形)<br>・ベクターアノテーション編集 (点/線/矩形/円)"]
    Q1 -->|"直前の操作を取り消したい/中断したい"| ActCancel{"操作の段階"}
    
    ActCancel -->|"ドラッグ中・描画中"| EscAbort["[Esc] 押下 (Tier 3)<br>初期位置・状態へ即時ロールバック"]
    ActCancel -->|"確定後の操作を取り消し"| UndoRedo["[Ctrl+Z] (Undo) / [Ctrl+Shift+Z] (Redo)<br>状態および選択対象を復元"]
    ActCancel -->|"特殊モードや選択を抜けたい"| EscNormal["[Esc] 押下 (Tier 5/6)<br>選択解除 → 通常選択モードへ復帰"]
```

### 10.3 代表的ワークフローシナリオと状態遷移

1. **シナリオ A: 新規巡回ルートの連続作成**
   - ユーザーが `P` キーを押す → `waypoint_add` モードへ遷移。キャンバスが十字カーソルになりスナップ補助線が表示。
   - キャンバスをクリック＆ドラッグ → 1点目の座標と向き（Yaw）が確定。ツリー末尾に追加され自動選択。
   - 続いてマウスを移動すると、1点目からの距離バブルが表示。数字キー（例: `3`）を入力して Enter → 3.00m 先に2点目が正確に配置。
   - `V` キーまたは Escape を押下 → `select` モードへ復帰。
2. **シナリオ B: 既存ノードの微調整とプロパティ設定**
   - `select` モードでノードをクリック → `selection = { type: 'nodes', ids: ['wpt-1'] }` となり、右ペインに単一ノード用 `PropertiesPanel` が即座に表示。
   - ノードの緑色の Heading ハンドルをドラッグ → Yaw角がリアルタイムに回転プレビュー。マウスを離すと確定。
   - 右ペインで `Anchor` チェックボックスをオンに変更 → 履歴トランザクションが記録され、キャンバス上のノード表示がアンカーピン形状に更新。
3. **シナリオ C: 誤ったドラッグの中断と復元**
   - 複数ノードを選択してドラッグ移動を開始 → 過渡ジェスチャー `drag_node` がアクティブになり、ドラッグ開始前の初期座標が内部保持される。
   - 移動先を誤ったことに気づき Escape を押下 → Tier 3 アボートが発火し、全選択ノードが一瞬で初期位置へロールバック。作成途中の履歴ドラフトも破棄される。

---

## 11. 開発者向け実装ガイドライン (Developer Guidelines)

1. **新しいモードを追加する場合**:
   - `src/types/mode.ts` の `AppModeState` および `AppModeTransition` に新しいバリアントを追加する。
   - `src/stores/slices/interactionSlice.ts` の `transitionToMode` に正規化ロジックを追加する。
   - 本ドキュメントの「3. 11のプライマリ対話モード仕様」、「6. 状態遷移マトリクス」、および「9. UI表示対応マトリクス」を更新する。

2. **キャンバス対話 Hook を作成する場合**:
   - ストアを変えるドラッグ等の過渡操作は `useHistoryGesture` を使う。開始時に `gesture.begin({ onAbort })` を呼ぶ。開始前の状態への復元と履歴の破棄はフックが行うので、`onAbort` にはプレビューの消去など UI の後始末だけを書く。
   - `begin` したジェスチャーは、必ず `gesture.end()`（PointerUp）か `gesture.cancel()`（Escape・Undo・モード切替・`pointercancel`・キャプチャ喪失・アンマウント）で閉じる。新しい出口を足すときは閉じ忘れがないか確かめる。
   - ストアを変えない過渡操作は、`registerCanvasAbortHandler` に中断処理を登録し、終了時に登録を解除する。

3. **選択処理を行う場合**:
   - `selectedNodeIds` や `selectedAnnotationIds` を直接更新せず、必ず `useAppStore.getState().setSelection(...)` を呼び出す。
