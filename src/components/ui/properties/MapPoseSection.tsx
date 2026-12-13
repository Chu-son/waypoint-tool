import { RotateCcw, RotateCw, FlipHorizontal2, Move } from 'lucide-react';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { Button } from '../common/Button';
import { ToggleSwitch } from '../common/ToggleSwitch';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { PoseAdjuster } from '../common/PoseAdjuster';
import type { ResolvedMapLayer } from '../../../types/store';
import { InspectorGroup } from './InspectorGroup';
import { useT } from '../../../hooks/useT';

type Pose = [number, number, number];

const poseOf = (raw: unknown, fallback: Pose): Pose =>
  Array.isArray(raw) && raw.length >= 2 ? [Number(raw[0]) || 0, Number(raw[1]) || 0, Number(raw[2]) || 0] : fallback;

interface MapPoseSectionProps {
  layer: ResolvedMapLayer;
  /** How many map instances draw from this layer's source. */
  sharedCount: number;
  /** Moves this map. While the pose is linked this moves every linked instance of the map. */
  onSetOrigin: (origin: Pose) => void | boolean | Promise<void | boolean>;
  /** Links the pose to the other instances of this map, or unlinks it so this instance moves alone. */
  onSetPoseLinked: (linked: boolean) => void;
}

/** The map's pose relative to the origin in its YAML file: quick rotations, numbers and nudges. */
export function MapPoseSection({ layer, sharedCount, onSetOrigin, onSetPoseLinked }: MapPoseSectionProps) {
  const t = useT();
  const poseUnlinked = layer.origin_override !== null;
  const origin = poseOf(layer.info?.origin, [0, 0, 0]);
  const initialOrigin = poseOf(layer.info?.initial_origin, origin);

  const deltaX = origin[0] - initialOrigin[0];
  const deltaY = origin[1] - initialOrigin[1];
  const deltaYawDeg = (origin[2] - initialOrigin[2]) * (180.0 / Math.PI);

  const setDelta = (updates: Partial<{ deltaX: number; deltaY: number; deltaYawDeg: number }>) => {
    const dx = updates.deltaX ?? deltaX;
    const dy = updates.deltaY ?? deltaY;
    const dyawDeg = updates.deltaYawDeg ?? deltaYawDeg;
    return onSetOrigin([initialOrigin[0] + dx, initialOrigin[1] + dy, initialOrigin[2] + dyawDeg * (Math.PI / 180.0)]);
  };

  const rotateBy = (stepDeg: number) => {
    let next = Math.round((deltaYawDeg + stepDeg) / 90) * 90;
    next = ((((next + 180) % 360) + 360) % 360) - 180;
    setDelta({ deltaYawDeg: next });
  };

  return (
    <InspectorGroup
      id="map.pose"
      title={
        <>
          <Move className="size-icon-sm shrink-0 text-accent-generator" />
          {t('inspector.mapPose.title')}
        </>
      }
      actions={
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() => onSetOrigin([...initialOrigin])}
          title={t('inspector.mapPose.resetHint')}
        >
          <RotateCcw className="size-icon-sm" />
          <span>{t('common.reset')}</span>
        </Button>
      }
    >
      {(sharedCount > 1 || poseUnlinked) && (
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption text-text-muted font-medium" title={t('inspector.mapPose.linkHint')}>
            {t('inspector.mapPose.link')}
          </span>
          <ToggleSwitch
            checked={!poseUnlinked}
            onChange={onSetPoseLinked}
            title={poseUnlinked ? t('inspector.mapPose.relink') : t('inspector.mapPose.unlink')}
            aria-label={t('inspector.mapPose.linkAria')}
          />
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() => rotateBy(-90)}
          title={t('inspector.mapPose.rotateLeft')}
        >
          <RotateCcw className="size-icon-sm" />
          <span>-90°</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() => rotateBy(180)}
          title={t('inspector.mapPose.rotate180')}
        >
          <FlipHorizontal2 className="size-icon-sm" />
          <span>180°</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() => rotateBy(90)}
          title={t('inspector.mapPose.rotateRight')}
        >
          <RotateCw className="size-icon-sm" />
          <span>+90°</span>
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <LabeledNumericInput
          {...historyEditHandlers}
          label={'ΔX (m)'}
          value={deltaX}
          step={0.05}
          precision={3}
          onChange={(val) => setDelta({ deltaX: val })}
        />
        <LabeledNumericInput
          {...historyEditHandlers}
          label={'ΔY (m)'}
          value={deltaY}
          step={0.05}
          precision={3}
          onChange={(val) => setDelta({ deltaY: val })}
        />
        <LabeledNumericInput
          {...historyEditHandlers}
          label={'ΔYaw (°)'}
          value={deltaYawDeg}
          step={1}
          precision={1}
          onChange={(val) => setDelta({ deltaYawDeg: val })}
        />
      </div>

      <PoseAdjuster
        {...historyEditHandlers}
        onNudge={({ dx, dy, dyawDeg }) =>
          setDelta({ deltaX: deltaX + dx, deltaY: deltaY + dy, deltaYawDeg: deltaYawDeg + dyawDeg })
        }
      />

      <div
        className="text-caption text-text-muted truncate font-mono px-0.5"
        title={t('inspector.mapPose.origin', { x: initialOrigin[0], y: initialOrigin[1], yaw: initialOrigin[2] })}
      >
        {t('inspector.mapPose.origin', {
          x: initialOrigin[0].toFixed(2),
          y: initialOrigin[1].toFixed(2),
          yaw: `${(initialOrigin[2] * (180 / Math.PI)).toFixed(1)}°`,
        })}
      </div>
    </InspectorGroup>
  );
}
