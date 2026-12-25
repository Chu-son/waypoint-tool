# 開発者ガイド (Development Guide)

本ドキュメントは、ROS Waypoint Tool のコア開発に携わる開発者およびコントリビューター向けのリファレンスです。

## 1. 開発環境のセットアップ

### 前提条件
- Node.js v18+
- Rust (latest stable)
- Linux の場合: `libwebkit2gtk-4.1-dev`, `build-essential`, `libxdo-dev` 等の Tauri 依存パッケージ。
- Windows の場合: 下の「Windows での開発」を参照。
- Python 3.10 以降（Python SDK と同梱プラグインのテスト、`npm run docs:shots`）。

### セットアップ手順
```bash
git clone <repository-url>
cd waypoint-tool
npm install
```

### 起動
```bash
# Vite + Tauri 開発サーバーの起動
npm run tauri dev
```

### Windows での開発

Windows ではネイティブで開発するのがおすすめです（WSL2 は下を参照）。

1. Visual Studio Build Tools 2022 の「C++ によるデスクトップ開発」（MSVC と Windows SDK）を入れる。
2. Rust を `rustup` で入れる（`x86_64-pc-windows-msvc`）。Node.js と Python 3.10 以降（python.org 版。Microsoft Store 版は不可）を入れる。
3. `git config --global core.autocrlf false` にしてから clone する。改行は `.gitattributes` で LF に揃えている。
4. `npm install` → `npm run tauri dev`。

- 開発時（`tauri dev`）は同梱の Python が無いため、PATH の `python` → `python3` → `py -3` の順に使う。リリースと同じ状態で試すには、`node scripts/fetch-python-embed.mjs --arch amd64` で `src-tauri/python-embed/` を作り、`npm run tauri build -- --config src-tauri/tauri.bundled-python.conf.json` でビルドする。
- `cargo test` の Python を使うテストも、同じ順で Python を探す。

### WSL2 での開発

