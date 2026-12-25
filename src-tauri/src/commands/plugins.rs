//! Tauri commands for discovering, creating and running plugins.
//! The process-execution logic lives in `plugins::runner`, SDK file handling in `plugins::sdk`.
use crate::plugins::manager::{detect_sdk_version, get_bundled_sdk_version, load_plugin_dir, PluginManager};
use crate::plugins::models::PluginInstance;
use crate::plugins::runner::run_plugin_sync;
use crate::plugins::sdk::{copy_dir_recursive, find_bundled_sdk_path};
use tauri::{AppHandle, Manager};

#[tauri::command]
pub fn fetch_installed_plugins(app: AppHandle) -> Result<Vec<PluginInstance>, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Could not find app_data_dir: {}", e))?;

    let resource_dir = app.path().resource_dir().ok();

    let manager = PluginManager::new(&app_data_dir, resource_dir);
    manager.scan_plugins()
}

/// Parse a plugin at the specified directory if it contains a valid `manifest.json`.
pub fn parse_plugin_at_dir(p: &std::path::Path) -> Result<PluginInstance, String> {
    load_plugin_dir(p, false)
}

#[tauri::command]
pub fn scan_custom_plugin(path: String) -> Result<PluginInstance, String> {
    let p = std::path::Path::new(&path);
    parse_plugin_at_dir(p)
}

fn scan_dir_for_plugins(dir: &std::path::Path, depth: usize, max_depth: usize, results: &mut Vec<PluginInstance>) {
    if depth > max_depth {
        return;
    }

    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };

    let mut entries_vec = Vec::new();
    for entry in entries.flatten() {
        entries_vec.push(entry.path());
    }
    entries_vec.sort();

    for path in entries_vec {
        if !path.is_dir() {
            continue;
        }

        let file_name = path.file_name().unwrap_or_default().to_string_lossy();
        // Skip hidden directories and common dependency/build directories
        if file_name.starts_with('.')
            || file_name == "node_modules"
            || file_name == "target"
            || file_name == "__pycache__"
            || file_name == "venv"
            || file_name == ".venv"
        {
            continue;
        }

        let manifest_path = path.join("manifest.json");
        if manifest_path.exists() {
            match parse_plugin_at_dir(&path) {
                Ok(instance) => {
                    results.push(instance);
                    // Do not descend further into an already detected plugin directory
                    continue;
                }
                Err(e) => {
                    eprintln!("[WARN] Failed to parse plugin at {:?}: {}", path, e);
                }
            }
        }

        // Manifest was not present, search child directories
        scan_dir_for_plugins(&path, depth + 1, max_depth, results);
    }
}

/// Scan custom plugins from a directory.
/// If the directory itself contains `manifest.json`, it returns that single plugin.
/// Otherwise, it scans subdirectories recursively (up to depth 3) for all plugins.
#[tauri::command]
pub fn scan_custom_plugins(path: String) -> Result<Vec<PluginInstance>, String> {
    let p = std::path::Path::new(&path);
    if !p.is_dir() {
        return Err("Provided path is not a directory.".to_string());
    }

    // 1. Direct manifest check: if path itself contains manifest.json, return it as a single plugin
    let direct_manifest = p.join("manifest.json");
    if direct_manifest.exists() {
        let plugin = parse_plugin_at_dir(p)?;
        return Ok(vec![plugin]);
    }

    // 2. Scan subdirectories up to depth 3
    let mut plugins = Vec::new();
    scan_dir_for_plugins(p, 1, 3, &mut plugins);

    if plugins.is_empty() {
        return Err(
            "No valid plugins (manifest.json) found in the selected directory or its subdirectories.".to_string(),
        );
    }

    Ok(plugins)
}

/// Windows でも Linux でもフォルダ名に使える名前か（使えない文字・予約名・末尾のドットや空白を拒む）。
fn is_portable_folder_name(name: &str) -> bool {
    const RESERVED: [&str; 4] = ["CON", "PRN", "AUX", "NUL"];
    let trimmed = name.trim();
    if trimmed.is_empty() || name.ends_with('.') || name.ends_with(' ') || name == "." || name == ".." {
        return false;
    }
    if name.chars().any(|c| c.is_control() || "\\/:*?\"<>|".contains(c)) {
        return false;
    }
    let stem = name.split('.').next().unwrap_or("").to_ascii_uppercase();
    let numbered =
        (stem.starts_with("COM") || stem.starts_with("LPT")) && stem.len() == 4 && stem.as_bytes()[3].is_ascii_digit();
    !(RESERVED.contains(&stem.as_str()) || numbered)
}

