# プラグイン開発ガイド (Plugin Guide)

ROS Waypoint Tool は、外部スクリプト（Python / WASM）をプラグインとして呼び出すことで、独自の経路生成アルゴリズム（ジェネレーター）を追加できます。

## 1. アーキテクチャ

ツール本体とプラグインは、OS の標準入出力 (stdin/stdout) を介して JSON 形式で通信します。これにより、プラグイン側で複雑な依存関係を持つ必要がなく、言語を問わず（標準的には Python) 実装が可能です。

## 2. 構造

各プラグインは以下の最小構成を持つディレクトリです。

```
my_plugin/
├── manifest.json   # メタデータとUIの定義
└── main.py         # 実際のロジック（実行ファイル）
```

## 3. manifest.json の定義

`manifest.json` では、プラグインの名前、入力方法、およびプロパティを定義します。

> 本体の画面は日本語と英語を切り替えられますが、manifest の名前・説明・プロパティのラベル、プラグインが返すエラーや名前は訳さず、書かれたとおりに表示します。利用者に合わせた言語で書いてください。

### 主なフィールド
- `primary_output`: プラグインの主要出力タイプ（UIでの配置タブやフィルタに使用）。
  - `"waypoints"`: ウェイポイントを主に出力（デフォルト）。
  - `"custom_layer"`: カスタムレイヤー画像を主に出力（Map Layers タブ）。
  - `"annotations"`: アノテーショングループを主に出力（Annotations タブ）。
  - `"path_calculator"`: ウェイポイント間パス補間（Path Router メニュー）。
- `category`: 旧仕様互換カテゴリ（`"waypoint_generator"` | `"map_layer_generator"` | `"path_calculator"`）。
- `inputs`: キャンバス上での操作入力を定義。
  - `type: "point"`: 座標と向き（Yaw）をクリックで指定。
  - `type: "points"`: 複数座標のリスト（点群）。キャンバスクリックで追加、ドラッグで移動、右クリック/リスト操作で削除。
    - `min_points`: 最小点数（省略可）。
    - `max_points`: 最大点数（省略可、デフォルト 50）。
    - `allow_yaw`: 各点に向き（Yaw）を持たせるか（デフォルト `false`）。
  - `type: "rectangle"`: 範囲をドラッグで指定。
  - `type: "waypoint"`: 既存のウェイポイントを選択。`interaction_data` には、ルート直下のウェイポイントの**インデックス番号**だけが渡されます（ノード本体は渡りません）。選んだウェイポイントの座標・名前・オプションが必要なプラグインは、`needs` に `"waypoint_range"` を指定してください（下記）。
  - `type: "annotation"`: プロジェクト内の参照用アノテーションオブジェクトを選択。
    - `object_type`: 受け付けたいアノテーションの種類（`"point"`, `"oriented_point"`, `"line"`, `"rect"`, `"circle"`, `"any"`。デフォルト `"any"`）。
    - `multiple`: 複数選択を許可するか（`true` の場合は配列、`false` の場合は単一オブジェクト）。
  - `type: "custom_layer"`: プロジェクト内のカスタムレイヤー（手動描画またはプラグイン生成レイヤー）を選択。
    手動描画レイヤーは、ラスタライズした画像（`image_base64` / `info`）に加えて、描いた図形を `edit_objects` としてそのまま渡します。各図形の `type` は `line`（`x1`/`y1`/`x2`/`y2`、`lineWidth`）、`polyline`（`points`、`lineWidth`）、`rect`、`circle`、`freehand` のいずれかで、どれも `fillValue`（0〜255）を持ちます。種類は今後も増えうるので、知らない `type` は無視してください（Additive Only の原則）。
    - `multiple`: 複数選択を許可するか（`true` の場合はプルダウン選択＋追加リストUI、`false` の場合は単一選択プルダウン）。
  - **生成物をまとめて動かしたとき**: ユーザーがジェネレーター（またはその出力を含むグループ）を基準位置ごと動かすと、本体は保存済みの入力のうち座標の入力（`point` / `points` / `point_list` / `rectangle`。`rectangle` は `center` と `origin` を動かし `yaw` を回す。点の向きは四元数を回し、`points` / `point_list` は `allow_yaw: true` のときだけ向きも回す）を同じだけ動かします。再生成すると、プラグインには移動後の座標が渡ります。参照の入力（`waypoint` / `annotation` / `custom_layer`）は変わりません。`context` の形も変わりません（変わるのは座標の値だけ）。
    - 本体は manifest から、再生成が移動に付いてくるかを判定し、ユーザーに知らせます。付いてくる: 位置を決める入力がすべて座標の入力か、`waypoint_range`（固定の範囲も一緒に動く）。一部だけ: 加えて参照の入力・`occupancy_grid*`・`selected_points` を使う（地図や他のオブジェクトは動かないため、結果の形が変わりうる）。付いてこない: 動かせる入力が無い（再生成すると元の位置に作られる）。
    - 移動に付いてきてほしいプラグインは、位置を座標の入力から決めてください（プロパティに座標を持たせると追従しません）。
