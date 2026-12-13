# デザインシステム & コンポーネント設計方針

本ドキュメントは、ROS Waypoint ToolにおけるUIコンポーネントの設計、スタイリング、および共通部品の作成基準を定義するデザインシステムガイドラインです。開発時やリファクタリング時は必ず本方針に準拠してください。

UI の見た目は **デザインスタイル**（Carbon / Linear / Fluent 2 / Material 3）で切り替わります。コンポーネントは特定のスタイルの値（色・角丸・高さ・文字サイズ）を直接書かず、**役割を表すトークン**だけを使います。本文（§1〜§9）はスタイルに依存しない規約で、各スタイルの性格と値の考え方は末尾の付録 A〜D にまとめています。

---

## 1. ディレクトリ構造ルール

UI関連のコンポーネントは `src/components/ui/` に配置し、役割と再利用性に応じて以下のように整理します。詳細なファイル一覧は、常にコードの実体を参照してください。

```
src/components/ui/
├── common/         # アプリ横断で使う汎用UI部品（2ファイル以上で共通利用）
├── shell/          # TopMenu・ToolPanel・StatusBar・パネル枠・ThemeInjector などアプリの外枠
├── modals/         # モーダルダイアログ
├── trees/          # Waypoint / Annotation ツリー（共通部品は trees/core/）
├── layers/         # レイヤーツリーとパネル
├── plugins/        # プラグイン一覧・パラメータ・入力エディタ
├── overlays/       # キャンバス上のフローティング UI
├── properties/     # Inspector（PropertiesPanel と専用部品、InspectorGroup）
├── settings/       # SettingsModal タブ専用コンポーネント群（SettingsPage）
├── pipeline/       # パイプライン実行 UI
└── workflow/       # カスタム UI ワークフロー
```

`ui/` 直下にはファイルを置きません（配置ルールの詳細は [RULES.md §2.1](./RULES.md)）。

スタイルの定義（トークンの値）はコンポーネントではなく `src/utils/design/` に置きます（§3）。

### 配置の判断基準

| 条件 | 配置先 |
|---|---|
| 2ファイル以上で共通利用される汎用UI | `common/` に新規作成 |
| 特定の機能領域（Settings等）のみで使う中間部品 | `settings/`, `properties/` 等の該当ディレクトリ内に追加 |
| 1ファイル内でしか使わない末端要素 | そのファイル内のローカルコンポーネントとして定義（export しない） |

---

## 2. スタイリングルール

### 基本方針
Tailwind CSSのクラス文字列を直接JSXに長く書くことは、可読性を著しく下げるため避けてください。

* **`cva` (class-variance-authority)**: バリアント（primary/secondary/danger等）やサイズ（sm/md/lg等）の組み合わせを多く持つコンポーネントに使用します（例: `Button`, `Panel`）。
* **`cn()` ユーティリティ**: 単純なラッパーや、状態に応じた条件付きクラスの結合に使用します（例: `Input`, `Label`, `FormField`）。`cn()` は `extendTailwindMerge` でトークン名（`text-body` など）を登録してあるので、文字サイズのトークンと色のクラスが衝突して片方が消えることはありません。
* **インラインクラスの制限**: 1〜2クラス程度のレイアウト微調整（例: `mt-2`, `w-full`）を除き、複雑なスタイル指定をJSX内にインラインで大量記述（インラインクラス直書き）することを禁止します。

```tsx
// ❌ 禁止: 長いインラインクラス（可読性が低く、再利用できない）
<div className="bg-surface-group border border-border-group rounded-group p-4 shadow-group hover:border-border-strong transition-all group overflow-hidden relative">

// ✅ 推奨: 意味を持つコンポーネントに切り出す、あるいは適切なラッパーを使用する
<InspectorGroup id="waypoint.transform" title="Transform"> ... </InspectorGroup>
```

---

## 3. デザインスタイルの仕組み

### 構成

| 場所 | 役割 |
|---|---|
| `src/utils/design/types.ts` | `DesignStyleId`（`carbon` / `linear` / `fluent` / `material`、先頭が既定）、色の役割 `DesignPalette`、形 `DesignShape` |
| `src/utils/design/styles/*.ts` | スタイルごとの定義（`DesignStyleDefinition`）。色（Dark / Light）と形（角丸・高さ・アイコン・文字・見出し・入力欄の枠） |
| `src/utils/design/accent.ts` | 共通のアクセント（Indigo / Emerald / Ocean / Amber / Purple / Midnight）をスタイルの色に差し替える `withAccent`。アクセント上の文字色はコントラストで白か黒を選ぶ |
| `src/utils/design/resolveDesign.ts` | スタイル・配色・アクセント・カスタム UI のテーマから CSS 変数一式を作る `resolveDesignVariables` |
| `src/utils/design/uiScale.ts` | UI サイズ（`UI_SCALES` = 90 / 100 / 112.5 / 125 / 150%） |
| `src/components/ui/shell/ThemeInjector.tsx` | 解決した変数を `:root` に書き込み、`html` の `font-size` を UI サイズの倍率にする |
| `src/App.css` の `@theme` | トークンの名前と既定値（Linear Dark）。Tailwind のユーティリティ（`bg-surface-group`, `h-control` など）はここから生成される |

値の優先順位は **カスタム UI の `cssVariables` > `colors` > アクセント > スタイル自身の値** です。カスタム UI のテーマは `style` でスタイルを固定することもできます（[CUSTOM_UI_GUIDE.md](./CUSTOM_UI_GUIDE.md)）。