/// Python のクラス名の先頭に使える形（英数字だけ。空・数字始まりなら `My` を付ける）。
fn python_class_prefix(name: &str) -> String {
    let cleaned: String = name.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
    if cleaned.is_empty() || cleaned.starts_with(|c: char| c.is_ascii_digit()) {
        format!("My{}", cleaned)
    } else {
        cleaned
    }
}

/// docstring（三重引用符の中）に置ける形。
fn python_docstring_text(name: &str) -> String {
    name.replace('\\', "\\\\").replace("\"\"\"", "\\\"\\\"\\\"")
}

/// Generate a new plugin scaffold with manifest.json, main.py, and a copy of wpt_plugin.py SDK.
#[tauri::command]
pub fn scaffold_plugin(app: AppHandle, plugin_name: String, target_dir: String) -> Result<PluginInstance, String> {
    if !is_portable_folder_name(&plugin_name) {
        return Err(format!(
            "'{}' cannot be used as a folder name. Avoid \\ / : * ? \" < > |, names such as CON or NUL, and a trailing dot or space.",
            plugin_name
        ));
    }
    let target = std::path::Path::new(&target_dir);
    let plugin_dir = target.join(&plugin_name);

    if plugin_dir.exists() {
        return Err(format!("Directory already exists: {}", plugin_dir.display()));
    }

    std::fs::create_dir_all(&plugin_dir).map_err(|e| format!("Failed to create plugin directory: {}", e))?;

    // Generate manifest.json（名前は JSON の文字列としてエスケープする）
    let manifest = serde_json::json!({
        "name": plugin_name,
        "version": "1.0.0",
        "description": "",
        "type": "python",
        "executable": "main.py",
        "inputs": [
            {"id": "start_point", "label": "Start Point", "type": "point"}
        ],
        "needs": [],
        "properties": [
            {"name": "count", "label": "Number of Points", "type": "integer", "default": 5},
            {"name": "spacing", "label": "Spacing (m)", "type": "float", "default": 1.0}
        ]
    });
    let manifest_json =
        serde_json::to_string_pretty(&manifest).map_err(|e| format!("Failed to serialize manifest.json: {}", e))?;

    std::fs::write(plugin_dir.join("manifest.json"), &manifest_json)
        .map_err(|e| format!("Failed to write manifest.json: {}", e))?;

    // Generate main.py
    let main_py = format!(
        r#""""\n{} Plugin\n"""\nimport sys\nimport os\nimport math\n\nsys.path.append(os.path.dirname(__file__))\nfrom wpt_plugin.core import WaypointGenerator\nfrom wpt_plugin.geometry import Point\n\n\nclass {}Generator(WaypointGenerator):\n    def generate(self, context):\n        # Get start point as an object\n        start = self.get_interaction_point(context, "start_point")\n        if not start:\n            return []\n\n        count = int(self.get_property(context, "count", default=5))\n        spacing = float(self.get_property(context, "spacing", default=1.0))\n\n        waypoints = []\n        for i in range(count):\n            # Use geometry helper or to_world if needed\n            wp_pt = Point(i * spacing, 0).to_world(start.x, start.y, start.yaw)\n            waypoints.append(self.make_waypoint(wp_pt.x, wp_pt.y, wp_pt.yaw))\n\n        self.log(f"Generated {{len(waypoints)}} waypoints.")\n        return waypoints\n\n\nif __name__ == "__main__":\n    {}Generator().run_from_stdin()\n"#,
        python_docstring_text(&plugin_name),
        python_class_prefix(&plugin_name),
        python_class_prefix(&plugin_name),
    );

    std::fs::write(plugin_dir.join("main.py"), &main_py).map_err(|e| format!("Failed to write main.py: {}", e))?;

    // Copy SDK directory from bundled resources
    let sdk_source = find_bundled_sdk_path(&app)?;
    let sdk_dest = plugin_dir.join("wpt_plugin");
    copy_dir_recursive(&sdk_source, &sdk_dest).map_err(|e| format!("Failed to copy wpt_plugin SDK: {}", e))?;

    // Return the new plugin instance
    scan_custom_plugin(plugin_dir.to_string_lossy().to_string())
}