- `legacy_ids`: 旧プラグインIDや旧クラス名（例: `["SweepOffsetLinesGenerator", "SweepGenerator"]`）のエイリアスリスト。プロジェクト読み込み時の互換解決に使用されます。
- `default_enabled`（任意、真偽値）: アプリに同梱するプラグインが、初めて検出されたときに有効になるか。省略すると `false`（無効）。ユーザーが追加したプラグインでは無視され、常に有効で追加されます。一度保存された有効/無効は上書きしません（設定 › プラグインの「既定に戻す」で、この値に戻せます）。
- `properties`: UI に表示されるパラメータ（数値、文字列、真偽値等）。
  - 各プロパティの `default` は、インスペクターの初期値です。ユーザーがインスペクターで「このパラメータを記憶する」をオンにすると、その値がプロジェクトファイル（`plugin_param_presets`）に保存され、次回からは `default` の代わりに初期値になります（`inputs` の座標などは記憶しません）。プラグインを更新してプロパティを削除したり型や選択肢を変えたりした場合、合わなくなった記憶値は使われず `default` に戻ります。プラグインは、`properties` に `default` と異なる値が来ることを前提にしてください。
  - `interaction_hints`: キャンバス上にプレビュー図形を描画するためのヒント情報。
- `needs`: アプリ本体から追加情報（マップや選択中のポイントなど）を要求する場合に指定。現在サポートされている値は以下の通りです：
  - `"selected_points"`: ユーザーが選択している Waypoint の正規化された `Transform` オブジェクト配列（`[{ x, y, z, qx, qy, qz, qw }]`）を `context["selected_points"]` に注入します。Python SDK では `self.get_selected_points(context)` ヘルパー経由で `List[Point]` として取得可能です。
  - `"occupancy_grid"`: 現在表示されているマップ画像から占有格子データを生成し (`context["occupancy_grid"]`) 注入します。
  - `"occupancy_grid_in_region"`: `inputs` で指定した `rectangle` の範囲内のみの占有格子データを生成し注入します（全体を生成するより高速です）。
  - `"robot_footprint"`: プロジェクト設定で定義されたロボットの形状・寸法データ (`context["robot_footprint"]`) を注入します。
  - `"waypoint_range"`: ジェネレーターが置き換える範囲のウェイポイントを `context["waypoint_range"]`（`[{ id, name, transform, options, group_path, suppressed, hidden }]`、ツリーの並び順どおり）として注入します。Python SDK では `self.get_waypoint_range(context)` で取得できます。
    - `suppressed` / `hidden` は、その点がユーザーにより抑制（ルート・エクスポートから除外）／非表示にされているかの真偽値です。範囲内の上のグループ／ジェネレーターのフラグも含めた結果です。抑制された点も範囲には含まれるので、ルートとして扱わない点を飛ばすかどうかはプラグインが決めます。なお、プラグインの出力でウェイポイントを抑制・非表示にすることはできません（生成物の子の抑制・非表示はユーザーの手修正として Diff & Stash で引き継がれます）。
    - 範囲は `waypoint` 入力で選んだ最小〜最大インデックスの間の、ルート直下のノードです。**グループや入れ子のジェネレーターが含まれていてもよく、その中のウェイポイントも順に展開されます**（空のグループからは点が出ません）。`group_path` は、範囲内でその点が属する祖先のグループ／ジェネレーターの ID を外側から順に並べたもので、範囲の直下の点は空配列です。プラグインはこれで「同じグループ内の区間は処理しない」といった判断ができます。
    - 範囲は**初回実行時に固定**され、再生成では選び直さずに同じ内容が渡されます。
    - 本体は、置き換えたノードの部分木（グループ・入れ子のジェネレーターのパラメータを含む）を、ジェネレーターの `source_snapshot` として丸ごと保持します。ジェネレーターパネルの「元に戻す」で、その階層ごと元の状態に置き換えられます（Undo 可）。プラグインが元の点を出力し直す必要はありません。
    - `"waypoint_range"` を使うプラグインを Explode すると、ジェネレーターの出力（フラットな点）が通常のウェイポイントになります。階層を戻したいときは、Explode ではなく「元に戻す」を使います。
    - パイプラインのステップでは使えません。

## 4. インタラクションヒント (Interaction Hints)

プラグイン側からキャンバス上の描画を制御するための仕組みです。プロパティにヒントを紐付けることで、コアコードの修正なしに視認性の高い UI を実現できます。

例: 走査の開始コーナーを指定するドロップダウンに対し、キャンバス上に「ここから開始します」という矢印を表示する。

## 5. Python SDK の利用

組み込みの `wpt_plugin` パッケージを利用することを推奨します。SDK には、座標計算を容易にする幾何学クラス、統合ジェネレーター基底クラス、および結果ビルダーが含まれています。