### UI サイズ

トークンの長さはすべて rem です。ThemeInjector が `html` の `font-size` を倍率にするので、文字・アイコン・コントロールの高さ・余白がまとめて拡大縮小します。そのため次を守ってください。

- 文字サイズ・アイコン・コントロールの高さを px で書かない（ESLint で禁止。§4.5）。
- JS で px を扱う場所（パネル幅のドラッグなど）は `uiScale` を掛ける（`useDragResize` の `scale`）。保存する値は 100% 基準にする。
- 狭い幅でレイアウトを変えるときは、ビューポートのメディアクエリではなくコンテナクエリ（`@container` と `@max-[52rem]:` など rem の境界）を使う。rem の境界なら UI サイズを上げたときも同じ見た目の幅で切り替わる。
- PixiJS のキャンバスは px で描くので UI サイズの影響を受けない。

---

## 4. デザイントークン（スタイルに依存しない規約）

> [!CAUTION]
> `slate-*`, `blue-*`, `gray-*` などの **Raw Tailwind カラーを UI コンポーネントに直接指定することを禁止**します。スタイルや配色を切り替えたときに色が追従しなくなります。px の文字サイズ・アイコンサイズも同じ理由で禁止です。

### 4.1 面（サーフェス）

面は奥から順に重なります。グループやメニューは「その下の面と区別できること」が要件で、枠線で区切るか面の段差で区切るかはスタイルが決めます。

| トークン | 用途 |
|---|---|
| `bg-surface-base` | アプリの背景、モーダルの背景幕（`/80`） |
| `bg-surface-panel` | サイドパネル・モーダル・ボタン（secondary）の面 |
| `bg-surface-group` | グループ（インスペクターのカード、設定のセクション、OptionCard、空状態） |
| `bg-surface-group-head` | グループの見出し帯 |
| `bg-surface-field` | 入力欄（Input / Select / NumericInput） |
| `bg-surface-raised` | メニュー・ポップオーバー・浮いたツールバー |
| `bg-surface-hover` / `bg-surface-active` | ホバー / 押下中 |
| `bg-surface-selected` | 選択中の行・タブ・選択肢 |

### 4.2 線（ボーダー）

> [!IMPORTANT]
> 「グループの境界が見えない」問題を繰り返さないため、**境界はトークンを透過させて薄めない**でください（`border-border-base/30` のような書き方は ESLint で禁止）。薄すぎる・濃すぎると感じたら、役割の違うトークンを選びます。

| トークン | 用途 |
|---|---|
| `border-border-base` | 区切り線（見出し帯の下、リストの行間、パネルの境目） |
| `border-border-group` | グループの外枠。面の段差で区切るスタイル（Carbon / Material）では透明 |
| `border-border-strong` | ひと目で分かる必要がある線（モーダルの枠、secondary / outline ボタン） |
| `field-border`（ユーティリティ） | 入力欄の枠。全周の枠（Linear / Fluent / Material）にも下線だけ（Carbon）にもトークンで対応する。エラー時は今は呼び出し側が `border-danger-base` を渡している（FieldEditor など）。`field-border` は下辺の色を別に指定するため、下線だけのスタイルでは下辺がエラー色にならないことがある（既知の課題） |
| `border-border-focus` | フォーカス中の入力欄 |
| `border-border-selected` + `--color-selection-bar` | 選択中の行の枠と左端のバー。どちらを使うかはスタイルが決める（片方は透明） |

### 4.3 文字色・アクセント

| トークン | 用途 |
|---|---|
| `text-text-base` / `text-text-muted` | 本文 / ラベル・補足 |
| `text-text-inverse` | `bg-primary-base` の上の文字（白か黒をコントラストで自動選択） |
| `text-text-on-danger` | `bg-danger-base` の上の文字 |
| `bg-primary-base`, `bg-primary-hover` | アクセントの塗り（primary ボタン、ドロップ位置の線） |
| `text-primary-text` | アクセント色の文字・アイコン・細い線。パネルの面の上で読める明るさに調整してある。**`text-primary-base` は ESLint で禁止**（塗り用の色は文字として読めないスタイルがある） |
| `text-danger-base`, `bg-danger-base` | 削除など危険な操作 |

### 4.4 ドメイン固有の色

スタイルごとに値は変わりますが、意味はすべてのスタイルで共通です。

| 用途 | トークン |
|---|---|
| アンカー・グループ | `text-accent-anchor`, `bg-accent-anchor` |
| プラグイン・生成ノード | `text-accent-generator`, `bg-accent-generator` |
| リファレンスレイヤー | `text-accent-reference`, `bg-accent-reference` |
| 自動化・スクリプト | `text-accent-automation`, `bg-accent-automation` |
| 成功 / 警告 | `text-status-success`, `text-status-warning` |
| 占有グリッド（Free / Obstacle / Unknown） | `text-occupancy-free` / `-obstacle` / `-unknown` |
| 抑制 / 非表示のウェイポイント | `text-exclusion-suppressed` / `text-exclusion-hidden`（キャンバスの強調表示と同じ色） |

### 4.5 形・大きさ・文字

