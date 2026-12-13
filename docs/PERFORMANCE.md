# パフォーマンス設計ガイド (Performance)

本ドキュメントは、描画・状態更新・バックエンド処理の性能を保つための規約と、検討したが保留している改善候補をまとめたものです。
重い処理や頻繁に再描画される箇所（キャンバス、ツリー、エクスポート）を変更するときに読んでください。

性能改善では、**エクスポートされるファイルのバイト列、ブレンド結果のピクセル、プレビュー表示、ショートカットや選択の挙動を変えない**ことを前提にしています。出力や操作感が変わる改善は「保留中の改善候補」に記録し、個別に判断します。

---

## 1. 設計原則

### 1.1 バックエンド（Tauri コマンド）

- **重い処理はワーカースレッドで実行する**: エクスポート、地図・プロジェクトの読み込み、ブレンドなどは `async fn` にし、`run_blocking`（`spawn_blocking`）で実行する（`src-tauri/src/commands/mod.rs`）。同期コマンドはメインスレッドで動くため、実行中は WebView 全体が固まる。
- **ワーカーに移すのは、ブロッキングなローディングの中で呼ぶコマンドだけにする**: 画面が応答し続けると、処理中にユーザーが編集できてしまう。オーバーレイ（`runWithLoading({ blocking: true })`）で編集を止められない呼び出し元から使う短い処理（上書き保存の `save_project`、`read_image_base64`）は同期コマンドのままにし、メインスレッドが止まることで処理中の変更を防ぐ。例えば保存を非同期にすると、保存中の編集が保存済み扱い（`isDirty: false`）になる。目安として、数秒以内に終わる処理は同期のままにする。
- **ファイル系の処理は `IO_LOCK` で直列化する**: 同期コマンドだった頃は、メインスレッドで 1 本ずつ動くことで「同じファイルへの同時書き込み」「エクスポート中の読込」が起きなかった。この保証を `run_blocking_io` で維持する。読み取り専用で、エクスポート中も応答させたい処理（`check_export_conflicts`, `blend_map_preview`）だけを例外とする。
- **設定ファイルの保存は `IO_LOCK` ではなく専用のロックで直列化する**: エクスポート中に `IO_LOCK` が長く握られても、設定の保存や終了を待たせないため（`src-tauri/src/commands/settings.rs` の `SETTINGS_LOCK`）。
- **設定の書き込みは、同じ内容を書かず、1 本にまとめる**: persist の `setItem` は状態更新のたびに呼ばれる。`settingsStorage.ts` は直前と同じ内容を書かず、書き込み中に来た分は最新だけを次に書く。時間で遅らせる debounce は、終了直前の変更を失う窓ができるため使わない。終了時は `flushSettings()` で待つ。
- **保存する値が変わらない更新では、設定を文字列にしない**: persist は、カーソルの移動のような保存しない値の更新でも、`partialize` と `JSON.stringify` を行う。`skipUnchangedSettings`（`settingsStorage.ts`）は、保存する値がすべて前回と同じ参照（配列は同じ要素）なら何もしない。ストアの値は直接書き換えないので（§1.3）、参照が同じなら内容も同じ。書き込む内容とタイミングは変えない。設定の読み込み前と、前回の保存が失敗した後（次の更新で書き直す）は省かない。
- **処理中の割り込みを UI 側で防ぐ**: 画面が応答し続けるため、blocking なローディングタスクの間は `ShortcutManager` が Escape を含むすべてのショートカットを無視する（処理を始めたモーダルを Escape で閉じさせない）（`docs/STATE_MACHINE.md` Axis 1）。
- **非同期の応答は古いものを捨てる**: 入力に応じて呼ぶコマンド（例: `useExportPlan` の競合チェック）は、effect の cleanup でフラグを立て、後から届いた古い応答で表示を上書きしない。
- **IPC で大きなデータを重複させない**: レイヤー画像、スクリーンショット、waypoint 一覧などはリクエストのトップレベルに 1 回だけ載せ、各アイテムは参照だけを持つ（`docs/ARCHITECTURE.md` のエクスポート節）。デコードもエクスポート 1 回につき 1 回にする。
- **ブレンドは、デコード時に一度だけ分類し、列・行ごとの前計算と並列処理で走査する**（`src-tauri/src/map/layer_decode.rs`, `blending.rs`）:
  - レイヤー画像は `decode_layer` で、画素を「データなし／Unknown／Free／Obstacle」の 1 バイトに一度だけ分類した `ClassifiedLayer` にする。ブレンドは画素の形式や色変換を知らず、分類済みの値を引くだけにする。
  - 出力画素 (c, r) からレイヤー座標への変換は x と y に分けて足すだけの形なので、`LayerPlan` が列ごと・行ごとに 1 回だけ計算する（yaw なしでは、レイヤー外の行は行ごと読み飛ばす）。使用領域 (clip) も矩形ごとのビットマスク（64 矩形まで）で判定する。式と演算の順序は 1 画素ずつ計算する場合と同じなので、結果はビット単位で同じ。
  - 出力は行の帯に分け、rayon の共有プールで帯ごとに全レイヤーを z 順に適用する。呼び出しごとにスレッドを作らないので、プレビューとエクスポートが同時に走っても、デコードとブレンドの並列が入れ子になっても、スレッド数は増えない。小さい出力（64k セル未満）は分けない。
  - 変更するときは、テスト内の参照実装（元の画像から 1 画素ずつ `get_pixel` で読む）との完全一致テスト（スレッド数・帯の高さ・クリップの種類・画像形式を掛け合わせたもの）と、エクスポートのバイト列を固定したテスト（`exported_map_files_keep_their_exact_bytes`）を通すこと。
