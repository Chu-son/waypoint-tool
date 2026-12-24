//! 外部プログラム（Python・wasmtime 等）の起動。
//!
//! 外部プロセスは必ず [`command`] から作る（`std::process::Command::new` は clippy.toml で禁止している）。

use std::ffi::OsStr;
use std::process::Command;

/// 外部プログラムを起動する `Command` を作る。
///
/// Windows のリリースビルドは GUI サブシステムで動く（`main.rs` の `windows_subsystem`）ため、
/// `python.exe` のようなコンソールプログラムをそのまま起動すると、そのたびに黒いコンソール画面が開く。
/// `CREATE_NO_WINDOW` を付けてこれを防ぐ。標準入出力のパイプは影響を受けない。
#[allow(clippy::disallowed_methods)]
pub fn command<S: AsRef<OsStr>>(program: S) -> Command {
    #[cfg_attr(not(windows), allow(unused_mut))]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::process::Stdio;

    /// 標準入力をそのまま標準出力に返すシェルのコマンド。
    fn echo_stdin_command() -> Command {
        if cfg!(windows) {
            let mut cmd = command("cmd");
            cmd.args(["/C", "more"]);
            cmd
        } else {
            command("cat")
        }
    }

    #[test]
    fn spawned_process_exchanges_data_through_pipes() {
        let mut child = echo_stdin_command()
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .expect("spawn");
        child
            .stdin
            .take()
            .expect("stdin")
            .write_all(b"hello\n")
            .expect("write stdin");

        let output = child.wait_with_output().expect("wait");

        assert!(output.status.success());
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "hello");
    }

    #[test]
    fn missing_program_reports_not_found() {
        let err = command("waypoint-tool-no-such-program").output().unwrap_err();

        assert_eq!(err.kind(), std::io::ErrorKind::NotFound);
    }
}