| 種類 | トークン | 用途 |
|---|---|---|
| 文字 | `text-caption` | バッジ・補足・ショートカット表記 |
| | `text-label` | フォームのラベル、グループの見出し、小さいボタン |
| | `text-body` | 本文、入力欄、標準のボタン |
| | `text-title` | パネル・モーダルの見出し |
| | `text-page` | 設定ページの見出し |
| 高さ | `h-control`, `h-control-sm`, `h-control-xs`, `size-control*` | ボタン・入力欄（スタイルにより 32px〜40px 相当） |
| | `h-row` | ツリー・リストの行 |
| アイコン | `size-icon-sm`, `size-icon-md`, `size-icon-lg` | lucide アイコン。`size={14}` のような数値指定は ESLint で禁止。24px 以上の装飾的なアイコンだけ `size-6`〜`size-8` を使う |
| 角丸 | `rounded-control`, `rounded-button` | 入力欄 / ボタン（Material はボタンだけ丸い） |
| | `rounded-group`, `rounded-row`, `rounded-chip`, `rounded-modal` | グループ / 行 / バッジ / モーダル |
| 影 | `shadow-group`, `shadow-modal` | グループを浮かせるスタイル（Fluent）とモーダル |
| 見出し | `group-heading`（ユーティリティ） | グループ見出しの太さ・大文字化・字間。`text-label` と組み合わせる |

`rounded-2xl` 以上や `rounded-md` などの固定の角丸を新しく書かないでください。角丸はスタイルの性格（Carbon は 0、Material は大きい）を最も強く表すため、必ず役割のトークンを使います。

### 4.6 ESLint で禁止しているもの

`src/components/` 配下では次がエラーになります（`eslint.config.js` の `designTokenRules`）。

| 禁止 | 代わり |
|---|---|
| `text-[13px]` などの px の文字サイズ | `text-caption` / `label` / `body` / `title` / `page` |
| `text-primary-base` | `text-primary-text` |
| `border-border-base/30` など透過させた境界 | `border-border-base` / `-group` / `-strong` |
| `size={14}` などアイコンの数値サイズ | `className="size-icon-sm"` など |

キャンバス（`src/components/canvas/`）では 6 桁 hex リテラルも禁止です（§5 ⑥）。

---

## 5. 共通の表現ルール

### ① タイポグラフィ & フォントフィーチャー
- 書体はスタイルが決めます（Carbon: IBM Plex Sans、Linear: Inter、Fluent 2: Segoe UI、Material 3: Roboto）。IBM Plex Sans・Inter・Roboto は `@fontsource/*` でバンドルしています。
- `body` の `font-feature-settings`: `"cv02", "cv03", "cv04", "cv11", "tnum"`
  - `tnum`（等幅数字）により、座標値や角度、インデックスのリアルタイム変化に伴うUIの横揺れを防止。どの書体でも有効です。
  - `cv02`〜`cv11` は Inter の字形差し替え（`l` と `1`、`0` と `O` の判別）で、他の書体では無視されます。

### ② 絵文字の全面禁止と Lucide React アイコン統一
> [!CAUTION]
> UIラベル、ボタン、リスト項目内で **OS絵文字（`🎯`, `⚓`, `📁`, `📍`, `⚙️` 等）を直接使用することは全面禁止**です。OSやプラットフォームによって色や形状が乖離し、デザインシステムの一貫性を損ねます。

- 目的・用途に応じた Lucide React アイコン（`<Target />`, `<Anchor />`, `<Folder />`, `<MapPin />`, `<Layers />` 等）を必ず使用してください。
- ツールチップが必要なアイコンには `<span title="説明"><Icon className="size-icon-sm" /></span>` のように親要素で `title` を付与します。
- アイコンだけのボタンは、アイコンから中身が分かりにくいことがあります。`title` と `aria-label` に「何をするか・何が対象か」を書いてください（例: ToolPanel のインポートボタンは `Import... (waypoints, maps, option schema, templates, plugins)`）。メニューに同じ操作があれば名前を揃えます。

### ③ ショートカットキー表記 (`<Kbd>`)
- キーボードショートカットのキーキャップ表示には、生テキスト（`"Esc"`, `"[Shift]"`）やローカル `<kbd>` を使わず、共通コンポーネント [`<Kbd>`](../src/components/ui/common/Kbd.tsx) を使用してください。
- 例: `<Kbd>Esc</Kbd>`, `<Kbd>Ctrl</Kbd><Kbd>Z</Kbd>`

### ④ グループ（カード）の見せ方
- インスペクターのまとまりは `InspectorGroup`（見出し帯が開閉ボタンを兼ねる）、モーダル本文の区切りは `common/PageSection`、設定ページの見出しカードは `settings/TabSectionHeader` で作ります（どちらも `bg-surface-group border border-border-group rounded-group shadow-group`）。`TabSectionHeader` はページの見出し専用で、本文の区切りには使いません（区切りと見分けられなくなるため）。
- グループの中の区切りは `border-border-base`、グループ同士の区切りはグループ自身の枠か面の段差に任せます。グループの中にさらにカードを入れるとき（条件エディタ、バリアントの一覧など）は、外側と同じ面の色だと区切りが見えなくなるスタイル（Carbon / Material）があるので、内側には `bg-surface-field` や `border-border-strong` を使って外側と見分けられるようにしてください。

