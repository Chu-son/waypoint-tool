use crate::plugins::models::{PluginInstance, PluginManifest};
use std::fs;
use std::path::{Path, PathBuf};

/// Read the `__version__` string from a `wpt_plugin.py` file in the given plugin directory.
/// Returns `None` if the file doesn't exist or the version line isn't found.
pub fn detect_sdk_version(plugin_dir: &Path) -> Option<String> {
    // New structure: wpt_plugin/__init__.py
    let sdk_init_path = plugin_dir.join("wpt_plugin").join("__init__.py");
    if sdk_init_path.exists() {
        let content = fs::read_to_string(&sdk_init_path).ok()?;
        for line in content.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("__version__") {
                if let Some(eq_pos) = trimmed.find('=') {
                    let value = trimmed[eq_pos + 1..].trim();
                    let version = value.trim_matches(|c| c == '"' || c == '\'');
                    if !version.is_empty() {
                        return Some(version.to_string());
                    }
                }
            }
        }
    }

    // Fallback/Legacy structure: wpt_plugin.py (still used during transition or for simple cases)
    let sdk_path = plugin_dir.join("wpt_plugin.py");
    if sdk_path.exists() {
        let content = fs::read_to_string(&sdk_path).ok()?;
        for line in content.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("__version__") {
                if let Some(eq_pos) = trimmed.find('=') {
                    let value = trimmed[eq_pos + 1..].trim();
                    let version = value.trim_matches(|c| c == '"' || c == '\'');
                    if !version.is_empty() {
                        return Some(version.to_string());
                    }
                }
            }
        }
    }
    None
}

/// Read the bundled SDK version from the resource directory or development fallback.
pub fn get_bundled_sdk_version(resource_dir: Option<&Path>) -> Option<String> {
    // Try resource_dir/python_sdk/wpt_plugin.py first
    if let Some(res_dir) = resource_dir {
        let sdk_path = res_dir.join("python_sdk");
        if let Some(v) = detect_sdk_version(&sdk_path) {
            return Some(v);
        }
    }
    // Fallback for development environment
    if let Ok(current_dir) = std::env::current_dir() {
        for path in &[current_dir.join("../python_sdk"), current_dir.join("python_sdk")] {
            let resolved = dunce::canonicalize(path).unwrap_or(path.clone());
            if let Some(v) = detect_sdk_version(&resolved) {
                return Some(v);
            }
        }
    }
    None
}

/// Load the plugin in `dir` from its `manifest.json`. The plugin id is the folder name.
pub fn load_plugin_dir(dir: &Path, is_builtin: bool) -> Result<PluginInstance, String> {
    if !dir.is_dir() {
        return Err("Provided path is not a directory.".to_string());
    }
    let manifest_path = dir.join("manifest.json");
    if !manifest_path.exists() {
        return Err("manifest.json not found in the provided directory.".to_string());
    }
    let content = fs::read_to_string(&manifest_path)
        .map_err(|e| format!("Failed to read manifest.json at {}: {}", manifest_path.display(), e))?;
    let manifest: PluginManifest =
        serde_json::from_str(&content).map_err(|e| format!("Failed to parse manifest.json: {}", e))?;

    Ok(PluginInstance {
        id: dir.file_name().unwrap_or_default().to_string_lossy().to_string(),
        manifest,
        folder_path: dir.to_string_lossy().to_string(),
        is_builtin,
        sdk_version: detect_sdk_version(dir),
    })
}

pub struct PluginManager {
    plugins_dir: PathBuf,
    resource_dir: Option<PathBuf>,
}

impl PluginManager {
    /// Scan a single directory for plugins (public for testing).
    /// Sub-folders without a readable, valid manifest are skipped.
    pub fn scan_plugins_in_dir(dir: &Path, is_builtin: bool) -> Vec<PluginInstance> {
        let Ok(entries) = fs::read_dir(dir) else {
            return Vec::new();
        };
        entries
            .flatten()
            .filter_map(|entry| load_plugin_dir(&entry.path(), is_builtin).ok())
            .collect()
    }

    pub fn new(app_data_dir: &Path, resource_dir: Option<PathBuf>) -> Self {
        let plugins_dir = app_data_dir.join("plugins");
        if !plugins_dir.exists() {
            let _ = fs::create_dir_all(&plugins_dir);
        }
        Self {
            plugins_dir,
            resource_dir,
        }
    }

