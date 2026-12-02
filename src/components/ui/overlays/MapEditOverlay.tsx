import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { FloatingActionBanner } from '../common/FloatingActionBanner';
import { Button } from '../common/Button';
import { Slider } from '../common/Slider';
import { Pencil, Square, Circle, Slash, Check, Trash2, MousePointer2 } from 'lucide-react';
import type { MapEditSubTool } from '../../../types/layer';
import { useResponsiveContainer } from '../../../hooks/useResponsiveContainer';

export function MapEditOverlay() {
  const isMapEditMode = useAppStore((state) => state.isMapEditMode);
  const setMapEditMode = useAppStore((state) => state.setMapEditMode);
  const activeCustomLayerId = useAppStore((state) => state.activeCustomLayerId);
  const customLayers = useAppStore((state) => state.customLayers);
  const selectedEditObjectId = useAppStore((state) => state.selectedEditObjectId);
  const setSelectedEditObjectId = useAppStore((state) => state.setSelectedEditObjectId);
  const updateEditObject = useAppStore((state) => state.updateEditObject);
  const removeEditObject = useAppStore((state) => state.removeEditObject);

  const mapEditSubTool = useAppStore((state) => state.mapEditSubTool);
  const setMapEditSubTool = useAppStore((state) => state.setMapEditSubTool);
  const mapEditFillValue = useAppStore((state) => state.mapEditFillValue);
  const setMapEditFillValue = useAppStore((state) => state.setMapEditFillValue);
  const mapEditBrushSize = useAppStore((state) => state.mapEditBrushSize);
  const setMapEditBrushSize = useAppStore((state) => state.setMapEditBrushSize);

  const { containerRef, isCompact } = useResponsiveContainer<HTMLDivElement>({
    compact: 780,
    normal: 1020,
  });

  if (!isMapEditMode || !activeCustomLayerId) return null;

  const activeLayer = customLayers.find((l) => l.id === activeCustomLayerId && l.type === 'manual') as
    import('../../../types/store').ManualCustomLayer | undefined;
  const selectedObject = activeLayer?.editObjects.find((o) => o.id === selectedEditObjectId);

  const currentFillValue = selectedObject !== undefined ? selectedObject.fillValue : mapEditFillValue;

  const handleFillValueChange = (val: number) => {
    setMapEditFillValue(val);
    if (activeCustomLayerId && selectedEditObjectId) {
      updateEditObject(activeCustomLayerId, selectedEditObjectId, { fillValue: val });
    }
  };

  const handleDeleteSelectedObject = () => {
    if (activeCustomLayerId && selectedEditObjectId) {
      removeEditObject(activeCustomLayerId, selectedEditObjectId);
      setSelectedEditObjectId(null);
    }
  };

  const subtools: { type: MapEditSubTool; label: string; icon: React.ReactNode }[] = [
    { type: 'select', label: '選択', icon: <MousePointer2 size={14} /> },
    { type: 'line', label: '直線', icon: <Slash size={14} /> },
    { type: 'rect', label: '矩形', icon: <Square size={14} /> },
    { type: 'circle', label: '円形', icon: <Circle size={14} /> },
    { type: 'freehand', label: 'フリー', icon: <Pencil size={14} /> },
  ];

  return (
    <FloatingActionBanner
      ref={containerRef}
      icon={<Pencil size={16} className="animate-pulse" />}
      title={isCompact ? activeLayer?.name || 'Layer' : `編集中: ${activeLayer?.name || 'Edit Layer'}`}
      subtitle={selectedObject ? `選択中: ${selectedObject.type}` : isCompact ? undefined : 'マップ編集モード'}
      statusText={
        <div className="flex items-center gap-1.5 sm:gap-3 px-1 flex-nowrap shrink-0">
          {/* Subtool Selector */}
          <div className="flex items-center gap-0.5 bg-surface-base/60 p-0.5 rounded-lg border border-border-base/30 flex-shrink-0">
            {subtools.map((st) => (
              <Button
                key={st.type}
                variant={mapEditSubTool === st.type ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setMapEditSubTool(st.type)}
                className={`h-7 text-xs ${isCompact ? 'w-7 p-0 justify-center' : 'px-2 gap-1'}`}
                title={
                  st.type === 'select'
                    ? '図形を選んで移動・変形する'
                    : `${st.label}ツールで描く（図形の上でも描画になる）`
                }
              >
                {st.icon}
                {!isCompact && <span>{st.label}</span>}
              </Button>
            ))}
          </div>

          {/* Fill Value Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 border-l border-border-base/30 pl-1.5 sm:pl-2 flex-shrink-0">
            {!isCompact && <span className="text-[11px] font-semibold text-text-muted">塗りつぶし:</span>}
            <div className="flex items-center gap-0.5">
              <Button
                variant={currentFillValue === 0 ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => handleFillValueChange(0)}
                className={`h-6 text-[10px] px-1 font-bold ${
                  currentFillValue === 0 ? 'bg-surface-base text-text-inverse border border-border-base' : ''
                }`}
                title="障害物 (黒: 0)"
              >
                黒
              </Button>
              <Button
                variant={currentFillValue === 255 ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => handleFillValueChange(255)}
                className={`h-6 text-[10px] px-1 font-bold ${
                  currentFillValue === 255 ? 'bg-text-inverse text-surface-base border border-border-base' : ''
                }`}
                title="自由領域 (白: 255)"
              >
                白
              </Button>
            </div>
            <div className="w-14 sm:w-20 ml-0.5">
              <Slider
                min="0"
                max="255"
                step="1"
                value={currentFillValue}
                {...historyEditHandlers}
                onChange={(e) => handleFillValueChange(parseInt(e.target.value, 10))}
              />
            </div>
          </div>

          {/* Brush Size (Freehand mode only) */}
          {mapEditSubTool === 'freehand' && (
            <div className="flex items-center gap-1 border-l border-border-base/30 pl-1.5 flex-shrink-0">
              {!isCompact && <span className="text-[11px] font-semibold text-text-muted">ブラシ:</span>}
              <div className="w-14 sm:w-18">
                <Slider
                  min="1"
                  max="100"
                  step="1"
                  value={mapEditBrushSize}
                  onChange={(e) => setMapEditBrushSize(parseInt(e.target.value, 10))}
                />
              </div>
              <span className="text-[11px] font-mono text-text-base w-4 text-right">{mapEditBrushSize}</span>
            </div>
          )}
        </div>
      }
      actions={[
        ...(selectedObject
          ? [
              {
                label: '削除',
                icon: <Trash2 size={14} />,
                variant: 'danger' as const,
                onClick: handleDeleteSelectedObject,
                title: '選択中のオブジェクトを削除 (Delete / Backspace)',
              },
            ]
          : []),
        {
          label: '完了',
          icon: <Check size={14} />,
          variant: 'primary',
          onClick: () => setMapEditMode(false),
          title: '編集モードを終了',
        },
      ]}
    />
  );
}