- **開発ビルドでは、画像まわりの依存だけを最適化する**: `tauri dev` と `cargo test` はデバッグビルドで、PNG のデコード・エンコードが最適化なしだと数十倍遅い（地図 2 枚・25MP のプレビューで約 9 秒が約 1.2 秒）。`src-tauri/Cargo.toml` の `[profile.dev.package.*]` で image・png・miniz_oxide・rayon などだけを `opt-level = 3` にしている（リリースビルドには影響しない）。自前のコードは最適化しないので、ブレンドの処理そのものは dev ビルドでもデバッグしやすいままで、その分リリースより遅い。依存を足したり、使うクレートが変わったりしたときは、この一覧も見直す。
- **エクスポートは、描かれるレイヤーだけをデコードする**: `decode_drawn_layers` は、位置情報があり、いずれかのリージョンで表示されるレイヤーだけを、レイヤーごとに並列でデコードする。
- **プレビューの結果は、画像形式を通さずバイト列で返す**: `blend_map_preview` は、ヘッダ（幅・高さ・origin・解像度）に続けて、1 セル 1 バイトのセル値（0 = Unknown, 1 = Free, 2 = Obstacle）を返す（`tauri::ipc::Response`）。PNG のエンコードも base64 も、フロントでの画像のデコードもなく、フロントは `cellsToRgba` で色を付けて `BufferImageSource` で直接テクスチャにする。**返すバイト数を増やさない**: 実測（dev ビルド・約 76MP）では、RGBA（304MB）の IPC の往復が約 7.4 秒で、そのうちバックエンドの計算は約 1 秒、残りはほぼ転送だった（約 50MB/s）。転送は大きさにほぼ比例するので、色を付ける処理はバックエンドではなくフロントに置いている。形式は `BlendPreviewResult::into_bytes` と `parseBlendPreview` が対になっている。
- **レイヤーツリーから積み順を導出するときは参照でメモ化する**: 平らな積み順 `layerOrderOf` は、ツリー（`rootLayerIds` と `layerGroups`）が同じ参照のあいだは同じ配列を返す。積み順を購読する `LayerStack` やパネルが、無関係な更新（名前の変更やマップの姿勢編集など）で再描画されないようにするため。ツリーを不要に作り直さない（同じ内容でも新しいオブジェクトにすると、メモ化が外れる）。
- **プレビューの同期キーは、積み順と「グループで隠れる ID」だけを含める**: `useBlendedPreview` の `previewSyncKey` は `layerOrderOf` と `idsHiddenByGroups` から作る。グループの名前変更や、順序・表示が変わらない入れ子の組み替えではプレビューを作り直さない。ツリー自体は `getState()` で読み、依存には入れない（入れると、無関係な変更でも再生成が走る）。
- **置き換えられたプレビューは計算を打ち切る**: フロントはプレビューの要求に増える番号を付け（`useBlendedPreview`）、バックエンドは最新の番号を覚えておく（`PreviewRequests`）。最新でなくなった要求は、デコードの前とブレンドの帯の処理の前に気づいて `cancelled` で終わる。effect の cleanup はフロントで結果を捨てるだけで、バックエンドの計算は止めないため（開発時は `React.StrictMode` で effect が 2 回走るので、毎回 1 回ぶん無駄になる）。
- **メモリを使うキャッシュは設定で切れるようにし、寿命を決める**: 設定 `enableBlendCache`（既定 ON、設定画面の General。アプリ全体の設定でプロジェクトには保存しない）が ON のとき、次の 2 つを持つ。
  - バックエンドの `DecodeCache`（Tauri の managed state）: 分類済みレイヤーを、base64 文字列の内容のハッシュで引く。画像が変われば別のキーになるので、無効化の管理は要らない。プレビューのたびに、そのとき使ったものだけを残す（打ち切られたプレビューは、新しい要求が使うものを追い出さないよう何もしない）。プレビューを止めたとき・設定を切ったときに `clear_blend_cache` で空にする。解放は、処理中の要求が終わってから行う（終わる前だと、遅れて届く要求がキャッシュを埋め直す）。
  - フロントの `RasterCache`（`mapRasterize.ts`）: 手描きレイヤーを描いた PNG を、`editObjects` の参照と解像度が同じ間は使い回す。呼び出し元（`useBlendedPreview`）が作って渡すオブジェクトで、モジュールのグローバルではない。エクスポート・プラグイン・経路計算の呼び出しには渡さない（一度きりの処理なので）。