### ⑤ 設定ページ
- 設定モーダルの各タブは `SettingsPage` で作ります。見出し（タイトル・説明・Apply などのボタン）は固定され、本文だけがスクロールします。
- 本文を区切るときは `PageSection` を使います。区切りの見出しは、その区切りが見えている間スクロール領域の上端に残り、次の区切りの見出しに押し出されて入れ替わります（`position: sticky`）。中身をカードにまとめるときは `variant="card"`（既定）、中身が自分でカードを持つ一覧（オプションスキーマのフィールドなど）は `variant="plain"`。
  - この規則は設定以外のモーダルにも当てはめます。スクロールする本文に区切りの見出しを置くときは `PageSection` を使います。
  - 固定が効くように、区切りとスクロール領域の間に `overflow: hidden` / `auto` の要素を挟まないでください（はみ出しを切るときは `overflow-clip`）。スクロール領域自身には上下の余白を付けず、内側の要素に付けます（付けると見出しが余白の分だけ下で止まり、隙間から中身が見えます）。
- Apply で反映するタブ（Option Schema / Robot Footprint）は、`useReportSettingsDraft` で下書きの有無をモーダルに知らせ、見出しに `UnappliedBadge` と `DiscardChangesButton` を置きます。モーダルはタブの移動や閉じる操作の前に、未適用の変更をどうするかを確認します。

### ⑥ PixiJS キャンバスデザイン定数 (`canvasConstants.ts`)
キャンバスレイヤー側の描画色は、[`canvasConstants.ts`](../src/components/canvas/canvasConstants.ts) で定義された共通定数を使用してください。キャンバスはデザインスタイルやライト / ダークを切り替えても変わりません。

- `CANVAS_ACCENT_COLOR` (`0x5e6ad2` / `#5e6ad2`): 選択状態、矩形選択枠、スナップガイド、回転ハンドル
- `CANVAS_SURFACE_BASE` (`0x090a0c` / `#090a0c`): キャンバス描画領域の背景。ROS の占有グリッド（空き領域が白 254）や明るいウェイポイントを見やすくするため、UI がライトでもダークチャコールを保ちます（CAD・RViz・Foxglove・Blender方式）。カスタム UI で `surfaceBase` を明示したときだけ変わります。
- `CANVAS_PREVIEW_COLOR` (`0x8a8f98` / `#8a8f98`): 生成プレビューや下書き状態
- 要素色（意味ベースの名前）: `CANVAS_HIT_AREA_COLOR`（alpha 0.001 のヒット領域）、`CANVAS_CONTRAST_COLOR`（ハンドル塗り・中心ドット）、`CANVAS_LABEL_BG(_ALT)`、`CANVAS_MUTED_COLOR/FILL`（挿入位置以降・既定フットプリント）、`CANVAS_AXIS_X/Y_COLOR`、`CANVAS_EXPORT_REGION_COLOR`、`CANVAS_MEASURE(_LIGHT)_COLOR`、`CANVAS_ANNOTATION_HIGHLIGHT_COLOR`、`CANVAS_FOOTPRINT_SELECTED_COLOR`、`CANVAS_PLUGIN_INPUT(_LIGHT)_COLOR`、`CANVAS_PLUGIN_HINT_COLOR`、`WAYPOINT_COLORS`（manual / generated / locked / referenced / afterInsertion の stroke・fill）
- キャンバスレイヤー内でのハードコード色（`0x3b82f6` や `0x1e293b` 等）の直書きは禁止です。ESLint（`no-restricted-syntax`）が `src/components/canvas/` 配下の 6 桁 hex リテラルをエラーにします。新しい色が必要な場合は、用途を表す名前で `canvasConstants.ts` に追加してください。

---

## 6. コンポーネントAPI設計ルール

### ① `className` Props の伝搬
すべての共通コンポーネントおよび再利用コンポーネントは、呼び出し側からレイアウト調整ができるよう `className` を props として受け取り、内部クラスと `cn()` で結合してください。

```tsx
interface EmptyStateProps {
  message: string;
  className?: string;
}

export function EmptyState({ message, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'text-center py-8 px-4 text-text-muted text-label bg-surface-group rounded-group border border-dashed border-border-strong',
        className,
      )}
    >
      {message}
    </div>
  );
}
```

### ② `forwardRef` の適用
HTMLのネイティブ要素（`<input>`, `<select>`, `<button>`等）をラップする最小粒度コンポーネントは、Reactの `React.forwardRef` を使用して `ref` を正しく伝搬させてください。

```tsx
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'w-full h-control rounded-control field-border bg-surface-field px-2.5 text-body text-text-base outline-none transition-colors',
          'focus:border-border-focus focus:ring-2 focus:ring-border-focus/20',
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
```

### ③ 複数バリエーションを持つ場合の `cva` 定義
外観に多くのバリエーションが存在する（`variant` や `size` 等）場合は、`class-variance-authority` を使用して定義します。高さ・文字・角丸はトークンで指定するので、スタイルを切り替えても `cva` の定義は変わりません。

```tsx
const buttonVariants = cva(
  'inline-flex items-center justify-center font-medium transition-colors focus:outline-none focus:ring-2 disabled:opacity-50 disabled:pointer-events-none select-none',
  {
    variants: {
      variant: {
        primary: 'bg-primary-base text-text-inverse hover:bg-primary-hover border border-transparent',
        secondary: 'bg-surface-panel border border-border-strong text-text-base hover:bg-surface-hover',
        ghost: 'bg-transparent text-text-muted hover:bg-surface-hover hover:text-text-base',
        danger: 'bg-danger-base text-text-on-danger hover:bg-danger-hover border border-transparent',
      },
      size: {
        default: 'h-control px-3 text-body rounded-button',
        sm: 'h-control-sm px-2.5 text-label rounded-button',
        xs: 'h-control-xs px-2 text-caption rounded-button',
        icon: 'size-control rounded-button shrink-0',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
);
```