    pub fn scan_plugins(&self) -> Result<Vec<PluginInstance>, String> {
        let mut plugins = Vec::new();

        // Helper function to scan a directory
        let scan_dir = |dir: &Path, plugins: &mut Vec<PluginInstance>, is_builtin: bool| {
            if !dir.exists() {
                return;
            }

            let entries = match fs::read_dir(dir) {
                Ok(entries) => entries,
                Err(_) => return,
            };

            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    let manifest_path = path.join("manifest.json");
                    if manifest_path.exists() {
                        if let Ok(content) = fs::read_to_string(&manifest_path) {
                            if let Ok(manifest) = serde_json::from_str::<PluginManifest>(&content) {
                                let id = path.file_name().unwrap_or_default().to_string_lossy().to_string();
                                let sdk_version = detect_sdk_version(&path);
                                plugins.push(PluginInstance {
                                    id,
                                    manifest,
                                    folder_path: path.to_string_lossy().to_string(),
                                    is_builtin,
                                    sdk_version,
                                });
                            }
                        }
                    }
                }
            }
        };

        // Scan user plugins
        scan_dir(&self.plugins_dir, &mut plugins, false);

        // Scan built-in plugins in resource_dir/python_sdk
        let mut scanned_builtin = false;

        // 【開発環境キャッシュ問題の対策】
        // 開発環境 (debug_assertions 有効時) では、ビルドキャッシュ (resource_dir/target) 配下の
        // 古いプラグインが読み込まれるのを防ぐため、ワークスペースのソース (../python_sdk) を
        // 最優先でスキャンします。
        #[cfg(all(debug_assertions, not(test)))]
        {
            if let Ok(current_dir) = std::env::current_dir() {
                let dev_paths = vec![current_dir.join("../python_sdk"), current_dir.join("python_sdk")];
                for dev_dir in dev_paths {
                    let dev_dir = dunce::canonicalize(&dev_dir).unwrap_or(dev_dir);
                    if dev_dir.exists() && dev_dir.is_dir() {
                        println!(
                            "[DEBUG/RUST] (DEBUG-MODE) Prioritizing development python_sdk at: {:?}",
                            dev_dir
                        );
                        plugins.extend(Self::scan_plugins_in_dir(&dev_dir, true));
                        scanned_builtin = true;
                        break;
                    }
                }
            }
        }

        if let Some(res_dir) = &self.resource_dir {
            // Try common resource paths. Tauri v2 often nests ../ paths under _up_ prefix.
            let candidates = vec![
                res_dir.join("python_sdk"),
                res_dir.join("_up_").join("python_sdk"),
                res_dir.join("_up_").join("_up_").join("python_sdk"),
            ];

            for python_sdk_dir in candidates {
                if python_sdk_dir.exists() {
                    // すでにワークスペースのパスをスキャン済みの場合は、重複を避けるため
                    // resource_dir 側のパスはスキップする
                    if scanned_builtin {
                        println!("[DEBUG/RUST] Skipping resource_dir python_sdk because dev path was already scanned.");
                        break;
                    }
                    println!("[DEBUG/RUST] Found bundled python_sdk at: {:?}", python_sdk_dir);
                    plugins.extend(Self::scan_plugins_in_dir(&python_sdk_dir, true));
                    scanned_builtin = true;
                    break;
                }
            }
        }

        // AppImage fallback for Linux
        if !scanned_builtin && cfg!(target_os = "linux") {
            if let Ok(appdir) = std::env::var("APPDIR") {
                let appdir_path = Path::new(&appdir);
                // In AppImage, resources are usually in usr/lib/<product>/resources
                let candidates = vec![
                    appdir_path
                        .join("usr")
                        .join("lib")
                        .join("waypoint-tool")
                        .join("resources")
                        .join("python_sdk"),
                    appdir_path.join("usr").join("bin").join("resources").join("python_sdk"),
                ];
                for python_sdk_dir in candidates {
                    if python_sdk_dir.exists() {
                        println!("[DEBUG/RUST] Found AppImage python_sdk at: {:?}", python_sdk_dir);
                        plugins.extend(Self::scan_plugins_in_dir(&python_sdk_dir, true));
                        scanned_builtin = true;
                        break;
                    }
                }
            }
        }

        // Fallback for development environment where resource_dir might not be bundled yet
        // Try relative to current working directory (e.g. `src-tauri` or project root)
        if !scanned_builtin {
            if let Ok(current_dir) = std::env::current_dir() {
                let paths_to_try = vec![
                    current_dir.join("../python_sdk"), // If cwd is src-tauri
                    current_dir.join("python_sdk"),    // If cwd is the project root
                ];
                for dev_dir in paths_to_try {
                    let dev_dir = dunce::canonicalize(&dev_dir).unwrap_or(dev_dir);
                    if dev_dir.exists() && dev_dir.is_dir() {
                        println!("[DEBUG/RUST] Found development python_sdk at: {:?}", dev_dir);
                        plugins.extend(Self::scan_plugins_in_dir(&dev_dir, true));
                        break;
                    }
                }
                // Also scan rust_plugins directory
                let rust_paths_to_try = vec![
                    current_dir.join("../rust_plugins"), // If cwd is src-tauri
                    current_dir.join("rust_plugins"),    // If cwd is the project root
                ];
                for dev_dir in rust_paths_to_try {
                    let dev_dir = dunce::canonicalize(&dev_dir).unwrap_or(dev_dir);
                    if dev_dir.exists() && dev_dir.is_dir() {
                        scan_dir(&dev_dir, &mut plugins, true);
                        break;
                    }
                }
            }
        }

        Ok(plugins)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    fn create_test_plugin(dir: &std::path::Path, name: &str, manifest_json: &str) {
        let plugin_dir = dir.join(name);
        fs::create_dir_all(&plugin_dir).unwrap();
        fs::write(plugin_dir.join("manifest.json"), manifest_json).unwrap();
    }

    #[test]
    fn test_scan_empty_directory() {
        let tmp = TempDir::new().unwrap();
        let plugins = PluginManager::scan_plugins_in_dir(tmp.path(), true);
        assert!(plugins.is_empty());
    }

    #[test]
    fn test_scan_detects_plugin_with_manifest() {
        let tmp = TempDir::new().unwrap();
        let manifest = r#"{
            "name": "Test Plugin",
            "type": "python",
            "executable": "main.py",
            "inputs": [],
            "properties": []
        }"#;
        create_test_plugin(tmp.path(), "test_plugin", manifest);

        let plugins = PluginManager::scan_plugins_in_dir(tmp.path(), false);
        assert_eq!(plugins.len(), 1);
        assert_eq!(plugins[0].manifest.name, "Test Plugin");
        assert!(!plugins[0].is_builtin);
    }

    #[test]
    fn test_scan_skips_dir_without_manifest() {
        let tmp = TempDir::new().unwrap();
        fs::create_dir_all(tmp.path().join("no_manifest_dir")).unwrap();
        fs::write(tmp.path().join("no_manifest_dir/main.py"), "# empty").unwrap();

        let plugins = PluginManager::scan_plugins_in_dir(tmp.path(), true);
        assert!(plugins.is_empty());
    }

    #[test]
    fn test_scan_skips_invalid_json_manifest() {
        let tmp = TempDir::new().unwrap();
        create_test_plugin(tmp.path(), "broken", "{ not valid json }");

        let plugins = PluginManager::scan_plugins_in_dir(tmp.path(), true);
        assert!(plugins.is_empty());
    }

    #[test]
    fn test_detect_sdk_version_reads_version_from_dir() {
        let tmp = TempDir::new().unwrap();
        let sdk_dir = tmp.path().join("wpt_plugin");
        fs::create_dir_all(&sdk_dir).unwrap();
        let sdk_content = "__version__ = \"2.0.0\"\n";
        fs::write(sdk_dir.join("__init__.py"), sdk_content).unwrap();

        let version = detect_sdk_version(tmp.path());
        assert_eq!(version, Some("2.0.0".to_string()));
    }

    #[test]
    fn test_detect_sdk_version_missing_file() {
        let tmp = TempDir::new().unwrap();
        let version = detect_sdk_version(tmp.path());
        assert!(version.is_none());
    }

    #[test]
    fn test_scan_populates_sdk_version() {
        let tmp = TempDir::new().unwrap();
        let plugin_dir = tmp.path().join("my_plugin");
        fs::create_dir_all(&plugin_dir).unwrap();
        fs::write(
            plugin_dir.join("manifest.json"),
            r#"{"name":"P","type":"python","executable":"main.py"}"#,
        )
        .unwrap();

        let sdk_dir = plugin_dir.join("wpt_plugin");
        fs::create_dir_all(&sdk_dir).unwrap();
        fs::write(sdk_dir.join("__init__.py"), "__version__ = '2.0.0'\n").unwrap();

        let plugins = PluginManager::scan_plugins_in_dir(tmp.path(), false);
        assert_eq!(plugins.len(), 1);
        assert_eq!(plugins[0].sdk_version, Some("2.0.0".to_string()));
    }

    #[test]
    fn test_plugin_manager_scan_plugins_combined() {
        let user_tmp = TempDir::new().unwrap();
        let builtin_tmp = TempDir::new().unwrap();

        // Create a user plugin
        create_test_plugin(
            user_tmp.path().join("plugins").as_path(),
            "user_p",
            r#"{"name":"User","type":"python","executable":"m.py"}"#,
        );

        // Create a builtin plugin (nested in python_sdk as per manager logic)
        let sdk_dir = builtin_tmp.path().join("python_sdk");
        create_test_plugin(
            &sdk_dir,
            "builtin_p",
            r#"{"name":"Builtin","type":"python","executable":"m.py"}"#,
        );

        let manager = PluginManager::new(user_tmp.path(), Some(builtin_tmp.path().to_path_buf()));
        let plugins = manager.scan_plugins().unwrap();

        assert_eq!(plugins.len(), 2);
        assert!(plugins.iter().any(|p| p.manifest.name == "User" && !p.is_builtin));
        assert!(plugins.iter().any(|p| p.manifest.name == "Builtin" && p.is_builtin));
    }
}