WSL2 の Ubuntu でも Linux と同じ手順で開発できる（WSLg で画面が出る）。ただし利用者には勧めない（理由は利用マニュアルの [Windows とオフラインの環境](./manual/21-windows-offline/README.md#wsl2-で動かす)）。

- 日本語のフォントと入力: `sudo apt install fonts-noto-cjk fcitx5-mozc`。
- 表示が乱れるときは `WEBKIT_DISABLE_COMPOSITING_MODE=1 npm run tauri dev`。
- リポジトリは `/mnt/c` ではなく WSL2 の中（`~/` 以下）に置く（ファイル監視と I/O が遅いため）。
- Windows 向けのコード（`cfg(windows)`）は WSL2 ではビルドされない。Windows 固有の変更は Windows か CI（`windows-2022`）で確かめる。

## 2. アーキテクチャ

本ツールの構成概要は以下の通りです。ディレクトリ構造、データフロー、およびスライス設計の詳細については [ARCHITECTURE.md](./ARCHITECTURE.md) を参照してください。

- **Frontend (Tauri WebView)**: React + TypeScript (状態管理: Zustand `appStore.ts`, 描画: PixiJS `MapCanvas.tsx`)
- **Backend (Rust Core)**: Tauri IPC 通信, ファイル I/O, プラグインプロセス実行

---

## 3. 命名規則 (Naming Conventions)

一貫性を保つため、以下の規則を厳守してください。

- **Frontend (`src/`)**:
  - React コンポーネント: `PascalCase` (例: `MapCanvas.tsx`)
  - Hooks / Stores / Utils: `camelCase` (例: `appStore.ts`)
  - 共通 UI クラス: Tailwind CSS のユーティリティクラスと `class-variance-authority` (`cva`) を組み合わせて管理します。独自のCSSプレフィックスは使用しません。
- **Backend (`src-tauri/`)**:
  - Rust ファイル・変数・関数: `snake_case` (Rust 標準)

## 4. テスト指針 (Testing)

### フロントエンド (Vitest)
ロジックやコンポーネントの **振る舞い** をテストします。書き方・モック方針・共通ヘルパーは 📖 [TESTING.md](./TESTING.md) を必ず参照してください。
```bash
npm run test           # 型チェック + 全テスト
npm run test:coverage  # カバレッジ付き（閾値あり）
```
- `*.test.ts` / `*.test.tsx` を同じディレクトリに作成。
- ストアはモックせず実物を使う（`src/test/` のヘルパーを利用）。

### 静的解析・フォーマット
```bash
npm run lint           # ESLint（層ルール・循環参照・Hooks 規約）
npm run format         # Prettier で整形
npm run check          # typecheck + lint + format:check + test:coverage（CI と同じ内容）
```
- CI（`.github/workflows/ci.yml`）で PR ごとに上記と Rust の `cargo fmt --check` / `cargo clippy -D warnings` / `cargo test`（Ubuntu と Windows の両方）、Python SDK の `unittest`（NumPy / SciPy 入り）を実行します。Node のバージョンは `.nvmrc` で管理します。リリースビルドは `.github/workflows/release.yml`（タグ push）が担当します（[バージョン管理とリリース](#バージョン管理とリリース) 参照）。
- 一括整形コミットは `.git-blame-ignore-revs` に登録済みです（`git config blame.ignoreRevsFile .git-blame-ignore-revs`）。

### バックエンド (Rust)
```bash
cd src-tauri
cargo fmt --check
cargo clippy --all-targets -- -D warnings
cargo test
```
- 各モジュールの末尾にある `#[cfg(test)]` ブロックに記述。
- 外部プログラム（Python・wasmtime 等）は `std::process::Command::new` ではなく `crate::process::command` で起動する。Windows のリリースビルドは GUI アプリとして動くため、そのまま起動すると子プロセスごとに黒いコンソール画面が開く。`src-tauri/clippy.toml` で `Command::new` を禁止しているので、直接使うと clippy が失敗する。

### Python SDK
```bash
cd python_sdk
python3 -m unittest discover tests
```

### 利用マニュアル (docs/manual)
利用者向けのマニュアルは [docs/manual/](./manual/README.md) にあります（日本語のみ）。章ごとのディレクトリ `NN-slug/README.md` に本文を、`NN-slug/images/` にその章の画像を置きます。画面・操作・文言を変えたら、該当する章とその撮影シナリオも同じ PR で直してください（[RULES.md](./RULES.md#9-利用マニュアルの更新)）。

#### マニュアルの画面を撮り直す
画像はすべて自動で撮ります。手で撮った画像は置きません。
```bash
npx playwright install chromium     # 初回のみ
npm run docs:shots                   # すべて撮り直す
npm run docs:shots -- --only 05-     # id に「05-」を含むものだけ
npm run docs:shots -- --check        # 保存せず、変わる画像を一覧（変わるものがあれば終了コード 1）
```
- 撮影は Vite を `--mode docs`（撮影モード）で起動し、Playwright の Chromium（1440×900、日本語、Carbon、Dark、UI 100%）で開いて行います。撮影モードでは Tauri の代わりに `src/api/docs/` のバックエンドが動き、ファイルは `scripts/docs/fixtures/`（プロジェクト）と `docs/sample/`（地図など）から読み、ファイルダイアログは撮影シナリオが決めたパスを返します。毎回同じ画像になるよう、時刻は 2026-04-01 10:00（JST）に固定し、新しく作る ID（`crypto.randomUUID`）と `Math.random` も決まった並びにします。
- 同梱の Python プラグインは実際に動かします（`python3` が必要）。撮影用の Vite サーバーが `/__docs/run-plugin` で `python_sdk/` のプラグインを起動します。
- 撮影シナリオは `scripts/docs/scenarios/NN-slug.mjs` に章ごとに書き、`scenarios/index.mjs` に登録します。1 つのショットは `{ id: 'NN-slug/name', steps: async (app) => …, clip? }` で、`id` がそのまま `docs/manual/NN-slug/images/name.png` になります。操作は `scripts/docs/lib/app.mjs` の手順（`openProject`、`openSettings`、`enablePlugins` など）を組み合わせます。撮影用のプロジェクトは `scripts/docs/fixtures/projects.mjs` に書きます。
- 要素はロール・ラベル・表示文字（日本語）で探します。CSS のクラスや DOM の構造に頼らないでください。
- CI の `docs` ジョブは `--check` を実行し、変わる画像があれば警告を出します（失敗にはしません）。描画の細かな差で変わることもあるので、警告が出たら手元で撮り直して見比べてください。

#### 生成する部分
18 章のショートカットの表は `src/components/ui/modals/shortcutList.ts`（アプリのショートカット一覧と共通）から作ります。一覧を変えたら `npm run docs:gen` で書き直してください。`src/docsManual.test.ts` が、表が最新か、メニューなどの名前がマニュアルに出てくるか、全モードの節が 19 章にあるか、リンク・見出しへのリンク・画像が切れていないかを確かめます。

## 5. コントリビュートの流れ
1. Issue を確認、または作成する。
2. `feature/` または `fix/` ブロックでブランチを作成。
3. 命名規則とテスト指針に従って実装。
4. プルリクエストを作成し、レビューを受ける。

### バージョン管理とリリース

#### アプリ本体のバージョン

アプリのバージョンの正（Single Source of Truth）は **`package.json` の `version`** です。以下は `npm run version:bump` で同期されます。

| ファイル | 備考 |
|---|---|
| `package.json` | 正。`src-tauri/tauri.conf.json` の `version` は `"../package.json"` でこれを参照（インストーラ名・About 表示に反映） |
| `package-lock.json` | 2 箇所（ルートと `packages[""]`） |
| `src-tauri/Cargo.toml` / `Cargo.lock` | `CARGO_PKG_VERSION`（タイル取得の User-Agent）に使用 |

```bash
npm run version:bump -- 0.1.0   # 上記をまとめて更新
npm run version:check           # ファイル間の一致を検証（不一致なら exit 1）
npm run version:check v0.1.0    # タグ名との一致も検証
```

- SemVer（`X.Y.Z`）。1.0 未満は機能追加で MINOR、修正で PATCH を上げる。プレリリースは `0.2.0-rc.1` のようにハイフン付き。
- 手で個別のファイルのバージョンを書き換えず、必ずスクリプトを使うこと。

#### 独立してバージョニングするもの（アプリ版とは連動させない）

| 対象 | 場所 | 上げるタイミング |
|---|---|---|
| Python SDK | `python_sdk/wpt_plugin/__init__.py` の `__version__` | SDK の公開 API を変更したとき（同梱 SDK との差分表示に使用） |
| 各プラグイン | 各 `manifest.json`（Rust プラグインは `Cargo.toml` も） | そのプラグインを変更したとき（依存解決 `dependencyResolver.ts` が参照） |
| プロジェクトファイル形式 | `projectSerializer.ts` の `version`（整数） | 保存形式に後方互換のない変更をしたとき。※現状、読込時の検査・マイグレーションは未実装 |
| クリップボード形式 | `mapElementClipboard.ts` の `MAP_ELEMENT_CLIPBOARD_VERSION` | 内部形式を非互換に変更したとき |

#### リリース手順

1. `develop` で `npm run version:bump -- X.Y.Z` を実行し、PR で `main` へマージ。
2. `main` で `git tag vX.Y.Z && git push origin vX.Y.Z`。
3. `.github/workflows/release.yml` が起動し、タグと各ファイルのバージョン一致の検証と CI（`ci.yml` と同じ内容）を通したうえで、下表のインストーラをビルドし、**ドラフト** Release に添付する。
4. GitHub の Releases でドラフトの内容を確認して Publish する。ハイフン付きタグは prerelease として作成される。

| 対象 | ビルド環境 | 成果物 |
|---|---|---|
| Linux x86_64 | `ubuntu-22.04` | `.deb` / `.AppImage` / `.rpm`（`amd64` / `x86_64`） |
| Linux ARM64 | `ubuntu-22.04-arm` | `.deb` / `.AppImage` / `.rpm`（`arm64` / `aarch64`） |
| Windows x64 | `windows-2022` | `.msi` / NSIS `.exe`（`x64`）。Python 同梱 |
| Windows x64（オフライン） | `windows-2022` | NSIS `*_x64-offline-setup.exe`。Python と WebView2 のインストーラを同梱 |
| Windows ARM64 | `windows-2022` からクロスビルド | NSIS `.exe`（`arm64`）。Python 同梱 |

- Intel と AMD はどちらも x86_64 なので、同じインストーラで動く。
- Windows ARM64 は WiX が対応していないため MSI を作らない。また MSI はバージョンに英字のプレリリース（`0.2.0-rc.1` 等）を受け付けないため、プレリリースでは Windows x64 も NSIS のみになる。
- Linux は古い glibc でビルドして新しいディストリビューションでも動くよう、`ubuntu-22.04` に固定している。
- Release はビルド前に 1 つだけ作り、各ビルドにその ID を渡す（並列ビルドでドラフトが重複しないように）。同じタグのドラフトがあれば再利用し、公開済みならエラーにする。

- Windows のビルドは、`scripts/fetch-python-embed.mjs` で python.org の embeddable 版 Python を `src-tauri/python-embed/` に取得し、`--config src-tauri/tauri.bundled-python.conf.json` でリソースに加える。オフライン版はさらに `--config src-tauri/tauri.webview-offline.conf.json` を足す。
- 同梱の Python を更新するときは、`fetch-python-embed.mjs` の `PYTHON_VERSION` と、アーキテクチャごとの `SHA256` を書き換える（python.org のその版のページにある「Windows embeddable package」の SHA-256）。ハッシュが合わないダウンロードは拒否される。

Actions タブから `workflow_dispatch` で手動実行することもできる（ファイル間の一致のみ検証）。入力 `release` を有効にするとドラフト Release `vX.Y.Z` に添付し、無効にすると Release を作らずに Actions の成果物（Artifacts）として保存するだけになる（ビルドの確認用）。コード署名は行っていないため、Windows では SmartScreen の警告が表示される（署名は将来の対応。利用者への影響は利用マニュアルの [署名していないことによる警告](./manual/21-windows-offline/README.md#署名していないことによる警告)）。

#### Windows の実機での確認

Windows 固有のコードは CI ではビルドと単体テストしか通らないため、リリースの前に（少なくとも Windows に関わる変更を入れたときは）実機で次を確かめる。

| 確認すること | 見るところ |
|---|---|
| インストール（NSIS / MSI / オフライン版）と起動、アンインストール | WebView2 が無い環境でオフライン版が入るか |
| 同梱プラグインの実行（Python を入れていない状態） | 同梱の Python が使われるか。日本語を含む名前・パスで文字化けしないか |
| **実行を中止** | プラグインと、その子プロセスが残らないか（タスク マネージャー） |
| Python の自動の選び方 | python.org 版・`py` ランチャー・Store のエイリアスだけの環境で、それぞれ期待どおりか |
| 仮想環境の作成とパッケージのインストール | 既定の作成先（`%LOCALAPPDATA%`）、wheel のフォルダーからのインストール |
| キー操作 | `F5`・`Ctrl` + `R`・`Ctrl` + `P` などでブラウザの動作が起きないか。`Alt` 単独でメニューにフォーカスが移らないか。`Ctrl` + `Alt` と AltGr のショートカット |
| ファイルのダイアログとパス | `C:\...` のパスの表示、最近開いたプロジェクトの重複、Linux で保存したプロジェクトを開いたとき |
| エクスポート | Windows で使えない文字・予約名を含む名前、ほかの OS で設定した出力ルートの警告 |
| 高 DPI・複数モニター | 拡大率 150% などで表示が崩れないか |


## 6. キャンバスイベントの取り扱い (PixiJS & React)

PixiJS のキャンバスと React の DOM イベント間での「イベントバブリング」による二重処理を防ぐため、以下のルールを厳守してください。

- PixiJS の要素（`onPointerDown` 等）でイベントを捕捉し、そのイベントを背後のコンテナ（ReactのDOM側）に伝播させたくない場合は、単なる `e.stopPropagation()` だけでなく、**必ずネイティブイベントの伝播も停止させる**必要があります。
- 修正例:
  ```typescript
  onPointerDown={(e) => {
    e.stopPropagation(); // PixiJS内部の伝播を停止
    if (e.nativeEvent && typeof (e.nativeEvent as any).stopPropagation === 'function') {
      (e.nativeEvent as any).stopPropagation(); // React/DOMへの伝播を停止
    }
    // ... 処理 ...
  }}
  ```
- React側の `onPointerDown` ハンドラでも、他のインタラクション状態 (`interactionMode.current === 'none'`) を確認してから新規要素を作成するように防御的実装を心がけてください。

## 7. 汎用 UI パターン (UI Design Patterns)

キャンバス上部に表示される一時操作バナー `FloatingActionBanner` や各種 UI コンポーネントの一覧および詳細仕様については、[COMPONENT_CATALOG.md](./COMPONENT_CATALOG.md) を参照してください。

## 8. 座標変換と Math ユーティリティ (Transform & Coordinate Systems)

Waypoint やアンカー設定に伴う Quaternion, Yaw, 相対座標計算は `src/utils/transformUtils.ts` に集約しています。

### 主要関数

- **`quaternionToYaw(transform)`**:
  Transform オブジェクト（`qx, qy, qz, qw`）から Z 軸まわりの回転角 Yaw (rad) を返します。
- **`yawToQuaternion(yaw)`**:
  Yaw 角 (rad) から Z 軸回転の Quaternion オブジェクトを返します。
- **`calculateAnchorRelativeTransform(targetTransform, anchorTransform)`**:
  アンカーノードの Transform を基準（回転角 Yaw）とした、ターゲットノードの相対位置 (`relX, relY, relZ, relYaw`) を算出します。

#### 相対座標の算出式
アンカー位置 $(A_x, A_y, A_z)$、アンカー角度 $\theta_A$ に対し、対象位置 $(T_x, T_y, T_z)$ のアンカーローカル相対座標 $(R_x, R_y, R_z)$ は次式で計算します：

$$
\begin{pmatrix} R_x \\ R_y \end{pmatrix} =
\begin{pmatrix} \cos\theta_A & \sin\theta_A \\ -\sin\theta_A & \cos\theta_A \end{pmatrix}
\begin{pmatrix} T_x - A_x \\ T_y - A_y \end{pmatrix}
$$

$$R_z = T_z - A_z, \quad R_{yaw} = \text{normalize}(\theta_T - \theta_A)$$