### 1) 統合ジェネレーター (`PluginGenerator` & `PluginResult`) - 推奨
`PluginGenerator` と `PluginResult` を使用すると、**ウェイポイント、カスタムレイヤー、アノテーション、および計算メタデータ（`plugin_data`）を同時に1回の実行で出力**できます。

```python
from wpt_plugin import PluginGenerator, PluginResult, Point

class MultiOutputSearchPlugin(PluginGenerator):
    def generate(self, context):
        res = PluginResult()
        
        # 1. ウェイポイントの生成・追加
        waypoints = [
            self.make_waypoint(0.0, 0.0, 0.0),
            self.make_waypoint(2.0, 0.0, 0.0),
            self.make_waypoint(2.0, 2.0, 1.57),
        ]
        res.add_waypoints(waypoints, name="Search Route", plugin_data={"total_length": 4.0})

        # 2. カスタムレイヤー（探索エリアマスク等）の追加
        mask = [[1 if (r + c) % 2 == 0 else 0 for c in range(50)] for r in range(50)]
        res.add_custom_layer(
            name="Explored Mask",
            mask=mask,
            origin=[0.0, 0.0, 0.0],
            resolution=0.05,
            color_rgba=(59, 130, 246, 150),
            plugin_data={"coverage_rate": 78.5}
        )

        # 3. アノテーション（危険領域や検索境界等）の追加
        res.add_annotations([
            self.make_annotation_rect(1.0, 1.0, 2.5, 2.5, name="Search Boundary", color="#ef4444"),
            self.make_annotation_point(0.0, 0.0, name="Base Point"),
        ], name="Boundary Annotations")

        # 4. 全体共通の内部データ (JSON Viewerで確認可能、他プラグインへ入力連携)
        res.set_plugin_data({
            "algorithm": "Grid Coverage Search v2",
            "estimated_time_sec": 120.5,
            "waypoints_count": len(waypoints)
        })

        return res

if __name__ == "__main__":
    MultiOutputSearchPlugin().run_from_stdin()
```

#### 出力ウェイポイントの安定キー (`stash_key`)
出力する各ウェイポイントに任意で `stash_key`（文字列）を付けられます（`self.make_waypoint(..., stash_key="...")`、列指向では `add_columnar_waypoints(stash_keys=[...])`）。ユーザーが生成物の中で手動編集した点を再生成後に引き継ぐ（Diff & Stash）際、**全ての出力点が重複のないキーを持つ場合は、何番目かではなくキーで照合**します。パラメータ変更で点数が変わるプラグイン（細分化など）では、論理的に同じ点に同じキーを付けてください。

- キーの中身は本体は解釈しません。再生成をまたいで変わらない値にしてください（例：`orig:3`、`seg:3:1/4`）。
- 一部の点だけにキーを付けた場合や、キーが重複した場合は、従来どおり番号で照合します。
- 再生成後に対応するキーがなかった編集は適用されず、件数がユーザーに通知されます。

### 2) 従来形式のウェイポイント生成 (`WaypointGenerator` / リスト返却)
既存プラグインとの後方互換性も完全に維持されています。

```python
from wpt_plugin import WaypointGenerator, Point

class MyGenerator(WaypointGenerator):
    def generate(self, context):
        start = self.get_interaction_point(context, "start_point")
        if not start:
            return []

        count = self.get_property(context, "count", 5)
        spacing = self.get_property(context, "spacing", 1.0)

        points = []
        for i in range(count):
            p = Point(i * spacing, 0).to_world(start.x, start.y, start.yaw)
            points.append(self.make_waypoint(p.x, p.y, p.yaw))
            
        return points

if __name__ == "__main__":
    MyGenerator().run_from_stdin()
```

### 3) 従来形式のマップレイヤー生成 (`MapLayerGenerator`)
```python
from wpt_plugin import MapLayerGenerator, OccupancyGrid, Point

class DrivableAreaGenerator(MapLayerGenerator):
    def generate_layer(self, context):
        seeds = self.get_interaction_points(context, "seed_points") or [Point(0, 0)]
        grid = self.get_occupancy_grid(context)
        
        mask = [[1 if (r + c) % 2 == 0 else 0 for c in range(100)] for r in range(100)]
        return self.create_layer_from_mask(
            mask,
            origin=[-2.5, -2.5, 0.0],
            resolution=0.05,
            name="Drivable Area Layer",
            blend_mode="overwrite",
            color_rgba=(34, 197, 94, 160)
        )

if __name__ == "__main__":
    DrivableAreaGenerator().run_from_stdin()
```

`blend_mode` には `overwrite`（既知セルのみ上書き。既定）/ `replace`（Unknown も含めて下層を置き換える）/ `merge_obstacles` / `merge_free` を指定できる。`bg_rgba` を透明（既定）にした背景はデータなしとして扱われ、`replace` でも下層を消さない。