### 1.2 キャンバス（PixiJS / @pixi/react）

- **`draw` は安定した参照にする**: @pixi/react の `pixiGraphics` は、`draw` 関数の参照が変わったときだけ再描画する。`draw` は `useCallback` にし、描画の入力はすべて props と依存配列で渡す。`draw` の中で `useAppStore.getState()` や ref を読むと、その値が変わっても再描画されず表示が古くなる。
- **レイヤーは `React.memo` にし、項目ごとの描画は子コンポーネントに分ける**: 例えば `WaypointLayer` は 1 点ずつ `WaypointMarker` を描くので、1 点をドラッグしても他の点は再描画されない。子に渡す配列やオブジェクトは `useMemo` で安定させる。
- **項目の数だけ描くものは、項目ごとの `memo` コンポーネントにする**: 例えば手描きの図形（`MapEditLayer.tsx` の `EditObjectShape`）は、図形 1 つずつ `memo` し、`draw` を `useCallback` にする。`draw={(g) => …}` をその場で書くと、親が再描画されるたびに全図形を描き直す（フリーハンドの線は点が多く重い）。選択は ID ではなく「自分が選択されているか」の boolean で渡す（選択を変えても、再描画されるのは 2 つだけになる）。
- **`MapCanvas` は、イベントの処理でしか使わない値を購読しない**: `nodes` や `annotationObjects` はドラッグ中に動かすたびに変わり、購読すると `MapCanvas` 全体が再描画される。ハンドラの中で `useAppStore.getState()` から読む。描画に使う値は、それを描くレイヤーが購読する。
- **キャンバスへのハンドラは `useStableCallback` で渡す**（`src/hooks/useStableCallback.ts`）: 参照が固定された関数から最新の処理を呼ぶため、ハンドラの中身が変わっても memo 化したレイヤーは再描画されない。描画に使う値をハンドラ経由で渡してはいけない（描画は props で受け取る）。
- **パンは React state にしない**: パン位置は `MapCanvas` の ref で持ち、ワールドコンテナの `x`/`y` を直接書き換える。JSX に `x`/`y` を書くと再描画で上書きされるので書かない。位置に追従する必要がある `GeoTileLayer` だけが `viewportStore`（`useSyncExternalStore`）を購読する。ズーム倍率は線幅やラベルに影響するため React state のままにする。
- **Pixi ツリーのコミットに合わせて処理する**: @pixi/react は `Application` の子を別の React root で、外側のコンポーネントより後からコミットする。Pixi オブジェクトの状態を揃える処理は、Pixi ツリー内に置いたコンポーネントの `useLayoutEffect`（`MapCanvas` の `AfterPixiCommit`）で行う。外側の effect で行うと、倍率と位置が 1 フレームずれることがある。
- **モーダルが開いている間は描画を止める**: `CanvasTickerPause` が、`Modal` が 1 つでも開いている間（`modalStack`）、`app.ticker` を止める。最後の 1 つが閉じると再開し、その時点の状態を描く。モーダルの下で描画が続くと、WebView がフレームごとにモーダルも合成し直し、モーダルの操作が重くなる。止めている間も、エクスポートの画像は `captureCanvasPng()` が自分で描画してから読むので取れる。`Modal` を使わない独自のオーバーレイは対象外。
- **表示言語で変わる文字は、言語が変わったときだけ作り直す**: キャンバスの文字は `useT()` の `t` で作り、ラベルを作る `useMemo` の依存に `t` を入れる（`WaypointLayer` の `items`）。`t` は言語が変わったときだけ別の関数になるので、ほかの操作で作り直されることはない。`draw` の中で文字を作らない。
- **キャンバスの画像は描画直後に読む**: `preserveDrawingBuffer` は毎フレームのコストになるため使わない。画像が必要なときは `captureCanvasPng()`（`src/components/canvas/canvasCapture.ts`）で、`render()` の直後に同期で `toDataURL()` する。

