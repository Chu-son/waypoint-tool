import { describe, it, expect } from 'vitest';
import type { AppModeState } from './types/mode';
import { ja, type MessageKey } from './utils/i18n/messages/ja';
import { SHORTCUTS_BLOCK, readGeneratedBlock, renderShortcutTable } from './components/ui/modals/shortcutManual';

/**
 * 利用マニュアル（docs/manual）がアプリと食い違わないことを確かめる。
 * - 生成する部分（ショートカットの表）が最新か
 * - メニューやタブなど、利用者が目にする名前がマニュアルのどこかに書かれているか
 * - モードごとに 19 章に節があるか
 * - リンク・見出しへのリンク・画像が切れていないか、使われていない画像がないか
 */

const MANUAL = '../docs/manual/';
const pages = import.meta.glob('../docs/manual/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const otherDocs = import.meta.glob('../docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;
const images = Object.keys(import.meta.glob('../docs/manual/**/images/*.{png,jpg,jpeg,gif,svg}'));
const allDocs: Record<string, string> = { ...otherDocs, ...pages };

/** コードブロックと HTML コメントを除いた本文。 */
function prose(markdown: string): string {
  return markdown.replace(/^```[\s\S]*?^```/gm, '').replace(/<!--[\s\S]*?-->/g, '');
}

const manualText = Object.values(pages).map(prose).join('\n');

/** パスを正規化する（`a/b/../c` → `a/c`）。先頭の `..` は残す。 */
function normalize(file: string): string {
  const out: string[] = [];
  for (const part of file.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..' && out.length > 0 && out[out.length - 1] !== '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function resolve(from: string, target: string): string {
  return normalize(`${from.slice(0, from.lastIndexOf('/') + 1)}${target}`);
}

/** GitHub と同じ見出しのアンカー（小文字にし、記号を除き、空白を - に。重複には -1, -2 を付ける）。 */
function anchorsOf(markdown: string): Set<string> {
  const seen = new Map<string, number>();
  const anchors = new Set<string>();
  for (const [, heading] of prose(markdown).matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const text = heading
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*]*)\*\*/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    const slug = text
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
      .replace(/ /g, '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    anchors.add(count === 0 ? slug : `${slug}-${count}`);
  }
  return anchors;
}

/** 本文中のリンクと画像の参照先（外部の URL は除く）。 */
function linksOf(markdown: string): string[] {
  return [...prose(markdown).matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)]
    .map(([, target]) => target)
    .filter((target) => !/^[a-z]+:/i.test(target));
}

describe('docs/manual', () => {
  it('has the generated shortcut table up to date (`npm run docs:gen` rewrites it)', () => {
    const page = pages[`${MANUAL}18-shortcuts/README.md`];
    expect(readGeneratedBlock(page, SHORTCUTS_BLOCK)).toBe(renderShortcutTable());
  });

  it('has no broken links or anchors', () => {
    const broken: string[] = [];
    for (const [file, markdown] of Object.entries(pages)) {
      for (const link of linksOf(markdown)) {
        const [target, anchor] = link.split('#');
        const path = target === '' ? normalize(file) : resolve(file, decodeURI(target));
        const isImage = /\.(png|jpe?g|gif|svg)$/i.test(path);
        if (isImage ? !images.includes(path) : !(path in allDocs)) {
          broken.push(`${file}: ${link}`);
          continue;
        }
        if (anchor !== undefined && !anchorsOf(allDocs[path]).has(decodeURI(anchor))) {
          broken.push(`${file}: ${link} (no such heading)`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it('uses every image it holds', () => {
    const used = new Set(
      Object.entries(pages).flatMap(([file, markdown]) => linksOf(markdown).map((link) => resolve(file, link))),
    );
    expect(images.filter((image) => !used.has(image))).toEqual([]);
  });

  it('links every chapter from the table of contents', () => {
    const toc = pages[`${MANUAL}README.md`];
    const chapters = Object.keys(pages)
      .filter((file) => /^\.\.\/docs\/manual\/\d\d-[^/]+\/README\.md$/.test(file))
      .map((file) => file.slice(MANUAL.length));
    expect(chapters.filter((chapter) => !toc.includes(`](${chapter})`))).toEqual([]);
  });

  /** 表記のきまり（目次の「表記のきまり」）に外れた書き方と、その見分け方。 */
  const NOTATION: { rule: string; pattern: RegExp }[] = [
    { rule: 'キーは `Ctrl` + `S` のように書く', pattern: /(?<![\w`])(Ctrl|Shift|Alt)\+/ },
    {
      rule: 'キーの名前は `Esc` のようにコードで書く',
      pattern: /(?<![\w`])(Ctrl|Shift|Alt|Esc|Enter|Backspace|Delete|Tab|F2)(?![\w`])/,
    },
    { rule: '設定のタブは **設定 › 一般** のように書く', pattern: /→（設定の）/ },
    {
      rule: '注記は「> 」だけで書く（GitHub の [!NOTE] は使わない）',
      pattern: /\[!(NOTE|TIP|WARNING|CAUTION|IMPORTANT)\]/,
    },
    { rule: '並べるときの区切りは半角の「 / 」', pattern: /／/ },
    { rule: '「他の」ではなく「ほかの」と書く（画面の名前は除く）', pattern: /他の/ },
  ];

  /** 表記を確かめる本文。見出し、リンクの文言、太字（画面の名前）、インラインのコードを除く。 */
  function notationText(markdown: string): string {
    return prose(markdown)
      .replace(/^#{1,6} .*$/gm, '')
      .replace(/\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\*\*[^*]*\*\*/g, '')
      .replace(/`[^`]*`/g, '');
  }

  it('writes keys, settings paths, notes and lists the same way in every chapter', () => {
    const wrong = Object.entries(pages).flatMap(([file, markdown]) =>
      notationText(markdown)
        .split('\n')
        .flatMap((line, i) =>
          NOTATION.filter(({ pattern }) => pattern.test(line)).map(
            ({ rule }) => `${file}:${i + 1}: ${rule}: ${line.trim()}`,
          ),
        ),
    );
    expect(wrong).toEqual([]);
  });

  it('calls a chapter by its title when it links to the whole chapter', () => {
    const titles = Object.fromEntries(
      Object.entries(pages).map(([file, markdown]) => [file, /^# (.+)$/m.exec(markdown)?.[1] ?? '']),
    );
    const wrong = Object.entries(pages).flatMap(([file, markdown]) =>
      [...prose(markdown).matchAll(/(?<!!)\[([^\]]+)\]\((\.\.\/\d\d-[^/)]+\/README\.md)\)/g)]
        .filter(([, text, target]) => {
          const title = titles[resolve(file, target)];
          return text !== title && text !== title.replace(/（[^）]*）$/, '');
        })
        .map(([link, , target]) => `${file}: ${link} (title: ${titles[resolve(file, target)]})`),
    );
    expect(wrong).toEqual([]);
  });

  /** マニュアルに名前が出てこなくてよい項目と、その理由。 */
  const UNDOCUMENTED: Partial<Record<MessageKey, string>> = {
    'menu.view.fitShortcut': 'メニューの項目名ではなく、「マップに合わせる」の横に出す操作の説明',
    'menu.help.devtools': '不具合を調べる開発者向けの項目',
    'tree.menu.groupN': '複数を選んだときの言い方。項目は「グループ化」として書いている',
    'tree.menu.cutN': '複数を選んだときの言い方。項目は「切り取り」として書いている',
    'tree.menu.copyN': '複数を選んだときの言い方。項目は「コピー」として書いている',
    'tree.menu.duplicateN': '複数を選んだときの言い方。項目は「複製」として書いている',
    'tree.menu.deleteN': '複数を選んだときの言い方。項目は「削除」として書いている',
    'canvas.menu.noGroup': '「所属グループ全体を選択」が押せないときの添え書き',
  };

  /** 利用者が名前で探す UI。メニュー、設定のタブ、インポートの種類、描画ツール、右クリックメニュー。 */
  const LABEL_PREFIXES = [
    'menu.',
    'settings.tab.',
    'import.category.',
    'mapEdit.tool.',
    'mode.annotationTool.',
    'tree.menu.',
    'layers.menu.',
    'canvas.menu.',
  ];

  /** 文言のうち、いつも同じ部分。`{name}` より前だけを使い、末尾の括弧書きと「...」を除く。 */
  function fixedPart(label: string): string {
    return label
      .split('{')[0]
      .replace(/\s*[（(][^）)]*$/, '')
      .replace(/(\.\.\.|…)$/, '')
      .trim();
  }

  it('mentions every menu, settings tab, import kind, drawing tool and context menu item', () => {
    const missing = (Object.keys(ja) as MessageKey[])
      .filter((key) => LABEL_PREFIXES.some((prefix) => key.startsWith(prefix)) && !key.endsWith('.desc'))
      .filter((key) => !(key in UNDOCUMENTED))
      .filter((key) => {
        const label = fixedPart(ja[key]);
        return label.length > 1 && !manualText.includes(label);
      })
      .map((key) => `${key}: ${ja[key]}`);
    expect(missing).toEqual([]);
  });

  /** 19 章の節の見出し。ステータスバーに出る名前（計測はステータスバーに出ないのでツール名）。 */
  const MODE_HEADINGS: Record<AppModeState['mode'], string> = {
    select: ja['mode.select'],
    waypoint_add: ja['mode.addWaypoint'],
    generator_add: ja['mode.generatorAdd'],
    annotation_edit: fixedPart(ja['mode.annotationEdit']),
    custom_layer_edit: ja['mode.mapEdit'],
    export_region_edit: ja['mode.exportRegion'],
    generator_input_edit: ja['mode.generatorInputEdit'],
    element_paste: fixedPart(ja['mode.elementPaste']),
    measure: ja['shortcuts.action.measureTool'],
    geo_map_align: ja['mode.geoAlign'],
    map_clip_edit: ja['mode.mapClip'],
  };

  it('has a section for every mode in the modes chapter', () => {
    const headings = [...pages[`${MANUAL}19-modes-escape/README.md`].matchAll(/^### (.+)$/gm)].map(([, h]) => h);
    expect(Object.values(MODE_HEADINGS).filter((heading) => !headings.includes(heading))).toEqual([]);
  });
});