---

## 7. 新規UI作成・リファクタリングのチェックリスト

コンポーネントを新規作成またはリファクタリングする際は、以下のステップに従ってください。

1. **共通部品の有無を確認**: `src/components/ui/common/` に同等の部品が存在しないか確認する。
2. **デザイントークン遵守**: ハードコードされた色（`text-white`, `bg-slate-800` 等）、px の文字サイズ・アイコンサイズ、固定の角丸（`rounded-md` 等）がないかチェックする。
3. **4 スタイル × ライト / ダークで確認**: 少なくとも Carbon（角丸なし・下線の入力欄・面の段差で区切る）と Linear（枠線で区切る）で、境界と選択状態が見えることを確かめる。
4. **UI サイズと表示言語で確認**: 90% と 150% で文字の切れ・はみ出しがないかを確かめる。英語は日本語より長くなりやすいので、幅の決まった所（ツールバー・タブ・設定の一覧）は両方の言語で見る。画面の文字は辞書に置く（[RULES.md](./RULES.md) §8）。
5. **インラインスタイルの排除**: `style={{ ... }}` によるレイアウト指定を避け、Tailwindクラスまたは `cva` に集約する（動的な座標・サイズ計算を除く）。
6. **アクセシビリティ & キーボード操作**: ボタンには適切な `title` や `aria-label` を付与し、フォーカスリング（`focus:ring-2`）を担保する。
7. **カタログ更新**: 作成したコンポーネントの役割を [`docs/COMPONENT_CATALOG.md`](./COMPONENT_CATALOG.md) に追記する。
8. **連続して値を変える入力部品**: 1 回の操作を `onEditStart` / `onEditEnd` で知らせる。開始したままアンマウントされたときも `onEditEnd` を呼ぶ（`common/useEditSession.ts` を使えば保証される）。Undo の対象の値につなぐときは `{...historyEditHandlers}` を渡す。

---

## 8. 既存共通コンポーネント（`common/`）の積極活用

以下のパターンではインラインの `<div className="...">` を使わず、必ず既存コンポーネントを適用してください。

| パターン | 使用するコンポーネント |
|---|---|
| フォーム項目（ラベル＋入力要素の並び） | `FormField`, `InlineFieldRow`, `LabeledNumericInput` |
| セクションタイトル・大文字見出し | `FieldLabel`, `SectionDivider` |
| インスペクターのまとまり（畳めるカード） | `properties/InspectorGroup` |
| 設定タブの枠（固定見出し＋スクロール本文） | `settings/SettingsPage` |
| スクロールするモーダル本文の区切り（見出しがスクロール中も上に残る） | `PageSection`（variant: card, plain） |
| 警告・エラー・情報メッセージ枠 | `AlertBox` (variant: info, warning, danger) |
| 空データ・選択なし状態の表示 | `EmptyState` |
| ファイル・ディレクトリ参照入力 | `BrowseInput` |
| トグルスイッチ | `ToggleSwitch` |
| キーボードショートカット・キーキャップ表示 | `Kbd` |

```tsx
// ❌ 悪い例: div とインラインクラスによる命令的記述
<div className="space-y-1">
  <span className="text-label font-bold text-text-muted uppercase tracking-widest block">Output Path</span>
  <div className="flex gap-2">
    <input className="w-full rounded border border-border-base bg-surface-base px-3 py-2 text-body" value={path} readOnly />
    <button className="px-3 py-2 bg-surface-panel border rounded text-label">Browse</button>
  </div>
</div>

// ✅ 良い例: common/ 部品を活用した宣言的記述
<FormField label="Output Path">
  <BrowseInput value={path} onBrowse={handleBrowse} />
</FormField>
```

---

## 9. レスポンシブ & アダプティブ設計ガイドライン

本アプリケーションはデスクトップ（Tauri）上で動作し、左右のサイドパネル（左 180〜600px、右 200〜800px、いずれも 100% 換算）が開閉・リサイズされるため、中央キャンバス領域の有効幅が動的に大きく変化します（約 300px 〜 2500px+）。UI サイズを上げると、同じウィンドウでも使える幅はさらに狭くなります（150% のとき 1366px の画面は 100% の約 910px 相当）。

すべてのUIコンポーネントは、以下の5大原則およびカテゴリ別設計方針・注意点に準拠してください。

### ① レスポンシブ設計の5大原則

1. **コンテナ幅動的監視 (Container-Relative Responsive / `useResponsiveContainer`, `@container`)**:
   - ビューポート幅（`100vw`）メディアクエリ（`md:`, `xl:` 等）は、ウィンドウ全体の解像度のみに反応し、左右パネル開閉に伴う中央キャンバスの狭小化を検知できません。
   - CSS だけで切り替えられるものはコンテナクエリ（`@container` と `@max-[52rem]:` など）を使います（例: TopMenu は狭いときにアプリ名と経路ボタンの文字を隠す）。
   - 中央キャンバス上のUIは、共通フック `useResponsiveContainer` を用いて**親コンテナ（中央キャンバス `parentElement`）の実際の利用可能幅（px）を動的に監視**し、以下の3段階ティアで表示を切り替えてください：
     - **`compact` (幅 < 800px / パネル展開時・狭画面)**: **完全アイコンのみ表示**（テキスト完全非表示、正方形ボタン）、タイトル短縮、不要なラベル非表示。
     - **`normal` (幅 800px 〜 1080px)**: 短縮テキスト（例: `Point`, `Oriented`, `Line`）。
     - **`wide` (幅 >= 1080px)**: フルテキスト（例: `丸 (Point)`, `三角 (Oriented)`）。