### 1.3 React の状態と再描画

- **ストア全体を購読しない**: `useAppStore()` を引数なしで呼ぶと、どの状態が変わっても再描画される。必要な値だけをセレクタで購読するか、イベントハンドラの中で `useAppStore.getState()` を読む（例: `ShortcutManager`）。
- **ツリーの行は `memo` し、渡す値を安定させる**: `WaypointTree` の行は、行ごとのラムダではなく、行の `id` を引数に取る固定のハンドラー（`useStableCallback`）を全行で共有する。再計算のたびに作り直されるオブジェクト（抑制・非表示のフラグ）は、boolean に分けて渡す。独自の比較関数は書かない（props を足したときに比較の漏れに気づけない）。dnd-kit の文脈も安定させる。`useSensor` の options はモジュールの定数にし（毎回新しいオブジェクトだとセンサーが作り直され、全行が再描画される）、`SortableContext` の `items` は ID の並びが同じ間は同じ配列にする。
- **選択判定は `Set` で行う**: 項目ごとに `selectedIds.includes(id)` を呼ぶと、項目数 × 選択数になる。`useMemo` で `Set` を作ってから判定する。
- **ツリーの親探索は索引を使う**: `findNodeParentId` は全ノードを走査する。同じツリーで繰り返し呼ぶ箇所では `buildParentIndex` の索引を渡す（`src/utils/treeUtils.ts`）。トップレベルの抽出は `collectTopLevelInOrder` / `excludeDescendantsOfOthers` を使う。
- **重い計算は入力が変わったときだけ行う**: 差分表示（`diffLines`, `diffValues`）やラベル配置などは `useMemo` にし、名前の入力やチェックの切り替えなど無関係な再描画で作り直さない。
- **モーダルに `backdrop-filter` を使わない**: 下のキャンバスが描画されるたびに、WebView はぼかしを計算し直す（Linux の WebKitGTK では特に重い）。面積の大きいモーダル（統合エクスポート）ほど、開閉・入力・ホバーが重くなる。`Modal` の背景は半透明の単色、パネルは不透明にしている。
- **閉じているモーダルの中身はマウントしない**: ただし、閉じても残すべき状態（例: エクスポートの前回選択項目）は、常にマウントされている外側のコンポーネントに置く（`ExportModal`）。
- **履歴は値を複製せず、参照を共有する**: スナップショットはストアの値の参照だけを持つ（`stores/history/historyModel.ts`）。Undo の対象を増やしても、記録ごとの複製コストとメモリは増えない。その代わりストアの値は直接書き換えてはいけない。テストでは記録した値を deep freeze して、書き換えをその場で検出する。

---

## 2. 保留中の改善候補

期待できる効果はあるが、出力・見た目・操作感・開発環境のいずれかとのトレードオフがあるため保留している項目です。採用するときは、保留理由のトレードオフを受け入れるかを判断してください。

### 2.1 Docker 開発環境

| 内容 | 期待効果 | 保留理由 | 対象 |
|---|---|---|---|
| GPU パススルー（`/dev/dri` のマウント等） | WebGL がハードウェア描画になり、キャンバス全般が大幅に軽くなる | ホストの GPU・ドライバ構成に依存し、環境によっては起動しなくなる | `compose.yaml`, `Dockerfile.dev` |
| `LIBGL_ALWAYS_SOFTWARE` / `WEBKIT_DISABLE_COMPOSITING_MODE` の解除 | GPU 合成が使える環境では描画が軽くなる | 解除すると描画が崩れる・起動しない環境があるため設定されている | `Dockerfile.dev` |
| 透過ウィンドウの無効化 | ソフトウェア合成時の合成コストが減る | ウィンドウの見た目が変わる | `src-tauri/tauri.conf.json`（`transparent`） |
| 起動時の `npm install` の省略 | コンテナ起動が速くなる | 依存の更新が自動で反映されなくなる | `Dockerfile.dev`（`CMD`） |

