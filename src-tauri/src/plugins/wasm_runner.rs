use crate::process::{command, run_piped, RunError};
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;

/// wasmtime が見つからないときのエラー。
pub const WASMTIME_NOT_FOUND: &str = "wasmtime was not found. WASM plugins need the wasmtime CLI in PATH \
(see \"Preparing the plugin environment\" in the user manual).";

pub fn run_wasm_plugin(
    wasm_path: &Path,
    context_json: &str,
    cancel: Option<Arc<AtomicBool>>,
) -> Result<serde_json::Value, String> {
    // 【WebAssembly 実行アーキテクチャの背景】
    // WebAssembly(Wasm) プラグインの実行には、WASI (WebAssembly System Interface) に準拠した
    // 外部の `wasmtime` CLI に依存する設計を取っています。
    // Tauri/Rust 内部で Wasm ランタイム（wasmtime クレートなど）を直接組み込むことも可能ですが、
    // クロスコンパイルのビルド肥大化・依存関係の複雑化を避けるため、あえて CLI コマンドを spawn() する
    // 軽量なプロセス分離アーキテクチャを採用しました。入力は stdin から流し込みます。
    let mut cmd = command("wasmtime");
    cmd.arg(wasm_path);

    let output = run_piped(cmd, context_json.as_bytes().to_vec(), cancel).map_err(|e| match e {
        RunError::Spawn(e) if e.kind() == std::io::ErrorKind::NotFound => WASMTIME_NOT_FOUND.to_string(),
        RunError::Spawn(e) => format!("Failed to start wasmtime: {}", e),
        RunError::Cancelled => crate::plugins::runner::CANCELLED_ERROR.to_string(),
        RunError::Io(e) => format!("Failed to communicate with wasmtime: {}", e),
    })?;

    if !output.status.success() {
        let err_str = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Wasmtime execution failed:\n{}", err_str));
    }

    let stdout_str = String::from_utf8_lossy(&output.stdout);

    let result: serde_json::Value = serde_json::from_str(&stdout_str).map_err(|e| {
        format!(
            "Failed to parse wasm plugin output as JSON: {}\nOutput was:\n{}",
            e, stdout_str
        )
    })?;

    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_run_wasm_plugin_non_existent_file() {
        // This will likely fail either at spawn (if wasmtime missing)
        // or during wasmtime execution (if wasmtime exists but file doesn't).
        let res = run_wasm_plugin(Path::new("non_existent.wasm"), "{}", None);
        assert!(res.is_err());
        let err = res.unwrap_err();
        // Check if it's one of the expected error messages
        assert!(err == WASMTIME_NOT_FOUND || err.contains("Wasmtime execution failed"));
    }
}
