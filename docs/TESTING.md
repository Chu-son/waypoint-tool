# テスト方針 (Testing Guide)

本ドキュメントは、本プロジェクトのフロントエンドテスト（Vitest + Testing Library）の方針と書き方を定めます。
テストは **リファクタリングを安全に行うための安全網** です。内部実装を変えても、利用者から見た振る舞いが同じならテストは通り続けなければなりません。

## 1. 基本原則：振る舞いを検証し、実装を検証しない

| 検証する（Do） | 検証しない（Don't） |
|---|---|
| ストアの **結果状態**（`getAppState().nodes['a'].transform.x === 15`） | どのストアアクションが呼ばれたか（`expect(mockUpdateNode).toHaveBeenCalledWith(...)`） |
| 画面に **表示される内容**（テキスト・入力値・ボタンの有効/無効） | `className`・内部 state・コンポーネント構造 |
| **境界に渡したペイロード**（`BackendAPI.saveProject` の保存先パス、`runPlugin` に渡したコンテキスト） | 内部関数の呼び出し回数や順序 |
| Undo 1 回で戻る、Escape で元に戻る、などの **ユーザーから見た保証** | テーマの hex 値など、それ自体が仕様でない定数 |

> 目安：「この実装をまったく別の書き方に置き換えても、このテストは通るか？」 通らないなら実装を検証している。

## 2. ストアは本物を使う

- `vi.mock('.../stores/appStore')` は **禁止**（ESLint `no-restricted-syntax` で error）。
- 各テストは `resetAppStore(state)` で初期状態に戻してから必要な状態だけを与える。
- アクションはテストの Arrange として直接呼んでよい（例：`act(() => getAppState().selectNodes(['a']))`）。選択など複数フィールドを同期させるものは `setState` で直接書き込まず、アクション経由で作る。

```tsx
import { renderWithStore } from '../../test/render';
import { getAppState, PAST_WELCOME } from '../../test/store';
import { makeWaypoint, makeTransform, waypointTree } from '../../test/fixtures';

it('Delete removes the selected waypoints', () => {
  renderWithStore(<ShortcutManager />, { ...PAST_WELCOME, ...waypointTree([makeWaypoint('a'), makeWaypoint('b')]) });
  act(() => getAppState().selectNodes(['a']));

  fireEvent.keyDown(window, { key: 'Delete' });

  expect(getAppState().rootNodeIds).toEqual(['b']);
});
```

## 3. モックはプロセス境界だけ

| 対象 | 方法 |
|---|---|
| Tauri IPC / ファイルダイアログ / ウィンドウ操作 | `vi.spyOn(BackendAPI, 'runPlugin').mockResolvedValue(...)` / `vi.spyOn(DialogAPI, 'ask')` / `vi.spyOn(AppAPI, 'forceExit')`。jsdom では `src/api` が自動で Mock 実装を選ぶ。**`vi.mock('../../api')` によるモジュール全体の差し替えは禁止**（ESLint error。API にメソッドが増えるたびに壊れ、未定義メソッド呼び出しが unhandled error になるため） |
| PixiJS（WebGL） | `vi.mock('pixi.js', () => import('../../test/mocks/pixi').then((m) => m.pixiJsMock))`（`@pixi/react` も同様） |
| ブラウザ API（`alert` / `confirm` / クリップボード等） | `vi.spyOn(window, 'confirm')` など。クリップボードは user-event が提供するスタブを使う |
| 確認ダイアログ（はい／いいえ／キャンセル） | `vi.spyOn(DialogAPI, 'choose').mockResolvedValue('yes' \| 'no' \| 'cancel')`。位置調整の確認の答えは `services/poseEditGuards` が覚えているため、同じレイヤー ID を使い回すテストは `resetAppStore` が忘れさせる（`resetPoseEditGuards`）。 |
| 時刻・乱数 | 必要な場合のみ `vi.useFakeTimers()` 等 |

- `@tauri-apps/*` を直接モックするのは、まだ `src/api` を経由していない箇所の暫定措置に限る。
- lucide アイコンや子コンポーネントなど、**アプリ内部のモジュールはモックしない**。
- `restoreMocks: true` を設定済みのため、`vi.spyOn` はテストごとに自動で元に戻る。

## 4. 画面要素の取得と操作

- 優先順：`getByRole`（name 付き）→ `getByLabelText` → `getByText` / `getByDisplayValue` → `getByTitle`。
- `getByTestId`・`querySelector`・`className` は最後の手段。アクセシブルな名前が無い要素は、テストのために testid を足すのではなく **`aria-label` 等を付けて UI 側を改善** する。
- 操作は `@testing-library/user-event`（`renderWithStore` が返す `user`）を推奨。入力欄の最終値だけが重要な場合は `fireEvent.change` でもよい。
- 画面の文字は英語で探す（ストアの `language` は既定の `'system'`、`setup.ts` がシステムの言語を英語に固定）。日本語の表示を確かめるときはそのテストで `language: 'ja'` を与える。`resetAppStore` を使わずに `setState` で一部だけ戻すテストでは、`language` も戻す（次のテストに日本語が残る）。
- ツリー（`TreeView`）のドラッグ&ドロップは jsdom ではポインタの座標が得られず検証できない。ドロップ先の判定は純関数 `computeDropTarget`（`treeCore.test.ts`）と、ツリーの変更（`layerTree.test.ts`。ランダムな操作列で不変条件を確かめる）で検証し、コンポーネントのテストは同じ移動をキーボード（Alt+↑↓）で行う。行の操作ボタンは `aria-label`（「○○ を非表示にする」など）で取る。
- キャンバス（PixiJS）は jsdom 上で属性付きの不活性な要素として描画される。ビューポートへの pointer イベントと、`pixicontainer[x=..][y=..]` による「その座標に描かれたもの」の特定でツール操作を検証する（`MapCanvasInteractions.test.tsx` 参照）。

