import { ExportTargetItem } from '../types/store';
import { splitPathPattern } from './exportPathParts';
import type { Translate } from './i18n/translate';

/** What an export file is made from. Shown next to the file in the export tree (`exportSourceLabel`). */
export type ExportFileSource =
  | { kind: 'waypoints'; name: string }
  | { kind: 'mapShot' }
  | { kind: 'map'; name: string; format: 'PNG' | 'PGM' }
  | { kind: 'mapYaml'; name: string }
  | { kind: 'mapList' };

/** The label of a file's source in the current language. */
export function exportSourceLabel(source: ExportFileSource, t: Translate): string {
  switch (source.kind) {
    case 'waypoints':
      return t('exportSource.waypoints', { name: source.name });
    case 'mapShot':
      return t('exportSource.mapShot');
    case 'map':
      return t('exportSource.map', { name: source.name, format: source.format });
    case 'mapYaml':
      return t('exportSource.mapYaml', { name: source.name });
    case 'mapList':
      return t('exportSource.mapList');
  }
}

/** An id for a file's source that does not depend on the language: tells apart the files of one item. */
export function exportSourceId(source: ExportFileSource): string {
  switch (source.kind) {
    case 'waypoints':
    case 'mapYaml':
      return `${source.kind}:${source.name}`;
    case 'map':
      return `map:${source.name}:${source.format}`;
    default:
      return source.kind;
  }
}

export interface ExportVariableContext {
  now?: Date;
  projectName?: string;
  name?: string; // テンプレート名やマップ領域名
  setName?: string; // マップ出力に使うレイヤー表示セット名、またはウェイポイント出力に使う抑制セット名
}

/** `{{set}}` が指すもの: セットを指定しない項目（現在の表示・抑制で出力）の呼び名。 */
export const CURRENT_DISPLAY_SET_NAME = 'current';

/**
 * 相対パスを正規化し、先頭スラッシュの除去およびパストラバーサル（..）の排除を行う
 */
export function normalizeRelativePath(rawPath: string): string {
  if (!rawPath) return '';
  // スラッシュ・バックスラッシュをスラッシュに統一
  let normalized = rawPath.replace(/\\/g, '/');
  // 先頭のスラッシュを除去
  normalized = normalized.replace(/^\/+/, '');
  // 各セグメントから '..' を除去し、Windows で使えない名前を安全な形にする（sanitizePathSegment）
  const segments = normalized
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map(sanitizePathSegment);
  return segments.join('/');
}

/** Windows が予約しているデバイス名（拡張子が付いていても使えない）。 */
const WINDOWS_RESERVED_NAMES = /^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])$/i;

/**
 * フォルダ名・ファイル名の 1 つを、Windows でも Linux でも使える形にする。どちらの OS で作ったプロジェクトも、
 * もう一方で同じファイル名に書き出せるよう、OS に関係なく同じ規則にする。
 * - 禁止文字 (:*?"<>|) と制御文字は '_'
 * - 末尾のドット・空白は取る（Windows が黙って落とし、別の名前と衝突する）
 * - 予約名（CON, NUL, COM1 など。`nul.txt` のように拡張子付きも）は先頭に '_'
 */