2. **単一行（`flex-nowrap`）の徹底と縦折り返し禁止**:
   - 単一行フローティングバー（`FloatingActionBanner` 等）内で子コンテナに `flex-wrap` を指定してはなりません（複数行に折り返された要素と縦中央配置 `items-center` の決定ボタンが上下・左右で直接重なるため）。
   - 必ず `flex-nowrap` で統一し、各要素に `shrink-0` を適用した上で、幅が不足した場合は `overflow-x-auto` による安全な横スクロールを行わせてください。
   - パネルやモーダルの見出し（`TabSectionHeader` など）は例外で、ボタン群を `flex-wrap` で次の行に回してかまいません。
3. **重要アクションの可視性保証 (Guaranteed Action Visibility)**:
   - 「完了」「確定」「削除」などの決定アクションボタン群には必ず `flex-shrink-0 ml-auto` を付与し、どんなに狭い画面幅でも操作完了ボタンが画面外に押し出されないようにしてください。
4. **`min-w-0` と `truncate` の徹底**:
   - `flex` アイテム（テキストや入力欄）は、デフォルトで `min-width: auto` となるため横にはみ出しやすい。必ず `min-w-0` を付与し、長い文字列には `truncate`（または `break-words`）を適用してください。
5. **ポップオーバー・ドロップダウン親コンテナの `overflow` 禁則事項**:
   - `TopMenu` やドロップダウンメニュー、コンテキストメニューなど、親コンテナの下や外側にポップオーバーを展開するUIコンポーネントの親要素には、絶対に `overflow-hidden` や `overflow-x-auto` を設定してはなりません（展開されたメニューが親境界でクリップされ開かなくなるため）。

---

### ② フローティングオーバーレイ設計方針 (Floating Overlays)

`FloatingActionBanner` や各種編集モード用オーバーレイ（アノテーション・マップ編集・エレメントコピー等）は以下を満たすこと：

```tsx
// ✅ 推奨パターン: useResponsiveContainer による動的ティア連動
export function CustomEditOverlay() {
  const { containerRef, isCompact, isWide } = useResponsiveContainer<HTMLDivElement>({
    compact: 800,
    normal: 1080,
  });

  return (
    <FloatingActionBanner
      ref={containerRef}
      icon={<EditIcon className="size-icon-md" />}
      title={isCompact ? '編集' : 'オブジェクト編集モード'}
      subtitle={isCompact ? undefined : 'ドラッグまたはクリックで配置'}
      statusText={
        <div className="flex items-center gap-1.5 px-1 flex-nowrap shrink-0">
          <div className="flex items-center gap-0.5 bg-surface-base p-0.5 rounded-control border border-border-base flex-shrink-0">
            {tools.map((t) => (
              <Button
                key={t.id}
                size={isCompact ? 'icon-sm' : 'sm'}
                className={isCompact ? undefined : 'gap-1'}
                title={t.label}
              >
                {t.icon}
                {!isCompact && <span>{isWide ? t.label : t.shortLabel}</span>}
              </Button>
            ))}
          </div>
        </div>
      }
      actions={[
        {
          label: '完了',
          icon: <Check className="size-icon-sm" />,
          variant: 'primary',
          onClick: handleDone,
        },
      ]}
    />
  );
}
```

---

### ③ サイドパネル内UI・ツリーリスト設計方針 (Panels & Tree Items)

- パネル幅は 180px まで狭められるため、パネル内のリストアイテムやプロパティ項目は固定幅（`w-[300px]` など）を持たせず、`w-full min-w-0` で伸縮させること。
- **ツリーリスト行（`AnnotationTree`, `WaypointTree` 等）の重なり防止**:
  - 行コンテナ: `group relative flex items-center justify-between gap-1 py-1.5 pr-1.5 rounded-row text-label overflow-hidden`
  - 左側コンテンツ領域: `flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden`
  - 名前テキスト: `truncate min-w-0 flex-1 font-medium text-text-base`
  - バッジ類: 狭幅パネルでは非表示または短縮（`hidden xs:inline-block sm:inline-block`）
  - 右側操作ボタングループ: `flex items-center gap-0.5 shrink-0 ml-1`
  - インデントパディングのクランプ: 深い階層でも文字領域を確保するため、最大インデント幅を制限すること。共通の `TreeRow` は `treeRowPadding(depth)` = `min(depth × 10 + 6, 56)` px（`TREE_INDENT_PX` = 10、`TREE_BASE_PADDING_PX` = 6、5 段で止まる）を使う。