### 4) パス計算 (`PathCalculator`)
ウェイポイント間をA*/ダイクストラ等のアルゴリズムで補間し、各区間のポリラインを出力します。
```python
from wpt_plugin import PathCalculator

class DijkstraCalculator(PathCalculator):
    # 基底クラスの calculate_path / find_segment_path / find_dijkstra_path を利用
    pass

if __name__ == "__main__":
    DijkstraCalculator().run_from_stdin()
```

### 5) 占有格子データ仕様とセマンティック API (`OccupancyGrid`)

アプリ本体からプラグインへ渡される占有格子データ (`context["occupancy_grid"]`) は、ROS 2 Nav2 標準に準拠した signed 8-bit (`int8`) 配列として zlib 圧縮・Base64 エンコードされて渡されます。

#### セルの値定義 (Cell Values Specification)
| 定数 | 値 | 意味 | 備考 |
| :--- | :--- | :--- | :--- |
| `grid.FREE` | `0` | **自由空間 (Free Space)** | 通行可能なエリア |
| `grid.OBSTACLE` | `100` | **障害物 (Obstacle)** | 衝突エリア（進入禁止） |
| `grid.UNKNOWN` | `-1` | **不明領域 (Unknown Space)** | 未計測エリア（プラグインの `allow_unknown` 設定に従う） |

#### セマンティック判定メソッド (Recommended APIs)
プラグイン開発者がセルの生数値を直接比較せず、意図を安全かつ可読性高く記述できるよう、以下のメソッドが提供されています：

```python
# ワールド座標 (x, y) での判定
grid.is_free(x, y)          # 自由空間であれば True
grid.is_obstacle(x, y)      # 障害物であれば True
grid.is_unknown(x, y)       # 不明領域（またはマップ範囲外）であれば True

# グリッドセル座標 (row, col) での判定
grid.is_free_cell(r, c)     # 自由空間であれば True
grid.is_obstacle_cell(r, c) # 障害物であれば True
grid.is_unknown_cell(r, c)  # 不明領域（または範囲外）であれば True

# 座標変換
col, row = grid.world_to_grid(x, y)
world_x, world_y = grid.grid_to_world(row, col)
```

### 6) プラグイン間データ連携 (`plugin_data` Pipeline)
他プラグインの出力結果（レイヤーやアノテーション）を入力として受け取った際、`self.get_plugin_data(obj)` ヘルパーで内部計算結果を取得できます。

```python
class PathFollowerPlugin(PluginGenerator):
    def generate(self, context):
        layer = self.get_custom_layer(context, "cost_layer")
        layer_data = self.get_plugin_data(layer)
        if layer_data:
            coverage = layer_data.get("coverage_rate", 0)
            self.log(f"Cost layer coverage: {coverage}%")
        ...
```

### 利用可能な幾何学クラス・ヘルパー
- `Point(x, y, yaw)`: 座標と向き。`to_world()` メソッドで変換可能。
- `Line(p1, p2)`: 線分。長さの取得や交点判定が可能。
- `Rectangle(center, width, height, yaw)`: 矩形。頂点の取得や点の内包判定が可能。
- `Circle(center, radius)`: 円形。点の内包判定が可能。
- `Ray(origin, yaw, bidirectional)`: 仮想無限線。線分や矩形との交点取得に便利。
- `RobotFootprint(type, radius, length, width, offset_x, offset_y, points)`: ロボットの形状・寸法。
- `OccupancyGrid(data)`: 占有格子マップクラス（ROS Nav2互換）。
- `PluginResult()`: 複数オブジェクト出力用ビルダー（`add_waypoints`, `add_custom_layer`, `add_annotations`, `set_plugin_data`）。
- `find_dijkstra_path(grid, start_pos, goal_pos, safety_margin, step_size)`: 障害物回避ダイクストラ / A*探索ヘルパー。
- `self.get_annotation(context, input_id)` / `self.get_annotations(context, input_id)`: アノテーション入力オブジェクトの取得ヘルパー。
- `self.get_custom_layer(context, input_id)` / `self.get_custom_layers(context, input_id)`: カスタムレイヤー入力データの取得ヘルパー。
- `self.get_plugin_data(obj)`: オブジェクト（レイヤー/アノテーション等）に紐付く `plugin_data` を安全に取得するヘルパー。
- `encode_rgba_to_png_base64(width, height, rgba_bytes)`: 純粋Pythonによる高速PNG Base64エンコーダー。
- `get_grid_backend()`: 最適な 2D 格子配列処理バックエンド (`NumpyGridBackend` / `PurePythonGridBackend`) を自動取得。
- `erode(grid, radius)` / `dilate(grid, radius)`: 円形構造要素によるモルフォロジー収縮・膨張ヘルパー。
- `distance_transform(grid)`: 高速ユークリッド距離変換 (EDT) ヘルパー。
- `gaussian_blur(grid, sigma)`: 分離可能 2D ガウシアン平滑化フィルタ。

