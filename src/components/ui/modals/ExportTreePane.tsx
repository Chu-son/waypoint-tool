import { memo, useEffect, useRef, useState } from 'react';
import { useClickOutside } from '../../../hooks/useClickOutside';
import {
  AlertTriangle,
  FileText,
  FolderInput,
  FolderOpen,
  Folder,
  Image as ImageIcon,
  Map as MapIcon,
  RefreshCw,
} from 'lucide-react';
import type { ExportItemAlert } from './exportItemAlerts';
import { Button } from '../common/Button';
import { Checkbox } from '../common/Checkbox';
import { cn } from '../../../utils/cn';
import { exportSourceId, exportSourceLabel } from '../../../utils/exportTemplateEngine';
import type { TreeDirectoryNode, TreeFileNode } from '../../../utils/exportTemplateEngine';
import { formatSessionTimestamp } from '../../../utils/exportPackage';
import type { ExportTargetType } from '../../../types/store';
import { useT } from '../../../hooks/useT';
import type { MessageKey } from '../../../utils/i18n/messages/ja';

interface ExportTreePaneProps {
  treeNodes: (TreeDirectoryNode | TreeFileNode)[];
  hasItems: boolean;
  allEnabled: boolean;
  selectedItemId: string | null;
  conflictFiles: Set<string>;
  /** Shown on the main row of each item that has one. */
  itemAlerts: Map<string, ExportItemAlert>;
  sessionDate: Date;
  onSelectItem: (id: string) => void;
  onToggleItemEnabled: (id: string, enabled: boolean) => void;
  onToggleAllEnabled: () => void;
  onRefreshSessionDate: () => void;
  onAddItem: (type: ExportTargetType) => void;
  hasSelectedItem: boolean;
  /** Puts the selected item's file in the folder written by the given unexpanded pattern. */
  onSetSelectedItemFolder: (directoryPattern: string) => void;
}

/** The left pane of the export dialog: the files the profile writes, as a folder tree, and the add buttons. */
export const ExportTreePane = memo(function ExportTreePane({
  treeNodes,
  hasItems,
  allEnabled,
  selectedItemId,
  conflictFiles,
  itemAlerts,
  sessionDate,
  onSelectItem,
  onToggleItemEnabled,
  onToggleAllEnabled,
  onRefreshSessionDate,
  onAddItem,
  hasSelectedItem,
  onSetSelectedItemFolder,
}: ExportTreePaneProps) {
  const t = useT();
  return (
    <div className="w-1/2 border-r border-border-base flex flex-col">
      <div className="p-3 border-b border-border-base flex items-center justify-between bg-surface-group-head">
        <span className="text-caption font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
          <FolderOpen className="size-icon-sm" />
          {t('export.tree.title')}
        </span>
        <div className="flex items-center gap-1">
          <span className="text-caption font-mono text-text-muted" title={t('export.tree.sessionHelp')}>
            {t('export.tree.sessionTime', { time: formatSessionTimestamp(sessionDate) })}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-6 w-6"
            aria-label={t('export.tree.refreshTime')}
            title={t('export.tree.refreshTime')}
            onClick={onRefreshSessionDate}
          >
            <RefreshCw className="size-icon-sm" />
          </Button>
          <Button variant="ghost" size="xs" className="h-6 text-caption px-1.5" onClick={onToggleAllEnabled}>
            {allEnabled ? t('common.deselectAll') : t('common.selectAll')}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1 text-label">
        {!hasItems ? (
          <div className="p-6 text-center text-text-muted/60 text-label">{t('export.tree.empty')}</div>
        ) : (
          <TreeNodes
            nodes={treeNodes}
            depth={0}
            selectedItemId={selectedItemId}
            conflictFiles={conflictFiles}
            itemAlerts={itemAlerts}
            hasSelectedItem={hasSelectedItem}
            onSelectItem={onSelectItem}
            onToggleItemEnabled={onToggleItemEnabled}
            onSetSelectedItemFolder={onSetSelectedItemFolder}
          />
        )}
      </div>

      <div className="p-2.5 border-t border-border-base bg-surface-group-head flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onAddItem('waypoint_default')}
          className="flex-1 text-label h-7 flex items-center justify-center gap-1"
        >
          <FileText className="size-icon-sm text-primary-text" />
          {t('export.tree.addWaypoint')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onAddItem('map_all_regions')}
          className="flex-1 text-label h-7 flex items-center justify-center gap-1"
        >
          <MapIcon className="size-icon-sm text-accent-generator" />
          {t('export.tree.addMap')}
        </Button>
      </div>
    </div>
  );
});

