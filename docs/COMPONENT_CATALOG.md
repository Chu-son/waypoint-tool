# コンポーネント & モジュール カタログ (Component Catalog)

本ドキュメントは、ROS Waypoint Tool で使用されている UI コンポーネント、PixiJS 描画レイヤー、および主要モジュールの一覧と概要をまとめたカタログです。

---

## 1. 汎用・共通 UI コンポーネント (Common UI Elements)

### 共通基本部品 (`src/components/ui/common/`)
- **`FloatingActionBanner`** ([`src/components/ui/common/FloatingActionBanner.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/FloatingActionBanner.tsx))
  - **概要**: モード操作時（コピー、領域選択等）にキャンバス上部に浮遊表示されるバナー通知・アクションUI。
  - **主要Props**: `icon`, `title`, `subtitle`, `valueDisplay`, `statusText`, `actions`
- **`DockSide`** ([`src/components/ui/shell/DockSide.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/DockSide.tsx))
  - **概要**: 左右サイドパネル 1 つ分。画面端のレール（`DockRail`）と、表示中のカラム（最大 2 つ）を並べる。カラムごとに幅を持ち、キャンバス側の辺のドラッグ（`useDragResize`）で幅を変える。カラムごとに `ErrorBoundary` で包み、片方が例外を出してももう片方は残る。タブが 1 つもない側は何も描画しない。
  - **主要Props**: `side`, `dock`（`DockState`）, `tabs`（id → `PanelTab`）, `onTabClick`, `onTabContextMenu`, `onWidthChange`
- **`DockRail`** ([`src/components/ui/shell/DockRail.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/DockRail.tsx))
  - **概要**: パネルの外側の辺に常時表示する縦タブ列（約 28px）。ラベルは縦書き（左レールは下から上へ読む向き）。2 つのカラムのタブを区切り線で分ける。WAI-ARIA の vertical tabs（`role=tablist` / `tab`、↑↓・Home・End でフォーカス移動）。
  - **主要Props**: `side`, `groups`, `onTabClick`, `onTabContextMenu`
- **`DockTabMenu`** ([`src/components/ui/shell/DockTabMenu.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/DockTabMenu.tsx))
  - **概要**: レールのタブの右クリックメニュー。同じ側のもう一方のカラム・反対側パネルのカラムへの移動、カラム内の並び替え、レイアウトのリセット。
  - **主要Props**: `tabId`, `title`, `x`, `y`, `onClose`