### 7) 大規模データ向け最適化（列指向ウェイポイントと大きな入出力）

数千点〜数十万点を超える大規模なウェイポイント群や高解像度マップを扱うプラグイン向けに、高速かつ安全なデータ通信機構が提供されています。

#### ① 列指向ウェイポイント出力 (`add_columnar_waypoints`)
点数が極めて多い場合、従来の辞書配列（`[{"transform": ...}, ...]`）の代わりに入力配列を列指向（Columnar）形式で渡すことで、キー文字列の重複を排除し、メモリ消費量と転送サイズを最大80%削減できます。

```python
from wpt_plugin import PluginGenerator, PluginResult

class LargeCoverageGenerator(PluginGenerator):
    def generate(self, context):
        res = PluginResult()
        
        # 10,000点などの大量座標
        xs = [float(i) * 0.05 for i in range(10000)]
        ys = [math.sin(float(i) * 0.05) for i in range(10000)]
        yaws = [0.0] * 10000

        # 列指向で追加（本体アプリが自動的にウェイポイントツリーへ安全に展開します）
        res.add_columnar_waypoints(x=xs, y=ys, yaw=yaws, name="Large Route")
        return res
```

#### ② 大きな入出力の受け渡し
- **入力（本体 → プラグイン）**: 入力の JSON が閾値（256 KB）を超えると、本体は OS のテンポラリディレクトリ（`/tmp` や `%TEMP%`）のファイルに書き、その参照だけを標準入力で渡します。Python SDK（`run_from_stdin` / `load_context_from_stdin`）が透過的に読み込むため、プラグイン側の対応は不要です。ファイルは実行後に本体が削除します。
- **出力（プラグイン → 本体）**: SDK 0.3.0 以降は、大きさに関わらず標準出力へ直接書きます。本体は標準入出力を別スレッドで同時に読み書きするため、OS のパイプ容量（通常 64 KB）で詰まることはありません。`emit_output_to_stdout` の `threshold_bytes` は互換のために残していますが、無視されます。
- **古い SDK との互換**: 0.2 系の SDK が出力をテンポラリファイルに逃がした場合も、本体は参照を検証（テンポラリディレクトリの中にあること）して読み込み、削除します。

### 8) どの OS でも動かすための注意（Windows を含む）

本体は Windows / Linux / macOS の上でプラグインを起動します。次の点を守ると、どの環境でも同じように動きます。

