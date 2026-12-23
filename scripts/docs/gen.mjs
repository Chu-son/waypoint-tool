// マニュアルのうち、アプリの定義から作る部分（今は 18 章のショートカットの表）を書き直す。
//   npm run docs:gen            書き直す
//   npm run docs:gen -- --check 書き直しが要るなら一覧を出して 1 で終わる（ファイルは変えない）
// 表の作り方は src/components/ui/modals/shortcutManual.ts にある。TypeScript なので Vite で読み込む。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const check = process.argv.includes('--check');

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const gen = await server.ssrLoadModule('/src/components/ui/modals/shortcutManual.ts');
  const targets = [
    {
      file: path.join(ROOT, 'docs/manual/18-shortcuts/README.md'),
      block: gen.SHORTCUTS_BLOCK,
      body: gen.renderShortcutTable(),
    },
  ];

  const stale = [];
  for (const { file, block, body } of targets) {
    const current = fs.readFileSync(file, 'utf8');
    const next = gen.replaceGeneratedBlock(current, block, body);
    if (next === current) continue;
    stale.push(path.relative(ROOT, file));
    if (!check) fs.writeFileSync(file, next);
  }

  if (stale.length === 0) {
    console.log('docs:gen: up to date');
  } else if (check) {
    console.error(`docs:gen: out of date (run \`npm run docs:gen\`):\n  ${stale.join('\n  ')}`);
    process.exitCode = 1;
  } else {
    console.log(`docs:gen: updated\n  ${stale.join('\n  ')}`);
  }
} finally {
  await server.close();
}
