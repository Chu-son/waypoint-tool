import { DEFAULT_EXPORT_FORMATS, DEFAULT_MAP_OPACITY } from './projectMigration';
import { DefaultExportFormat, PluginSetting } from '../../types/store';
import { VALID_DARK_THEME_PRESET_IDS } from '../../utils/themePresets';
import { isDesignStyleId } from '../../utils/design/resolveDesign';
import { DEFAULT_DESIGN_STYLE, type DesignStyleId } from '../../utils/design/types';
import { DEFAULT_UI_SCALE, normalizeUiScale } from '../../utils/design/uiScale';
import { DEFAULT_LANGUAGE_SETTING, normalizeLanguageSetting, type LanguageSetting } from '../../utils/i18n/language';
import type { DockLayout } from '../../types/ui';
import {
  clampLineWidth,
  DEFAULT_MAP_EDIT_LINE_WIDTH,
  DEFAULT_MAP_EDIT_SUB_TOOL,
  isMapEditSubTool,
} from '../../utils/mapEditTools';
import { createDefaultDockLayout, dockLayoutFromLegacy, normalizeDockLayout } from '../../utils/dockLayout';
import {
  isAttributeCardDensity,
  isAttributeCardTarget,
  type AttributeCardDensity,
  type AttributeCardTarget,
} from '../slices/attributeCardSlice';
import { DEFAULT_ZOOM_REFERENCE_RESOLUTION, isValidZoomReferenceResolution } from '../../utils/zoomPercent';

export const STORAGE_VERSION = 5;

/** Settings keys written before the dock layout existed; they are read once to derive `dockLayout`. */
const PRE_DOCK_KEYS = [
  'panelLayout',
  'leftPanelActiveTab',
  'rightPanelActiveTab',
  'leftPanelWidth',
  'rightPanelWidth',
  'leftPanelViewMode',
  'rightPanelViewMode',
] as const;

export interface PersistedStorageState {
  defaultMapOpacity?: number;
  lastDirectory?: string | null;
  recentProjects?: any[];
  enableSnapping?: boolean;
  exportTemplates?: any[];
  defaultExportFormats?: DefaultExportFormat[];
  indexStartIndex?: 0 | 1;
  exportIntegersAsFloat?: boolean;
  showPaths?: boolean;
  showGrid?: boolean;
  showFootprints?: boolean;
  highlightExcludedWaypoints?: boolean;
  allowSelectingSuppressed?: boolean;
  pluginSettings?: PluginSetting[];
  globalPythonPath?: string | null;
  decimalPrecision?: number;
  enableBlendCache?: boolean;
  themeMode?: 'dark' | 'light';
  themePreset?: string;
  designStyle?: DesignStyleId;
  uiScale?: number;
  language?: LanguageSetting;
  showProperties?: boolean;
  attributeCardTarget?: AttributeCardTarget;
  attributeCardDensity?: AttributeCardDensity;
  zoomReferenceResolution?: number;
  mapEditFillValue?: number;
  mapEditBrushSize?: number;
  mapEditLineWidth?: number;
  mapEditSubTool?: string;
  dockLayout?: DockLayout;
  autoFocusInspector?: boolean;
  collapsedInspectorGroups?: string[];
  [key: string]: any;
}

export const DEFAULT_STORAGE_STATE: PersistedStorageState = {
  defaultMapOpacity: DEFAULT_MAP_OPACITY,
  lastDirectory: null,
  recentProjects: [],
  enableSnapping: true,
  exportTemplates: [],
  defaultExportFormats: DEFAULT_EXPORT_FORMATS,
  indexStartIndex: 0,
  exportIntegersAsFloat: true,
  showPaths: true,
  showGrid: true,
  showFootprints: true,
  highlightExcludedWaypoints: false,
  allowSelectingSuppressed: true,
  pluginSettings: [],
  globalPythonPath: null,
  decimalPrecision: 6,
  enableBlendCache: true,
  themeMode: 'light',
  themePreset: 'default',
  designStyle: DEFAULT_DESIGN_STYLE,
  uiScale: DEFAULT_UI_SCALE,
  language: DEFAULT_LANGUAGE_SETTING,
  showProperties: true,
  attributeCardTarget: 'all',
  attributeCardDensity: 'auto',
  zoomReferenceResolution: DEFAULT_ZOOM_REFERENCE_RESOLUTION,
  mapEditFillValue: 0,
  mapEditBrushSize: 10,
  mapEditLineWidth: DEFAULT_MAP_EDIT_LINE_WIDTH,
  mapEditSubTool: DEFAULT_MAP_EDIT_SUB_TOOL,
  dockLayout: createDefaultDockLayout(),
  autoFocusInspector: true,
  collapsedInspectorGroups: [],
};

/**
 * Zustand persist の migrate コールバック関数。
 * 過去バージョンや欠落プロパティを含むストレージ状態を最新スキーマへと正規化・補完します。
 */