- **文字コードは UTF-8**: 本体は Python を `PYTHONUTF8=1` / `PYTHONIOENCODING=utf-8` で起動し、SDK も標準入出力・標準エラー出力を UTF-8 で扱います（Windows のパイプの既定である cp932 には依存しません）。ファイルを読み書きするときは `open(path, encoding="utf-8")` のように文字コードを明示してください。
- **標準出力には結果の JSON だけを書く**: デバッグ表示は `print(..., file=sys.stderr)` か `logging` で標準エラー出力に出してください。標準出力に余計な文字があると、結果を読めなくなります。
- **パスは `pathlib` で組み立てる**: 区切り文字（`/` と `\`）や、ドライブ名（`C:`）を仮定しないでください。入力に含まれるパスは、本体を動かしている OS の形式です。
- **`multiprocessing` を使うなら `if __name__ == "__main__":` で守る**: Windows では子プロセスがスクリプトを読み直すため、守っていないと無限に起動し続けます。SDK のひな形（`run_from_stdin`）はこの形になっています。
- **中止されたら、子プロセスもまとめて終わる**: 利用者が **実行を中止** を押すと、本体はプラグインと、それが起動した子プロセス（Windows では Job Object 単位）を強制終了します。後始末が要る一時ファイルは、OS のテンポラリディレクトリに置いてください。
- **Python 3.10 以降で動くように書く**: Windows のインストーラーに同梱の Python（embeddable 版）は、`tkinter` や `pip` を含みません。標準ライブラリのうち GUI 関係は使わないでください。追加のパッケージは `manifest.json` の `python_dependencies` に書き、利用者が仮想環境に入れます（[利用マニュアルの「プラグインの実行環境を用意する」](./manual/14-plugin-management/README.md#プラグインの実行環境を用意する)）。
- **NumPy はあれば使う**: SDK の格子処理は NumPy がなければ純 Python で動きます。NumPy が入っているのに読み込めない（DLL が見つからない等）ときは、標準エラー出力に知らせてから純 Python に切り替えます。

## 6. プラグインの登録

1. アプリの Settings > Plugins タブを開きます。
2. 「Add Folder」をクリックし、プラグインのディレクトリを選択します。
   - **単一プラグインのインポート**: `manifest.json` が直下に存在するプラグインフォルダを指定します。
   - **複数プラグインの一括インポート**: 複数のプラグインサブディレクトリが含まれる親フォルダを指定すると、配下のプラグイン（深さ3階層まで）を一括検出してまとめてインポートします（`.git`, `node_modules`, `.venv`, `__pycache__` 等は自動スキップされます）。
   - **複数ディレクトリの選択**: ダイアログで複数フォルダを同時に選択してインポートすることも可能です。
3. 自動的にリストに追加され、それぞれのカテゴリ（ジェネレーター、マップレイヤー生成、パス計算）に応じて利用可能になります。

> **プリインストールのプラグイン**: 設定 › プラグインは「追加したプラグイン」と「同梱のプラグイン」の 2 つの区分に分かれます。同梱のプラグインは、初めて検出されたとき manifest の `default_enabled` に従って追加されます（省略時は**無効**。現在の同梱プラグインはすべて `false`）。使う場合はトグルを有効にしてください（一度選んだ有効/無効はそのまま保存されます）。ユーザーが追加したプラグインは有効の状態で追加されます。
> - 区分ごとに「すべて有効にする」「すべて無効にする」で、まとめて切り替えられます。
> - 同梱の区分の「既定に戻す」は、同梱プラグインの有効/無効を `default_enabled` の値に戻します（確認あり。順番・アイコン・インタープリターの指定は変わりません）。
> - 上下ボタンは同じ区分の中で順番を入れ替えます。

---

## 7. プラグイン通信の後方互換性方針 (Backward Compatibility Policy)

プラグイン機構は外部プロセスと連携するため、ツール本体およびプラグイン双方のバージョン差異による破壊を防ぐ必要があります。

1. **コンテキスト注入の「追加のみ（Additive Only）の原則」**:
   - ツール本体からプラグインの `context` に渡されるデータは、既存キーの意味や型を変更してはなりません。新情報が必要な場合は常に新しいキーとして追加されます。
   - プラグイン側も `context.get("key", default_value)` を用いて安全にキーを参照してください。
2. **マニフェスト (`manifest.json`) の後方互換**:
   - `primary_output`（新仕様）未指定の旧マニフェストは、旧キー `category`（`"waypoint_generator"` 等）から自動推論されます。
   - 新しい入力型（`annotation`, `custom_layer`）はオプショナルであり、既存プラグインの `inputs` 定義を壊しません。
3. **出力形式の柔軟な受容**:
   - ツール本体は、旧来のリスト単体返却形式（`[ { "x": ..., "y": ... } ]`）と、新仕様の複数出力オブジェクト形式（`PluginResult`）の両方を境界で判別・受容します。

---

## 8. 共有ライブラリプラグイン (Shared Library Plugins: `type: "python_library"`)

複数のプラグインで共通して利用したい幾何学計算ルーチン、ロボット固有の運動学モデル、最適化アルゴリズムなどをパッケージ化し、他の実行可能プラグインから簡単に再利用できる仕組みです。

### 1) マニフェストの定義
共有ライブラリプラグインでは、`type` に `"python_library"` を指定し、`module_name` に Python インポート名（フォルダ名・モジュール識別子）を指定します。

```json
{
  "name": "Sample Shared Geometry Library",
  "version": "1.0.0",
  "type": "python_library",
  "module_name": "sample_geo_lib",
  "description": "多角形面積、軌道平滑化、累積距離計算などの共通計算を提供する共有ライブラリです。",
  "python_dependencies": []
}
```

### 2) ディレクトリ構成
プラグインディレクトリ内に、`module_name` と同名の Python パッケージディレクトリ（または単一 `.py` ファイル）を配置します。

```
sample_geo_lib/
├── manifest.json
└── sample_geo_lib/
    └── __init__.py      # polygon_area, smooth_trajectory などを実装
```

### 3) 自動 PYTHONPATH 注入と利用方法
Tauri バックエンドは、登録・スキャンされたすべての `python_library` プラグイン（または `module_name` を持つプラグイン）の配置パスを自動収集し、実行可能プラグインのプロセス起動時に OS 固有の区切り文字（Unix `:`, Windows `;`）で `PYTHONPATH` 環境変数へ注入します。

したがって、呼び出し側のプラグインスクリプト（`main.py`）では、**`sys.path.append(...)` のような壊れやすい相対パス操作を行わずに直接インポート**できます：

```python
# 各自のプラグイン内 main.py
from wpt_plugin import PluginGenerator, PluginResult
import sample_geo_lib  # 自動的に PYTHONPATH から解決されます

class AreaSurveyGenerator(PluginGenerator):
    def generate(self, context):
        polygon_pts = [(0.0, 0.0), (10.0, 0.0), (10.0, 8.0), (0.0, 8.0)]
        area = sample_geo_lib.polygon_area(polygon_pts)
        self.log(f"Survey polygon area: {area:.2f} m²")
        ...
