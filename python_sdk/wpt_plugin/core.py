import sys
import json
import math
import traceback
import os
from typing import Dict, Any, List, Optional, TypedDict, Sequence, Union

from .geometry import Point, Rectangle, Line
from .utils import normalize_yaw, quaternion_to_yaw, yaw_to_quaternion
from .occupancy_grid import OccupancyGrid
from .footprint import RobotFootprint

PAYLOAD_FILE_REF_KEY = "__wpt_payload_ref__"
PAYLOAD_OFFLOAD_THRESHOLD_BYTES = 256 * 1024  # 256 KB


def _read_stdin_text() -> str:
    """標準入力を UTF-8 として読む。

    本体は JSON を UTF-8 で送る。Windows ではパイプの文字コードの既定がシステムの文字コード（日本語環境は cp932）
    のため、テキストとして読むと日本語が化ける。本体は PYTHONUTF8=1 を付けて起動するが、付かない起動方法でも
    壊れないよう、バイト列として読んで UTF-8 で復号する。
    """
    buffer = getattr(sys.stdin, "buffer", None)
    if buffer is None:  # テスト等で io.StringIO に差し替えられているとき
        return sys.stdin.read()
    return buffer.read().decode("utf-8")


def _use_utf8_stderr() -> None:
    """標準エラー（ログ・トレースバック）を UTF-8 にする。本体は UTF-8 として読む。"""
    reconfigure = getattr(sys.stderr, "reconfigure", None)
    if reconfigure is not None:
        try:
            reconfigure(encoding="utf-8", errors="backslashreplace")
        except (ValueError, OSError):
            pass


def load_context_from_stdin() -> Optional[Dict[str, Any]]:
    """Read and deserialize context JSON from stdin, resolving temp file reference if present."""
    input_data = _read_stdin_text()
    if not input_data.strip():
        return None
    context = json.loads(input_data)
    if isinstance(context, dict) and PAYLOAD_FILE_REF_KEY in context:
        file_path = context[PAYLOAD_FILE_REF_KEY]
        with open(file_path, "r", encoding="utf-8") as f:
            context = json.load(f)
    return context


def emit_output_to_stdout(payload: Any, threshold_bytes: Optional[int] = None):
    """Serialize the payload as JSON and write it to stdout.

    大きな出力も標準出力に直接書く（本体は大きさに制限なく読む）。0.2.0 までは 256 KB 以上を一時ファイルに書いて
    その場所だけを返していたが、Microsoft Store 版の Python では一時フォルダへの書き込みが別の場所に振り替えられ、
    本体から読めないためやめた。`threshold_bytes` は互換のために受け取るだけで使わない。
    JSON は ASCII だけで書く（`ensure_ascii`）ため、標準出力の文字コードに左右されない。
    """
    del threshold_bytes
    sys.stdout.write(json.dumps(payload))
    sys.stdout.write("\n")
    sys.stdout.flush()


class Transform(TypedDict, total=False):
    x: float
    y: float
    z: float
    qx: float
    qy: float
    qz: float
    qw: float

class Waypoint(TypedDict, total=False):
    transform: Transform
    options: Dict[str, Any]
    name: str
    # 再生成をまたいで同じ点を指す安定キー。手動編集の退避（スタッシュ）をこのキーで照合する。
    stash_key: str

