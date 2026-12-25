//! プラグインを動かす Python の解決と探索。
//!
//! 未指定（空）のときの既定:
//! - Windows: 同梱の Python（リリース版のインストーラに入っている embeddable 版）→ `PATH` の `python.exe` →
//!   `python3.exe` → py ランチャー（`py -3`）。Microsoft Store のアプリ実行エイリアス（`WindowsApps`）は使わない。
//! - それ以外: `python3` → `python`。
//!
//! 同梱の Python は venv・pip を持たないため、venv の作成元には使わない（`allow_bundled`）。

use crate::process::{command, python_command};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

/// 同梱の Python が置かれるフォルダ（リソースのフォルダからの相対）。
pub const BUNDLED_PYTHON_DIR: &str = "python-embed";

/// Python が見つからないときのエラー。
pub const PYTHON_NOT_FOUND: &str = "Python was not found. Install Python 3.10 or later (see \"Preparing the plugin \
environment\" in the user manual), or choose the Python interpreter in Settings > General.";

/// 解決した Python。
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedPython {
    /// 起動するプログラム。`PATH` から探させる名前（Windows 以外の `python3` 等）のこともある。
    pub exe: PathBuf,
    /// 同梱の Python。`PYTHONPATH` が効かないため [`BUNDLED_LAUNCHER`] を通して起動する。
    pub bundled: bool,
}

/// 同梱の Python でスクリプトを動かす前処理。
///
/// embeddable 版は `python3XX._pth` があるため `PYTHONPATH` を読まず、スクリプトのフォルダも `sys.path` に入らない
/// （他の Python から隔離するための仕様）。通常の Python で動かしたときと同じ `sys.path` にしてから実行する。
/// `python -c <これ> <スクリプト> [引数...]` の形で使う。
pub const BUNDLED_LAUNCHER: &str = "\
import os, runpy, sys
script = sys.argv[1]
sys.argv = sys.argv[1:]
extra = [p for p in os.environ.get('PYTHONPATH', '').split(os.pathsep) if p]
sys.path[:0] = [os.path.dirname(os.path.abspath(script))] + extra
runpy.run_path(script, run_name='__main__')
";

/// Microsoft Store のアプリ実行エイリアス（`%LOCALAPPDATA%\Microsoft\WindowsApps\python.exe` 等）か。
///
/// Python が入っていなければ Store を開くだけで、Store 版の Python が入っていても TEMP・AppData への書き込みが
/// 私的な場所へ振り替えられる制約がある。既定の候補からは外し、指定されたときは画面で注意を出す。
pub fn is_store_alias(path: &str) -> bool {
    path.replace('/', "\\").to_ascii_lowercase().contains("\\windowsapps\\")
}

/// リソースのフォルダにある同梱の Python（Windows のリリース版のみ）。
pub fn bundled_python(resource_dir: Option<&Path>) -> Option<PathBuf> {
    if !cfg!(windows) {
        return None;
    }
    let exe = resource_dir?.join(BUNDLED_PYTHON_DIR).join("python.exe");
    exe.is_file().then_some(exe)
}

/// `PATH` のフォルダから `name` の実行ファイルを探す（見つかった順）。Windows では拡張子 `.exe` を補う。
pub fn find_in_path(name: &str) -> Vec<PathBuf> {
    let Some(path) = std::env::var_os("PATH") else {
        return Vec::new();
    };
    let file_name = if cfg!(windows) && Path::new(name).extension().is_none() {
        format!("{}.exe", name)
    } else {
        name.to_string()
    };
    std::env::split_paths(&path)
        .map(|dir| dir.join(&file_name))
        .filter(|candidate| candidate.is_file())
        .collect()
}

/// `PATH` にある `name`（Store のエイリアスは除く）の最初のもの。
fn first_in_path(name: &str) -> Option<PathBuf> {
    find_in_path(name)
        .into_iter()
        .find(|p| !is_store_alias(&p.to_string_lossy()))
}

/// 名前だけ（フォルダを含まない）の指定か。
fn is_bare_name(requested: &str) -> bool {
    !requested.contains('/') && !requested.contains('\\')
}