/// Return the version of the bundled SDK.
#[tauri::command]
pub fn check_sdk_version(app: AppHandle) -> Result<String, String> {
    let resource_dir = app.path().resource_dir().ok();
    get_bundled_sdk_version(resource_dir.as_deref())
        .ok_or_else(|| "Could not determine bundled SDK version.".to_string())
}

/// Update the SDK in a plugin directory with the bundled version.
#[tauri::command]
pub fn update_plugin_sdk(app: AppHandle, plugin_folder_path: String) -> Result<String, String> {
    let sdk_source = find_bundled_sdk_path(&app)?;
    let plugin_dir = std::path::Path::new(&plugin_folder_path);

    // Remove old wpt_plugin.py if it exists (legacy)
    let old_sdk_file = plugin_dir.join("wpt_plugin.py");
    if old_sdk_file.exists() {
        let _ = std::fs::remove_file(old_sdk_file);
    }

    // Copy new directory
    let sdk_dest = plugin_dir.join("wpt_plugin");
    if sdk_dest.exists() {
        std::fs::remove_dir_all(&sdk_dest).map_err(|e| format!("Failed to clear old SDK dir: {}", e))?;
    }

    copy_dir_recursive(&sdk_source, &sdk_dest).map_err(|e| format!("Failed to copy SDK: {}", e))?;

    // Return the new version
    detect_sdk_version(plugin_dir).ok_or_else(|| "SDK was written but version could not be read back.".to_string())
}

#[tauri::command]
pub async fn run_plugin(
    app: AppHandle,
    plugin_instance: PluginInstance,
    context_json: String,
    python_path: Option<String>,
    map_layers: Option<Vec<crate::plugins::models::PluginMapLayer>>,
    run_id: Option<String>,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run_plugin_sync(
            plugin_instance,
            context_json,
            python_path,
            map_layers,
            Some(&app),
            run_id,
        )
    })
    .await
    .map_err(|e| format!("Plugin task execution failed to join: {}", e))?
}

/// 実行中のプラグイン（`run_plugin` に渡した `run_id`）を中止する。
#[tauri::command]
pub fn cancel_plugin_run(run_id: String) {
    crate::plugins::runner::cancel_plugin_run(&run_id);
}