export function migrateStorage(persistedState: unknown, version: number): PersistedStorageState {
  if (!persistedState || typeof persistedState !== 'object' || Array.isArray(persistedState)) {
    return { ...DEFAULT_STORAGE_STATE };
  }

  let state: Record<string, any> = { ...persistedState };

  // v0 (バージョン未定義、または 0) から v1 へのマイグレーション
  if (version < 1) {
    // 1. defaultExportFormats が文字列配列（旧仕様）の場合はオブジェクト配列へ昇格
    if (Array.isArray(state.defaultExportFormats)) {
      state.defaultExportFormats = state.defaultExportFormats.map((f: any) => {
        if (typeof f === 'string') {
          const ext = f.toLowerCase().replace(/^\./, '');
          return {
            id: `__default_${ext}__`,
            name: `${ext.toUpperCase()} Document`,
            extension: ext,
            suffix: `_${ext}`,
            enabled: true,
          };
        }
        return f;
      });
    }

    // 2. indexStartIndex の 0 | 1 制約正規化
    if (state.indexStartIndex !== undefined) {
      state.indexStartIndex = state.indexStartIndex === 1 ? 1 : 0;
    }

    // 3. decimalPrecision の数値・正整数正規化
    if (typeof state.decimalPrecision === 'number') {
      state.decimalPrecision = Math.max(0, Math.floor(state.decimalPrecision));
    }
  }

  // v2 へのマイグレーション: 過去に pluginSettings が非配列（オブジェクト {} 等）に汚染された場合の自己修復
  if (version < 2 || !Array.isArray(state.pluginSettings)) {
    if (!Array.isArray(state.pluginSettings)) {
      state.pluginSettings = [];
    }
  }

  // v4 へのマイグレーション: パネルレイアウトを dockLayout に置き換える。
  // dockLayout があればそれを正とし、なければ旧キーから導出する。
  // 旧キーは状態に持ち込まない。dev / AppImage / Docker が同じ設定ファイルを共有するため、旧ビルドが読む旧キーは
  // 設定ファイル側にそのまま残る (settingsStorage が、このビルドで永続化しないキーを書き戻す)。
  const dockLayout =
    state.dockLayout !== undefined
      ? normalizeDockLayout(state.dockLayout)
      : dockLayoutFromLegacy(state.panelLayout, {
          leftActiveTab: state.leftPanelActiveTab,
          rightActiveTab: state.rightPanelActiveTab,
          leftWidth: state.leftPanelWidth,
          rightWidth: state.rightPanelWidth,
        });
  for (const key of PRE_DOCK_KEYS) delete state[key];

  // v5 へのマイグレーション: 既定のデザインスタイルを Carbon に変えたので、既存の設定も Carbon にそろえる。
  // themePreset の 'default' はこの版から「スタイル標準のアクセント」を意味する（Indigo は 'indigo' で選ぶ）。
  if (version < 5) {
    state.designStyle = DEFAULT_DESIGN_STYLE;
  }

  // 欠落プロパティのデフォルト値補完（浅いマージ + 安全なフォールバック）
  return {
    ...DEFAULT_STORAGE_STATE,
    ...state,
    dockLayout,
    autoFocusInspector: state.autoFocusInspector !== false,
    collapsedInspectorGroups: Array.isArray(state.collapsedInspectorGroups)
      ? state.collapsedInspectorGroups.filter((id: unknown): id is string => typeof id === 'string')
      : [],
    attributeCardTarget: isAttributeCardTarget(state.attributeCardTarget) ? state.attributeCardTarget : 'all',
    attributeCardDensity: isAttributeCardDensity(state.attributeCardDensity) ? state.attributeCardDensity : 'auto',
    zoomReferenceResolution: isValidZoomReferenceResolution(state.zoomReferenceResolution)
      ? state.zoomReferenceResolution
      : DEFAULT_ZOOM_REFERENCE_RESOLUTION,
    mapEditSubTool: isMapEditSubTool(state.mapEditSubTool) ? state.mapEditSubTool : DEFAULT_MAP_EDIT_SUB_TOOL,
    mapEditLineWidth:
      typeof state.mapEditLineWidth === 'number' && Number.isFinite(state.mapEditLineWidth)
        ? clampLineWidth(state.mapEditLineWidth)
        : DEFAULT_MAP_EDIT_LINE_WIDTH,
    // 参照型や特定型の確実なガード
    recentProjects: Array.isArray(state.recentProjects) ? state.recentProjects : DEFAULT_STORAGE_STATE.recentProjects,
    exportTemplates: Array.isArray(state.exportTemplates)
      ? state.exportTemplates
      : DEFAULT_STORAGE_STATE.exportTemplates,
    defaultExportFormats: Array.isArray(state.defaultExportFormats)
      ? state.defaultExportFormats
      : DEFAULT_STORAGE_STATE.defaultExportFormats,
    pluginSettings: Array.isArray(state.pluginSettings) ? state.pluginSettings : DEFAULT_STORAGE_STATE.pluginSettings,
    indexStartIndex: state.indexStartIndex === 1 ? 1 : 0,
    exportIntegersAsFloat: state.exportIntegersAsFloat !== false,
    enableBlendCache: state.enableBlendCache !== false,
    decimalPrecision: typeof state.decimalPrecision === 'number' ? Math.max(0, Math.floor(state.decimalPrecision)) : 6,
    themeMode: state.themeMode === 'dark' ? 'dark' : 'light',
    themePreset: (() => {
      if (state.themePreset === 'roomba') return 'emerald';
      if (state.themePreset === 'dark') return 'default';
      if (typeof state.themePreset === 'string' && VALID_DARK_THEME_PRESET_IDS.includes(state.themePreset)) {
        return state.themePreset;
      }
      return 'default';
    })(),
    designStyle: isDesignStyleId(state.designStyle) ? state.designStyle : DEFAULT_STORAGE_STATE.designStyle,
    uiScale: normalizeUiScale(state.uiScale),
    language: normalizeLanguageSetting(state.language),
    defaultMapOpacity: typeof state.defaultMapOpacity === 'number' ? state.defaultMapOpacity : DEFAULT_MAP_OPACITY,
  };
}