### 2.2 キャンバス描画

| 内容 | 期待効果 | 保留理由 | 対象 |
|---|---|---|---|
| ticker を止めて、変化があるときだけ描画する | 静止中の CPU/GPU 負荷がほぼなくなる | 描画漏れ（状態が変わったのに再描画されない）を全経路で防ぐ必要がある | `MapCanvas.tsx` |
| ズームも命令的に更新する | ズーム中の React 再描画がなくなる | 子レイヤーに倍率を渡さないと、ズーム中に線幅やラベルが一時的にずれる | `MapCanvas.tsx`, 各レイヤー |
| 線幅をスケールに依存させない（非スケール線） | ズームのたびの Graphics 再生成が減る | 線の見た目が変わる | 各レイヤー |
| ドラッグ中はラベル配置の再計算を止める | ドラッグが軽くなる | ドラッグ中にラベルが重なる | `WaypointLayer.tsx`（`computeLabelOffsets`） |
| ラベルの `dropShadow` をやめる | テキスト描画が軽くなる | ラベルの見た目が変わる | `MapCanvas.tsx` の `textStyle` |
| `AnnotationLayer` を項目ごとの子コンポーネントに分割 | 注釈 1 つのドラッグで全注釈が再描画されなくなる | 描画関数の大規模な書き換えが必要（現状は memo と `Set` のみ） | `AnnotationLayer.tsx` |
| フリーハンドの点を rAF ごとにまとめて反映 | pointermove ごとの再描画が減る | Pixi の描画コールバックの後に反映されるため、プレビューが 1 フレーム遅れる。pointermove はブラウザがフレーム単位にまとめることが多く、効果も小さい | `useMapEditFreehand.ts` |
| `Application` の `resizeTo` をキャンバスの親要素にする | パネル幅の変更でキャンバスのバッファが作り直されなくなる | エクスポートのスクリーンショットの画像サイズと内容が変わる | `MapCanvas.tsx` |
| キャンバスの上に重なる部品の `backdrop-blur` をやめる（編集モードのバナー `FloatingActionBanner`、`BackgroundLoadingBadge`、キャンバスの右クリックメニュー） | 毎フレーム描画されるキャンバスの上で、ぼかしを計算し直さなくなる（モーダルと同じ理由）。バナーは編集モードの間ずっと出ている | 背景のぼかしがなくなる（見た目） | `FloatingActionBanner.tsx`, `BackgroundLoadingBadge.tsx`, `CanvasContextMenu.tsx`, `ContextMenu.tsx` |
| 編集モードのバナーのアイコンの `animate-pulse` をやめる | 点滅のための再合成がなくなる | アイコンが点滅しなくなる（見た目） | `MapEditOverlay.tsx`, `AnnotationEditOverlay.tsx`, `ElementCopyOverlay.tsx` |
| `LoadingOverlay` と `PluginDataModal` の間も ticker を止める | ぼかしの下でキャンバスが描き続けなくなる（どちらも `Modal` を使わないので、`CanvasTickerPause` の対象外） | 半透明のオーバーレイの下のキャンバスが、その間は止まって見える | `CanvasTickerPause.tsx`, `LoadingOverlay.tsx`, `PluginDataModal.tsx` |
| `AnnotationTree` の行を `memo` する | 注釈を 1 つ動かしたときに、全行を再描画しなくなる | 副作用はないが、共通の `TreeView` の `renderRow`（描画関数を渡す形）を作り直す必要がある | `AnnotationTree.tsx`, `core/TreeView.tsx` |
| ツリーの仮想化（表示範囲の行だけ描画） | 大量ノード時のツリー描画が軽くなる | スクロール位置の追従・ドラッグ&ドロップ・Reveal の挙動を作り直す必要がある | `WaypointTree.tsx`, `AnnotationTree.tsx` |

### 2.3 状態管理

| 内容 | 期待効果 | 保留理由 | 対象 |
|---|---|---|---|
| `cursorPosition` の更新を間引く | マウス移動ごとの購読者の再描画が減る | 座標表示の追従が遅れる | `mapSlice.ts`（`setCursorPosition`） |

