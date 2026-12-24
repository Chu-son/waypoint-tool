import { Braces, FileCode, FolderInput, Map as MapIcon, MapPin, Puzzle, type LucideIcon } from 'lucide-react';
import type { ImportCategory } from '../../../../types/modal';

export interface ImportCategoryInfo {
  id: ImportCategory;
  icon: LucideIcon;
}

/**
 * インポートの入口に並べる、取り込める対象の種類。
 * 名前と説明は辞書の `import.category.<id>` と `import.category.<id>.desc` から引く。
 */
export const IMPORT_CATEGORIES: readonly ImportCategoryInfo[] = [
  { id: 'waypoints', icon: MapPin },
  { id: 'project', icon: FolderInput },
  { id: 'optionSchema', icon: Braces },
  { id: 'template', icon: FileCode },
  { id: 'map', icon: MapIcon },
  { id: 'plugins', icon: Puzzle },
];