- **`useDragResize`** ([`src/hooks/useDragResize.ts`](file:///home/chuson/develop/waypoint-tool/src/hooks/useDragResize.ts))
  - **概要**: ペインの幅ドラッグ。ドラッグ中はローカル state だけを更新し、mouseup で `onCommit` を 1 回呼ぶ（設定の書き込みをドラッグ中に走らせない）。幅は 200〜800px にクランプし、カーソルは必ず元に戻す。`scale`（UI サイズ）を渡すと、表示する幅は `width × scale`、保存する幅は 100% 基準になる。
  - **主要Props**: `width`, `direction`（左パネル `1` / 右パネル `-1`）, `onCommit`, `scale`

> パネルの状態は `uiSlice.dockLayout`（アプリ設定にのみ保存。プロジェクトの未保存扱いにはしない）。操作は `src/utils/dockLayout.ts` の純関数に集約している。
- **`NumericInput`** ([`src/components/ui/common/NumericInput.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/NumericInput.tsx))
  - **概要**: 数値編集用インプット。入力中の中間状態を許容し、フォーカス外/Enter で確定。`step` 指定時は ↑/↓ キーで増減（Shift ×10、Alt ×0.1）。
  - **主要Props**: `value`, `onChange`, `step`, `min`, `max`, `precision`, `onEditStart`, `onEditEnd`, `aria-label`
- **`PoseAdjuster`** ([`src/components/ui/common/PoseAdjuster.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/PoseAdjuster.tsx))
  - **概要**: 位置・回転を目視で合わせるためのナッジパッド。↑↓←→ 移動と CCW/CW 回転ボタン（長押しでリピート）、粗/中/細のステップ切替。フォーカス中は矢印キーで移動、Q/E で回転、Shift ×10・Alt ×0.1。座標系はワールド軸（+X 右, +Y 上, +yaw 反時計回り）の相対量 `PoseNudge` を通知するだけで、値の保持や適用は呼び出し側が行う。`onNudge` が `false`（または `false` の Promise）を返すと「断られた」とみなし、その押下のあいだ以降の繰り返しを止める。Promise が未解決のあいだの繰り返しは捨てる（確認ダイアログが重ならない）。`MapPoseSection`（マップレイヤーの Inspector）、`LayerGroupPoseSection`（グループの一括位置調整）、`BasePoseSection`（ウェイポイント・アノテーションのグループの基準位置）、`GeoMapCard` で共用。
  - **主要Props**: `onNudge`, `onEditStart`, `onEditEnd`（押下/キー保持の一連操作を Undo 1 エントリにまとめるために使う）
- **`LoadingOverlay`** ([`src/components/ui/common/LoadingOverlay.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/LoadingOverlay.tsx))
  - **概要**: 重い非同期処理（プラグイン実行、マージプレビュー生成、インポート/エクスポート等）実行時に全画面を半透明ブラー暗転させて操作をブロックする共通ローディングオーバーレイ。`document.body` へポータル描画し、モーダルより前面（`z-[60]`）に出るため、モーダルから開始した処理でも見える。`message` / `detail`（改行可）を表示し、3 秒を超えると経過秒数も出す。
  - **使い方（長時間処理の共通ルール）**: 時間のかかる処理は `uiSlice` の `runWithLoading({ message, detail, blocking }, async (report) => { ... })` で包む（終了・例外時に自動で解除される）。`blocking: true`（既定）は本コンポーネントで全画面ブロック、`blocking: false` は `BackgroundLoadingBadge` の右上表示。複数ステップの処理は `await report({ detail: '…' })` で現在の工程を更新する（`await` すると次の重い工程の前に表示が更新される）。ブロック中の Modal は Escape で閉じない。Rust 側の重いコマンドは同期 `fn` にせず `async fn` + `tauri::async_runtime::spawn_blocking` にする（同期コマンドはメインスレッドで動き、オーバーレイが描画されなくなる）。
  - **プラグインの中止**: プラグインの実行中（`pluginSlice` の `runningPluginRunIds` が空でない間）は **実行を中止** ボタンを出し、`cancelRunningPlugins` で本体にプロセスの強制終了を頼む。中止された実行は `PLUGIN_RUN_CANCELLED` で失敗し、呼び出し側は `services/pluginRunCancelled` の `isPluginRunCancelled` で見分けて、エラーではなく「中止しました」と知らせる。
  - **主要Props**: `className`
- **`BackgroundLoadingBadge`** ([`src/components/ui/common/BackgroundLoadingBadge.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/BackgroundLoadingBadge.tsx))
  - **概要**: 自動経路計算等の非ブロッキングバックグラウンド処理時にキャンバス右上に浮遊表示されるコンパクトなピル型インジケーター。
  - **主要Props**: `className`
- **`ElementCopyOverlay`** ([`src/components/ui/overlays/ElementCopyOverlay.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/ElementCopyOverlay.tsx))
  - **概要**: 複数要素や特定の座標・プロパティを別のノードへ連続コピーする際のキャンバスオーバーレイ。
  - **主要Props**: なし（コピー状態を `appStore` より読み出し表示）
- **`AnnotationEditOverlay`** ([`src/components/ui/overlays/AnnotationEditOverlay.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/AnnotationEditOverlay.tsx))
  - **概要**: アノテーションオブジェクト（Point, OrientedPoint, Line, Rect, Circle）の配置・編集モード時にキャンバス上部に表示されるフローティングアクションバナー（サブツール・カラー選択・削除・完了）。
  - **主要Props**: なし
- **`GeneratorInputEditOverlay`** ([`src/components/ui/overlays/GeneratorInputEditOverlay.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/GeneratorInputEditOverlay.tsx))
  - **概要**: ジェネレーターの入力をキャンバスで編集するモード（`generator_input_edit`）のあいだ、キャンバス上部に出すフローティングアクションバナー（`FloatingActionBanner`）。置き直す入力の名前、未適用（再生成待ち）の表示、「キャンセル」（編集を始める前の入力に戻して終了）と「完了」（入力を残して終了）。
  - **主要Props**: なし
- **`MapEditOverlay`** ([`src/components/ui/overlays/MapEditOverlay.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/MapEditOverlay.tsx))
  - **概要**: マップ編集モード時にキャンバス上部に表示されるフローティングアクションバナー（選択・直線・矩形・円形・ブラシのサブツール切り替え、塗りつぶし値設定、ブラシサイズ、削除、完了）。
  - **主要Props**: なし
- **`MapEditValueControls`** / **`useMapEditTarget`** ([`src/components/ui/overlays/MapEditValueControls.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/MapEditValueControls.tsx), [`useMapEditTarget.ts`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/useMapEditTarget.ts))
  - **概要**: 手描きレイヤーの塗りの値（0〜255）の欄。黒・白のプリセット、プロジェクトのパレット 2 枠（空きはクリックで今の値を登録、登録済みはクリックで適用、右クリックで上書き・クリア。メニューは `ContextMenu`）、スライダー、数値入力（確定時に 0〜255 の整数へ丸める）。`MapEditOverlay` と `ManualLayerTools` で共用。対象は `useMapEditTarget` が 1 か所で決める：図形を選んでいれば（選択ツール）その図形、そうでなければブラシ（次に描く図形の値）。両方を同時には変えない。見出しと `aria-label`（「塗りの値（選択中の図形）」／「塗りの値（ブラシ）」）で対象を示す。
  - **主要Props**: `variant`（`banner` | `panel`）, `compact`
  - キャンバス側の描画フックのうち **`useMapEditPolyline`**（`canvas/hooks/`）は折れ線の下書き（頂点・カーソル位置のプレビュー）を持ち、最初のクリックから確定までを `useMapEditDrawGesture` の 1 ジェスチャーにする。Enter（確定）と Backspace（1 点戻す）は下書きの間だけ capture で受け、グローバルショートカットに届かせない。
  - 同じファイルの **`MapEditLineWidthControl`** は線の幅（m。0 = 最細の 2 px）の欄。対象は同じく `useMapEditTarget`（選んだ線、なければ線のツールで次に描く線）で、どちらでもないときは何も描かない。
- **`Modal`** ([`src/components/ui/common/Modal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/Modal.tsx))
  - **概要**: 汎用モーダルダイアログコンテナ（アニメーション背景・ヘッダー・フッター標準化）。開いている `Modal` は `modalStack`（`ui/common/modalStack.ts`）で積み順を管理し、Escape は**最前面の 1 つだけ**が `onClose` する（設定画面の上にインポート画面を重ねても、1 回の Escape で両方が閉じない）。開いている間はキャンバスの描画が止まる（`canvas/CanvasTickerPause.tsx`）。背景・パネルに `backdrop-filter` は使わない。
  - **主要Props**: `isOpen`, `onClose`, `title`, `children`, `footer`
- **`Button`** ([`src/components/ui/common/Button.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/Button.tsx))
  - **概要**: デザインシステムに準拠したボタン要素 (`variant`: primary / secondary / outline / danger / ghost 等)。高さ・文字・角丸はトークン（`default`: `h-control` / `text-body`、`sm`: `h-control-sm` / `text-label`、`xs`: `h-control-xs` / `text-caption`、角丸は `rounded-button`）で、スタイルと UI サイズに追従する。
  - **主要Props**: `variant`, `size` (`default` | `sm` | `xs` | `lg` | `icon` | `icon-sm` | `icon-xs`), `disabled`, `onClick`
- **`Kbd`** ([`src/components/ui/common/Kbd.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/Kbd.tsx))
  - **概要**: キーボードショートカットやキーバインドを美しく統一表示するキーキャップバッジ。
  - **主要Props**: `children`, `className`
- **`DynamicIcon`** ([`src/components/common/DynamicIcon.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/common/DynamicIcon.tsx))
  - **概要**: Lucide React のアイコン名文字列（例: `"FolderOpen"`, `"MapPin"`, `"Play"` 等）から安全に動的アイコンを描画する共通ヘルパーコンポーネント。
  - **主要Props**: `name`, `className`（大きさは `size-icon-sm` などで指定する）, `fallback`
- **`Input`** / **`Select`** / **`Slider`** / **`Checkbox`** / **`Label`** ([`src/components/ui/common/`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/))
  - **概要**: デザイントークン適用済みの各種標準フォームコンポーネント（入力欄は `h-control` / `text-body` / `rounded-control` / `field-border` / `bg-surface-field`）。`Input`（フォーカスから外れるまで）と `Slider`（押下から離すまで）は `onEditStart` / `onEditEnd` で 1 回の操作を知らせる。Undo の対象の値につなぐときは `{...historyEditHandlers}`（`stores/history/historyEditHandlers.ts`）を渡すと Undo 1 回にまとまる。開始・終了の対応とアンマウント時の終了は `useEditSession` が保証する。
- **`EmptyState`** ([`src/components/ui/common/EmptyState.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/EmptyState.tsx))
  - **概要**: リストなどが空の場合のプレースホルダー表示用コンポーネント。グループと同じ面と角丸（`bg-surface-group` / `rounded-group`）に、破線の枠（`border-dashed border-border-strong`）を付ける。
  - **主要Props**: `message`
- **`FormField`** ([`src/components/ui/common/FormField.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/FormField.tsx))
  - **概要**: ラベル、説明文、コントロール要素を一式にまとめたレイアウト部品。
  - **主要Props**: `label`, `description`, `children`
- **`OptionCard`** ([`src/components/ui/common/OptionCard.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/OptionCard.tsx))
  - **概要**: 設定モーダルなどで利用されるチェックボックス付き大型カード（`rounded-group`）。
  - **主要Props**: `checked`, `onChange`, `title`, `description`, `children`
- **`BrowseInput`** ([`src/components/ui/common/BrowseInput.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/BrowseInput.tsx))
  - **概要**: ファイルやフォルダのパス入力欄と Browse ボタンを一体化した共通コンポーネント（高さは `h-control` / `h-control-sm`）。
  - **主要Props**: `value`, `onChange`, `placeholder`, `dialogOptions`, `size`, `defaultPath`（ダイアログを開く場所。省略時は今の `value` から開く）
- **`AlertBox`** ([`src/components/ui/common/AlertBox.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/AlertBox.tsx))
  - **概要**: パネルやモーダルで警告やエラーメッセージを表示するためのバナー部品。
  - **主要Props**: `title`, `variant`, `icon`, `children`
- **`FieldLabel`** ([`src/components/ui/common/FieldLabel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/FieldLabel.tsx))
  - **概要**: フォーム入力箇所の共通大文字ラベル部品。
  - **主要Props**: `children`, `className`
- **`SectionDivider`** ([`src/components/ui/common/SectionDivider.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/SectionDivider.tsx))
  - **概要**: サブセクションのタイトルと自動伸縮する横線を一体化した見出し部品。
  - **主要Props**: `title`, `action`, `className`
- **`InlineFieldRow`** ([`src/components/ui/common/InlineFieldRow.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/InlineFieldRow.tsx))
  - **概要**: 横並びのラベル＋入力コントロールを均一にレイアウトする部品。
  - **主要Props**: `label`, `children`, `className`
- **`LabeledNumericInput`** ([`src/components/ui/common/LabeledNumericInput.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/LabeledNumericInput.tsx))
  - **概要**: ラベルと数値入力 (NumericInput) を組み合わせた統一入力部品。
  - **主要Props**: `label`, `value`, `onChange`, `precision`, `step`
- **`ToggleSwitch`** ([`src/components/ui/common/ToggleSwitch.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/ToggleSwitch.tsx))
  - **概要**: ON/OFF 状態を保持するアクセシブルなカスタムトグルスイッチ部品。`mixed` のときは複数選択で値がそろっていない状態（`aria-checked="mixed"`。つまみは中央）で、押すと ON にする。
  - **主要Props**: `checked`, `mixed`, `onChange`, `disabled`, `title`, `aria-label`
- **`ContextMenu`** / **`ContextMenuItem`** / **`ContextMenuSeparator`** ([`src/components/ui/common/ContextMenu.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/ContextMenu.tsx))
  - **概要**: 右クリックメニュー。指定座標に固定表示し、外側クリックと Esc で閉じる。表示後に実寸を測り、ウィンドウからはみ出すときはポインタの反対側（左・上）に開く（画面より高ければ内部スクロール。`useClampedMenuPosition` / `utils/menuPosition.ts`）。項目は選択後に自動でメニューを閉じる（`role="menu"` / `menuitem`）。ツリー・レイヤーパネル・パネルのタブ（`DockTabMenu`）のメニューはすべてこれを使うこと。独自のメニューを `fixed` で置くときも `useClampedMenuPosition` で位置を補正すること。
  - **主要Props**: `ContextMenu`: `x`, `y`, `onClose` / `ContextMenuItem`: `icon`, `onSelect`, `tone` (`default` | `danger`), `emphasis` (`normal` | `strong`), `shortcut`（同じ操作のショートカットのキー名。右端に出す。文言にキー名を混ぜないこと。ツリーのメニューは `trees/core/treeMenuShortcuts.ts` の `TREE_MENU_SHORTCUT` を使い、貼り付けの 2 項目は `PasteMenuItems`、属性のコピー／貼り付けの 3 項目は `AttributeMenuItems`（`elements` に対象の種類と ID）を使う。`disabled` の項目は薄く表示する）。`ContextMenu` を使わずに組んだメニュー（キャンバスの右クリックメニュー）に `ContextMenuItem` を置くときは、`ContextMenuCloseProvider` で閉じる処理を渡す
- **`TextDiffView`** ([`src/components/ui/common/TextDiffView.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/TextDiffView.tsx))
  - **概要**: 行単位の差分（`utils/diff/lineDiff.ts` の `DiffLine[]`）を、追加（緑）・削除（赤）で色分けして表示する。変更行の前後だけを残し、それ以外の変更なし行は「N lines unchanged」に畳む。`role="group"` で `aria-label` を持つ。
  - **主要Props**: `lines`, `contextLines`, `aria-label`
- **`ItemDiffList`** ([`src/components/ui/common/ItemDiffList.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/ItemDiffList.tsx))
  - **概要**: 項目ごとの差分（New / Changed / Only here / Same）を一覧し、取り込む項目をチェックボックスで選ぶ汎用リスト。変更のある行は展開すると `TextDiffView` で行差分が見られる。変更の無い行は既定で隠し、チェックもできない。「Select all / Clear」付き。ドメインには依存せず、行は呼び出し側が `ItemDiffRow`（`id` / `label` / `status` / `lines` / `actionLabel`）で渡す（インポート画面では `modals/import/diffRows.ts` が作る）。
  - **主要Props**: `rows`, `accepted`（チェックされた行の id 集合）, `onChange`, `statusLabels`

### 共通 Hooks (`src/hooks/`)
- **`useT()`** / **`useLanguage()`** (`hooks/useT.ts`): 画面の文言。`const t = useT(); t('settings.general.language')`、値の差し込みは `t(key, { name })`。表示言語（`uiSlice.language`）を購読し、変わると描き直す。`t` は言語が変わると別の関数になる。辞書と規則は [RULES.md](./RULES.md) §8。
- **`useClickOutside(ref, onOutside, enabled?)`**: 要素の外側でマウスが押されたときにコールバック（ドロップダウン・メニューのクローズ）。
- **`useTreeInteractionState()`**: WaypointTree の DnD センサー、展開集合、インライン編集 ID、ドラッグ中 ID、コンテキストメニュー状態（`TreeView` を使うレイヤー・アノテーションは、展開状態をストア `uiSlice.expandedTreeItems[treeId]` に持つ）。
- **`useTreeItemSelection({ selectedIds, selectFn, visibleIds, ... })`**: ツリー行のクリック（単一・Ctrl で追加/解除・Shift で範囲）と右クリック時の選択。3 つのツリーが共有する。
- **`useTreeReveal({ treeType, getAncestorIds, expandItems })`**: 「ツリーで表示」（キャンバスの要素から対応する行へ）。先祖を `expandItems(ids)` で開き、行を一瞬光らせる `flashingId` を返す。
- **`useExportPlan({ isOpen, onClose })`** (`ui/modals/useExportPlan.ts`): ExportModal のプロファイル/項目編集（ドラフト。保存操作でストアへ反映）、ファイルプレビュー、衝突チェック、エクスポート実行。
- **`PluginSettingsSection`** (`ui/settings/PluginSettingsSection.tsx`): PluginsTab の区分（「追加したプラグイン」「同梱のプラグイン」。`PageSection` の `plain`）。見出しに有効数と「すべて有効にする / すべて無効にする」（`setPluginsEnabled`）、同梱の区分には `extraActions` で「既定に戻す」（`resetPreinstalledEnabled`、確認あり）を置く。
- **`PythonPathWarning`** (`ui/settings/PythonPathWarning.tsx`): 指定された Python が Microsoft Store のエイリアス（`utils/pythonPath.ts` の `isStorePythonAlias`）のときだけ警告の `AlertBox` を出す。一般タブ・PluginCard・VenvSetupModal で使う。
- **`PluginCard`** (`ui/settings/PluginCard.tsx`): PluginsTab の 1 プラグイン分（有効化・並び替え・アイコン・インタプリタ上書き・SDK/依存状態）。上下ボタンは同じ区分の中だけで入れ替える（`movePluginSetting`）。同梱プラグイン（`isBuiltin`）には「Preinstalled」バッジを出す（初回検出時の有効/無効は manifest の `default_enabled`、省略時は無効。`utils/pluginRegistry.ts` の `initialEnabled` / `addSettingsForScannedPlugins`）。**`ManualLayerTools`** (`ui/properties/ManualLayerTools.tsx`): 手動ベクターレイヤーの描画ツール（選択ツールを含む）・塗りの値（`MapEditValueControls`）・描画オブジェクト一覧（行を押すと選択ツールに切り替えてその図形を選ぶ）。
- **`useTreeItemSelection`** / **`useTreeReveal`**: ツリーのクリック・Shift 範囲選択、および選択要素までの自動展開・スクロール。
- **`useResponsiveContainer`**: コンテナ幅に応じたレスポンシブ表示切り替え。`containerRef` はコールバック ref なので、モードに入ったときだけ描かれるツールバーも、描かれた時点から幅を測る。
- **`useBasePose(domain, id)`** / **`useBasePoseTarget()`**: グループの基準位置（と保存済みか）、Inspector が対象にしているグループ。ウェイポイント・アノテーション・選択が変わったときだけ計算し直す（カーソル位置の更新のたびに子孫を走査しない）。`BasePoseSection` と `BasePoseMarkerLayer` が使う。
- **`useSyncPluginInputs(id, inputs, saved)`**: プラグインの出力（ジェネレーター・アノテーショングループ）の保存済み入力 `interaction_data` を、開いたときと、保存値が変わったとき（一括移動・Undo/Redo）に入力欄（`pluginInteractionData`）へ読み込む。プラグインの入力ごとに丸ごと置き換える。プロパティ（`genParams`）は対象外なので、編集中の値は移動で戻らない。`GeneratorNodePanel` と `AnnotationGroupPanel` が使う。


---

## 2. プロパティ・属性インスペクターコンポーネント (`src/components/ui/properties/`)

- **`WaypointNameGroup`** ([`src/components/ui/properties/WaypointNameGroup.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/WaypointNameGroup.tsx))
  - **概要**: 選択中のウェイポイントの名前の欄。Enter かフォーカスが外れたときに `renameNode`（Undo 1 回）、Escape で入力を戻す。空にすると名前を消す。見出し帯の目のボタンでキャンバスの属性カードの見出しに名前（属性 `'name'`）を出す（`attributeCardContent` は番号と同じく、選ばれたときだけ見出しに名前を入れる）。表示名は `utils/waypointName.ts` の `waypointDisplayName`（名前、無ければ訳さない `'Waypoint'`）で、ツリー・インスペクターの見出し・属性カードの見出しと右クリックメニューが共通に使う。
  - **主要Props**: `node`

- **`TransformGroup`** ([`src/components/ui/properties/TransformGroup.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/TransformGroup.tsx))
  - **概要**: Waypoint ノードの位置 (X, Y, Z) および姿勢 (Yaw 角・クォータニオン) を編集するフォーム。
  - **主要Props**: `transform`, `onChange`
- **`AnchorTransformGroup`** ([`src/components/ui/properties/AnchorTransformGroup.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/AnchorTransformGroup.tsx))
  - **概要**: アンカーポイント（親基準点）に対する相対座標表示およびアンカー設定操作パネル。
  - **主要Props**: `nodeId`, `anchorId`
- **`RelativeTransformGroup`** ([`src/components/ui/properties/RelativeTransformGroup.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/RelativeTransformGroup.tsx))
  - **概要**: 特定の基準ノードからの相対距離・相対角度のリアルタイム算出・入力フィールド。
  - **主要Props**: `targetNode`, `baseNode`
- **`CustomOptionsGroup`** ([`src/components/ui/properties/CustomOptionsGroup.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/CustomOptionsGroup.tsx))
  - **概要**: プロジェクトで定義された Schema（速度、モード等）に基づき動的生成されるプロパティ入力群。全ての型の値編集を `OptionValueEditor` に委譲する。`resolveOptionsSchema` で ref を解決した実効スキーマを使い、行の key にノード ID を含めて選択切替時に確実に remount する。複数選択時はスカラーを一括設定でき、複合型は「個別に編集してください」と表示する。
  - **主要Props**: `isMultiSelection`, `node`, `handleUpdate`
- **`OptionValueEditor`** ([`src/components/ui/properties/OptionValueEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/OptionValueEditor.tsx))
  - **概要**: Option Schema の `TypeSpec` に従って値を再帰的に編集するコンポーネント（`CustomOptionsGroup` / `AnnotationCustomOptionsGroup`、および設定画面の `FieldEditor`（既定値・グローバル値の編集）が共用）。`list` は要素の追加・削除・並べ替え（構造体要素はカード、スカラー要素は行ごとの入力 + カンマ区切り貼り付け）、`object` は固定フィールド入力、`map` はキーの追加・リネーム・削除、`union` はバリアント選択（`switchUnionVariant` で同名フィールドを引き継ぐ）+ フィールド入力、`any` は JSON テキスト編集を行う。値が明示的に設定されているフィールドには「既定値に戻す」ボタンを、未設定のフィールドには「既定」バッジを表示する（`showResetControl` で無効化可）。`spec.presets` が1件以上あれば、型別コントロールの上にプリセット選択（`PresetSelector`）を出す。参照中は下のコントロールを読み取り専用にし、「カスタム値」への切り替えで参照先の値をコピーして編集を続けられる（`preset_only` では「カスタム値」自体を出さない）。カスタム値がいずれかのプリセットと完全に一致すれば「参照にする」を提示する。複数選択（`mixed`）でも、複合型を含めプリセット選択自体は出し、選択中の全ノードへ一括設定できる。 `defaultGlobal`（既定値が連動しているグローバル名）を受け取り、未設定時の「既定: 値（グローバル name）」表示に出所を添える。boolean は未設定時にチェックボックスの横へ同じ表示を出す。`ValueEditTransactionContext`（既定は no-op）経由で Undo/Redo トランザクションの実装を注入でき、Inspector はストアの `historySlice` と連動した実装を providing する。構造を変える操作は1回のトランザクションにまとめ、テキスト入力は focus/blur でトランザクションの開始・終了を行う。
  - **主要Props**: `spec`, `value`, `onChange`, `name`, `defaultValue`, `disabled`, `mixed`, `showResetControl`
- **`GeneratorNodePanel`** ([`src/components/ui/properties/GeneratorNodePanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/GeneratorNodePanel.tsx))
  - **概要**: 生成されたジェネレーターノードの再編集・引数調整・Waypoint展開 (Explode) を行うUI。範囲を置き換えて作られたジェネレーター（`source_snapshot` を持つもの）には、元のグループ階層ごと戻す「元に戻す」ボタンを表示する。手動編集がある場合は破棄の確認を挟む。`BasePoseSection` で中身ごと一括移動できる（プラグインが読み込まれていないときは不可）。
  - **主要Props**: `nodeId`
- **`GroupNodePanel`** / **`AnnotationGroupPanel`** ([`src/components/ui/properties/`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/))
  - **概要**: ウェイポイントのグループ、アノテーションのグループ（手動・プラグイン生成）の名前・子要素・解除・再生成などを扱うパネル。どちらも `BasePoseSection` で中身ごと一括移動できる。
- **`BasePoseSection`** ([`src/components/ui/properties/BasePoseSection.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/BasePoseSection.tsx))
  - **概要**: ウェイポイントのグループ／ジェネレーター、アノテーションのグループの **基準位置**（`base_pose`。未設定なら中身の中心・向き 0°）と、それを動かして中身ごと一括移動する操作。基準 X / Y / Yaw の入力（入力値が新しい基準位置になり、基準位置まわりに回して平行移動する）、±90°、微調整パッド（ワールド軸に沿って動き、基準位置まわりに回る）、「基準位置を中身の中心に置き直す」（中身は動かさない）。押し続けや入力中は 1 回の Undo にまとめる。再実行のふるまい（`moveFollowing` の partial / none）、同じ実行の出力も動くこと、パイプラインの出力を含むことを `AlertBox` で知らせる。中身が空なら表示しない。ストアを直接読むので、パネルは `domain` と `id` を渡すだけ。レイヤーグループの `LayerGroupPoseSection`（累積の移動量）とは別物で、表示の意味も違う。
  - **主要Props**: `domain`（`'node' | 'annotation'`）, `id`
- **`CustomLayerInspector`** ([`src/components/ui/properties/CustomLayerInspector.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/CustomLayerInspector.tsx))
  - **概要**: 手動ベクター描画レイヤー（直線・矩形・円形・ブラシ）のツール設定や、プラグイン生成マップレイヤーの新規作成・パラメータ編集・再生成・透過度・ブレンドモード調整を行う統合インスペクターUI。
  - **主要Props**: なし（選択中のカスタムレイヤー（`selectedCustomLayerId`）と連動）
- **レイヤーの Inspector** (`ui/properties/`): 選択（`ActiveSelection.layers`）に応じて `LayerSelectionInspector` が次を切り替える。
  - `MapLayerInspector`（マップ：名前・表示・複製・削除、姿勢 `MapPoseSection`（既定は同じマップの全複製で共有。「Link pose」トグルで解除すると、そのレイヤーだけ動かせる。解除中はツリーの行に `Own` バッジ）、閾値 `MapThresholdSection`（同じマップの全複製で共有）、不透明度、ブレンド、使用領域 `MapClipEditor`）
  - `CustomLayerInspector`（手描き・プラグインのレイヤー）
  - `LayerGroupInspector`（グループ：名前・表示・解除・削除、`LayerGroupPoseSection` による一括位置調整（累積の移動量 ΔX/ΔY/ΔYaw（書き換えると差の分だけ動く）と Reset、±90°、微調整パッド、回転の中心（外接矩形の中心／原点）、プラグインレイヤーの注記、共有姿勢が外にもあるときの 3 択の確認、非表示のときの警告））
  - `LayerMultiInspector`（複数選択：件数・種別の内訳・まとめて表示/非表示・グループ化・削除）
  - 共通のヘッダー `LayerInspectorHeader`（種類のアイコン・名前・表示・複製・削除）
- **`AnnotationInspector`** ([`src/components/ui/properties/AnnotationInspector.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/AnnotationInspector.tsx))
  - **概要**: 選択中のアノテーションオブジェクト（Point, OrientedPoint, Line, Rect, Circle）の名前・カラー・表示トグル・各幾何座標（位置、サイズ、角度、半径等）を編集するインスペクターUI。複数選択では `AnnotationMultiInspector` を出す。色の選択欄は `AnnotationColorPicker`（`value` が `null` のときは値がそろっていない表示）で、単体と複数で共有する。
  - **主要Props**: なし（`appStore` の `selectedAnnotationIds` と連動）
- **`AnnotationMultiInspector`** ([`src/components/ui/properties/AnnotationMultiInspector.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/AnnotationMultiInspector.tsx))
  - **概要**: 複数のアノテーションの一括編集。対象は選択中のオブジェクトとグループの中のオブジェクト（`annotationAttributeTargets`）で、パイプラインの生成物は除いて件数を示す（`BulkTargetsNote`）。表示・ラベル表示・線分の長さ（線があるときだけ）・色・カスタムオプションを、そろっていれば値を、違えば混在として表示し、変更は `setAnnotationsAttributes` で全部に Undo 1 回で反映する。一括削除のボタンも持つ。
  - **主要Props**: なし
- **`BulkOptionFields`** ([`src/components/ui/properties/BulkOptionFields.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/BulkOptionFields.tsx))
  - **概要**: 1 つまたは複数の要素のカスタムオプションの欄。要素ごとの値（`values`）から項目ごとに共通値（`commonValue`）を求め、そろっていない項目は `OptionValueEditor` の `mixed` で表示する。ウェイポイント（`CustomOptionsGroup`）と `AnnotationMultiInspector` で共用。
  - **主要Props**: `schema`（ref を解決した実効スキーマ）, `values`, `onChange(name, value)`, `renderTitle(opt)`, `editKey`
- **`AttributeClipboardBar`** ([`src/components/ui/properties/AttributeClipboardBar.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/AttributeClipboardBar.tsx))
  - **概要**: Inspector の「属性をコピー」「属性を貼り付け」「項目を選んで属性を貼り付け…」のボタン列と、コピー中の属性の出所の名前。ウェイポイント（単体・複数）とアノテーション（単体・複数）の Inspector に置く。処理は `services/attributeCommands.ts`。
  - **主要Props**: なし
- **`PasteAttributesModal`** ([`src/components/ui/modals/PasteAttributesModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/PasteAttributesModal.tsx))
  - **概要**: 「項目を選んで属性を貼り付け…」のダイアログ（`ModalType` の `paste_attributes`。`openAttributePasteDialog` で開き、対象は `attributePasteDialog`）。コピーした属性を項目ごとのチェックボックス（最初はすべてオン）で並べ、オンの項目だけを貼り付ける。スキーマにないオプションと、ウェイポイントへ貼るときの見た目の属性は選べない。
  - **主要Props**: なし（`App.tsx` に常に置く）
- **`NewCustomLayerModal`** ([`src/components/ui/modals/NewCustomLayerModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/NewCustomLayerModal.tsx))
  - **概要**: 新規カスタムレイヤー作成モーダル。手動ベクターレイヤーの追加、または `map_layer_generator` プラグインの一覧から選択してレイヤーを作成する。
  - **主要Props**: `isOpen`, `onClose`
- **`IndexGroup`** / **`ElementCopyContextMenu`** ([`src/components/ui/properties/`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/))
  - **概要**: Waypoint インデックス変更および右クリックコンテキストメニューによる値の特定コピー機能。
- **`TransformField`** ([`src/components/ui/properties/TransformField.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/TransformField.tsx))
  - **概要**: 座標軸 (X, Y, Z, Yaw) のラベル、入力、アクティブコピー状態表示をカプセル化したプロパティフィールド部品。
  - **主要Props**: `label`, `value`, `precision`, `variant`, `isCopying`, `onChange`
- **`InspectorGroup`** ([`src/components/ui/properties/InspectorGroup.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/InspectorGroup.tsx))
  - **概要**: Inspector のまとまりを、見出し帯つきのカード（`bg-surface-group` / `border-border-group` / `rounded-group`）にする。見出し帯はボタンで、押すと本文を畳む・開く（`aria-expanded`）。畳んだ状態は `id` ごとに `collapsedInspectorGroups`（uiSlice、永続化）に保存し、選択を変えても再起動しても残る。本文が空のグループ（例: 使わない設定のとき）は見出しだけを出し、畳めない。`tone="anchor"` はアンカー基準の値のグループをアンカー色にする。マップの `layers/MapClipEditor` からも使う。
  - **開閉 ID の注意**: `internalProperties` と `group.basePose` は複数のインスペクターで共通の ID なので、どこかで畳むとすべて畳まれる。
  - **主要Props**: `id`, `title`, `actions`（見出し帯の右端。例: `CanvasVisibilityToggle`）, `tone`, `className`, `bodyClassName`, `children`
- **`PropertySectionHeader`** / **`CanvasVisibilityToggle`** ([`src/components/ui/properties/PropertySectionHeader.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/PropertySectionHeader.tsx))
  - **概要**: `CanvasVisibilityToggle` は、属性をキャンバスに表示するかの目のボタン（クリックは見出し帯の開閉に伝わらない）。`InspectorGroup` の `actions` に置く。`PropertySectionHeader` はこの目のボタン付きの小見出しで、Custom Options の各項目の見出し（畳めない項目ラベル）に使う。
  - **主要Props**: `CanvasVisibilityToggle`: `isVisible`, `onToggle`, `title` ／ `PropertySectionHeader`: `title`, `isVisible`, `onToggleVisible`, `toggleTitle`
- **`InlineNameInput`** ([`src/components/ui/common/InlineNameInput.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/InlineNameInput.tsx))
  - **概要**: ツリー行などのインライン名前変更入力。編集中のみマウントし、Enter/blur で確定、Escape で取消。空・未変更は取消扱い。
  - **主要Props**: `name`, `onRename`, `onCancel`, `className`
- **`InternalPropertiesSection`** ([`src/components/ui/properties/InternalPropertiesSection.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/InternalPropertiesSection.tsx))
  - **概要**: プラグイン生成要素の `plugin_data` を読み取り専用で表示し、全画面ダイアログ (`openPluginDataModal`) を開く「内部プロパティ」セクション。GeneratorNodePanel / CustomLayerInspector / AnnotationInspector / AnnotationGroupPanel で共用。
  - **主要Props**: `data`, `viewerTitle`, `modalTitle`, `modalSubtitle`, `hideWhenEmpty`


---

## 3. アプリケーション機能パネル & モーダル (`src/components/ui/`)

- **`TopMenu`** ([`src/components/ui/shell/TopMenu.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/TopMenu.tsx))
  - **概要**: アプリケーション最上部のメニューバー (File, Edit, View, Help)、中央のプロジェクト名表示・未保存状態（`isDirty`）インジケータバッジ、およびウィンドウ操作コントロール。
  - **主要Props**: なし
- **`PathRouterMenu`** ([`src/components/ui/shell/PathRouterMenu.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/PathRouterMenu.tsx))
  - **概要**: トップバーに配置されるパス計算アルゴリズム選択、パラメータ設定、自動再計算トグル用ドロップダウンメニュー。
  - **主要Props**: なし
- **`ToolPanel`** ([`src/components/ui/shell/ToolPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/ToolPanel.tsx))
  - **概要**: 画面左端に配置されるメインツール切り替えバー (Select, Add Waypoint, Export Region, Import/Export/Settings等)。下端のインポート（`FileInput`）とエクスポート（`FileOutput`）のボタンは、ツールチップと `aria-label` で中身を説明する（`Import... (waypoints, maps, option schema, templates, plugins)` / `Export Project / Waypoints...`。後者は File メニューと同じ名前）。
  - **主要Props**: なし
- **`LayerPanel`** ([`src/components/ui/layers/LayerPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/layers/LayerPanel.tsx))
  - **概要**: マップレイヤー (`ProjectMapLayer`)、ベクター図形/プラグイン生成レイヤー (`CustomLayer`)、レイヤーグループ (`LayerGroup`)、エクスポート領域 (`ExportRegion`) を管理するパネル。マップ・カスタムレイヤー・グループは、レイヤーツリー（`LayerTree`。共通の `TreeView` 上）に 1 本の「Layers」として並び、ドラッグ&ドロップ・Alt+↑↓・Ctrl+G で並べ替え・入れ子・グループ化ができる。行は名前・種類・表示の目・複製や削除などの操作だけを持ち、姿勢・閾値・使用領域などの設定は右ペインの Inspector（上記）で編集する。共通シェル構造（`LayerCardShell`）は `RegionCard` と `GeoMapCard` が使う。エクスポートレギオンセクションは開閉トグル（アコーディオン）と登録数バッジを備え、必要時のみ展開して編集可能。
  - **構成ファイル** (`ui/layers/`): `LayerTree`（レイヤーツリー。`TreeView` に行を渡し、DnD の可否・展開・選択を接続）, `LayerTreeContextMenu`（右クリックメニュー：グループ化・名前変更・解除・複製・削除・グループから出す など）, `LayerCardShell`（カード枠・ヘッダー共通部）, `MapClipEditor`（使用領域：オン/オフ、キャンバス上でのドラッグ描画（Draw on canvas）、左右上下の半分プリセット、矩形の X/Y/W/H 入力と追加/削除。マップの Inspector から使う）, `RegionCard`, `GeoMapCard`（背景地図：ベースマップ切替・不透明度・原点・オフセット/回転・「Align on canvas」）, `GeoOriginFields`（原点の緯度経度/UTM 入力）, `LayerVisibilitySetBar`（レイヤー表示セット。共通の `NamedSetBar` の上に作る：プルダウンで選ぶと適用。新規保存・現在の表示での更新・名前変更・削除。保存後に追加されたレイヤーがあるセットは「(needs update)」、適用後に手で表示を変えたセットは「(modified)」と表示し、前者は警告バナーから更新できる。レイヤーが 1 つもないときは表示しない）
- **`NamedSetBar`** ([`src/components/ui/common/NamedSetBar.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/NamedSetBar.tsx))
  - **概要**: 名前付きで保存した状態（レイヤー表示セット、ウェイポイント抑制セット）を選ぶバー。プルダウンで選ぶと適用し、新規保存・現在の状態での更新・名前変更・削除のボタンを持つ。選択中のセットが全体を覆っていないときは警告と「Update」を出す。
  - **主要Props**: `sets`, `activeId`, `texts`（`selectLabel`・`stateNoun`・`confirmDelete`）, `labelOf`, `onApply` / `onSave` / `onOverwrite` / `onRename` / `onDelete`, `undecidedWarning`
- **`GeoAttribution`** ([`src/components/ui/overlays/GeoAttribution.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/overlays/GeoAttribution.tsx))
  - **概要**: 背景地図の表示中に、選択中のベースマップの帰属表示（例: © OpenStreetMap contributors）をキャンバス右下へ表示する。
  - **主要Props**: なし
- **ツリー部品** (`ui/trees/`): `WaypointTree` 本体と行 `WaypointTreeRow`、ツリーの上に置く抑制セットのバー `WaypointSuppressionSetBar`（`NamedSetBar` を使う。表示条件は、ウェイポイントかセットが 1 つでもあること。保存後に追加したノードがあるセットは「(needs update)」、適用後に手で抑制を変えたセットは「(modified)」）、挿入位置バー `InsertionBarItem`（ウェイポイントは挿入位置を持つため独自実装。理由は ARCHITECTURE.md）。`AnnotationTree` は共通部品の上に作る。
  - `WaypointTreeRow` の行（`SortableTreeNodeItem`）は `memo`。ハンドラーは全行で共通の固定の関数（行の `id` を引数に取る）、抑制・非表示のフラグは個別の boolean で受け取る。
  - `WaypointTreeRow` の右端には、抑制（`Ban`）と非表示（目）の切り替えボタンを置く。どちらも、自分のフラグが立っているときだけ常に見え、それ以外は行にホバーしたときに出る。上のグループから受け継いだ抑制・非表示はボタンを薄くし、ツールチップで伝える。抑制した行は薄くして名前に取り消し線を引き、番号を `[—]` にする。表示メニューの強調表示がオンのときは、抑制・非表示の行の左端に色の帯（`border-l-exclusion-suppressed` / `border-l-exclusion-hidden`）を付ける。右クリックメニューの「抑制する／抑制を解除する」「非表示にする／表示する」は、選択中のノードをまとめて切り替える（対象がすべて立っていれば解除）。
- **共通ツリー** (`ui/trees/core/`、純関数は `utils/treeCore.ts`):
  - `TreeView`（`treeId`、`model: TreeModel`、`selectedIds` / `onSelectionChange`、`renderRow(row)`、`onToggleVisible`、`onRename`、`editingId` / `onEditingChange`、`canDrop` / `onDrop`、`onItemContextMenu` / `onBackgroundContextMenu`、`flashingId`、`emptyState`）。行の一覧化・DnD（`computeDropTarget`）・閉じたグループの自動展開・F2・Alt+↑↓・選択項目の祖先の自動展開を担う。
  - `TreeRow`（行の枠：ドラッグハンドル、開閉の矢印、アイコン、名前（インライン編集は `InlineNameInput`）、バッジ、操作ボタン、ドロップ位置の表示）。インデントは `TREE_INDENT_PX`。
  - `TreeToggleButton`（行の右端の小さな切り替えボタン。`pressed`・`icon`・`label`・`title`・`toneClassName`（通常は `TREE_TOGGLE_MUTED`）・`revealOnHover`。`TreeRow` の目と、`WaypointTreeRow` の抑制・非表示が使う）。
  - `TreeModel`（`rootIds` と `childrenOf(id)`）、`visibleTreeRows`、`treeParentIndex`、`treeAncestorIds`、`computeDropTarget`。
- **プラグイン入力フォーム** (`ui/plugins/`): `PluginInputEditor` が入力種別ごとに `PointInputForm` / `PointsListInputForm` / `RectangleInputForm` / `WaypointSelectInputForm` / `AnnotationSelectInputForm` / `CustomLayerSelectInputForm` を切り替える
- **条件付き書式** (`ui/settings/`): `ConditionalStylesTab` が `ConditionEditor`（ネスト可能な条件グループと、list / map の各要素に対する要素条件 `ConditionCollectionEditor`。プロパティ候補は `ConditionScope`（ルートは実効スキーマ、要素条件の中は要素型）から導出する）と `StyleOverrideEditor`（要素別スタイル上書き）を組み合わせる
  - **主要Props**: なし
- **`WaypointTreePanel`** ([`src/components/ui/trees/WaypointTreePanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/trees/WaypointTreePanel.tsx))
  - **概要**: ウェイポイントツリー (`WaypointTree`) を単独でフルハイト表示する専用パネルコンポーネント。
  - **主要Props**: なし
- **`AnnotationTreePanel`** ([`src/components/ui/trees/AnnotationTreePanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/trees/AnnotationTreePanel.tsx))
  - **概要**: アノテーション一覧 (`AnnotationTree`) を単独でフルハイト表示する専用パネルコンポーネント。
  - **主要Props**: なし
- **`ObjectsPanel`** ([`src/components/ui/trees/ObjectsPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/trees/ObjectsPanel.tsx))
  - **概要**: ウェイポイントツリー (`WaypointTree`) とアノテーション一覧 (`AnnotationTree`) を統合してホストするレガシー/互換用オブジェクトパネル。
  - **主要Props**: なし
- **`WaypointTree`** ([`src/components/ui/trees/WaypointTree.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/trees/WaypointTree.tsx))
  - **概要**: 全 Waypoint / ジェネレーター要素を階層表示・ドラッグ＆ドロップで並び替えるツリーペイン。Shiftキーによる範囲選択、不連続選択を含む複数ノードの一括ドラッグ並び替え（連続化配置 & DragOverlayによるスタックカード視覚表示）、右クリックコンテキストメニュー（単一/複数選択項目の一括複製・一括削除・アンカー設定・内部プロパティ表示・Explode）に対応。
  - **主要Props**: なし
- **`AnnotationTree`** ([`src/components/ui/trees/AnnotationTree.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/trees/AnnotationTree.tsx))
  - **概要**: アノテーションオブジェクトの一覧表示、ドラッグ＆ドロップ並び替え、可視性/ラベル表示トグル、削除、名前編集、複製、配置モード開始トリガーを提供するコンポーネント。
  - **主要Props**: なし
- **`PropertiesPanel`** ([`src/components/ui/properties/PropertiesPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/properties/PropertiesPanel.tsx))
  - **概要**: 現在選択されている Waypoint またはジェネレーターの属性を編集するインスペクター右ペイン。何も選ばれていないときは、`InspectorFocusToggle`（選択したら Inspector に切り替えるか、のスイッチ。`autoFocusInspector`）を表示する。複数選択では、Transform（X/Y/Z/Yaw）とカスタムオプションの欄に共通の値を表示し、違う項目は空欄（Mixed）にする。カスタムオプションは選択中のウェイポイントとグループ・ジェネレーターの中のウェイポイント（`waypointAttributeTargets`）に `setNodesOptions` で設定する。
  - **主要Props**: なし
- **`PluginListPanel`** ([`src/components/ui/plugins/PluginListPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/plugins/PluginListPanel.tsx))
  - **概要**: 利用可能なプラグイン（経路自動生成アルゴリズム）を一覧表示し、クリックで起動するサイドパネル。
  - **主要Props**: `onSelectPlugin`
- **`PluginParamsPanel`** ([`src/components/ui/plugins/PluginParamsPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/plugins/PluginParamsPanel.tsx))
  - **概要**: 選択中プラグインの実行パラメータ設定・インタラクション入力トリガーフォーム。初期値は `utils/pluginParamPresets.ts` の `resolvePluginParams`（manifest の `default` の上に、プロジェクトに記憶した値を重ねる。合わなくなった値は捨てる）。「このパラメータを記憶する」チェックボックスは `pluginParamPresets` にそのプラグインの値があるかを表し、オンの間は値を変えるたびに記憶値も更新する（`properties` のみ。キャンバスの入力は記憶しない）。「既定値に戻す」はプロパティだけを manifest の `default` に戻す。パイプラインは対象外。
  - **主要Props**: `pluginId`
- **`PluginInputEditor`** ([`src/components/ui/plugins/PluginInputEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/plugins/PluginInputEditor.tsx))
  - **概要**: プラグインが必要とする入力（座標 `point`、点群 `points`、領域 `rectangle`、参照 `waypoint`、アノテーション `annotation`、カスタムレイヤー `custom_layer`）の定義・編集エディタ。
  - **主要Props**: `inputDef`, `value`, `onChange`, `canvasEdit?`（`{ active, onToggle }`。渡すと「キャンバスで編集」／「完了」ボタンを出す。生成済みジェネレーターの座標の入力で使う）, `unapplied?`（保存済みの入力と違うときに「未適用（再生成で反映）」を出す）
- **`ExportModal`** / **`ExportMapsModal`** ([`src/components/ui/modals/ExportModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/ExportModal.tsx))
  - **概要**: Handlebars/Jinja テンプレートによる Waypoint エクスポート画面、および切り出しマップ画像の単体エクスポートモーダル。`ExportModal` の編集はドラフトとして保持され、「保存のみ」「保存してエクスポート」でのみプロジェクトへ反映（キャンセル/Esc で破棄）。マップ出力の項目にはレイヤー表示セット、ウェイポイント出力の項目には抑制セットの選択欄（どちらも共通の `ExportSetField`）があり、未選択なら現在の表示状態・抑制状態で出力する。抑制セットはツリーを変えずに仮のノードへ当てて出力し、番号はそのセットのルートで詰める。セットごとの一覧はバックエンドへ `waypoint_variants` として 1 回だけ渡し、項目は `waypoint_variant` の添字で選ぶ。パスパターンでは `{{set}}`（項目のセット名。未選択は `current`）が使える。参照先のセットが削除されている項目や、同じパスに書き込むウェイポイント項目があるときはエクスポートしない。マップ出力の項目には、マップ一覧ファイル（map_list.txt）の出力と既存ファイルの扱い（重複を除いて追記／競合設定に従う）を選ぶ欄（`ExportMapListField`）もあり、同じフォルダに出る項目をまたいで 1 つの一覧にまとめる。ファイル名・バックアップ名の日時は画面を開いた時刻（出力ツリープレビュー右上の「基準時刻」と更新ボタンで取り直せる）。
  - **構成**: 左の出力ツリーと追加ボタンは `ExportTreePane`、右の項目設定は `ExportItemInspector`（その中の出力パス入力と変数チップは `ExportPathFields`）。どちらも `memo` で、`useExportPlan` は渡すハンドラーを `useStableCallback` で固定している。ツリーのファイル行は値だけを props に取る `memo` の行で、key は項目 ID と出力の種類（マップ一覧はパス）なので、パスの入力中も行が作り直されない。
  - **出力パス**: `ExportPathFields` は、項目のパスを「フォルダ」「ファイル名」「拡張子」の 3 つの欄で編集する。変数チップは、最後にキャレットがあったフォルダかファイル名の欄に入る（最初はファイル名）。ウェイポイントの拡張子は「拡張子をエクスポート形式に合わせる」（既定 ON）で形式に従い、外すと任意の拡張子を入力できる。マップの拡張子はマップ形式で決まり、表示だけ。保存形式は `utils/exportPathParts.ts`：フォルダとファイル名は `relativePathPattern` に拡張子なしで持ち（最後の区切りで分ける）、拡張子は `extensionMode` / `customExtension` で持つので、パスの文字列から拡張子を推測しない。`extensionMode` の無い古い項目は、出力時は従来の規則のまま。欄を編集するか形式を変えたときに、従来の規則で分けて新しい形式で保存する（出力は変わらない）。ツリーのフォルダ行のボタン（`FolderRow`）は、選択中の項目のフォルダを、そのフォルダの展開前のパターン（`TreeDirectoryNode.directoryPatterns`。`resolveExportFiles` が各ファイルに付ける `directoryPattern` から作る）にする。複数のパターンが同じフォルダになる場合はメニューで選ぶ。
  - **テンプレートの見失いと写し**: ウェイポイント項目の形式選択は `ExportWaypointSourceField`。参照先のカスタムテンプレートが無い項目は「（見つからないテンプレート）」として選ばれたまま表示し、エラーを出す（有効な項目があるとエクスポートしない）。写し（`scope: 'snapshot'`）を使う項目は選択肢に `[写し]` を付け、`TemplateSnapshotNotice` で警告する。ツリーの行のアイコンは `exportItemAlerts.ts`（エラー／警告）から出す。
- **`TemplateSnapshotNotice`** (`ui/settings/TemplateSnapshotNotice.tsx`): テンプレートが写しのとき、警告と「このPCのグローバルに登録」「このプロジェクト専用にする」（`setExportTemplateScope`）を出す。その PC の Global テンプレートの出力が、プロジェクト保存時の写しと異なるときは注記を出す。統合エクスポートの項目設定と `ExportTemplatesTab` で共用。
  - **主要Props**: `isOpen`, `onClose`
- **`ImportHubModal`** ([`src/components/ui/modals/import/ImportHubModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/import/ImportHubModal.tsx))
  - **概要**: あらゆるインポートの入口（左ツールバー下端のインポートボタン / File > Import... / Ctrl+I / ワークフローの `open_import_modal`）。最初に取り込む対象の種類（`importCategories.ts`）を選び、その種類の取り込み画面（パネル）へ進む。ヘッダーの「戻る」で種類の選択に戻れる。設定画面など別の場所からは `setImportModalOpen(true, category)` で種類を指定して選択を飛ばせる（`uiSlice.importModalCategory`。開くたびに初期化される）。
  - **構成ファイル** (`ui/modals/import/`): `WaypointImportPanel`（外部ファイルのウェイポイント。書式・フィールドマッピングを指定）, `OptionSchemaImportPanel`（スキーマファイル。項目単位の差分を見て採否を選ぶ。マージ結果は `validateSchema` で検証し、不正なら取り込めない）, `TemplateImportPanel`（`.wpt_template`。同名テンプレートがあれば内容の差分を見せ、上書き／別テンプレートとして追加を選ぶ）, `ProjectImportPanel` + `ProjectImportCategoryRow` + `useProjectImport`（他のプロジェクト `.wptroj` から、設定とデータをカテゴリ単位で選んで取り込む。設定は今のプロジェクトとの差分を見て採否を決め、データは新しい ID で追加する）, `LaunchImportPanels`（マップ・プラグイン。既存サービスにファイル選択から任せる）, `diffRows`（差分を `ItemDiffRow` にする関数）。
  - **主要Props**: `isOpen`, `onClose`
- **`SettingsModal`** ([`src/components/ui/modals/SettingsModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/SettingsModal.tsx))
  - **概要**: アプリ設定ダイアログ。`GeneralTab`（Waypoint Index Start / Decimal Precision / Export Integers as Float（整数も float で出力。`ToggleSwitch`）/ Python パス）, `AppearanceTab`, `OptionSchemaTab`（Waypoint Options / Global Fields / Definitions の3セクション。行 UI は `optionSchema/FieldEditor` を共用）, `ConditionalStylesTab`, `RobotFootprintTab`, `ExportTemplatesTab`（テンプレートごとに Engine (`Handlebars`/`Jinja`) を選択できる。変数チップは Core / Global / Geo Origin（位置合わせ後のマップ原点 `geo.*`）/ Custom Options / Raw Options）, `PluginsTab` の7タブを保持。
  - **サイドバー**: `TAB_GROUPS` で「すぐ反映」（General / Appearance / Conditional Styles / Export Templates / Plugins）と「Apply で反映」（Option Schema / Robot Footprint）に分けて並べる。
  - **未適用の確認**: Apply が要るタブは `onDraftChange` で下書き（`SettingsDraft`）を知らせる。タブの移動と閉じる操作（× / Esc / 背景）は `confirmLeave` を通り、下書きがあれば「Apply して〜 / 破棄して〜 / キャンセル」を選ばせる。下書きがなければすぐ動く。
  - **主要Props**: `isOpen`, `onClose`
- **`optionSchema/FieldEditor`** ([`src/components/ui/settings/optionSchema/FieldEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/FieldEditor.tsx))
  - **概要**: Option Schema の1フィールド分（Key/Label/Required/Description + 型仕様 + 既定値/値）を編集する行。`OptionSchemaTab` の Waypoint Options / Global Fields、および `FieldListEditor`/`VariantListEditor` から呼ばれる object のフィールド・union のバリアントフィールドで共用する。型仕様の編集自体は再帰的な `TypeSpecEditor` に委譲し、既定値/値は `OptionValueEditor` による型付き入力で編集する（CSV テキストは廃止）。`scope`（自身の `optionPresets.ts` 走査上の位置。例: `options.tolerance`）と `isAppliedAndUnchanged` は、そのまま `TypeSpecEditor`（延いては Presets パネル）へ渡す。
  - **主要Props**: `field`, `kind`（`'option' | 'global' | 'field'`。キー入力の読み上げ名と、値の列が「既定値」か「値」（`global`）かを決める）, `value`, `definitionNames`, `scope`, `isAppliedAndUnchanged`, `isDuplicateName`, `onChangeField`, `onChangeValue`, `onRemove`
- **`optionSchema/TypeSpecEditor`** ([`src/components/ui/settings/optionSchema/TypeSpecEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/TypeSpecEditor.tsx))
  - **概要**: 値の型仕様（`TypeSpec`）を再帰的に編集する。Type セレクトで `ref` を含む全種別を選べ、`list`/`object`/`map`/`union` はそれぞれ要素・フィールド・値型・バリアントを、同じ `TypeSpecEditor`/`FieldListEditor` で再帰的に編集するため、GUI 上のネストの深さに実質的な制限が無い。`string` の選択肢は `ChoicesEditor` で、`ref` は `definitionNames` からのセレクトで編集する。`ref` 以外の全型の末尾に `PresetListEditor` を出す。`scope` は再帰の各段で `optionPresets.ts` の走査と同じ形式（`.item`/`.value_type`/`.fields.<name>`/`.variants.<value>.fields.<name>`）に伸ばして渡す。
  - **主要Props**: `spec`, `onChange`, `definitionNames`, `fieldName`, `scope`, `isAppliedAndUnchanged`
- **`optionSchema/FieldListEditor`** ([`src/components/ui/settings/optionSchema/FieldListEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/FieldListEditor.tsx))
  - **概要**: `object` のフィールド一覧、または `union` の1バリアント分のフィールド一覧を編集する。各行は `FieldEditor` で、ネストする型に制限は無い。各フィールドの `scope` は `${parentScope}.fields.${name}`。
  - **主要Props**: `fields`, `onChange`, `definitionNames`, `parentScope`, `isAppliedAndUnchanged`, `addLabel`
- **`optionSchema/VariantListEditor`** ([`src/components/ui/settings/optionSchema/VariantListEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/VariantListEditor.tsx))
  - **概要**: `union` の判別キー (`discriminator`) に対する値ごとのバリアント一覧を編集する。バリアントの追加・削除・値/ラベルの編集、および各バリアントのフィールド一覧（`FieldListEditor`。`parentScope` に `.variants.<value>` を足して渡す）を持つ。
  - **主要Props**: `variants`, `onChange`, `definitionNames`, `parentScope`, `isAppliedAndUnchanged`
- **`optionSchema/DefinitionListEditor`** ([`src/components/ui/settings/optionSchema/DefinitionListEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/DefinitionListEditor.tsx))
  - **概要**: `OptionsSchema.definitions`（名前付き型定義）の一覧を編集する。各定義は Name/Label/Description + `TypeSpecEditor`（`scope: definitions.<name>`）で構成され、他のフィールドから `ref` で参照できる。
  - **主要Props**: `definitions`, `onChange`, `isAppliedAndUnchanged`
- **`optionSchema/PresetListEditor`** ([`src/components/ui/settings/optionSchema/PresetListEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/PresetListEditor.tsx))
  - **概要**: 型仕様が持つ `presets`（名前・ラベル・`OptionValueEditor` による型付きの値）の追加・編集・削除、および `preset_only` の切り替えを行う。`isAppliedAndUnchanged` のとき（Apply/Import 直後で未適用の編集が無いとき）だけ、ストアの `nodes`/`annotationObjects`/`globals` を `optionPresets.ts` の `countPresetUsages`/`replaceMatchingValuesWithPreset` と突き合わせ、`scope` ごとの使用件数と「一致する未参照の値」の件数を表示し、後者を1つの履歴トランザクションで参照へ一括置換するボタンを出す。
  - **主要Props**: `spec`, `onChange`, `scope`, `isAppliedAndUnchanged`
- **`optionSchema/ChoicesEditor`** ([`src/components/ui/settings/optionSchema/ChoicesEditor.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/optionSchema/ChoicesEditor.tsx))
  - **概要**: `string` 型の選択肢 (`enum_values`) をチップの追加・削除で編集する。既定値欄と紛らわしかった CSV テキスト入力を置き換えたもの。
  - **主要Props**: `values`, `onChange`, `fieldName`
- **`AppearanceTab`** ([`src/components/ui/settings/AppearanceTab.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/AppearanceTab.tsx))
  - **概要**: 外観・表示設定タブ。デザインスタイル（Carbon / Linear / Fluent 2 / Material 3。`designStyle`）、配色（Light / Dark。`themeMode`）、アクセント（Style Default / Indigo / Emerald / Ocean / Amber / Purple / Midnight。`themePreset`。Style Default の見本色は選択中のスタイルの primary）、UI サイズ（90〜150%。`uiScale`）、マップ透過度、パス外観（色・透過度・幅同期）、ROS占有グリッド閾値（障害物・フリー・ネゲート）の設定を提供。すべてすぐ反映される。
  - **主要Props**: なし
- **`ConditionalStylesTab`** ([`src/components/ui/settings/ConditionalStylesTab.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/ConditionalStylesTab.tsx))
  - **概要**: 条件付き書式（Conditional Styles）設定タブ。対象要素（Waypoint, Path, Footprint, Annotation）、ネスト可能なAND/OR条件グループ、スタイルオーバーライド（色、線幅、破線、形状、強制表示、寸法直接参照等）のCRUD、優先順位並び替え、JSONエクスポート/インポートを提供。
  - **主要Props**: なし
- **`RobotFootprintTab`** ([`src/components/ui/settings/RobotFootprintTab.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/RobotFootprintTab.tsx))
  - **概要**: ロボットのフットプリント（円形・矩形・多角形）の定義・寸法設定・ROS Nav2 形式テキスト入出力、およびリアルタイム SVG プレビュー。
  - **主要Props**: なし
- **`TabSectionHeader`** ([`src/components/ui/settings/TabSectionHeader.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/TabSectionHeader.tsx))
  - **概要**: 設定モーダル内の各設定タブ専用共通ヘッダー部品。タイトル、説明、アイコン、バッジ、右上アクションをサポート。狭いときはアクションが次の行に折り返す。`SettingsPage` の `header` に渡す。
  - **主要Props**: `title`, `subtitle`, `icon`, `badge`, `actions`
- **`SettingsPage`** ([`src/components/ui/settings/SettingsPage.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/SettingsPage.tsx))
  - **概要**: 設定タブの枠。見出し（`header`）を固定し、本文だけをスクロールさせるので、Apply などのボタンが常に見える。同じファイルに、下書きをモーダルへ知らせる `useReportSettingsDraft(report, isDirty, apply, discard)`、見出しに置く `UnappliedBadge`（未適用の変更）と `DiscardChangesButton`（変更を破棄）がある。
  - **主要Props**: `header`, `children`
- **`PageSection`** ([`src/components/ui/common/PageSection.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/common/PageSection.tsx))
  - **概要**: スクロールするモーダル本文（設定の各タブなど）の区切り。見出し（タイトル、説明、アイコン、右端のボタン）は、その区切りが見えている間スクロール領域の上端に残り、次の区切りの見出しに押し出されて入れ替わる。`variant="card"`（既定）は中身もカードに入れ、`variant="plain"` は見出しの帯だけ（中身が自分でカードを持つ一覧向け）。規則は [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) §5 ⑤。
  - **主要Props**: `title`, `description`, `icon`, `actions`, `variant`, `children`
- **`SettingsRow`** ([`src/components/ui/settings/SettingsRow.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/settings/SettingsRow.tsx))
  - **概要**: 左側ラベル・説明と右側コントロールを均一に配置する設定行部品。水平・垂直レイアウトをサポート。
  - **主要Props**: `label`, `labelRight`, `description`, `children`, `vertical`
- **`PathRouterMenu`** ([`src/components/ui/shell/PathRouterMenu.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/PathRouterMenu.tsx))
  - **概要**: トップバーに常駐するパス計算・ルーター設定ポップアップメニュー。経路補間アルゴリズム（直線 / Dijkstra等）の選択、パラメータ設定、自動再計算トグル、パス色・透過度・線幅・Footprint幅同期などの表示設定を提供。
  - **主要Props**: なし
- **`KeyboardShortcutsModal`** ([`src/components/ui/modals/KeyboardShortcutsModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/KeyboardShortcutsModal.tsx))
  - **概要**: 定義されているショートカットキー一覧を表示するヘルプダイアログ。
  - **主要Props**: `isOpen`, `onClose`
- **`WelcomeModal`** ([`src/components/ui/modals/WelcomeModal.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/modals/WelcomeModal.tsx))
  - **概要**: ツール起動時およびファイルメニューから呼び出せるプロジェクト選択・ウェルカム画面。新規作成、既存プロジェクトを開く、直近開いたプロジェクト一覧のロードを提供。
  - **主要Props**: `isOpen`, `onClose`
- **`ThemeInjector`** ([`src/components/ui/shell/ThemeInjector.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/ThemeInjector.tsx))
  - **概要**: `designStyle`（Carbon / Linear / Fluent 2 / Material 3）、`themeMode`（Light / Dark）、アクセント（`themePreset`。`'default'` はスタイル標準のアクセント）、および Custom UI（`customUiConfig.theme`。`style` でスタイルを固定できる）のカラー・カスタムCSS変数を `utils/design/resolveDesign.ts` の `resolveDesignVariables` で CSS 変数一式にし、`color-scheme` とともに DOM の `:root` に注入する。UI サイズ（`uiScale`）は `html` の `font-size` を倍率にする（100% のときは指定しない）。アンマウント時にクリーンアップする。
  - **主要Props**: なし
- **デザインスタイル** (`src/utils/design/`): `types.ts`（`DESIGN_STYLE_IDS`、`DesignPalette`、`DesignShape`）、`styles/{carbon,linear,fluent,material}.ts`（スタイルごとの色と形）、`accent.ts`（`withAccent`、`readableTextOn`、`contrastRatio`、`hexWithAlpha`）、`resolveDesign.ts`（`DESIGN_STYLES`、`isDesignStyleId`、`resolveDesignVariables`）、`uiScale.ts`（`UI_SCALES`、`normalizeUiScale`、`stepUiScale`、`formatUiScale`）。トークンの使い方は [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)。
- **表示言語と文言** (`src/utils/i18n/`): `language.ts`（`LANGUAGES`、`LanguageSetting`、`resolveLanguage`、`normalizeLanguageSetting`、`LANGUAGE_NATIVE_NAMES`）、`translate.ts`（`t`、`translate`、`MessageKey`、`Translate`（helper が受け取る `t` の型）、`isMessageKey`、`setCurrentLanguage` / `getCurrentLanguage`）、`messages/ja.ts`・`messages/en.ts`（辞書）。
  - **主要Props**: なし
- **`WorkflowPanel`** ([`src/components/ui/workflow/WorkflowPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/workflow/WorkflowPanel.tsx))
  - **概要**: Custom UI モード時にステップバイステップの作業手順をガイドするワークフローパネル。各ステップのアクションボタン、簡易パラメータ、プラグイン入力フォームを表示。
  - **主要Props**: なし
- **`CustomHtmlPanel`** ([`src/components/ui/shell/CustomHtmlPanel.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/CustomHtmlPanel.tsx))
  - **概要**: 外部 HTML ファイルまたはインライン HTML を iframe 経由でパネル内に安全に描画し、PostMessage 経由でアプリ側アクションを呼び出すカスタムパネル。
  - **主要Props**: `tabDef`
- **`PanelRegistry`** ([`src/components/ui/shell/PanelRegistry.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/PanelRegistry.tsx))
  - **概要**: パネルタブID（`project`, `inspector`, `layers`, `plugins`, `workflow`, `custom_html` 等）から対応するパネルコンポーネントを動的に解決・レンダリングするレジストリモジュール。
  - **主要Props**: なし
- **`StatusBar`** ([`src/components/ui/shell/StatusBar.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/ui/shell/StatusBar.tsx))
  - **概要**: 画面最下部に常駐する高機能ステータスバー。状態機械と連動した「現在のモードバッジ」および「Escキー遷移先（Next on Esc）ボタン」、バックグラウンドタスク進捗、カーソル世界座標 (X, Y)・相対極座標・ローカル座標、挿入位置インジケータ、選択ノード数/総数カウンター、全経路長 (m)、未保存 (Dirty) インジケータ＆保存ボタン、スナップON/OFFトグル、マップ解像度 (m/px)、UI サイズ（`UiScaleControl`。`UI 112.5%` の表示とクリックで出る選択肢のメニュー）、マップのズーム倍率（`utils/zoomPercent.ts`。一般設定 `zoomReferenceResolution` の地図の等倍が 100%）および Fit ボタンを表示。
  - **主要Props**: なし

---

## 4. 描画・Canvas コンポーネント (`src/components/canvas/`)

- **`MapCanvas`** ([`src/components/canvas/MapCanvas.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/MapCanvas.tsx))
  - **概要**: PixiJS ビューポートの初期化、パン/ズームインタラクション、および描画サブレイヤーの統括を行うコアキャンバス。
  - **主要Props**: なし

### Canvas 描画スタック順序 (Render & Event Priority Hierarchy)
`MapCanvas.tsx` における WebGL コンテナの重なり順（背面から前面）およびポインターイベント優先順位は以下の通り厳格に規定されています（0 と 10 は機能が有効なときだけ描画）：
0. **`GeoTileLayer` (Geo Base Map)**: OSM / 衛星画像などの背景地図タイル（最背面）
1. **`LayerStack`** (`layers/LayerStack.tsx`, `label="layer-stack-group"`): マップレイヤー（`MapLayerSprite`）と手動ベクター／プラグイン生成カスタムレイヤーを `layerOrder` の順（下から上）に描画。エクスポート／占有プレビュー中はブレンド画像に置き換わり、参照レイヤーだけがその上に残る。編集ツールのプレビュー（`MapEditToolOverlay`）は最上位
2. **`GridLayer`**: 1m メッシュ等のワールドグリッド線
3. **`PathLayer`**: ウェイポイント間パス補間線・コリドー帯
4. **`FootprintLayer`**: ロボット形状フットプリント表示
5. **`AnnotationLayer`**: アノテーション図形（Point, Line, Rect, Circle等）
6. **`WaypointLayer`**: 属性カードの引き出し線、ウェイポイント矢印マーカーと回転ハンドル、番号の札、属性カード（この順に背面から。選択中とホバー中の引き出し線は最前面）
7. **`PluginLayer`**: プラグイン自動生成プレビューおよび Interaction Hints 視覚補助。`generator_input_edit` 中は対象のジェネレーターの入力だけを描き（編集中の入力は不透明、他は半透明）、向きを持つ点に向きのハンドルを付ける
8. **`ExportRegionLayer`**: マップ切り出しエクスポート枠
9. **`SnappingGuideLayer`**: 直交スナップガイド線および数値入力 HUD（最前面）
10. **`GeoAlignMarkerLayer`**: 背景地図の位置合わせ中だけ、地図の原点位置と東方向のマーカーを描画
11. **`MapClipEditLayer`**: マップの使用領域を編集中（`map_clip_edit`）だけ、対象レイヤーの領域を半透明の枠で描画し、各矩形の 8 つのリサイズハンドルを置く
12. **`BasePoseMarkerLayer`**: Inspector の対象がウェイポイントのグループ／ジェネレーター、アノテーションのグループのあいだだけ、その基準位置と向きのマーカーを描画（`GeoAlignMarkerLayer` の直後に置く）

### Canvas 補助モジュール (`src/components/canvas/`)
- **`MapLayerSprite`** (`MapLayerSprite.tsx`): 占有格子画像 1 枚を ROS 原点に合わせて描画し、占有ハイライトフィルタを適用。マップインスタンスに使用領域（`clip`）があるときは、ワールド座標の矩形和集合を Pixi マスク（`utils/clipMask.ts`）として適用する。
- **Hooks** (`canvas/hooks/`): `useTileTextures`（背景地図タイルの取得要求とテクスチャ共有キャッシュ）, `useGeoMapAlign`（背景地図のドラッグ位置合わせ）, `useMapClipEdit`（マップの使用領域のドラッグ描画・ハンドルでのリサイズ）, `useAttributeCardDrag`（属性カードのドラッグ）, `useProgressiveCards`（属性カードを 1 フレームに数十枚ずつ描く。1 歩ぶんの計算は `utils/progressiveCards.ts`）, `useWindowSize`, `useCanvasTheme`（背景色・テーマ解決）, `useBlendedPreview`（エクスポート／占有プレビューのブレンド画像取得。バックエンドが返す RGBA のバイト列から直接テクスチャを作る。要求に増える番号を付けて古い計算を打ち切らせ、設定 `enableBlendCache` に応じて手描きレイヤーの `RasterCache` とバックエンドの `DecodeCache` を持つ・手放す）, `useSnapping`, `useAnnotationEdit`, `useMapEdit*`（ツール別編集）, `useMapEditDrawGesture`（図形の描画 4 種に共通の開始・確定。小さすぎる図形は取り消し、自動作成したレイヤーも消す）, `useHistoryGesture`（ジェスチャーを履歴トランザクションで包む。`begin({ onAbort })` / `end` / `cancel`。中断とアンマウントでは開始前の状態に戻す）, `usePluginInputEdit`（プラグインの座標の入力のドラッグ: 点の移動・向き、点のリストへの追加・移動・削除、矩形の描画・移動・リサイズ・回転。`grab` / `place` / `update` / `end` / `abort`。`generator_input_edit` 中の確定は入力編集専用の Undo に記録する）
- **純粋関数** (`canvas/utils/`): `viewport`（screen⇔world 変換・フィット・ズーム）, `hitTest`（矩形入力ハンドル判定・プラグインの座標の入力の判定 `hitTestPluginInputs` とその上のカーソル `pluginInputCursor`・計測スナップ）, `pluginInputGeometry`（点・矩形の入力の型判定と、移動・向き・リサイズ・回転の計算、矩形の角のリサイズカーソル `rectCornerCursor`）, `canvasTheme`（フォールバックグリッド配色）, `attributeCardLayout`（属性カードを重ならないように配置）, `attributeCardContent`（属性カードの中身: 見出しと、入れ子を展開した行の一覧。上限の適用）, `attributeCardArrange`（カード内のテキスト・札・縦線の位置。文字の幅は引数で受け取る）, `waypointSpacing`（ウェイポイントの最近傍距離の中央値。カードの詳しさ `auto` の判定に使う）, `tileCache`（タイルの同時取得数制限・LRU・失敗時の再試行間隔）

### Canvas レイヤー & フィルター群 (`src/components/canvas/`)
- **`OccupancyHighlightFilter`** ([`src/components/canvas/filters/OccupancyHighlightFilter.ts`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/filters/OccupancyHighlightFilter.ts))
  - **概要**: マップ画像を 2D Occupancy Grid の 3 領域（Obstacle: 赤, Free: 緑, Unknown: 紫）にリアルタイム色分けする PixiJS GPU GLSL シェーダーフィルター。
- **`GeoTileLayer`** ([`src/components/canvas/layers/GeoTileLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/GeoTileLayer.tsx))
  - **概要**: 背景地図（OSM / 衛星画像 / カスタム URL）のタイルを、原点・位置合わせ（オフセット/回転）を反映したワールド座標へ配置して最背面に描画。表示範囲と画面解像度からズームを選び、未取得タイルは取得済みの親タイルで代用する。
  - **主要Props**: `scale`, `position`
- **`GeoAlignMarkerLayer`** ([`src/components/canvas/layers/GeoAlignMarkerLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/GeoAlignMarkerLayer.tsx))
  - **概要**: `geo_map_align` モード中に、背景地図の原点位置（回転の軸）と地図の東方向を示すマーカーを描画。
  - **主要Props**: `scale`
- **`BasePoseMarkerLayer`** ([`src/components/canvas/layers/BasePoseMarkerLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/BasePoseMarkerLayer.tsx))
  - **概要**: Inspector の対象（`basePoseTarget`）のグループの基準位置に輪と向きの矢印を描く。基準位置が未保存（中身の中心を使っている）あいだは薄く描く。色は `CANVAS_BASE_POSE_COLOR`。
  - **主要Props**: `scale`
- **`AnnotationLayer`** ([`src/components/canvas/layers/AnnotationLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/AnnotationLayer.tsx))
  - **概要**: Point (円), OrientedPoint (矢印), Line (線分), Rect (矩形), Circle (円形) のアノテーション図形、色枠線、半透明塗りつぶし、変形操作ハンドル、テキストラベルの高速 WebGL 描画およびインタラクション。
- **`MapEditLayer`** / **`MapEditSingleLayer`** ([`src/components/canvas/layers/MapEditLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/MapEditLayer.tsx))
  - **概要**: 手動カスタムレイヤー（ManualCustomLayer）の描画オブジェクト（Line, Rect, Circle, Freehand）の高速 WebGL 描画、塗りつぶし色反映、選択時のリサイズ・回転・端点操作ハンドル描画。
  - 図形は 1 つずつ、ファイル内部の `EditObjectShape`（`memo`。選択は `selected: boolean` で受け取る）で描く。作成中のプレビュー（`MapEditToolOverlay`）も同じものを使う。`MapEditSingleLayer` も `memo`。変わった図形だけが描き直される（`docs/PERFORMANCE.md` 1.2）。
- **`FootprintLayer`** ([`src/components/canvas/layers/FootprintLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/FootprintLayer.tsx))
  - **概要**: 選択中の Waypoint および（表示トグル有効時の）全 Waypoint に対して、ロボットの向き (yaw) に合わせたフットプリント外枠・塗りつぶし・進行方向インジケーターを高速 WebGL 描画。
- **`WaypointLayer`** ([`src/components/canvas/layers/WaypointLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/WaypointLayer.tsx))
  - **概要**: Waypoint 矢印マーカー、属性カード、回転ハンドルの高速 WebGL 描画およびドラッグ操作判定。
- **`AttributeCard`** / **`AttributeCardLeader`** ([`src/components/canvas/layers/AttributeCard.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/AttributeCard.tsx))
  - **概要**: ウェイポイント 1 つの属性カードと、その引き出し線。`WaypointLayer` が中身（`attributeCardContent` → `attributeCardArrange`）と配置を計算して描く。ドラッグ中は、動かしているカードと線だけが再描画される。ホバー中だけ出るカードは点線の枠で描く。同じファイルに、カードの代わりに番号だけを出す `WaypointNumberBadge` と、PixiJS での文字の幅を測る `measureCardText` がある。テキストのスタイルは種類（と折り返し幅）ごとに共有する。
- **`PathLayer`** ([`src/components/canvas/layers/PathLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/PathLayer.tsx))
  - **概要**: Waypoint 同士を接続する直線およびプラグイン計算経路（Dijkstra 回避パス等）の描画。カスタマイズ可能な色・透過度・実寸メートル幅の半透明コリドー（通過帯）およびソリッド中心線のレンダリングに対応。
- **`GridLayer`** ([`src/components/canvas/layers/GridLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/GridLayer.tsx))
  - **概要**: 1m メッシュなどのワールドグリッド線の描画。
- **`PluginLayer`** ([`src/components/canvas/layers/PluginLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/PluginLayer.tsx))
  - **概要**: プラグインの自動生成プレビュー結果および Interaction Hints 補助視覚要素の描画。ジェネレーターの入力の編集中（`generator_input_edit`）は、そのジェネレーターの入力だけを描き、向きを持つ点には向きのハンドル（`headingHandlePosition`）を描く。
- **`SnappingGuideLayer`** ([`src/components/canvas/layers/SnappingGuideLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/SnappingGuideLayer.tsx))
  - **概要**: Waypoint 追加・移動時の直交スナップガイド線および数値スナップインジケーター描画。
- **`ExportRegionLayer`** ([`src/components/canvas/layers/ExportRegionLayer.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/canvas/layers/ExportRegionLayer.tsx))
  - **概要**: マップ部分エクスポート時の選択バウンディングボックスの描画。

---

## 5. アプリケーション共通非描画モジュール (`src/components/common/`)

- **`ShortcutManager`** ([`src/components/common/ShortcutManager.tsx`](file:///home/chuson/develop/waypoint-tool/src/components/common/ShortcutManager.tsx))
  - **概要**: グローバルショートカットキー (`Ctrl+S`, `Ctrl+Z`, `V`, `P` 等) のイベントを一括トリガーする Headless コンポーネント。
  - **主要Props**: なし

---

## 6. コアストア & ユーティリティ (`src/stores/`, `src/utils/`)

- **`useAppStore`** ([`src/stores/appStore.ts`](file:///home/chuson/develop/waypoint-tool/src/stores/appStore.ts))
  - **概要**: 全状態とアクション（`nodeSlice`, `mapSlice`, `pluginSlice`, `pathCalculatorSlice`, `projectSlice`, `uiSlice` ほか）を提供するメインフック。
- **Services** (`src/services/`): ストアと API を組み合わせるユースケース
  - `notify`（`notify` / `notifyError` / `confirmAction` / `chooseAction`（はい・いいえ・キャンセルの 3 択。ボタン名を指定できる）：`alert`/`confirm` の代替）, `poseEditGuards`（位置調整の前の確認。非表示のレイヤーの警告と、グループ外と共有するマップの扱い。続行の答えは覚え、長押しでも 1 回しか聞かない）, `projectGuard`（未保存変更の破棄確認）, `pluginImport`（プラグインのフォルダ取込・雛形作成）, `importFiles`（インポート対象ファイルの選択と、スキーマ・テンプレート・プロジェクトの読み込み時の検証・正規化。`ImportFileError` はそのまま利用者に見せてよい）, `optionSchemaApply`（スキーマの検証・正規化・消えたプリセットの値への展開・適用。設定画面の Apply とインポートが共用）, `templateImport`（テンプレートの上書き／追加）, `projectImport`（取り込み計画の適用。スキーマを先に適用し、断られたら何も変えない）, `mapImport`（ファイルを選んでマップレイヤーとして追加。レイヤーパネル・ワークフロー・インポートが共用）, `mapRasterize`（レイヤーのラスタライズ。`createRasterCache()` で作ったキャッシュを `prepareLayersForExport` の `rasterCache` に渡すと、手描きレイヤーは `editObjects` と解像度が変わらない間、描いた PNG を使い回す）, `workflowActions`（カスタム UI ワークフロー）
- **API アダプタ** (`src/api/`): `BackendAPI`（Tauri IPC）, `DialogAPI`（ファイル／確認（`ask`、3 択の `choose`）／メッセージダイアログ）, `AppAPI`（バージョン・終了・ウィンドウ操作）。いずれも jsdom / ブラウザでは Mock 実装に自動切替。
- **プラグイン出力・設定の純粋関数** (`src/utils/`): `pluginResult`（出力の正規化）, `pluginBindings`（パイプラインのバインディング解決）, `pluginRegistry`（カスタムプラグイン登録）, `pythonPath`（インタプリタ解決。空は「自動」で、本体の `plugins/python_env.rs` が選ぶ。Store のエイリアスの判定 `isStorePythonAlias`）, `exportPackage`（エクスポート要求の構築）, `footprint`（フットプリント幅）
- **背景地図の純粋関数** (`src/utils/geo/`): `utm`（WGS84 ⇔ UTM）, `webMercator`（XYZ タイル座標・ズーム選択）, `geoTransform`（緯度経度 ⇔ ワールド座標・タイル配置・表示タイル列挙・エクスポート用のマップ原点 `mapOriginGeo`）, `basemapPresets`（OSM / Esri 衛星 / 地理院 / カスタムのプリセットとタイル URL 生成）, `alignDrag`（ドラッグによる移動・回転量の算出）
- **差分・取り込みの純粋関数** (`src/utils/diff/`, `src/utils/import/`): `diff/lineDiff`（行単位の LCS 差分・変更の前後だけを残す折りたたみ）, `diff/itemDiff`（キーで突き合わせた項目単位の差分 `diffByKey`・キー順に依存しない表示用テキスト）, `import/optionSchemaMerge`（スキーマを options / globals / definitions の項目名で突き合わせ、採否に応じてマージ）, `import/idRemap`（取り込むデータの ID 振り直しと、子・親・ソース・レイヤー順・表示セット・実行 ID の参照の付け替え）, `import/projectImportPlan`（取り込みカテゴリの定義・テンプレート／プロファイルの突き合わせ・取り込み計画 `buildProjectImportPlan`）
- **OS をまたぐパスと入力の純粋関数** (`src/utils/`): `pathString`（`/` と `\` の両方を区切りとして扱う `fileNameOf` / `dirNameOf`、Windows / POSIX の絶対パスの判定、ほかの OS のパスの判定 `isForeignAbsolutePath`、同じパスの判定 `isSamePath`、表示用 `toDisplayPath`）, `platform`（`isWindowsHost`）, `browserKeys`（WebView のブラウザ操作（再読み込み・印刷・検索など）になるキーの判定 `isBrowserCommandKey`。`ShortcutManager` が既定の動作を止める）
- **`transformUtils`** ([`src/utils/transformUtils.ts`](file:///home/chuson/develop/waypoint-tool/src/utils/transformUtils.ts))
  - **概要**: Quaternion ⇔ Yaw 変換、アンカー点基準の相対座標算出演算関数群。
  - **主要関数**: `quaternionToYaw`, `yawToQuaternion`, `rotateQuaternionAboutZ`（ロール・ピッチを保ったまま向きを回す）, `calculateAnchorRelativeTransform`
- **一括移動の純粋関数** (`src/utils/`): `rigidTransform`（平面の剛体変換 `RigidTransform`・`transformPoint` / `transformPose`、姿勢の合成 `composePose` と「現在 → 目標」の変換 `transformBetweenPoses`、手描きオブジェクトとアノテーションで共通の rect / circle / line の変換と外接矩形）, `layerGroupTransform`（レイヤーグループの一括移動。剛体変換は `rigidTransform` のものを再エクスポート）, `waypointGroupTransform`（ウェイポイントのグループ／ジェネレーターの移動、基準位置の実効値 `effectiveNodeBasePose`、グループ丸ごとの選択の判定 `wholeGroupSelected`）, `annotationGroupTransform`（アノテーションの各図形の移動、基準位置の実効値 `effectiveAnnotationBasePose`）, `pluginInputTransform`（manifest の入力型だけを根拠に座標入力を動かす `transformInteractionData`、再実行が移動に付いてくるかの判定 `moveFollowing` / `followingOf`、同じ実行の出力で共有された入力を 1 回だけ動かす `moveGeneratorParams`）, `basePoseNormalization`（読み込みと貼り付けの境界で不正な姿勢を落とす `normalizePose2D` / `normalizeBasePoses`）
- **`groupMove`** ([`src/stores/groupMove.ts`](file:///home/chuson/develop/waypoint-tool/src/stores/groupMove.ts))
  - **概要**: ウェイポイントのグループ／ジェネレーター、アノテーションのグループの一括移動。同じプラグイン実行の出力（ジェネレーター・アノテーショングループ・プラグインレイヤー）も一緒に動かすため、スライスをまたぐ処理としてスライスの外に置く。スライスの `transformNodeGroup` / `transformAnnotationGroup` / `clearNodeBasePose` / `clearAnnotationBasePose` はここへ委ねる。
  - **主要関数**: `planGroupMove`（移動後の状態を返す純関数）, `commitGroupMove` / `commitClearBasePose`（履歴 1 回で反映）, `groupMoveScope`（一緒に動く範囲）, `effectiveBasePose`, `basePoseTarget`（Inspector とマーカーが対象にするグループ）
- **`generatorInputEdit`** ([`src/stores/generatorInputEdit.ts`](file:///home/chuson/develop/waypoint-tool/src/stores/generatorInputEdit.ts))
  - **概要**: ジェネレーターの入力をキャンバスで編集するモード（`generator_input_edit`）の対象の判定。
  - **主要関数**: `editableGeneratorInputs`（キャンバスで編集できる座標の入力。パイプラインの出力でなく、プラグインが読み込まれているジェネレーターだけ）, `generatorInputEditTarget`（モード中で、そのジェネレーターだけが選ばれ、入力が編集できるときの対象。それ以外は `null` で、`appStore` の購読がモードを終える）
- **`conditionalStyles`** ([`src/utils/conditionalStyles.ts`](file:///home/chuson/develop/waypoint-tool/src/utils/conditionalStyles.ts))
  - **概要**: マップ要素（Waypoint, Path, Footprint, Annotation）の属性・オプション値を評価し、オーバーレイスタイルをカスケーディング合成・描画する純粋関数群。プロパティパスは `options.navigation.is_through_point` のように `object` フィールドまで辿れる。条件ツリーは rule / group に加え、list の要素・map の値へサブ条件を適用する `collection`（`any` / `all` / `none`、サブ条件は要素からの相対パス）を評価する。
  - **主要関数**: `resolveWaypointConditionalStyle`, `resolvePathConditionalStyle`, `resolveFootprintConditionalStyle`, `resolveAnnotationConditionalStyle`, `evaluateConditionGroup`, `drawDashedLine`, `parseColorSafe`
- **`optionSchema`** ([`src/utils/optionSchema.ts`](file:///home/chuson/develop/waypoint-tool/src/utils/optionSchema.ts))
  - **概要**: Option Schema（`OptionsSchema`）の正規化・ref 解決・検証・パス列挙。旧形式（`list` の `item_type` をフラットに持つ形）を現行の再帰形（`item: { type }`）へ変換する。`definitions`/`ref` の展開（`expandSchemaRefs`）と、スキーマのオブジェクト同一性でメモ化した展開結果の取得（`resolveOptionsSchema`）を提供する。保存・スキーマ編集は `ref` を保ったままの生スキーマで行い、値の表示・編集・条件付き書式評価・エクスポートは `resolveOptionsSchema` を経由した実効スキーマを使う。`resolveTypeSpec`/`coerceSpecDefaultsDeep`（内部）は `presets`/`preset_only` も ref 展開・型変換の対象に含める。`validateSchema` はプリセット名の重複・空欄、値の型不一致、値が別のプリセットを参照すること（連鎖）の禁止、`preset_only` なのにプリセットが0件、を検証する。 `applyGlobalDefaultLinks` は `default_global` を持つフィールドの `default` を参照先グローバルの現在値で上書きして実体化する（`normalizeOptionsSchema` の最後と `setOptionsSchema` から呼ばれる）ため、既定値を読む側は連動を意識しない。`validateSchema` は連動先グローバルの存在・型の妥当性・グローバル自身への指定禁止も検証する。`collectGlobalDefaultLinks` はグローバル名ごとの連動フィールド一覧を返す。設定画面の `FieldEditor` は `SchemaGlobalsContext`（編集中のグローバル一覧と連動一覧）を参照して「固定値 / グローバル変数に連動」の切り替えを出す。
  - **主要関数**: `normalizeOptionsSchema`, `normalizeTypeSpec`, `resolveTypeSpec`, `expandSchemaRefs`, `resolveOptionsSchema`, `validateSchema`, `listPropertyPaths`（`object` / `union` を展開）, `listCollectionPaths`, `findOptionSpecAtPath`, `findSpecAtPath`, `getElementSpec`, `listElementPropertyPaths`, `listValueCandidates`（条件エディタの候補表示用）
- **`optionValues`** ([`src/utils/optionValues.ts`](file:///home/chuson/develop/waypoint-tool/src/utils/optionValues.ts))
  - **概要**: `TypeSpec`/`FieldDef` に従った値の再帰的な変換・検証・既定値解決・生成・比較を行う純粋関数群。Option Schema の値まわり（インポートの型変換、Inspector の入力、キャンバスラベル、Generator の差分検出、エクスポートの `options`/`raw_options` 分離、エクスポート前の必須チェック）はすべてここに集約する。`validateField` は型検証に加えて `required`（値・既定値のいずれも無い場合はエラー）を見る。`resolvePresets` はプリセット参照 (`{ $preset: name }`) を、list/object/map/union の中に入れ子で現れるものも含めて再帰的に実際の値へ解決する。`resolveWithDefaults` は `resolvePresets` → 既定値の補完の順で解決する。
  - **主要関数**: `coerceValue`, `validateValue`, `validateField`, `resolveWithDefaults`, `resolvePresets`, `isPresetRef`, `findPresetByName`, `findMatchingPreset`, `createValue`, `createUnionVariantValue`, `switchUnionVariant`, `summarizeValue`, `deepEqual`, `toStoredValue`, `isValueValid`, `parseCsvList`
- **`optionPresets`** ([`src/utils/optionPresets.ts`](file:///home/chuson/develop/waypoint-tool/src/utils/optionPresets.ts))
  - **概要**: プリセット参照の使用状況の集計と一括置換のための、スキーマと値を並行して辿る純粋関数群。スキーマ上の位置は `scope` 文字列（例: `options.tolerance`, `definitions.action.variants.wait.fields.countdown_ms`）で表し、`ref` は参照先の `definitions` のスコープへ折りたたむ（同じ定義を複数箇所から参照していても使用件数・置換は1つのスコープに集約される）。`OptionSchemaTab`／`PresetListEditor` から使う。
  - **主要関数**: `countPresetUsages`, `usageCountFor`, `replaceMatchingValuesWithPreset`, `collectPresetScopes`, `inlineRemovedPresets`
