// Fetches the Windows "embeddable" Python that the Windows installers bundle (src-tauri/python-embed/), so the
// bundled plugins run without installing Python. Run by the release workflow before `tauri build` on Windows,
// together with `--config src-tauri/tauri.bundled-python.conf.json`.
//
//   node scripts/fetch-python-embed.mjs --arch amd64|arm64 [--out src-tauri/python-embed]
//
// The version and the SHA-256 of each archive are pinned below; a download that does not match is refused.
// To update: pick a version with Windows binaries (python.org/downloads/windows), and take the SHA-256 of the
// "Windows embeddable package" from its release page.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PYTHON_VERSION = '3.14.11';
const SHA256 = {
  amd64: '52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964',
  arm64: 'e3468b4af2bec7dd6390a271f347213b1a18658b0bf33a9d2b73554a2fba536e',
};

function parseArgs(argv) {
  const args = { arch: '', out: path.join('src-tauri', 'python-embed') };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--arch') args.arch = argv[++i];
    else if (argv[i] === '--out') args.out = argv[++i];
  }
  if (!SHA256[args.arch]) throw new Error(`--arch must be one of: ${Object.keys(SHA256).join(', ')}`);
  return args;
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Download failed (${response.status}): ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

function extract(zipPath, outDir) {
  // Windows: the bsdtar that ships with Windows 10+ (it reads zip). Not `tar` from PATH, which may be Git's GNU tar
  // (no zip), and not PowerShell's Expand-Archive, which fails without an exit code when Windows PowerShell picks up
  // PowerShell 7's Archive module (as on the GitHub runners). Elsewhere (for trying it out): unzip.
  const [cmd, cmdArgs] =
    process.platform === 'win32'
      ? [path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zipPath, '-C', outDir]]
      : ['unzip', ['-q', '-o', zipPath, '-d', outDir]];
  const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`Extracting ${zipPath} failed`);
}

async function main() {
  const { arch, out } = parseArgs(process.argv.slice(2));
  const url = `https://www.python.org/ftp/python/${PYTHON_VERSION}/python-${PYTHON_VERSION}-embed-${arch}.zip`;
  console.log(`Downloading ${url}`);
  const data = await download(url);
  const digest = createHash('sha256').update(data).digest('hex');
  if (digest !== SHA256[arch]) {
    throw new Error(`SHA-256 mismatch for ${url}: expected ${SHA256[arch]}, got ${digest}`);
  }

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wpt-python-embed-'));
  const zipPath = path.join(tmp, 'python.zip');
  fs.writeFileSync(zipPath, data);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  extract(zipPath, out);
  fs.rmSync(tmp, { recursive: true, force: true });

  if (!fs.existsSync(path.join(out, 'python.exe'))) throw new Error(`python.exe is missing in ${out}`);
  // The embeddable package keeps its `python3XX._pth`: it isolates the bundled Python from other Pythons on the
  // machine. The app adds the plugin folders to sys.path itself (BUNDLED_LAUNCHER in plugins/python_env.rs).
  fs.writeFileSync(
    path.join(out, 'BUNDLED_BY_WAYPOINT_TOOL.txt'),
    `Python ${PYTHON_VERSION} embeddable package (${arch}) from python.org, bundled to run plugins.\n` +
      'Licensed under the PSF License Agreement: see LICENSE.txt in this folder.\n',
  );
  console.log(`Python ${PYTHON_VERSION} (${arch}) is ready in ${out}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