- **共通ツリー（`ui/trees/core/`）**: レイヤー・アノテーションなどの階層リストは `TreeView`（キーボード・DnD・展開）と `TreeRow`（行の枠）で作り、行の中身だけを `renderRow` で渡す。行は左から「ドラッグハンドル → 開閉の矢印（グループのみ）→ 種類のアイコン → 名前 → バッジ → 操作ボタン（表示の目・削除など）」の順。
  - 状態の見せ方は統一する: 選択は `bg-surface-selected` と `border-border-selected`、左端のバー（`--color-selection-bar`。どれを見せるかはスタイルが決める）、選択項目を含む閉じたグループは `bg-primary-base/10` と点、祖先のグループが非表示の行は `opacity-60` と説明つきの印、ドロップは前・後が 2px の線、中が `ring-2`、「ツリーで表示」は一時的な `animate-pulse`。
  - 色はトークンだけを使う。Raw Tailwind カラーは使わない（本書の規約どおり）。
  - 操作ボタンには `aria-label`（例: 「○○ を非表示にする」）を付ける。テストはそのラベルで操作する。

---

### ④ モーダル設計方針 (Modals)

- モーダル全体は `w-[90vw] max-w-* max-h-[90vh] flex flex-col` を基本とし、ヘッダー・フッターを固定、コンテンツ領域のみを `overflow-y-auto flex-1` とすること。枠は `rounded-modal border border-border-strong shadow-modal`。
- モーダルコンテンツのパディングは固定値（`p-8`）を避け、レスポンシブクラス（`p-4 sm:p-6 md:p-8`）を使用すること。
- サイドバー付きモーダル（`SettingsModal` 等）は、狭画面でサイドバーとコンテンツが無理なく収まるようにサイドバー幅を `w-40 sm:w-52 md:w-56`、タブボタンを `truncate` に対応させること。
- モーダルの背景とパネルに `backdrop-blur-*`（`backdrop-filter`）を使わないこと。下のキャンバスは毎フレーム描画されるため、ぼかしも毎フレーム計算し直しになり、大きいモーダルほど操作が重くなる。パネルは不透明（`Panel` variant="overlay" = `bg-surface-base`）、背景は半透明の単色（`bg-surface-base/80`）とする（`docs/PERFORMANCE.md` 1.3）。

---

## 10. スタイル・アクセントを追加するとき

### スタイルを追加する

1. `src/utils/design/types.ts` の `DESIGN_STYLE_IDS` に ID を足す（先頭が既定のスタイル）。
2. `src/utils/design/styles/<id>.ts` に `DesignStyleDefinition` を作る。Dark と Light の `DesignPalette` をすべての役割について埋め、`palette` は `withAccent` で共通のアクセントを受け付ける。
3. `resolveDesign.ts` の `DESIGN_STYLES` に登録する。
4. 書体をバンドルする場合は `@fontsource/*` を追加し、`main.tsx` で読み込む。
5. `resolveDesign.test.ts` に、そのスタイルの形と色が解決されることのテストを足す。
6. AppearanceTab の選択肢は `DESIGN_STYLE_IDS` から作られる。説明文（`DESIGN_STYLE_DESCRIPTIONS`）を足す。本書に付録を足す。

値を決めるときの要件（どのスタイルにも共通）:

- **グループの境界が見えること**: `borderGroup` を透明にするなら、`surfaceGroup` と `surfacePanel` に見て分かる段差をつける。
- **入力欄が入力欄に見えること**: `borderField` / `borderFieldBottom` / `surfaceField` のどれかで、ラベルや本文と区別できる。
- **選択中の行が分かること**: `surfaceSelected` だけで弱いときは `selectionBar` か `borderSelected` を使う。
- **文字のコントラスト**: `textBase` は面に対して WCAG AA（4.5:1）以上。`primaryText` はパネルの面の上で読めること。`textInverse` は `readableTextOn` で決める。
- **キャンバスは変えない**: キャンバスの背景と描画色は `canvasConstants.ts` のまま。

### アクセントを追加する

`src/utils/themePresets.ts` の `THEME_PRESETS` に色を、`DARK_THEME_PRESETS` に選択肢を、`LIGHT_ACCENT_HOVERS` にライト用のホバー色を足します。アクセントはすべてのスタイルで共有されます（Linear だけは、アクセントごとにダークの面の色味も変わります。付録 B）。`'default'` は「選択中のスタイル標準のアクセント」を表す予約値です。

---

## 付録 A. Carbon（既定）

IBM Carbon Design System（g100 / White テーマ）に倣います。密度の高いデータツール向けで、本アプリの既定のスタイルです。

- **角丸なし**: コントロール・グループ・モーダルとも 0。バッジ（chip）だけ丸い。
- **面の段差で区切る**: グループは枠線を持たず、`surfaceGroup`（layer-01）がパネルの面（background）より一段明るい（ライトでは一段暗い）ことで区切る。
- **下線の入力欄**: 入力欄は面（field-01）に塗られ、下辺だけに線がある（`field.borderWidth: 0`、`bottomBorderWidth: 1px`）。
- **選択は左端のバー**: 選択中の行はグレーの面と、アクセント色の左端のバーで示す。
- **フォーカスは白（ダーク）/ Blue 60（ライト）**。
- 書体は IBM Plex Sans。文字は body 14px、label / caption 12px。コントロールは 32px。
- 標準のアクセントは Blue 60（`#0f62fe`）。ダークでの文字用は Blue 40（`#78a9ff`）。

## 付録 B. Linear

Linear のような、ほぼ黒の面に細い線で区切る高密度のスタイルです。以前の既定のスタイルで、ここでは境界を見やすくした版を「Linear」と呼びます（境界は髪の毛のような線ではなく `rgba(255,255,255,0.14)` の線にした）。

