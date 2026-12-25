//! 外部プログラム（Python・wasmtime 等）の起動。
//!
//! 外部プロセスは必ず [`command`] から作る（`std::process::Command::new` は clippy.toml で禁止している）。
//! Python は [`python_command`] から作る（標準入出力の文字コードをそろえるため）。

use std::ffi::OsStr;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, ExitStatus, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;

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

/// Python を起動する `Command` を作る。
///
/// - 標準入出力・`open()` の既定を UTF-8 にする（`PYTHONUTF8` / `PYTHONIOENCODING`）。Windows ではパイプの文字コードが
///   システムの文字コード（日本語環境は cp932）になり、日本語を含む JSON が化けたり読めなかったりするため。
/// - Windows の conda 環境の Python は、環境を有効化（activate）しないと DLL が見つからず NumPy 等の読み込みに失敗する。
///   有効化したときと同じフォルダを `PATH` の先頭に足す。
pub fn python_command(python: &Path) -> Command {
    let mut cmd = command(python);
    cmd.env("PYTHONUTF8", "1").env("PYTHONIOENCODING", "utf-8");
    if let Some(path) = conda_path_for(python) {
        cmd.env("PATH", path);
    }
    cmd
}

/// `python` が conda 環境のものなら、有効化したときの `PATH`（環境のフォルダを先頭に足したもの）。
/// conda 環境は、Windows では `python.exe` のあるフォルダ、ほかでは `bin` の親に `conda-meta` がある。
/// Windows 以外は `bin` に共有ライブラリの検索先が埋め込まれているので足さない。
fn conda_path_for(python: &Path) -> Option<std::ffi::OsString> {
    if !cfg!(windows) {
        return None;
    }
    let root = python.parent()?;
    if !root.join("conda-meta").is_dir() {
        return None;
    }
    let mut dirs: Vec<PathBuf> = [
        "",
        "Library\\mingw-w64\\bin",
        "Library\\usr\\bin",
        "Library\\bin",
        "Scripts",
        "bin",
    ]
    .iter()
    .map(|sub| {
        if sub.is_empty() {
            root.to_path_buf()
        } else {
            root.join(sub)
        }
    })
    .collect();
    if let Some(existing) = std::env::var_os("PATH") {
        dirs.extend(std::env::split_paths(&existing));
    }
    std::env::join_paths(dirs).ok()
}

/// [`run_piped`] の失敗。
#[derive(Debug)]
pub enum RunError {
    /// 起動できなかった（`NotFound` ならプログラムが見つからない）。
    Spawn(std::io::Error),
    /// 中止された（[`run_piped`] の `cancel`）。
    Cancelled,
    /// 起動後の入出力・待機の失敗。
    Io(std::io::Error),
}

/// [`run_piped`] の結果。
pub struct RunOutput {
    pub status: ExitStatus,
    pub stdout: Vec<u8>,
    pub stderr: Vec<u8>,
}

/// 終了を確かめる間隔。中止の反応の速さと、待っている間の負荷の釣り合い。
const POLL_INTERVAL: Duration = Duration::from_millis(15);

/// `cmd` を起動し、`input` を標準入力に書き、標準出力・標準エラーを最後まで読んで返す。
///
/// - 書き込みと読み出しを別のスレッドで同時に行う。片方を終えてからもう片方を始めると、入出力がパイプの
///   バッファ（Windows は小さい）を超えたときに互いに待ち合って止まる。
/// - `cancel` が立ったらプロセスを終了させ、[`RunError::Cancelled`] を返す。
/// - Windows ではプロセスを Job Object に入れる。中止したとき・本体が終了したとき、プラグインが起動した
///   子プロセスもまとめて終了する（Windows は親が終わっても子が残る）。
pub fn run_piped(mut cmd: Command, input: Vec<u8>, cancel: Option<Arc<AtomicBool>>) -> Result<RunOutput, RunError> {
    let mut child = cmd
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(RunError::Spawn)?;

    #[cfg(windows)]
    let job = job::KillOnCloseJob::new()
        .and_then(|job| job.assign(&child).map(|_| job))
        .ok();

    let writer = child.stdin.take().map(|mut stdin| {
        std::thread::spawn(move || {
            // 読み終える前にプロセスが終わると書き込みは失敗する。結果は終了コードと出力で判断する。
            let _ = stdin.write_all(&input);
        })
    });
    let stdout_reader = child.stdout.take().map(read_all_in_thread);
    let stderr_reader = child.stderr.take().map(read_all_in_thread);

    let status = loop {
        if cancel.as_ref().is_some_and(|c| c.load(Ordering::SeqCst)) {
            #[cfg(windows)]
            if let Some(job) = &job {
                job.terminate();
            }
            let _ = child.kill();
            let _ = child.wait();
            #[cfg(windows)]
            drop(job);
            // 子プロセスが出力を開いたままだと読み出しが終わらないことがあるため、スレッドは待たない。
            return Err(RunError::Cancelled);
        }
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => std::thread::sleep(POLL_INTERVAL),
            Err(e) => return Err(RunError::Io(e)),
        }
    };

    // プラグインが残した子プロセスを終了させ、出力のパイプを閉じる（読み出しが終わるように）。
    #[cfg(windows)]
    drop(job);

    if let Some(writer) = writer {
        let _ = writer.join();
    }
    let stdout = join_reader(stdout_reader)?;
    let stderr = join_reader(stderr_reader)?;
    Ok(RunOutput { status, stdout, stderr })
}

type Reader = std::thread::JoinHandle<std::io::Result<Vec<u8>>>;