/// 設定画面の「検出された Python」の候補。
#[tauri::command]
pub fn get_python_environments(app: AppHandle) -> Vec<String> {
    let resource_dir = app.path().resource_dir().ok();
    crate::plugins::python_env::python_environments(resource_dir.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn test_scan_custom_plugin_valid() {
        let tmp = TempDir::new().unwrap();
        let plugin_dir = tmp.path().join("my_custom_p");
        fs::create_dir_all(&plugin_dir).unwrap();

        let manifest = r#"{
            "name": "Custom",
            "type": "python",
            "executable": "run.py",
            "inputs": [],
            "properties": []
        }"#;
        fs::write(plugin_dir.join("manifest.json"), manifest).unwrap();

        let res = scan_custom_plugin(plugin_dir.to_string_lossy().to_string());
        assert!(res.is_ok());
        let p = res.unwrap();
        assert_eq!(p.manifest.name, "Custom");
        assert_eq!(p.id, "my_custom_p");
        assert!(!p.is_builtin);
    }

    #[test]
    fn test_scan_custom_plugin_missing_manifest() {
        let tmp = TempDir::new().unwrap();
        let plugin_dir = tmp.path().join("no_manifest");
        fs::create_dir_all(&plugin_dir).unwrap();

        let res = scan_custom_plugin(plugin_dir.to_string_lossy().to_string());
        assert!(res.is_err());
        assert!(res.unwrap_err().contains("manifest.json not found"));
    }

    #[test]
    fn test_scan_custom_plugins_direct_manifest() {
        let tmp = TempDir::new().unwrap();
        let plugin_dir = tmp.path().join("single_plugin");
        fs::create_dir_all(&plugin_dir).unwrap();
        let manifest = r#"{
            "name": "Single Plugin",
            "type": "python",
            "executable": "run.py",
            "inputs": [],
            "properties": []
        }"#;
        fs::write(plugin_dir.join("manifest.json"), manifest).unwrap();

        let res = scan_custom_plugins(plugin_dir.to_string_lossy().to_string());
        assert!(res.is_ok());
        let plugins = res.unwrap();
        assert_eq!(plugins.len(), 1);
        assert_eq!(plugins[0].id, "single_plugin");
        assert_eq!(plugins[0].manifest.name, "Single Plugin");
    }

    #[test]
    fn test_scan_custom_plugins_subdirectories() {
        let tmp = TempDir::new().unwrap();
        let root_dir = tmp.path().join("plugins_bundle");
        fs::create_dir_all(&root_dir).unwrap();

        // plugin A
        let p_a = root_dir.join("plugin_a");
        fs::create_dir_all(&p_a).unwrap();
        fs::write(
            p_a.join("manifest.json"),
            r#"{"name": "Plugin A", "type": "python", "executable": "a.py"}"#,
        )
        .unwrap();

        // plugin B
        let p_b = root_dir.join("plugin_b");
        fs::create_dir_all(&p_b).unwrap();
        fs::write(
            p_b.join("manifest.json"),
            r#"{"name": "Plugin B", "type": "python", "executable": "b.py"}"#,
        )
        .unwrap();

        // directory without manifest
        let other = root_dir.join("not_a_plugin");
        fs::create_dir_all(&other).unwrap();

        let res = scan_custom_plugins(root_dir.to_string_lossy().to_string());
        assert!(res.is_ok());
        let plugins = res.unwrap();
        assert_eq!(plugins.len(), 2);
        let names: Vec<_> = plugins.iter().map(|p| p.manifest.name.as_str()).collect();
        assert!(names.contains(&"Plugin A"));
        assert!(names.contains(&"Plugin B"));
    }

    #[test]
    fn test_scan_custom_plugins_nested_and_skips_ignored() {
        let tmp = TempDir::new().unwrap();
        let root_dir = tmp.path().join("nested_repo");
        fs::create_dir_all(&root_dir).unwrap();

        // category/plugin_c
        let p_c = root_dir.join("category").join("plugin_c");
        fs::create_dir_all(&p_c).unwrap();
        fs::write(
            p_c.join("manifest.json"),
            r#"{"name": "Plugin C", "type": "python", "executable": "c.py"}"#,
        )
        .unwrap();

        // .venv/ignored_plugin should be skipped
        let ignored = root_dir.join(".venv").join("ignored_plugin");
        fs::create_dir_all(&ignored).unwrap();
        fs::write(
            ignored.join("manifest.json"),
            r#"{"name": "Ignored", "type": "python", "executable": "i.py"}"#,
        )
        .unwrap();

        // node_modules/ignored_plugin should be skipped
        let nm = root_dir.join("node_modules").join("ignored_npm");
        fs::create_dir_all(&nm).unwrap();
        fs::write(
            nm.join("manifest.json"),
            r#"{"name": "Ignored NPM", "type": "python", "executable": "i.py"}"#,
        )
        .unwrap();

        let res = scan_custom_plugins(root_dir.to_string_lossy().to_string());
        assert!(res.is_ok());
        let plugins = res.unwrap();
        assert_eq!(plugins.len(), 1);
        assert_eq!(plugins[0].id, "plugin_c");
        assert_eq!(plugins[0].manifest.name, "Plugin C");
    }

    #[test]
    fn test_scan_custom_plugins_none_found() {
        let tmp = TempDir::new().unwrap();
        let empty_dir = tmp.path().join("empty_folder");
        fs::create_dir_all(&empty_dir).unwrap();

        let res = scan_custom_plugins(empty_dir.to_string_lossy().to_string());
        assert!(res.is_err());
        assert!(res.unwrap_err().contains("No valid plugins"));
    }

    #[test]
    fn scaffolded_names_are_safe_in_python_and_json() {
        assert_eq!(python_class_prefix("My Plugin-1"), "MyPlugin1");
        assert_eq!(python_class_prefix("3d path"), "My3dpath");
        assert_eq!(python_class_prefix("経路"), "My");
        assert!(is_portable_folder_name("経路 プラグイン"));
        for bad in ["a/b", "a:b", "CON", "nul.txt", "COM1", "name.", "name ", "", "a\"b"] {
            assert!(!is_portable_folder_name(bad), "{:?} should be rejected", bad);
        }
        assert_eq!(python_docstring_text(r#"a """ b \ c"#), r#"a \"\"\" b \\ c"#);
    }
}