### 2.4 エクスポートとブレンド

| 内容 | 期待効果 | 保留理由 | 対象 |
|---|---|---|---|
| テンプレート入力を debounce してプレビューを更新 | 入力中の再計算が減る | プレビューの追従が遅れる | `useExportPlan.ts` |
| プレビューの debounce と依存キーの厳密化 | 不要なブレンドの再実行が減る | `previewSyncKey` は画像の中身などを含まず、生配列の依存がそれを補っている。外すとプレビューが古いまま残る | `useBlendedPreview.ts` |
| プレビュー生成をブロッキングにしない | 生成中も編集できる | 生成中に編集できるようになる UX の変更 | `useBlendedPreview.ts` |
| 変わっていないレイヤー画像を IPC で送り直さない（バックエンドの `DecodeCache` のキーだけを送り、無ければ画像付きで送り直す） | プレビューのたびに数 MB〜数十 MB の base64 を JSON にして送る処理がなくなる | フロントとバックエンドの両方に状態を持つことになる。IPC の時間はまだ計測していない（バックエンド側の計測では、デコードは全体の 2〜18% で小さい）。計測して支配的だった場合に採用する | `useBlendedPreview.ts`, `blend_preview.rs` |
| プレビュー解像度に上限を設ける | 巨大な地図でもプレビューが軽い | プレビューの精細さが下がる | `blend_preview.rs` |
| 非表示レイヤーを送らない | IPC が小さくなる | リージョンの可視判定（エントリなしは含める）を TS 側で正確に再現する必要がある。重複排除で効果の大半は得られている | `exportPackage.ts` |
| テンプレートエンジンの再利用、`BufWriter` | 書き出しが少し速くなる | 効果が小さいか未計測 | `export_pipeline.rs` |

### 2.5 その他

| 内容 | 期待効果 | 保留理由 | 対象 |
|---|---|---|---|
| 地図画像をバイナリ IPC / asset protocol で渡す（プレビューの結果はバイナリで返している。こちらは入力側・読み込み側） | base64 の変換とサイズ増がなくなる | IPC と読み込み経路の作り直し | `src/api`, Tauri コマンド |
| 低負荷モード（エフェクトや装飾を省く） | 非力な環境での描画が軽くなる | 表示が変わる。設定項目の追加 | 描画全般 |
| インポート計画の分割計算 | 選択を変えたときの再計算が減る | `templateActions` などの選択が remap の内容に影響するため、分割すると結果が変わる恐れがある | `useProjectImport.ts` |
| 行差分を Myers 法にする | 大きなテキストの差分が速くなる | 最適な LCS が複数あるとき、差分行の並びが変わる | `src/utils/diff/lineDiff.ts` |

---

### 2.6 計測のしかた

- **フロント（開発時のみ）**: `tauri dev` でプレビューを出すと、DevTools のコンソールに `[perf] Blend Preview` の表が出る（`src/services/perfTrace.ts`、本番ビルドでは何もしない）。段は「レイヤーの準備（ラスタライズ + `toDataURL`）」「IPC の往復」「テクスチャの作成」「描画 + GPU アップロード」。
- **バックエンド（dev ビルドのみ）**: `blend_map_preview` が端末に `[perf] blend_map_preview #id backend compute: … ms` を出す。フロントの「IPC の往復」からこの値を引いたものが、引数の JSON 化と結果の転送の時間。
- **Rust 単体**: `cargo test --release blend_preview_stage_timings -- --ignored --nocapture`。

## 3. 調査中に見つかった要確認事項（性能以外）

性能改善の調査中に見つかった、挙動に関する確認事項です。直すと出力が変わるため、性能改善とは別に判断してください。

1. **マップ出力のファイル照合が前方一致**: `src/utils/exportPackage.ts` の `f.fileName.startsWith(region.name)`。リージョン名が別のリージョン名の前方一致（例: `area` と `area_2`）だと、別リージョンのファイルに誤ってマッチし得る。
2. **`ExportMapsModal` の `selectedRegions` が初期化後に更新されない**: `useState` の初期値でリージョン一覧から作るため、後から追加したリージョンは選択状態に含まれない。
3. **フリーハンドの最後の点が取りこぼされる可能性**: `useMapEditFreehand` の `handleFreehandDrawEnd` は、最後に描画された時点の `freehandPoints` を使う。pointermove の state 更新が描画される前に pointerup が届くと、その間の点が確定されない。