export function sanitizePathSegment(segment: string): string {
  // eslint-disable-next-line no-control-regex
  let seg = segment.replace(/[:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '');
  if (!seg) return '_';
  if (WINDOWS_RESERVED_NAMES.test(seg.split('.')[0])) seg = `_${seg}`;
  return seg;
}

/**
 * ファイル名として使用できない危険な文字を置換
 */
export function sanitizeFilenamePart(part: string): string {
  // eslint-disable-next-line no-control-regex
  return part.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
}

/**
 * 2桁ゼロ埋めヘルパー
 */
function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

/**
 * パターン文字列内の変数（{{yyyymmdd}}, {{project_name}}, {{name}} 等）を展開
 */
export function resolveExportPattern(pattern: string, context: ExportVariableContext): string {
  if (!pattern) return '';
  const now = context.now || new Date();
  const year = now.getFullYear().toString();
  const month = pad2(now.getMonth() + 1);
  const day = pad2(now.getDate());
  const hours = pad2(now.getHours());
  const minutes = pad2(now.getMinutes());
  const seconds = pad2(now.getSeconds());

  const yyyymmdd_hhmmss = `${year}${month}${day}_${hours}${minutes}${seconds}`;
  const yyyymmdd = `${year}${month}${day}`;
  const hhmmss = `${hours}${minutes}${seconds}`;
  const dateStr = `${year}-${month}-${day}`;
  const timeStr = `${hours}-${minutes}-${seconds}`;

  const projectName = sanitizeFilenamePart(context.projectName || 'untitled');
  const name = context.name ? sanitizeFilenamePart(context.name) : '';

  let result = pattern;

  // 1. 複合変数の置換 (大文字小文字不問)
  result = result.replace(/\{\{yyyymmdd_hhmmss\}\}/gi, yyyymmdd_hhmmss);
  result = result.replace(/\{\{yyyymmdd\}\}/gi, yyyymmdd);
  result = result.replace(/\{\{hhmmss\}\}/gi, hhmmss);
  result = result.replace(/\{\{date\}\}/gi, dateStr);
  result = result.replace(/\{\{time\}\}/gi, timeStr);

  // 2. 明示的エイリアスの置換 (大文字小文字不問)
  result = result.replace(/\{\{year\}\}/gi, year);
  result = result.replace(/\{\{month\}\}/gi, month);
  result = result.replace(/\{\{day\}\}/gi, day);
  result = result.replace(/\{\{hour\}\}/gi, hours);
  result = result.replace(/\{\{minute\}\}/gi, minutes);
  result = result.replace(/\{\{min\}\}/gi, minutes);
  result = result.replace(/\{\{second\}\}/gi, seconds);
  result = result.replace(/\{\{sec\}\}/gi, seconds);

  // 3. 単一変数の置換 (月 MM と 分 mm は大文字小文字を厳格に区別)
  result = result.replace(/\{\{MM\}\}/g, month); // 大文字MM = 月 (Month: 01-12)
  result = result.replace(/\{\{mm\}\}/g, minutes); // 小文字mm = 分 (Minute: 00-59)
  result = result.replace(/\{\{yyyy\}\}/gi, year); // 年 (4桁)
  result = result.replace(/\{\{dd\}\}/gi, day); // 日 (01-31)
  result = result.replace(/\{\{hh\}\}/gi, hours); // 時 (00-23)
  result = result.replace(/\{\{ss\}\}/gi, seconds); // 秒 (00-59)

  // 4. プロジェクト名・名称コンテキストの置換
  result = result.replace(/\{\{project_name\}\}/gi, projectName);
  result = result.replace(/\{\{projectName\}\}/gi, projectName);
  result = result.replace(/\{\{name\}\}/gi, name);
  result = result.replace(/\{\{set\}\}/gi, sanitizeFilenamePart(context.setName || CURRENT_DISPLAY_SET_NAME));

  return normalizeRelativePath(result);
}

export interface TreeFileNode {
  type: 'file';
  name: string;
  relativePath: string;
  fullPath: string;
  item: ExportTargetItem;
  source: ExportFileSource;
  isPairSecondary?: boolean; // ROS Standard の .yaml や ウェイポイントの .png など
}

export interface TreeDirectoryNode {
  type: 'directory';
  name: string;
  relativePath: string;
  /**
   * The unexpanded folder patterns that write this folder (e.g. `waypoints/{{YYYYMMDD}}` for
   * `waypoints/20261203`), in the order first met. Several when different patterns expand to the same name.
   */
  directoryPatterns: string[];
  children: (TreeDirectoryNode | TreeFileNode)[];
}

export interface ResolvedExportFile {
  item: ExportTargetItem;
  relativePath: string;
  fullPath: string;
  fileName: string;
  source: ExportFileSource;
  isPairSecondary?: boolean;
  /** The folder of the file as the item's path pattern writes it, before variables are expanded. */
  directoryPattern: string;
}

/**
 * アイテム一覧を展開し、出力予定の全ファイルパス一覧を生成
 */
export function resolveExportFiles(
  items: ExportTargetItem[],
  context: {
    now: Date;
    projectName: string;
    rootDir: string;
    availableRegions: { id: string; name: string }[];
    /** Layer visibility sets that map items can name; `{{set}}` in a map path becomes the item's set name. */
    availableVisibilitySets?: { id: string; name: string }[];
    /** Waypoint suppression sets that waypoint items can name; `{{set}}` in a waypoint path becomes the set name. */
    availableSuppressionSets?: { id: string; name: string }[];
    templates: { id: string; name: string; extension: string }[];
    defaultFormats: { id: string; name: string; extension: string }[];
  },
): ResolvedExportFile[] {
  const result: ResolvedExportFile[] = [];
  const normalizedRoot = context.rootDir.replace(/\\/g, '/').replace(/\/+$/, '');
  const setNameOf = (item: ExportTargetItem) =>
    context.availableVisibilitySets?.find((s) => s.id === item.visibilitySetId)?.name;
  const suppressionSetNameOf = (item: ExportTargetItem) =>
    context.availableSuppressionSets?.find((s) => s.id === item.suppressionSetId)?.name;

  for (const item of items) {
    if (item.type === 'map_all_regions') {
      // 全マップ領域を展開（領域が存在しない場合は出力対象外）
      const regionsToExport = context.availableRegions;
      if (regionsToExport.length === 0) {
        continue;
      }

      for (const reg of regionsToExport) {
        // パターン内に {{name}} がない場合は自動的に付加
        let pattern = item.relativePathPattern;
        if (!/\{\{name\}\}/i.test(pattern)) {
          const lastSlash = Math.max(pattern.lastIndexOf('/'), pattern.lastIndexOf('\\'));
          if (lastSlash > -1) {
            pattern = `${pattern.substring(0, lastSlash)}/{{name}}_${pattern.substring(lastSlash + 1)}`;
          } else {
            pattern = `{{name}}_${pattern}`;
          }
        }

        const resolvedRelPath = resolveExportPattern(pattern, {
          now: context.now,
          projectName: context.projectName,
          name: reg.name,
          setName: setNameOf(item),
        });

        pushMapFiles(item, reg.name, resolvedRelPath, splitPathPattern(pattern).directory);
      }
    } else if (item.type === 'map_region') {
      const reg = context.availableRegions.find((r) => r.id === item.sourceId);
      if (!reg) {
        continue;
      }
      const resolvedRelPath = resolveExportPattern(item.relativePathPattern, {
        now: context.now,
        projectName: context.projectName,
        name: reg.name,
        setName: setNameOf(item),
      });
      pushMapFiles(item, reg.name, resolvedRelPath, splitPathPattern(item.relativePathPattern).directory);
    } else {
      // ウェイポイント出力
      let tmplName = 'Waypoints';
      let tmplExt = 'yaml';
      if (item.type === 'waypoint_template') {
        const t = context.templates.find((x) => x.id === item.sourceId);
        if (t) {
          tmplName = t.name;
          tmplExt = t.extension;
        }
      } else {
        const f = context.defaultFormats.find((x) => x.id === item.sourceId);
        if (f) {
          tmplName = f.name;
          tmplExt = f.extension;
        }
      }

      const resolved = resolveExportPattern(item.relativePathPattern, {
        now: context.now,
        projectName: context.projectName,
        name: tmplName,
        setName: suppressionSetNameOf(item),
      });

      // The file without and with its extension. Items saved before the split keep an extension written at
      // the end of their path, and get the format's only when there is none.
      let base: string;
      let relativePath: string;
      if (item.extensionMode === 'format') {
        base = resolved;
        relativePath = `${resolved}.${tmplExt}`;
      } else if (item.extensionMode === 'custom') {
        const ext = sanitizeFilenamePart(item.customExtension ?? '');
        base = resolved;
        relativePath = ext ? `${resolved}.${ext}` : resolved;
      } else {
        relativePath = /\.[a-zA-Z0-9]+$/.test(resolved) ? resolved : `${resolved}.${tmplExt}`;
        base = relativePath.replace(/\.[a-zA-Z0-9]+$/, '');
      }

      const directoryPattern = splitPathPattern(item.relativePathPattern).directory;
      pushFile(item, relativePath, { kind: 'waypoints', name: tmplName }, directoryPattern);
      if (item.includeMapImage) {
        pushFile(item, `${base}.png`, { kind: 'mapShot' }, directoryPattern, true);
      }
    }
  }

  return result;

  function pushFile(
    item: ExportTargetItem,
    relativePath: string,
    source: ExportFileSource,
    directoryPattern: string,
    isPairSecondary?: boolean,
  ) {
    result.push({
      item,
      relativePath,
      fullPath: normalizedRoot ? `${normalizedRoot}/${relativePath}` : relativePath,
      fileName: relativePath.split('/').pop() || relativePath,
      source,
      directoryPattern,
      ...(isPairSecondary ? { isPairSecondary } : {}),
    });
  }

  /** The map file (and the ROS yaml next to it) of one region. */
  function pushMapFiles(item: ExportTargetItem, regionName: string, resolved: string, directoryPattern: string) {
    // Items saved before the split may end their path in a map extension, which the format replaces.
    const base = item.extensionMode ? resolved : resolved.replace(/\.(pgm|png|yaml)$/i, '');
    const isPng = item.mapFormat === 'png_only';
    pushFile(
      item,
      `${base}.${isPng ? 'png' : 'pgm'}`,
      { kind: 'map', name: regionName, format: isPng ? 'PNG' : 'PGM' },
      directoryPattern,
    );
    if (item.mapFormat === 'ros_standard') {
      pushFile(item, `${base}.yaml`, { kind: 'mapYaml', name: regionName }, directoryPattern, true);
    }
  }
}

/**
 * Output paths that more than one file would be written to (compared without regard to case, since
 * Windows file names are). The later file would silently replace the earlier one.
 */
export function findDuplicateOutputPaths(files: ResolvedExportFile[]): string[] {
  const seen = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const file of files) {
    const key = file.fullPath.toLowerCase();
    const first = seen.get(key);
    if (first === undefined) seen.set(key, file.fullPath);
    else duplicates.add(first);
  }
  return [...duplicates];
}