/// バッチファイル（pyenv-win のシム `python.bat` 等）か。
fn is_batch_file(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    lower.ends_with(".bat") || lower.ends_with(".cmd")
}

/// 実体の解決結果の覚え。シムや py ランチャーを毎回起動しないため。
static REAL_EXECUTABLES: Mutex<Option<HashMap<String, PathBuf>>> = Mutex::new(None);

/// `program [prefix_args] -c "print(sys.executable)"` で実体の `python.exe` を得る。結果は覚える。
fn real_executable(program: &str, prefix_args: &[&str]) -> Option<PathBuf> {
    let key = format!("{} {}", program, prefix_args.join(" "));
    if let Some(found) = REAL_EXECUTABLES
        .lock()
        .ok()
        .and_then(|cache| cache.as_ref().and_then(|m| m.get(&key).cloned()))
    {
        return Some(found);
    }
    let output = command(program)
        .args(prefix_args)
        .args(["-c", "import sys; print(sys.executable)"])
        .env("PYTHONUTF8", "1")
        .env("PYTHONIOENCODING", "utf-8")
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let exe = PathBuf::from(String::from_utf8_lossy(&output.stdout).trim());
    if !exe.is_file() {
        return None;
    }
    if let Ok(mut cache) = REAL_EXECUTABLES.lock() {
        cache.get_or_insert_with(HashMap::new).insert(key, exe.clone());
    }
    Some(exe)
}

/// プラグインなどを動かす Python を決める。
///
/// - `requested` が空・未指定なら既定（モジュールの説明）。
/// - バッチファイル（シム）なら実体の `python.exe` にする。Rust はバッチファイルへの引数のエスケープを制限しており、
///   複数行の `-c` などが渡せないため。
/// - Windows で名前だけ（`python` / `python3`）の指定は `PATH` から探し、Store のエイリアスしかなければ既定に回す
///   （以前の既定値 `python3` が設定に残っていても動くように）。
/// - `allow_bundled` が false なら同梱の Python を使わない（venv の作成元）。
pub fn resolve_python(
    requested: Option<&str>,
    resource_dir: Option<&Path>,
    allow_bundled: bool,
) -> Result<ResolvedPython, String> {
    let requested = requested.map(str::trim).filter(|s| !s.is_empty());
    if let Some(req) = requested {
        if cfg!(windows) && is_batch_file(req) {
            return real_executable(req, &[])
                .map(|exe| ResolvedPython { exe, bundled: false })
                .ok_or_else(|| format!("Could not find the Python that '{}' starts.", req));
        }
        if !is_bare_name(req) {
            return Ok(ResolvedPython {
                exe: PathBuf::from(req),
                bundled: false,
            });
        }
        if !cfg!(windows) {
            return Ok(ResolvedPython {
                exe: PathBuf::from(req),
                bundled: false,
            });
        }
        if let Some(exe) = first_in_path(req) {
            return Ok(ResolvedPython { exe, bundled: false });
        }
        let lower = req.to_ascii_lowercase();
        if !matches!(
            lower.as_str(),
            "python" | "python3" | "python.exe" | "python3.exe" | "py" | "py.exe"
        ) {
            return Err(format!("'{}' was not found in PATH.", req));
        }
    }
    default_python(resource_dir, allow_bundled)
}

fn default_python(resource_dir: Option<&Path>, allow_bundled: bool) -> Result<ResolvedPython, String> {
    if cfg!(windows) {
        if allow_bundled {
            if let Some(exe) = bundled_python(resource_dir) {
                return Ok(ResolvedPython { exe, bundled: true });
            }
        }
        if let Some(exe) = first_in_path("python").or_else(|| first_in_path("python3")) {
            return Ok(ResolvedPython { exe, bundled: false });
        }
        if let Some(exe) = real_executable("py", &["-3"]) {
            return Ok(ResolvedPython { exe, bundled: false });
        }
        return Err(PYTHON_NOT_FOUND.to_string());
    }
    for name in ["python3", "python"] {
        if !find_in_path(name).is_empty() {
            return Ok(ResolvedPython {
                exe: PathBuf::from(name),
                bundled: false,
            });
        }
    }
    Err(PYTHON_NOT_FOUND.to_string())
}