```

---

## 9. 外部依存パッケージの管理と推奨設計パターン

プラグインが NumPy, SciPy, Shapely などの外部 Python ライブラリを必要とする場合、`manifest.json` の `python_dependencies` フィールドに宣言します。

### 1) `python_dependencies` の指定

```json
{
  "name": "Advanced Coverage Generator",
  "type": "python",
  "executable": "main.py",
  "python_dependencies": [
    {
      "name": "numpy",
      "version": ">=1.20.0",
      "optional": false,
      "description": "高速な 2D 占有格子データ処理および行列演算に必要です。"
    },
    {
      "name": "scipy",
      "optional": true,
      "description": "高速なモルフォロジー演算および距離変換のアクセラレーションに使用されます。"
    }
  ]
}
```

- `name`: PyPI パッケージ名。
- `version`: セマンティックバージョニング条件（`">=1.20"`, `"^2.0"` など、省略時は全バージョン適合）。
- `optional`: `true` の場合、ライブラリ未導入時も警告のみが表示されプラグインは実行可能です。`false`（必須依存）の場合は実行前にセットアップ警告モーダルが提示されます。

### 2) 推奨設計パターン：1層ラップ（Backend Adapter パターン）

外部依存ライブラリ（NumPy 等）をオプショナルとして扱う際、**ビジネスロジックの各所で `try...import` や `if has_numpy:` 分岐を散乱させることは重大なアンチパターン**です。

#### ❌ アンチパターン：ビジネスロジック全体への条件分岐散乱
```python
# 悪い例: アルゴリズム各所にライブラリ有無の分岐が散らばる
def compute_cost(grid):
    try:
        import numpy as np
        arr = np.array(grid)
        # NumPy による計算
        ...
    except ImportError:
        # Pure Python による計算（二重保守、境界処理の不整合バグの温床）
        ...

def filter_noise(grid):
    if has_numpy:
        ...
    else:
        ...
```
- **問題点**:
  1. 同じアルゴリズムを NumPy 版と Pure Python 版で 2 箇所に書くことになり、保守コストが 2 倍になる。
  2. 境界値（丸め誤差、インデックス外参照、境界モード）の僅かな差異によって環境依存の挙動差・再現不能バグが生じる。
  3. テストマトリクスが複雑化し、エッジケースの検証が極めて困難になる。

####  推奨パターン：公式リファレンス実装 `wpt_plugin.array`
公式 SDK の `wpt_plugin.array` では、この問題を解決する **Backend Adapter パターン（1層ラップ）** を提供しています。

```
                    [ ユーザーのプラグイン ロジック ]
                                   │
                                   ▼
                [ 抽象インターフェース (GridArrayBackend) ]
                                   │
              ┌────────────────────┴────────────────────┐
              ▼                                         ▼
   [ 高速バックエンド (NumpyGridBackend) ]     [ 純粋フォールバック (PurePythonGridBackend) ]
   (NumPy / SciPy C 拡張による超高速処理)      (標準ライブラリのみ、外部依存ゼロ)
```

1. **抽象インターフェース (`GridArrayBackend`)**:
   - `erode(grid, radius)`: 円形構造要素による収縮
   - `dilate(grid, radius)`: 円形構造要素による膨張
   - `distance_transform(grid)`: 高速ユークリッド距離変換 (EDT)
   - `gaussian_blur(grid, sigma)`: 分離可能 2D ガウシアン平滑化フィルタ
2. **単一の境界プローブ (`get_grid_backend()`)**:
   - モジュールロード時・初回呼び出し時に 1 度だけ環境を検出し、最適なバックエンドを透過的に選定。
3. **ビジネスロジックの単純化**:
   - プラグイン作者は外部ライブラリの有無を一切気にせず、トップレベル関数（またはアダプタ経由）を呼び出すだけで安全かつ最大効率の処理が行われます：

```python
from wpt_plugin import PluginGenerator, PluginResult
from wpt_plugin.array import erode, dilate, distance_transform, gaussian_blur

class RobustFilterPlugin(PluginGenerator):
    def generate(self, context):
        grid = self.get_occupancy_grid(context)
        # NumPy があれば C 拡張で一瞬で完了、無ければ純粋 Python ループで自動実行
        # どちらの環境でも得られる結果（セル値）は数学的に完全に一致します
        eroded_grid = erode(grid.to_list(), radius=2)
        dist_map = distance_transform(eroded_grid)
        smoothed = gaussian_blur(dist_map, sigma=1.5)
        ...