export interface ResolvedMapList {
  /** The list file as it appears in the output tree (a pair-secondary entry of the first item that writes to it). */
  file: ResolvedExportFile;
  /** Names to list, in output order, without duplicates: the `.yaml` of ROS standard maps, the `.png` of image-only maps. */
  entries: string[];
  /** Items writing into the same list disagree on how to treat an existing file, so the export cannot decide. */
  hasConflictingModes: boolean;
  /** Keep the existing lines and add only what is missing (otherwise the profile's conflict resolution applies). */
  append: boolean;
}

const dirOf = (path: string) => path.substring(0, Math.max(path.lastIndexOf('/'), 0));
const joinDir = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);

/**
 * Groups the maps that enabled items write into one list file per directory and list name, so maps of several
 * items (or sets) that share a folder end up in a single list. Case is ignored, as for file names on Windows.
 */
export function resolveMapListFiles(files: ResolvedExportFile[]): ResolvedMapList[] {
  const lists = new Map<string, ResolvedMapList>();

  for (const file of files) {
    const { item } = file;
    if (!item.enabled || !item.type.startsWith('map') || file.isPairSecondary || !item.mapList) continue;

    const listName = normalizeRelativePath(item.mapList.fileName).split('/').pop();
    if (!listName) continue;

    const relativePath = joinDir(dirOf(file.relativePath), listName);
    const key = joinDir(dirOf(file.fullPath), listName).toLowerCase();
    const mapName = item.mapFormat === 'png_only' ? file.fileName : file.fileName.replace(/\.pgm$/i, '.yaml');
    const append = item.mapList.existing === 'append';

    const existing = lists.get(key);
    if (!existing) {
      lists.set(key, {
        file: {
          item,
          relativePath,
          fullPath: joinDir(dirOf(file.fullPath), listName),
          fileName: listName,
          source: { kind: 'mapList' },
          isPairSecondary: true,
          directoryPattern: file.directoryPattern,
        },
        entries: [mapName],
        hasConflictingModes: false,
        append,
      });
      continue;
    }
    if (existing.append !== append) existing.hasConflictingModes = true;
    if (!existing.entries.includes(mapName)) existing.entries.push(mapName);
  }

  return [...lists.values()];
}