fn read_all_in_thread<R: Read + Send + 'static>(mut source: R) -> Reader {
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        source.read_to_end(&mut buf)?;
        Ok(buf)
    })
}

fn join_reader(reader: Option<Reader>) -> Result<Vec<u8>, RunError> {
    match reader {
        None => Ok(Vec::new()),
        Some(handle) => handle
            .join()
            .map_err(|_| RunError::Io(std::io::Error::other("output reader thread panicked")))?
            .map_err(RunError::Io),
    }
}

#[cfg(windows)]
mod job {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation, SetInformationJobObject,
        TerminateJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    /// 閉じると中のプロセスがすべて終了する Job Object。
    pub struct KillOnCloseJob(HANDLE);

    // HANDLE はただの値で、Job Object の操作はどのスレッドからでもできる。
    unsafe impl Send for KillOnCloseJob {}
    unsafe impl Sync for KillOnCloseJob {}

    impl KillOnCloseJob {
        pub fn new() -> std::io::Result<Self> {
            // SAFETY: 引数はどちらも省略（既定のセキュリティ・名前なし）。戻り値は検査する。
            let handle = unsafe { CreateJobObjectW(std::ptr::null(), std::ptr::null()) };
            if handle.is_null() {
                return Err(std::io::Error::last_os_error());
            }
            let job = Self(handle);
            // SAFETY: すべて 0 の構造体は有効な初期値。
            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = unsafe { std::mem::zeroed() };
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            // SAFETY: info は渡した大きさのとおりの構造体で、呼び出しの間生きている。
            let ok = unsafe {
                SetInformationJobObject(
                    job.0,
                    JobObjectExtendedLimitInformation,
                    &info as *const _ as *const core::ffi::c_void,
                    std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
                )
            };
            if ok == 0 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(job)
        }

        pub fn assign(&self, child: &std::process::Child) -> std::io::Result<()> {
            // SAFETY: child のハンドルは child が生きている間有効。
            let ok = unsafe { AssignProcessToJobObject(self.0, child.as_raw_handle() as HANDLE) };
            if ok == 0 {
                return Err(std::io::Error::last_os_error());
            }
            Ok(())
        }

        pub fn terminate(&self) {
            // SAFETY: self.0 は有効な Job Object のハンドル。
            unsafe {
                TerminateJobObject(self.0, 1);
            }
        }
    }

    impl Drop for KillOnCloseJob {
        fn drop(&mut self) {
            // SAFETY: self.0 は new で作ったハンドルで、ここでだけ閉じる。
            unsafe {
                CloseHandle(self.0);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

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
        let output = run_piped(echo_stdin_command(), b"hello\n".to_vec(), None).expect("run");

        assert!(output.status.success());
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "hello");
    }

    /// 標準入力をバイト列のまま標準出力に返すコマンド。Windows の `more` は 65535 行を超えると
    /// キー入力を待ち、改行も CRLF に変えるため、大きな入力には Python を使う。
    fn echo_bytes_command() -> Option<Command> {
        if !cfg!(windows) {
            return Some(command("cat"));
        }
        let python = crate::plugins::python_env::find_test_python()?;
        let mut cmd = python_command(&python);
        cmd.args([
            "-c",
            "import shutil, sys; shutil.copyfileobj(sys.stdin.buffer, sys.stdout.buffer)",
        ]);
        Some(cmd)
    }

    #[test]
    fn input_and_output_larger_than_a_pipe_buffer_do_not_block() {
        let Some(cmd) = echo_bytes_command() else {
            eprintln!("skipped: no Python to echo stdin");
            return;
        };
        // パイプのバッファ（数 KB〜64 KB）を大きく超える量を、書きながら読む。
        let input = "0123456789abcdef\n".repeat(200_000).into_bytes();
        let output = run_piped(cmd, input.clone(), None).expect("run");

        assert!(output.status.success());
        assert_eq!(output.stdout.len(), input.len());
    }

    #[test]
    fn missing_program_reports_not_found() {
        let err = command("waypoint-tool-no-such-program").output().unwrap_err();

        assert_eq!(err.kind(), std::io::ErrorKind::NotFound);
    }

    #[test]
    fn a_cancelled_run_stops_the_process() {
        // 標準入力が閉じられないまま待ち続けるプロセスを、中止で止める。
        let cmd = if cfg!(windows) {
            let mut cmd = command("cmd");
            cmd.args(["/C", "ping -n 30 127.0.0.1 > NUL"]);
            cmd
        } else {
            let mut cmd = command("sleep");
            cmd.arg("30");
            cmd
        };
        let cancel = Arc::new(AtomicBool::new(false));
        let flag = cancel.clone();
        std::thread::spawn(move || {
            std::thread::sleep(Duration::from_millis(200));
            flag.store(true, Ordering::SeqCst);
        });

        let started = std::time::Instant::now();
        let result = run_piped(cmd, Vec::new(), Some(cancel));

        assert!(matches!(result, Err(RunError::Cancelled)));
        assert!(started.elapsed() < Duration::from_secs(10));
    }

    #[test]
    fn python_command_makes_standard_streams_utf8() {
        let Some(python) = crate::plugins::python_env::find_test_python() else {
            return;
        };
        let mut cmd = python_command(&python);
        cmd.args([
            "-c",
            "import sys; data = sys.stdin.read(); sys.stdout.write(data + ' ' + sys.stdout.encoding)",
        ]);

        let output = run_piped(cmd, "日本語".as_bytes().to_vec(), None).expect("run");

        assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
        assert_eq!(String::from_utf8(output.stdout).unwrap(), "日本語 utf-8");
    }
}