## 5. 共通テスト基盤 (`src/test/`)

| ファイル | 用途 |
|---|---|
| `setup.ts` | jest-dom 拡張、pointer capture のポリフィル、`navigator.language` を `en-US` に固定（テストは英語の画面で動く） |
| `store.ts` | `resetAppStore(overrides)`, `getAppState()`, `getLayerOrder()`（積み順 = `layerOrderOf` の結果）, `getEditObjects(layerId?)`（手描きレイヤーの図形）, `PAST_WELCOME`（初回起動モーダルを閉じた状態） |
| `render.tsx` | `renderWithStore(ui, state)` → `{ user, ...render結果 }`、1 回の操作の手順 `dragSlider(el, ...values)`（押下→値の変更→離す）・`typeInto(el, ...values)`（focus→入力→blur） |
| `fixtures.ts` | `makeWaypoint` / `makeGroup` / `waypointTree` / `makeTransform` / 各種アノテーション / `makeMap`（マップの source + インスタンス）/ `makeResolvedMapLayer` / `layerStackState`（マップ・カスタムレイヤー・`makeLayerGroup` のグループを、上から順に入れ子で並べたスタックのストア状態）/ `makeLayerGroup` / `makeAnnotationGroup` / `makeManualCustomLayer` / `makePluginLayer`（プラグインレイヤー）/ `makePlugin` / `makeGenerator`（子のウェイポイントを受け取り、その現在の姿勢をベースラインにした「手動編集なし」のジェネレーター。子は `waypointTree` にも渡す） |
| `mocks/pixi.tsx` | PixiJS スタブ、描画呼び出しを記録する `createGraphicsRecorder()` |

テストデータはファクトリで作り、**テストの意図に関係するフィールドだけ** を上書きする。

## 6. テストの種類と配置

| 種類 | 対象 | 書き方 |
|---|---|---|
| 純粋関数 | `utils/`, `stores/migrations/` | 入力と期待値の表（`it.each`）で網羅 |
| ストア | `stores/slices/` | 実ストアに対してアクションを実行し結果状態を検証 |
| コンポーネント統合 | `components/` | 実ストア + ユーザー操作 + 境界スタブ。**最も価値が高い** |
| E2E スモーク | アプリ全体 | （今後）Playwright + Mock backend |
| マニュアルとの整合 | `src/docsManual.test.ts` | マニュアル（docs/manual）の生成部分が最新か、UI の名前・モードの節があるか、表記のきまりと章へのリンクの文言、リンク・画像が切れていないか。ファイルは `import.meta.glob` で読む |

- テストファイルは対象と同じディレクトリに `*.test.ts(x)` として置く。
- テスト名は「何をすると、どうなるか」を振る舞いとして書く（例：`'undoes a drag in one step'`）。

### Undo のテスト

- `src/test/setup.ts` が、テストごとに履歴のガード（`stores/history/historyGuard.ts`）の違反を確かめる。Undo の対象の値を記録せずに変えると、そのテストが失敗する。記録した値は deep freeze されるので、ストアの値を直接書き換えると `TypeError` になる。
- ガードで失敗したら、まず記録を足すことを考える。`withoutHistory` を使ってよいのは、Undo の対象外と決まっている変更（プロジェクトの読込・リセット、マップの追加・複製・削除など）だけ。
- `useAppStore.setState` はガードの対象外（テストの準備に使うため）。
- Undo の対象の操作は、表形式で次の 4 点を確かめる（例：`stores/slices/projectDataHistory.test.ts`）。
  1. Undo で戻り、Redo でやり直せる
  2. 前の別の操作を Undo しても巻き戻らない（後の操作を Undo しても残る）
  3. 前の操作を残したまま、その操作だけが戻る
  4. 連続入力が Undo 1 回にまとまる、値が変わらなければ履歴に残らない

## 7. リファクタリング時の手順

1. 対象の振る舞いテストが無ければ、**先に現在の振る舞いを固定するテスト（特性テスト）を書く**。
2. テストが通る状態でリファクタリングする。移動だけのコミットとロジック変更のコミットは分ける。
3. テストの修正が import パス以外に必要になったら、振る舞いが変わっていないかを疑う。
4. 既存の不具合を見つけた場合は、正しい振る舞いのテストを書いて失敗を確認してから修正する。仕様が不明なら `it.todo` に理由を書いて残す。

## 8. カバレッジ

- `npm run test:coverage` で計測。`vite.config.ts` の `coverage.thresholds` は **下げてはならない**（ラチェット運用）。カバレッジが上がったら閾値も引き上げる。
- カバレッジは目的ではなく、振る舞いが検証されていない領域を見つけるための指標として使う。

## 9. 実行コマンド

```bash
npm test               # 型チェック + 全テスト
npm run test:watch     # ウォッチモード
npm run test:coverage  # カバレッジ付き
npm run check          # typecheck + lint + format + coverage（CI と同じ）
```