```

---

## 10. パイプラインプラグイン (Pipeline Plugins: `type: "pipeline"`)

複数の単機能プラグイン（ノイズ除去レイヤー生成 ➔ 走行可能領域解析 ➔ 走査経路生成 等）を宣言的に結合し、1 クリックで一連のワークフローを実行するプラグインです。

### 1) パイプラインの定義 (`manifest.json`)
パイプラインプラグインには Python 実行ファイル（`main.py`）は不要です。`manifest.json` の `pipeline.steps` 配列に実行順序とデータ配管（バインディング）を記述します。

```json
{
  "name": "Noise Filtered Sweep Pipeline",
  "version": "1.0.0",
  "type": "pipeline",
  "description": "ノイズ除去マスクを生成した後に、指定領域の走査カバレッジ経路を生成します。",
  "pipeline": {
    "steps": [
      {
        "step_id": "filter_step",
        "plugin_id": "noise_filter_layer_generator",
        "name": "Noise Filter Preprocessing",
        "bindings": {
          "roi_region": "sweep_rect"
        },
        "property_overrides": {
          "mode": "remove_obstacles",
          "noise_size": 0.15
        },
        "exports": {
          "custom_layers": false,
          "waypoints": false,
          "annotations": false
        }
      },
      {
        "step_id": "sweep_step",
        "plugin_id": "rect_search_generator",
        "name": "Generate Sweep Route",
        "bindings": {
          "sweep_rect": "sweep_rect"
        },
        "property_overrides": {
          "num_lines": 6,
          "sweep_direction": "Horizontal"
        },
        "exports": {
          "custom_layers": false,
          "waypoints": true,
          "annotations": false
        }
      }
    ]
  }
}
```

### 2) レシピフィールド仕様
- `step_id`: パイプライン内で一意のステップ識別子。
- `plugin_id`: 呼び出すプラグインのフォルダ ID または識別名。
- `bindings`:
  - 前段ステップの出力を参照: `"$steps.<step_id>.custom_layers[0]"` や `"$steps.<step_id>.waypoints"`
  - 共通手動入力の共有: 複数ステップで同じ入力（例: `"sweep_rect"`）をバインドすることで、ユーザーはキャンバス上で 1 回矩形を描画するだけで全ステップにその座標が共有されます。
- `property_overrides`: そのステップ実行時のみ適用したい固定プロパティ値の上書き。
- `exports`: 出力ルーティング制御（不要な中間データの破棄）。
  - `custom_layers`: `false` にすると、そのステップで生成されたレイヤー画像はプロジェクトのレイヤー一覧に保存されず、後続ステップへの内部受け渡しのみに利用されます。
  - `waypoints`: `true` にすると、最終的なウェイポイントとしてプロジェクトツリーに追加されます。

### 3) 実行ライフサイクルと同期再生成 (`generatorStash`)
1. **事前パラメータ集約 (`extractPipelineParameters`)**:
   - パイプライン実行前に、バインディングやオーバーライドで解決されていない「未束縛の入力・プロパティ」のみが抽出され、UI にすっきりと集約表示されます。
2. **アトミックトランザクション実行**:
   - パイプライン全体の実行は 1 つのアトミックな履歴トランザクション（`beginHistoryTransaction`）内で完了します。途中でエラーが発生した場合は自動的に全ステップが元の状態にロールバックされ、Undo/Redo も 1 アクションで綺麗に元に戻せます。
3. **同期再生成 (`generatorStash`)**:
   - 生成された各オブジェクトには `pipeline_metadata`（`pipeline_id`, `pipeline_execution_id`, `step_id`）が付与されます。パイプラインパラメータを変更して再生成した際、同一パイプライン実行に属する関連オブジェクト群が一括して整合性を保ちながら置き換えられます。

---

## 11. ツール支援による仮想環境・依存関係の分離管理 (`.venv` & `pythonOverridePath`)

ROS Waypoint Tool は、OS 全体の Python 環境（システム Python）を汚染することなく、プラグインごとの独立した仮想環境実行を公式にサポートしています。

### 1) 仮想環境の優先解決順序
プラグイン実行時、Tauri バックエンドは以下の優先度で Python 実行ファイルを特定します：

1. **プラグイン個別設定 (`pythonOverridePath`)**:
   - Settings > Plugins または UI から個別に指定された Python インタプリタの絶対パス。
2. **プラグインローカル仮想環境 (`<plugin_dir>/.venv`)**:
   - 各プラグインフォルダ直下の `.venv/bin/python`（Windows では `.venv\Scripts\python.exe`）。
3. **アプリ共通仮想環境 (`<app_data_dir>/plugins/.venv`)**:
   - プラグイン共通環境が存在する場合に自動利用。
4. **システム Python (`python3` または `python`)**:
   - システム PATH から検出されたグローバル Python。

### 2) UI からの 1 クリック仮想環境セットアップ (VenvSetupModal)
`manifest.json` の `python_dependencies` に記載された外部ライブラリが現在の Python 環境に不足している場合、Settings > Plugins タブ上で警告バッジ（⚠️ Missing Dependencies）が表示され、「Setup Environment」ボタンが有効化されます。

モーダルを開いて「Create .venv & Install」をクリックすると、ツールがバックグラウンドで以下を安全に実行します：
1. `python3 -m venv <plugin_dir>/.venv` による独立した仮想環境の初期化
2. `.venv/bin/pip install` によるマニフェスト記載ライブラリの自動インストール
3. インストール完了後、自動的にそのプラグインの実行パスが `.venv` 内の Python に切り替わります。

これにより、ユーザーにターミナル操作を強いることなく、NumPy や SciPy を用いた高度な Python プラグインをワンストップで稼働させることができます。