/// 解決した Python でスクリプトを動かす `Command`（標準入出力は UTF-8。同梱の Python は前処理を通す）。
pub fn script_command(python: &ResolvedPython, script: &str) -> std::process::Command {
    let mut cmd = python_command(&python.exe);
    if python.bundled {
        cmd.arg("-c").arg(BUNDLED_LAUNCHER);
    }
    cmd.arg(script);
    cmd
}

/// 設定画面の「検出された Python」の候補。存在するものだけを、重複なく返す。
pub fn python_environments(resource_dir: Option<&Path>) -> Vec<String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from);

    if cfg!(windows) {
        candidates.extend(bundled_python(resource_dir));
        for name in ["python", "python3"] {
            candidates.extend(
                find_in_path(name)
                    .into_iter()
                    .filter(|p| !is_store_alias(&p.to_string_lossy())),
            );
        }
        candidates.extend(py_launcher_list());
        if let Some(home) = &home {
            candidates
                .extend(subdirs(&home.join(".pyenv").join("pyenv-win").join("versions")).map(|d| d.join("python.exe")));
        }
        for root in conda_roots(home.as_deref()) {
            candidates.push(root.join("python.exe"));
            candidates.extend(subdirs(&root.join("envs")).map(|d| d.join("python.exe")));
        }
    } else {
        for name in ["python3", "python"] {
            candidates.extend(find_in_path(name));
        }
        if let Some(home) = &home {
            candidates.extend(subdirs(&home.join(".pyenv").join("versions")).map(|d| d.join("bin").join("python")));
        }
        for root in conda_roots(home.as_deref()) {
            candidates.push(root.join("bin").join("python"));
            candidates.extend(subdirs(&root.join("envs")).map(|d| d.join("bin").join("python")));
        }
    }

    let mut envs: Vec<String> = Vec::new();
    for candidate in candidates {
        if !candidate.is_file() {
            continue;
        }
        let s = candidate.to_string_lossy().to_string();
        let duplicate = envs.iter().any(|e| {
            if cfg!(windows) {
                e.eq_ignore_ascii_case(&s)
            } else {
                *e == s
            }
        });
        if !duplicate {
            envs.push(s);
        }
    }
    envs
}

fn subdirs(dir: &Path) -> impl Iterator<Item = PathBuf> {
    std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|p| p.is_dir())
}

/// conda（Miniconda / Anaconda / Miniforge）の既定のインストール先。
fn conda_roots(home: Option<&Path>) -> Vec<PathBuf> {
    const NAMES: [&str; 4] = ["miniconda3", "anaconda3", "miniforge3", "mambaforge"];
    let mut bases: Vec<PathBuf> = home.map(Path::to_path_buf).into_iter().collect();
    if cfg!(windows) {
        for var in ["LOCALAPPDATA", "ProgramData"] {
            if let Some(v) = std::env::var_os(var) {
                bases.push(PathBuf::from(v));
            }
        }
    } else {
        bases.push(PathBuf::from("/opt"));
    }
    bases
        .iter()
        .flat_map(|base| NAMES.iter().map(move |name| base.join(name)))
        .filter(|root| root.is_dir())
        .collect()
}

/// py ランチャーが知っている Python（`py -0p`）。
fn py_launcher_list() -> Vec<PathBuf> {
    let Ok(output) = command("py").arg("-0p").output() else {
        return Vec::new();
    };
    parse_py_launcher_list(&String::from_utf8_lossy(&output.stdout))
}

/// `py -0p` の出力（` -V:3.12 *        C:\Python312\python.exe` のような行）からパスを取り出す。
fn parse_py_launcher_list(output: &str) -> Vec<PathBuf> {
    output
        .lines()
        .filter_map(|line| {
            let start = line.find(":\\").and_then(|i| i.checked_sub(1))?;
            Some(PathBuf::from(line[start..].trim()))
        })
        .collect()
}

