// Runs the bundled plugins for screenshot mode, as Tauri's `run_plugin` does (src-tauri/src/plugins/runner.rs):
// the plugin's executable reads the context as JSON on stdin and writes its output as JSON on stdout. The
// app posts to RUN_PLUGIN_PATH (src/api/docs/index.ts); only the capture script's dev server answers it.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const RUN_PLUGIN_PATH = '/__docs/run-plugin';

/** Written by the SDK in place of an output too large for stdout: the file holding it. */
const PAYLOAD_FILE_REF_KEY = '__wpt_payload_ref__';

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

/** Runs `python_sdk/<pluginId>` on `context` and resolves to its output. */
export function runPlugin(sdkDir, pluginId, context) {
  if (!/^[A-Za-z0-9_-]+$/.test(pluginId)) throw new Error(`Not a bundled plugin: ${pluginId}`);
  const dir = path.join(sdkDir, pluginId);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  if (manifest.type !== 'python') throw new Error(`Screenshot mode runs Python plugins only: ${pluginId}`);

  return new Promise((resolve, reject) => {
    // 本体（src-tauri/src/process.rs の python_command）と同じく、標準入出力を UTF-8 にする。
    const env = { ...process.env, PYTHONPATH: sdkDir, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
    delete env.PYTHONHOME;
    // Windows の python.org 版には python3.exe が無い。
    const python = process.platform === 'win32' ? 'python' : 'python3';
    const child = spawn(python, [manifest.executable], { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(stderr || `exited with ${code}`));
      try {
        const output = JSON.parse(stdout.trim());
        const ref = output?.[PAYLOAD_FILE_REF_KEY];
        if (typeof ref !== 'string') return resolve(output);
        const offloaded = JSON.parse(fs.readFileSync(ref, 'utf8'));
        fs.rmSync(ref, { force: true });
        resolve(offloaded);
      } catch (e) {
        reject(new Error(`Failed to parse plugin output as JSON: ${e.message}\n${stdout.slice(0, 1024)}`));
      }
    });
    child.stdin.end(JSON.stringify(context));
  });
}

/** A Vite plugin answering RUN_PLUGIN_PATH with `{ result }` or `{ error }`. */
export function pluginRunnerMiddleware(sdkDir) {
  return {
    name: 'docs-plugin-runner',
    configureServer(server) {
      server.middlewares.use(RUN_PLUGIN_PATH, async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        try {
          if (req.method !== 'POST') throw new Error('POST only');
          const { plugin, context } = JSON.parse(await readBody(req));
          res.end(JSON.stringify({ result: await runPlugin(sdkDir, plugin, context) }));
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
        }
      });
    },
  };
}
