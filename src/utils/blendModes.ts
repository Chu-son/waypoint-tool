import type { MapBlendMode } from '../types/layer';
import type { MessageKey } from './i18n/messages/ja';

/** How a layer is combined with the cells below it. The order is the order shown in the UI. */
export const BLEND_MODE_OPTIONS: ReadonlyArray<{ value: MapBlendMode; labelKey: MessageKey }> = [
  { value: 'overwrite', labelKey: 'inspector.blend.overwrite' },
  { value: 'replace', labelKey: 'inspector.blend.replace' },
  { value: 'merge_obstacles', labelKey: 'inspector.blend.merge_obstacles' },
  { value: 'merge_free', labelKey: 'inspector.blend.merge_free' },
];

export const BLEND_MODES: readonly MapBlendMode[] = BLEND_MODE_OPTIONS.map((o) => o.value);