interface TreeNodesProps {
  nodes: (TreeDirectoryNode | TreeFileNode)[];
  depth: number;
  selectedItemId: string | null;
  conflictFiles: Set<string>;
  itemAlerts: Map<string, ExportItemAlert>;
  hasSelectedItem: boolean;
  onSelectItem: (id: string) => void;
  onToggleItemEnabled: (id: string, enabled: boolean) => void;
  onSetSelectedItemFolder: (directoryPattern: string) => void;
}

interface FolderRowProps {
  depth: number;
  name: string;
  directoryPatterns: string[];
  canSet: boolean;
  onSetSelectedItemFolder: (directoryPattern: string) => void;
}

/**
 * A folder of the tree, with a button that makes it the selected item's folder: the item gets the folder's
 * pattern with its variables (`{{YYYYMMDD}}`), not the name it expands to today. When different patterns
 * expand to this folder, the button lists them to choose from.
 */
function FolderRow({ depth, name, directoryPatterns, canSet, onSetSelectedItemFolder }: FolderRowProps) {
  const t = useT();
  const [choosing, setChoosing] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useClickOutside(menuRef, () => setChoosing(false), choosing);

  // Escape closes the open menu only. Caught before it reaches the window listener of the dialog
  // (`Modal`), which would close the whole dialog and drop its unsaved edits.
  useEffect(() => {
    if (!choosing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setChoosing(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [choosing]);

  const apply = (pattern: string) => {
    setChoosing(false);
    onSetSelectedItemFolder(pattern);
  };

  return (
    <div
      className="group relative flex items-center gap-1.5 py-1 px-2 rounded-row hover:bg-surface-hover text-text-muted select-none"
      style={{ paddingLeft: `${depth * 16 + 8}px` }}
    >
      <Folder className="size-icon-sm text-primary-text/80" />
      <span className="font-semibold text-text-base">{name}/</span>
      {directoryPatterns.length > 0 && (
        <div ref={menuRef} className="ml-auto">
          <Button
            variant="ghost"
            size="icon-sm"
            className="h-5 w-5 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            aria-label={t('export.tree.setFolder', { folder: name })}
            title={
              canSet
                ? t('export.tree.setFolderHelp', { patterns: directoryPatterns.join(' / ') })
                : t('export.tree.setFolderDisabled')
            }
            disabled={!canSet}
            onClick={(e) => {
              e.stopPropagation();
              if (directoryPatterns.length === 1) apply(directoryPatterns[0]);
              else setChoosing((open) => !open);
            }}
          >
            <FolderInput className="size-icon-sm" />
          </Button>
          {choosing && (
            <div
              role="menu"
              aria-label={t('export.tree.folderPatterns', { folder: name })}
              className="absolute right-0 top-full z-10 mt-1 min-w-48 rounded-control border border-border-base bg-surface-panel py-1 shadow-lg"
            >
              {directoryPatterns.map((pattern) => (
                <button
                  key={pattern}
                  type="button"
                  role="menuitem"
                  onClick={(e) => {
                    e.stopPropagation();
                    apply(pattern);
                  }}
                  className="block w-full px-3 py-1 text-left font-mono text-caption text-text-base hover:bg-primary-base/15"
                >
                  {pattern}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A row's key follows the item and the kind of file it is, not its path, so editing an item's path pattern
 * updates its rows instead of mounting new ones. Map lists are the exception: one item can write several
 * (one per folder), and a list can collect the maps of several items, so they are keyed by their path.
 */
const fileKey = (node: TreeFileNode) =>
  node.source.kind === 'mapList' ? `list:${node.relativePath}` : `${node.item.id}:${exportSourceId(node.source)}`;

function TreeNodes({ nodes, depth, ...rowProps }: TreeNodesProps) {
  const t = useT();
  return nodes.map((node) =>
    node.type === 'directory' ? (
      <div key={`dir:${node.relativePath}`} className="space-y-0.5">
        <FolderRow
          depth={depth}
          name={node.name}
          directoryPatterns={node.directoryPatterns}
          canSet={rowProps.hasSelectedItem}
          onSetSelectedItemFolder={rowProps.onSetSelectedItemFolder}
        />
        <div>
          <TreeNodes nodes={node.children} depth={depth + 1} {...rowProps} />
        </div>
      </div>
    ) : (
      <TreeFileRow
        key={fileKey(node)}
        depth={depth}
        itemId={node.item.id}
        enabled={node.item.enabled}
        name={node.name}
        fullPath={node.fullPath}
        sourceLabel={exportSourceLabel(node.source, t)}
        isPairSecondary={!!node.isPairSecondary}
        isSelected={rowProps.selectedItemId === node.item.id}
        isConflict={rowProps.conflictFiles.has(node.fullPath)}
        alertLevel={node.isPairSecondary ? undefined : rowProps.itemAlerts.get(node.item.id)?.level}
        alertMessage={node.isPairSecondary ? undefined : rowProps.itemAlerts.get(node.item.id)?.message}
        onSelectItem={rowProps.onSelectItem}
        onToggleItemEnabled={rowProps.onToggleItemEnabled}
      />
    ),
  );
}

interface TreeFileRowProps {
  depth: number;
  itemId: string;
  enabled: boolean;
  name: string;
  fullPath: string;
  sourceLabel: string;
  isPairSecondary: boolean;
  isSelected: boolean;
  isConflict: boolean;
  alertLevel: ExportItemAlert['level'] | undefined;
  alertMessage: MessageKey | undefined;
  onSelectItem: (id: string) => void;
  onToggleItemEnabled: (id: string, enabled: boolean) => void;
}

/** Takes plain values only, so a row whose file is unchanged is not redrawn when the tree is rebuilt. */
const TreeFileRow = memo(function TreeFileRow({
  depth,
  itemId,
  enabled,
  name,
  fullPath,
  sourceLabel,
  isPairSecondary,
  isSelected,
  isConflict,
  alertLevel,
  alertMessage,
  onSelectItem,
  onToggleItemEnabled,
}: TreeFileRowProps) {
  const t = useT();
  return (
    <div
      onClick={() => onSelectItem(itemId)}
      className={cn(
        'flex items-center justify-between py-1 px-2 rounded-control cursor-pointer transition-colors select-none group',
        isSelected
          ? 'bg-primary-base/15 text-primary-text font-semibold border border-primary-base/30'
          : 'hover:bg-surface-hover text-text-base border border-transparent',
      )}
      style={{ paddingLeft: `${depth * 16 + 8}px` }}
    >
      <div className="flex items-center gap-2 overflow-hidden">
        {!isPairSecondary ? (
          <Checkbox
            checked={enabled}
            onChange={(e) => {
              e.stopPropagation();
              onToggleItemEnabled(itemId, e.target.checked);
            }}
          />
        ) : (
          <div className="w-4" />
        )}

        {name.endsWith('.png') ? (
          <ImageIcon className="size-icon-sm text-text-muted shrink-0" />
        ) : name.endsWith('.pgm') ? (
          <MapIcon className="size-icon-sm text-accent-generator shrink-0" />
        ) : (
          <FileText className="size-icon-sm text-primary-text shrink-0" />
        )}

        <span className="font-mono text-caption truncate" title={fullPath}>
          {name}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 ml-2">
        {alertMessage && (
          <span role="img" aria-label={t(alertMessage)} title={t(alertMessage)} className="flex">
            <AlertTriangle
              className={`size-icon-sm ${alertLevel === 'error' ? 'text-text-danger' : 'text-status-warning'}`}
            />
          </span>
        )}
        {isConflict && (
          <span className="text-caption px-1.5 py-0.2 rounded-control bg-status-warning/20 text-status-warning font-bold">
            {t('export.tree.exists')}
          </span>
        )}
        <span className="text-caption text-text-muted font-normal">{sourceLabel}</span>
      </div>
    </div>
  );
});