- **角丸**: コントロール 6px、グループ 8px、モーダル 12px。
- **枠線で区切る**: グループ・入力欄とも全周の 1px の枠（`borderGroup` / `borderField`）。区切り線（`borderBase`）は `rgba(255,255,255,0.08)` の髪の毛のような線。
- **選択はアクセントの面と枠**: `surfaceSelected` はアクセントの 15%、枠はアクセントの 50%。左端のバーはない。
- 書体は Inter。文字は body 13px、label 12px、caption 11px。コントロールは 32px、行は 28px。
- アクセントごとに、ダークの面にもわずかな色味がつく（下の表）。

### ダークの面を作るときの黄金律

Linear のダークの面の色（`THEME_PRESETS`）を追加・変更するときは、次の 5 つを守ってください。

1. **基底サーフェス彩度制限律 (Saturation < 5%)**: `surfaceBase` と `surfacePanel` は彩度 5% 未満のディープチャコール（明度 3〜8%）に抑える。画面全体が原色に染まる「ネオンテーマ」は禁止。
2. **文字ニュートラル不変律**: `textBase`（`#f7f8f8`）と `textMuted`（`#8a8f98`）はすべてのダークの面で同じ値を保つ。アクセント色で本文を染めない。
3. **ヘアライン律**: `borderBase` は `rgba(255, 255, 255, 0.08)`。グループの外枠や入力欄は、これとは別の `borderGroup` / `borderField`（0.14）を使う。
4. **アクセントコントラスト律 (WCAG AA)**: `primaryBase` は `surfaceBase` に対して 4.5:1 以上。ホバーはダークでは明るく、ライトでは暗くする。
5. **キャンバス整合性**: キャンバスの背景は `CANVAS_SURFACE_BASE` のまま。選択枠・ハンドルは `primaryBase` と調和させる。

### アクセントごとの色（Linear）

| プリセット名 | 表示名 | メイン色 (Primary) | ホバー色 (Hover) | 基底背景 (surfaceBase) | パネル背景 (surfacePanel) |
|---|---|---|---|---|---|
| **`default`** / **`indigo`** | Style Default / Indigo | `#5e6ad2` | `#6f7be8` | `#090a0c` | `#121316` |
| **`emerald`** (`roomba`) | Emerald | `#10b981` | `#34d399` | `#080c0a` | `#101512` |
| **`ocean`** | Ocean | `#0ea5e9` | `#38bdf8` | `#080a0f` | `#0f131a` |
| **`amber`** | Amber | `#f59e0b` | `#fbbf24` | `#0c0a09` | `#161311` |
| **`purple`** | Purple | `#8b5cf6` | `#a78bfa` | `#09080e` | `#121018` |
| **`midnight`** | Midnight (OLED) | `#06b6d4` | `#22d3ee` | `#000000` | `#0c0c0d` |

Emerald / Amber / Midnight のようにアクセントが明るいときは、アクセントの上の文字（`textInverse`）が自動で黒になります。

### Linear のライト

1. **面の階層**: 背景 `#f7f8f9`、パネルとグループ `#ffffff`、グループの見出し帯 `#f7f8f9`、ホバー `rgba(0,0,0,0.04)`。
2. **線**: 区切り線 `#e2e4e8`、グループ・入力欄の枠 `#cdd0d6`。
3. **文字**: 本文 `#17171a`、補足 `#686b74`。純黒は使わない。
4. **アクセント**: どのアクセントも選べる。ホバーはダークと逆に一段暗くする（Indigo は `#4b55c0`、他は `LIGHT_ACCENT_HOVERS`）。アクセントの文字（`primaryText`）にもこの暗い色を使う。
5. **選択**: アクセントの 12% の面と 40% の枠。

## 付録 C. Fluent 2

Microsoft Fluent 2（Windows 11 / Office）に倣います。

- **角丸**: コントロール 4px、グループとモーダル 8px。
- **影で浮かせる**: グループは弱い枠（`borderGroup`）と影（`shadowGroup`）でパネルから浮かせる。
- **下辺の濃い入力欄**: 入力欄は全周の枠を持ち、下辺だけ濃い色（`borderFieldBottom`）。
- **選択は左端のバー**: 選択中の行はグレーの面と、アクセント色の左端のバー。
- 書体は Segoe UI（バンドルしない。ない環境では Inter）。文字は body 14px、label / caption 12px。コントロールは 32px、行は 30px。
- 標準のアクセントは Communication Blue（ダーク `#115ea3`、文字用 `#479ef5`）。

## 付録 D. Material 3

Material Design 3 のベースラインのトーナルパレットに倣います。4 スタイルの中でいちばんゆったりしています。

- **角丸が大きい**: ボタンは丸い（pill）、グループ 12px、モーダル 28px。入力欄は 4px。
- **面のトーンで区切る**: グループは枠線を持たず、surface container のトーンの違いで区切る。
- **枠のある入力欄**: 入力欄は透明の面に全周の枠（outlined text field）。
- **選択はトーンの面**: 選択中の行は secondary container の面。バーも枠もない。
- 書体は Roboto。コントロールは 40px、行は 36px、アイコンは 18〜24px。見出しは太さ 500。
- 標準のアクセントは Primary（ダーク `#d0bcff`、アクセント上の文字は `#381e72`）。