/// テスト用: この機械で使える Python（無ければ None）。
#[cfg(test)]
pub fn find_test_python() -> Option<PathBuf> {
    resolve_python(None, None, false).ok().map(|p| p.exe)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn store_aliases_are_recognized_in_either_separator_and_case() {
        assert!(is_store_alias(
            r"C:\Users\me\AppData\Local\Microsoft\WindowsApps\python3.exe"
        ));
        assert!(is_store_alias(
            "c:/users/me/appdata/local/microsoft/windowsapps/python.exe"
        ));
        assert!(!is_store_alias(r"C:\Python312\python.exe"));
        assert!(!is_store_alias("/usr/bin/python3"));
    }

    #[test]
    fn py_launcher_list_yields_the_interpreter_paths() {
        let output = " -V:3.12 *        C:\\Python312\\python.exe\r\n -V:3.10          C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python310\\python.exe\r\n";

        assert_eq!(
            parse_py_launcher_list(output),
            vec![
                PathBuf::from("C:\\Python312\\python.exe"),
                PathBuf::from("C:\\Users\\me\\AppData\\Local\\Programs\\Python\\Python310\\python.exe"),
            ]
        );
        assert!(parse_py_launcher_list("No installed Pythons found!\r\n").is_empty());
    }

    #[test]
    fn an_explicit_path_is_used_as_given() {
        let path = if cfg!(windows) {
            r"C:\venvs\a\Scripts\python.exe"
        } else {
            "/opt/venvs/a/bin/python"
        };

        assert_eq!(
            resolve_python(Some(path), None, true),
            Ok(ResolvedPython {
                exe: PathBuf::from(path),
                bundled: false
            })
        );
    }

    #[test]
    fn an_empty_request_falls_back_to_the_default() {
        assert_eq!(
            resolve_python(Some("   "), None, false),
            resolve_python(None, None, false)
        );
    }

    #[test]
    fn the_bundled_python_is_only_used_on_windows_and_when_allowed() {
        let tmp = tempfile::TempDir::new().unwrap();
        let dir = tmp.path().join(BUNDLED_PYTHON_DIR);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("python.exe"), b"").unwrap();

        let resolved = resolve_python(None, Some(tmp.path()), true);
        if cfg!(windows) {
            assert_eq!(
                resolved,
                Ok(ResolvedPython {
                    exe: dir.join("python.exe"),
                    bundled: true
                })
            );
            assert!(!resolve_python(None, Some(tmp.path()), false).is_ok_and(|p| p.bundled));
        } else {
            assert!(!resolved.is_ok_and(|p| p.bundled));
        }
    }

    #[test]
    fn the_bundled_launcher_runs_the_script_like_a_normal_python() {
        // 同梱の Python と同じく、スクリプトのフォルダと PYTHONPATH を sys.path に入れて動かすこと。
        let Some(python) = find_test_python() else {
            return;
        };
        let tmp = tempfile::TempDir::new().unwrap();
        let script_dir = tmp.path().join("plugin");
        let lib_dir = tmp.path().join("lib");
        std::fs::create_dir_all(&script_dir).unwrap();
        std::fs::create_dir_all(&lib_dir).unwrap();
        std::fs::write(script_dir.join("helper.py"), "VALUE = 'local'\n").unwrap();
        std::fs::write(lib_dir.join("shared.py"), "VALUE = 'shared'\n").unwrap();
        std::fs::write(
            script_dir.join("main.py"),
            "import sys, helper, shared\nif __name__ == '__main__':\n    print(helper.VALUE, shared.VALUE, sys.argv[1:])\n",
        )
        .unwrap();

        let resolved = ResolvedPython {
            exe: python,
            bundled: true,
        };
        let mut cmd = script_command(&resolved, "main.py");
        cmd.arg("x").current_dir(&script_dir).env("PYTHONPATH", &lib_dir);
        let output = cmd.output().unwrap();

        assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "local shared ['x']");
    }

    #[test]
    fn listed_environments_exist_and_are_unique() {
        let envs = python_environments(None);

        for env in &envs {
            assert!(Path::new(env).is_file(), "{} does not exist", env);
            assert!(!is_store_alias(env) || !cfg!(windows));
        }
        let mut sorted = envs.clone();
        sorted.sort();
        sorted.dedup();
        assert_eq!(sorted.len(), envs.len());
    }
}
