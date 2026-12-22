import { useMemo } from 'react';
import { RotateCcw, FlipHorizontal2, RotateCw } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { WaypointNode, Transform } from '../../../types/store';
import { quaternionToYaw, yawToQuaternion } from '../../../utils/transformUtils';
import type { ElementCopyField } from '../../../types/ui';
import { Button } from '../common/Button';
import { TransformField } from './TransformField';
import { CanvasVisibilityToggle } from './PropertySectionHeader';
import { InspectorGroup } from './InspectorGroup';
import { useT } from '../../../hooks/useT';

interface TransformGroupProps {
  isMultiSelection: boolean;
  node: WaypointNode | null;
  handleUpdate: (id: string, updates: any) => void;
  onContextMenuLabel?: (field: ElementCopyField, e: React.MouseEvent) => void;
  isCopyingField?: (field: ElementCopyField) => boolean;
}

export function TransformGroup({
  isMultiSelection,
  node,
  handleUpdate,
  onContextMenuLabel,
  isCopyingField,
}: TransformGroupProps) {
  const t = useT();
  const visibleAttributes = useAppStore((state) => state.visibleAttributes);
  const toggleAttributeVisibility = useAppStore((state) => state.toggleAttributeVisibility);
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);
  const selectedNodeIds = useAppStore((state) => state.selectedNodeIds);
  const nodes = useAppStore((state) => state.nodes);

  // Several selected: a field shows the value they share, or stays empty ("Mixed") when they differ.
  const shared = useMemo(() => {
    if (!isMultiSelection) return null;
    const transforms = selectedNodeIds.flatMap((id) => (nodes[id]?.transform ? [nodes[id].transform!] : []));
    return {
      x: sharedNumber(transforms.map((tf) => tf.x ?? 0)),
      y: sharedNumber(transforms.map((tf) => tf.y ?? 0)),
      z: sharedNumber(transforms.map((tf) => tf.z ?? 0)),
      yaw: sharedAngle(transforms.map((tf) => quaternionToYaw(tf))),
    };
  }, [isMultiSelection, selectedNodeIds, nodes]);

  const currentYaw = shared ? shared.yaw : node?.transform ? quaternionToYaw(node.transform) : 0;
  const fieldValue = (field: 'x' | 'y' | 'z'): number | null =>
    shared ? shared[field] : (node?.transform?.[field] ?? 0);

  const handleFieldChange = (field: 'x' | 'y' | 'z', val: number) => {
    useAppStore.getState().runInHistoryTransaction(() => {
      if (isMultiSelection) {
        selectedNodeIds.forEach((id) => {
          const n = nodes[id];
          if (n && n.transform)
            handleUpdate(id, {
              transform: { ...n.transform, [field]: val },
            });
        });
      } else {
        handleUpdate(node!.id, {
          transform: { ...node!.transform!, [field]: val },
        });
      }
    });
  };

  const handleYawChange = (val: number, isDeg: boolean) => {
    const rad = isDeg ? val * (Math.PI / 180.0) : val;
    const halfYaw = rad / 2.0;
    const qz = Math.sin(halfYaw);
    const qw = Math.cos(halfYaw);

    useAppStore.getState().runInHistoryTransaction(() => {
      if (isMultiSelection) {
        selectedNodeIds.forEach((id) => {
          const n = nodes[id];
          if (n && n.transform)
            handleUpdate(id, {
              transform: { ...n.transform, qx: 0, qy: 0, qz, qw },
            });
        });
      } else {
        handleUpdate(node!.id, {
          transform: { ...node!.transform!, qx: 0, qy: 0, qz, qw },
        });
      }
    });
  };

  const handleRotateRelative = (deltaDeg: number) => {
    const deltaRad = deltaDeg * (Math.PI / 180.0);

    useAppStore.getState().runInHistoryTransaction(() => {
      const rotateTransform = (tf: Transform): Partial<Transform> => {
        const curYaw = quaternionToYaw(tf);
        let newYaw = curYaw + deltaRad;
        // Normalize to [-pi, pi]
        newYaw = Math.atan2(Math.sin(newYaw), Math.cos(newYaw));

        // Snap near exact multiples of 90 degrees to eliminate floating point rounding error
        const deg = newYaw * (180.0 / Math.PI);
        const roundedDeg = Math.round(deg);
        if (Math.abs(deg - roundedDeg) < 1e-4) {
          newYaw = roundedDeg * (Math.PI / 180.0);
        }

        const q = yawToQuaternion(newYaw);
        return { ...tf, ...q };
      };

      if (isMultiSelection) {
        selectedNodeIds.forEach((id) => {
          const n = nodes[id];
          if (n && n.transform) {
            handleUpdate(id, { transform: rotateTransform(n.transform) });
          }
        });
      } else if (node && node.transform) {
        handleUpdate(node.id, { transform: rotateTransform(node.transform) });
      }
    });
  };

  return (
    <InspectorGroup
      id="waypoint.transform"
      title={t('inspector.tf.world')}
      actions={
        <CanvasVisibilityToggle
          isVisible={visibleAttributes.includes('transform')}
          onToggle={() => toggleAttributeVisibility('transform')}
          title={t('inspector.toggleOnCanvas', { name: t('inspector.tf.transform') })}
        />
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="w-full flex items-center justify-center h-8 text-text-muted hover:text-text-base"
          onClick={() => handleRotateRelative(90)}
          title={t('inspector.tf.rotateLeft')}
          aria-label={t('inspector.tf.rotateLeftAria')}
        >
          <RotateCcw className="size-icon-md" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="w-full flex items-center justify-center h-8 text-text-muted hover:text-text-base"
          onClick={() => handleRotateRelative(180)}
          title={t('inspector.tf.rotate180')}
          aria-label={t('inspector.tf.rotate180Aria')}
        >
          <FlipHorizontal2 className="size-icon-md" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="w-full flex items-center justify-center h-8 text-text-muted hover:text-text-base"
          onClick={() => handleRotateRelative(-90)}
          title={t('inspector.tf.rotateRight')}
          aria-label={t('inspector.tf.rotateRightAria')}
        >
          <RotateCw className="size-icon-md" />
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <TransformField
          label={'X (m)'}
          fieldId="x"
          value={fieldValue('x')}
          precision={decimalPrecision}
          placeholder={isMultiSelection ? t('inspector.mixedShort') : ''}
          isCopying={isCopyingField?.('x')}
          onContextMenu={(e) => onContextMenuLabel?.('x', e)}
          {...historyEditHandlers}
          onChange={(val) => handleFieldChange('x', val)}
        />
        <TransformField
          label={'Y (m)'}
          fieldId="y"
          value={fieldValue('y')}
          precision={decimalPrecision}
          placeholder={isMultiSelection ? t('inspector.mixedShort') : ''}
          isCopying={isCopyingField?.('y')}
          onContextMenu={(e) => onContextMenuLabel?.('y', e)}
          {...historyEditHandlers}
          onChange={(val) => handleFieldChange('y', val)}
        />
        <TransformField
          label={'Z (m)'}
          fieldId="z"
          value={fieldValue('z')}
          precision={decimalPrecision}
          placeholder={isMultiSelection ? t('inspector.mixedShort') : ''}
          isCopying={isCopyingField?.('z')}
          onContextMenu={(e) => onContextMenuLabel?.('z', e)}
          {...historyEditHandlers}
          onChange={(val) => handleFieldChange('z', val)}
        />
        <div className="col-span-3 grid grid-cols-2 gap-2">
          <TransformField
            label={'Yaw (rad)'}
            fieldId="yaw"
            value={currentYaw}
            precision={decimalPrecision}
            placeholder={isMultiSelection ? t('inspector.mixedShort') : ''}
            step="0.01"
            isCopying={isCopyingField?.('yaw')}
            onContextMenu={(e) => onContextMenuLabel?.('yaw', e)}
            {...historyEditHandlers}
            onChange={(val) => handleYawChange(val, false)}
          />
          <TransformField
            label={'Yaw (deg)'}
            fieldId="yaw"
            value={currentYaw === null ? null : currentYaw * (180.0 / Math.PI)}
            precision={decimalPrecision}
            placeholder={isMultiSelection ? t('inspector.mixedShort') : ''}
            step="1"
            isCopying={isCopyingField?.('yaw')}
            onContextMenu={(e) => onContextMenuLabel?.('yaw', e)}
            {...historyEditHandlers}
            onChange={(val) => handleYawChange(val, true)}
          />
        </div>
      </div>
    </InspectorGroup>
  );
}

/** Values closer than this count as the same: they come from float arithmetic (rotations, moves). */
const SAME_VALUE_EPSILON = 1e-9;

function sharedNumber(values: number[]): number | null {
  if (values.length === 0) return 0;
  return values.every((v) => Math.abs(v - values[0]) < SAME_VALUE_EPSILON) ? values[0] : null;
}

/** The shared angle in radians, where -π and π are the same heading. */
function sharedAngle(values: number[]): number | null {
  if (values.length === 0) return 0;
  const same = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < SAME_VALUE_EPSILON;
  return values.every((v) => same(v, values[0])) ? values[0] : null;
}