class PluginBase:
    """Base class for all Waypoint Tool Python plugins."""

    @staticmethod
    def get_property(context: Dict[str, Any], name: str, default: Any = None) -> Any:
        return context.get("properties", {}).get(name, default)

    @staticmethod
    def get_interaction_data(context: Dict[str, Any], input_id: str) -> Optional[Dict[str, Any]]:
        return context.get("interaction_data", {}).get(input_id)

    def get_interaction_point(self, context: Dict[str, Any], input_id: str) -> Optional[Point]:
        points = self.get_interaction_points(context, input_id)
        return points[0] if points else None

    def get_interaction_points(self, context: Dict[str, Any], input_id: str) -> List[Point]:
        data = self.get_interaction_data(context, input_id)
        if not data:
            return []
        if isinstance(data, list):
            points = []
            for item in data:
                if isinstance(item, dict) and "x" in item and "y" in item:
                    points.append(Point(
                        x=float(item.get("x", 0.0)),
                        y=float(item.get("y", 0.0)),
                        yaw=quaternion_to_yaw(item)
                    ))
            return points
        elif isinstance(data, dict) and "x" in data and "y" in data:
            return [Point(
                x=float(data.get("x", 0.0)),
                y=float(data.get("y", 0.0)),
                yaw=quaternion_to_yaw(data)
            )]
        return []

    def get_interaction_rect(self, context: Dict[str, Any], input_id: str) -> Optional[Rectangle]:
        data = self.get_interaction_data(context, input_id)
        if not data or not isinstance(data, dict):
            return None
        center_data = data.get("center", {})
        if not isinstance(center_data, dict):
            return None
        center = Point(float(center_data.get("x", 0.0)), float(center_data.get("y", 0.0)))
        return Rectangle(
            center=center,
            width=float(data.get("width", 1.0)),
            height=float(data.get("height", 1.0)),
            yaw=float(data.get("yaw", 0.0))
        )

    def get_annotation(self, context: Dict[str, Any], input_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve single annotation object from interaction_data."""
        data = self.get_interaction_data(context, input_id)
        if not data:
            return None
        if isinstance(data, list):
            return data[0] if data else None
        return data

    def get_annotations(self, context: Dict[str, Any], input_id: str) -> List[Dict[str, Any]]:
        """Retrieve list of annotation objects from interaction_data."""
        data = self.get_interaction_data(context, input_id)
        if not data:
            return []
        if isinstance(data, list):
            return data
        return [data]

    def get_custom_layer(self, context: Dict[str, Any], input_id: str) -> Optional[Dict[str, Any]]:
        """Retrieve single custom layer payload from interaction_data."""
        data = self.get_interaction_data(context, input_id)
        if not data:
            return None
        if isinstance(data, list):
            return data[0] if data else None
        return data

    def get_custom_layers(self, context: Dict[str, Any], input_id: str) -> List[Dict[str, Any]]:
        """Retrieve list of custom layer payloads from interaction_data."""
        data = self.get_interaction_data(context, input_id)
        if not data:
            return []
        if isinstance(data, list):
            return data
        return [data]

    def get_custom_layer_grid(self, custom_layer: Dict[str, Any]) -> Optional['OccupancyGrid']:
        """If custom layer contains occupancy_grid data, return an OccupancyGrid instance, else None."""
        if not custom_layer or not isinstance(custom_layer, dict):
            return None
        grid_data = custom_layer.get("occupancy_grid")
        if grid_data and isinstance(grid_data, dict):
            return OccupancyGrid(grid_data)
        return None

    def get_occupancy_grid(self, context: Dict[str, Any]) -> Optional['OccupancyGrid']:
        """context["occupancy_grid"] を OccupancyGrid インスタンスとして返す。
        needs に "occupancy_grid" / "occupancy_grid_in_region" を指定していない場合は None。"""
        data = context.get("occupancy_grid")
        if data is None:
            return None
        return OccupancyGrid(data)

    @staticmethod
    def get_plugin_data(obj: Any) -> Optional[Dict[str, Any]]:
        """Retrieve plugin_data dictionary from any object (layer, annotation, waypoint, etc.)."""
        if not obj or not isinstance(obj, dict):
            return None
        return obj.get("plugin_data")

    def get_robot_footprint(self, context: Dict[str, Any]) -> Optional[RobotFootprint]:
        """context["robot_footprint"] を RobotFootprint インスタンスとして返す。
        needs に "robot_footprint" を指定していない場合は None。"""
        data = context.get("robot_footprint")
        if data is None:
            return None
        return RobotFootprint.from_dict(data)

    def get_selected_points(self, context: Dict[str, Any]) -> List[Point]:
        """context["selected_points"] を Point のリストとして返す。
        needs に "selected_points" を指定していない場合や空の場合は空リストを返す。"""
        data = context.get("selected_points")
        if not data or not isinstance(data, list):
            return []
        points = []
        for item in data:
            if isinstance(item, dict) and "x" in item and "y" in item:
                points.append(Point(
                    x=float(item.get("x", 0.0)),
                    y=float(item.get("y", 0.0)),
                    yaw=quaternion_to_yaw(item)
                ))
        return points

    def get_waypoint_range(self, context: Dict[str, Any]) -> List[Dict[str, Any]]:
        """context["waypoint_range"]（本体が初回実行時に固定した元のウェイポイント）を返す。

        各要素は {"id", "name", "transform", "options"}。再生成でも同じ内容が渡される。
        needs に "waypoint_range" を指定していない場合は空リストを返す。"""
        data = context.get("waypoint_range")
        if not data or not isinstance(data, list):
            return []
        return [item for item in data if isinstance(item, dict) and isinstance(item.get("transform"), dict)]

    @staticmethod
    def log(message: str):
        print(f"[PLUGIN] {message}", file=sys.stderr)

    @staticmethod
    def quaternion_to_yaw(point_data: Dict[str, Any]) -> float:
        return quaternion_to_yaw(point_data)

    @staticmethod
    def yaw_to_quaternion(yaw: float) -> tuple:
        return yaw_to_quaternion(yaw)


class PluginResult:
    """Builder class for unified multi-object plugin outputs."""

    def __init__(self):
        self._waypoints: Optional[Dict[str, Any]] = None
        self._custom_layers: List[Dict[str, Any]] = []
        self._annotations: Optional[Dict[str, Any]] = None
        self._plugin_data: Optional[Dict[str, Any]] = None

    def add_waypoints(self,
                      items: Sequence[Any],
                      name: Optional[str] = None,
                      plugin_data: Optional[Dict[str, Any]] = None) -> 'PluginResult':
        """Add generated waypoints to output."""
        self._waypoints = {
            "items": list(items),
        }
        if name is not None:
            self._waypoints["name"] = name
        if plugin_data is not None:
            self._waypoints["plugin_data"] = plugin_data
        return self

    def add_columnar_waypoints(self,
                               x: Sequence[float],
                               y: Sequence[float],
                               yaw: Optional[Sequence[float]] = None,
                               z: Optional[Sequence[float]] = None,
                               names: Optional[Sequence[str]] = None,
                               options: Optional[Sequence[Optional[Dict[str, Any]]]] = None,
                               stash_keys: Optional[Sequence[Optional[str]]] = None,
                               name: Optional[str] = None,
                               plugin_data: Optional[Dict[str, Any]] = None) -> 'PluginResult':
        """Add generated waypoints in compact columnar format.

        This format significantly reduces memory allocation and payload size
        when transmitting thousands or tens of thousands of waypoints.
        """
        count = len(x)
        if len(y) != count:
            raise ValueError(f"x and y sequences must have the same length: {len(x)} vs {len(y)}")

        self._waypoints = {
            "columnar": True,
            "count": count,
            "x": list(x),
            "y": list(y),
            "yaw": list(yaw) if yaw is not None else [0.0] * count,
        }
        if z is not None:
            self._waypoints["z"] = list(z)
        if names is not None:
            self._waypoints["names"] = list(names)
        if options is not None:
            self._waypoints["options"] = list(options)
        if stash_keys is not None:
            self._waypoints["stash_keys"] = list(stash_keys)
        if name is not None:
            self._waypoints["name"] = name
        if plugin_data is not None:
            self._waypoints["plugin_data"] = plugin_data
        return self

    def add_custom_layer_dict(self,
                              layer_dict: Dict[str, Any],
                              plugin_data: Optional[Dict[str, Any]] = None) -> 'PluginResult':
        """Add a custom layer dictionary to output."""
        l = dict(layer_dict)
        if plugin_data is not None:
            l["plugin_data"] = plugin_data
        self._custom_layers.append(l)
        return self

    def add_custom_layer(self,
                         name: str,
                         mask: Sequence[Sequence[Any]],
                         origin: Sequence[float],
                         resolution: float,
                         blend_mode: str = "overwrite",
                         color_rgba: Any = (34, 197, 94, 180),
                         bg_rgba: Any = (0, 0, 0, 0),
                         plugin_data: Optional[Dict[str, Any]] = None) -> 'PluginResult':
        """Create and add a custom layer from a 2D mask."""
        from .layer import MapLayerGenerator
        layer_dict = MapLayerGenerator.create_layer_from_mask(
            mask_2d=mask,
            origin=origin,
            resolution=resolution,
            name=name,
            blend_mode=blend_mode,
            color_rgba=color_rgba,
            bg_rgba=bg_rgba,
        )
        return self.add_custom_layer_dict(layer_dict, plugin_data=plugin_data)

    def add_annotations(self,
                        items: Sequence[Dict[str, Any]],
                        name: Optional[str] = None,
                        plugin_data: Optional[Dict[str, Any]] = None) -> 'PluginResult':
        """Add generated annotations to output."""
        self._annotations = {
            "items": list(items),
        }
        if name is not None:
            self._annotations["name"] = name
        if plugin_data is not None:
            self._annotations["plugin_data"] = plugin_data
        return self

    def set_plugin_data(self, plugin_data: Dict[str, Any]) -> 'PluginResult':
        """Set root-level plugin_data."""
        self._plugin_data = plugin_data
        return self

    def to_dict(self) -> Dict[str, Any]:
        """Serialize into unified output JSON structure."""
        out: Dict[str, Any] = {}
        if self._waypoints is not None:
            out["waypoints"] = self._waypoints
        if self._custom_layers:
            out["custom_layers"] = self._custom_layers
        if self._annotations is not None:
            out["annotations"] = self._annotations
        if self._plugin_data is not None:
            out["plugin_data"] = self._plugin_data
        return out


class PluginGenerator(PluginBase):
    """Base class for all unified Waypoint Tool generators."""
    empty_output: Any = {}

    def generate(self, context: Dict[str, Any]) -> Union[PluginResult, List[Any], Dict[str, Any]]:
        """Generate outputs. MUST be overridden by subclasses."""
        raise NotImplementedError("Plugins must implement the 'generate' method.")

    def run_from_stdin(self):
        """Standard communication loop via stdin/stdout."""
        _use_utf8_stderr()
        try:
            context = load_context_from_stdin()
            if context is None:
                emit_output_to_stdout(self.empty_output)
                return

            result = self.generate(context)

            if isinstance(result, PluginResult):
                payload = result.to_dict()
                emit_output_to_stdout(payload)
            elif isinstance(result, list):
                # Legacy / direct waypoint list return
                self._validate_waypoints(result)
                emit_output_to_stdout(result)
            elif isinstance(result, dict):
                # Legacy / direct layer or unified dict return
                emit_output_to_stdout(result)
            else:
                raise ValueError(f"Unexpected generator return type: {type(result)}")

        except Exception:
            print(traceback.format_exc(), file=sys.stderr)
            sys.exit(1)

    @staticmethod
    def make_waypoint(x: float, y: float, yaw: float,
                       options: Optional[Dict[str, Any]] = None,
                       precision: int = 6,
                       name: Optional[str] = None,
                       stash_key: Optional[str] = None) -> Waypoint:
        qx, qy, qz, qw = yaw_to_quaternion(yaw)
        wp: Waypoint = {
            "transform": {
                "x": round(x, precision),
                "y": round(y, precision),
                "qx": qx,
                "qy": qy,
                "qz": round(qz, precision),
                "qw": round(qw, precision),
            },
        }
        if options is not None:
            wp["options"] = options
        if name is not None:
            wp["name"] = name
        if stash_key is not None:
            wp["stash_key"] = stash_key
        return wp

    @staticmethod
    def make_annotation_point(x: float, y: float, name: str = "Point", color: Optional[str] = None) -> Dict[str, Any]:
        anno: Dict[str, Any] = {"type": "point", "x": x, "y": y, "name": name, "visible": True, "labelVisible": True}
        if color:
            anno["color"] = color
        return anno

    @staticmethod
    def make_annotation_oriented_point(x: float, y: float, yaw: float, name: str = "Oriented Point", color: Optional[str] = None) -> Dict[str, Any]:
        anno: Dict[str, Any] = {"type": "oriented_point", "x": x, "y": y, "yaw": yaw, "name": name, "visible": True, "labelVisible": True}
        if color:
            anno["color"] = color
        return anno

    @staticmethod
    def make_annotation_line(x1: float, y1: float, x2: float, y2: float, name: str = "Line", color: Optional[str] = None) -> Dict[str, Any]:
        anno: Dict[str, Any] = {"type": "line", "x1": x1, "y1": y1, "x2": x2, "y2": y2, "name": name, "visible": True, "labelVisible": True}
        if color:
            anno["color"] = color
        return anno

    @staticmethod
    def make_annotation_rect(cx: float, cy: float, width: float, height: float, angle: float = 0.0, name: str = "Rect", color: Optional[str] = None) -> Dict[str, Any]:
        anno: Dict[str, Any] = {"type": "rect", "cx": cx, "cy": cy, "width": width, "height": height, "angle": angle, "name": name, "visible": True, "labelVisible": True}
        if color:
            anno["color"] = color
        return anno

    @staticmethod
    def make_annotation_circle(cx: float, cy: float, radius: float, name: str = "Circle", color: Optional[str] = None) -> Dict[str, Any]:
        anno: Dict[str, Any] = {"type": "circle", "cx": cx, "cy": cy, "radius": radius, "name": name, "visible": True, "labelVisible": True}
        if color:
            anno["color"] = color
        return anno

    def _validate_waypoints(self, waypoints: List[Any]):
        for i, wp in enumerate(waypoints):
            if not isinstance(wp, dict):
                self.log(f"WARNING: Waypoint [{i}] is not a dict: {type(wp)}")
                continue
            if "transform" not in wp and ("x" not in wp or "y" not in wp):
                self.log(f"WARNING: Waypoint [{i}] has no positional data")


class WaypointGenerator(PluginGenerator):
    """Backward compatible class for Waypoint Generator plugins."""
    empty_output: Any = []