/**
 * ResolvedExportFile 一覧からディレクトリツリーを構築
 */
/** A folder pattern's segments, dropped the same way `normalizeRelativePath` drops them from a written path. */
const directoryPatternSegments = (pattern: string) =>
  pattern.split(/[\\/]/).filter((seg) => seg && seg !== '.' && seg !== '..');

export function buildExportTreePreview(files: ResolvedExportFile[]): (TreeDirectoryNode | TreeFileNode)[] {
  const rootNodes: (TreeDirectoryNode | TreeFileNode)[] = [];

  for (const file of files) {
    const parts = file.relativePath.split('/');
    if (parts.length === 1) {
      rootNodes.push({
        type: 'file',
        name: parts[0],
        relativePath: file.relativePath,
        fullPath: file.fullPath,
        item: file.item,
        source: file.source,
        isPairSecondary: file.isPairSecondary,
      });
      continue;
    }

    let currentChildren = rootNodes;
    let currentRelPath = '';
    // The unexpanded segments of the file's folder, when they line up one to one with the written ones (a
    // variable that expands to nothing drops a segment; such a file names no pattern for its folders).
    const patternSegments = directoryPatternSegments(file.directoryPattern);
    const alignedPatterns = patternSegments.length === parts.length - 1 ? patternSegments : null;

    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      currentRelPath = currentRelPath ? `${currentRelPath}/${part}` : part;

      let dirNode = currentChildren.find((n): n is TreeDirectoryNode => n.type === 'directory' && n.name === part);

      if (!dirNode) {
        dirNode = {
          type: 'directory',
          name: part,
          relativePath: currentRelPath,
          directoryPatterns: [],
          children: [],
        };
        currentChildren.push(dirNode);
      }
      if (alignedPatterns) {
        const pattern = alignedPatterns.slice(0, i + 1).join('/');
        if (!dirNode.directoryPatterns.includes(pattern)) dirNode.directoryPatterns.push(pattern);
      }

      currentChildren = dirNode.children;
    }

    const fileName = parts[parts.length - 1];
    currentChildren.push({
      type: 'file',
      name: fileName,
      relativePath: file.relativePath,
      fullPath: file.fullPath,
      item: file.item,
      source: file.source,
      isPairSecondary: file.isPairSecondary,
    });
  }

  return rootNodes;
}
