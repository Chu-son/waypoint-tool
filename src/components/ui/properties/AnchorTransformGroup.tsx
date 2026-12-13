import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { WaypointNode } from '../../../types/store';
import { quaternionToYaw, yawToQuaternion, calculateAnchorRelativeTransform } from '../../../utils/transformUtils';
import type { ElementCopyField } from '../../../types/ui';
import { TransformField } from './TransformField';
import { InspectorGroup } from './InspectorGroup';
import { Anchor } from 'lucide-react';
import { useT } from '../../../hooks/useT';

interface AnchorTransformGroupProps {
  node: WaypointNode;
  anchorNode: WaypointNode;
  handleUpdate: (id: string, updates: any) => void;
  onContextMenuLabel?: (field: ElementCopyField, e: React.MouseEvent) => void;
  isCopyingField?: (field: ElementCopyField) => boolean;
}

export function AnchorTransformGroup({
  node,
  anchorNode,
  handleUpdate,
  onContextMenuLabel,
  isCopyingField,
}: AnchorTransformGroupProps) {
  const t = useT();
  const decimalPrecision = useAppStore((state) => state.decimalPrecision);

  if (!anchorNode.transform || !node.transform) return null;

  const ax = anchorNode.transform.x ?? 0;
  const ay = anchorNode.transform.y ?? 0;
  const az = anchorNode.transform.z ?? 0;
  const aYaw = quaternionToYaw(anchorNode.transform);

  const { relX, relY, relZ: dz, relYaw } = calculateAnchorRelativeTransform(node.transform, anchorNode.transform);

  const handleFieldChange = (field: 'x' | 'y' | 'z', val: number) => {
    if (field === 'x') {
      const newDx = val * Math.cos(aYaw) - relY * Math.sin(aYaw);
      const newDy = val * Math.sin(aYaw) + relY * Math.cos(aYaw);
      handleUpdate(node.id, {
        transform: { ...node.transform!, x: ax + newDx, y: ay + newDy },
      });
    } else if (field === 'y') {
      const newDx = relX * Math.cos(aYaw) - val * Math.sin(aYaw);
      const newDy = relX * Math.sin(aYaw) + val * Math.cos(aYaw);
      handleUpdate(node.id, {
        transform: { ...node.transform!, x: ax + newDx, y: ay + newDy },
      });
    } else if (field === 'z') {
      handleUpdate(node.id, {
        transform: { ...node.transform!, z: az + val },
      });
    }
  };

  const handleYawChange = (val: number, isDeg: boolean) => {
    const valRad = isDeg ? val * (Math.PI / 180.0) : val;
    const newYaw = aYaw + valRad;
    const q = yawToQuaternion(newYaw);
    handleUpdate(node.id, {
      transform: { ...node.transform!, ...q },
    });
  };

  return (
    <InspectorGroup
      id="waypoint.anchor"
      tone="anchor"
      title={
        <>
          <Anchor className="size-icon-sm shrink-0" />
          {t('inspector.tf.anchor')}
        </>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        <TransformField
          label={t('inspector.field.localX')}
          fieldId="x"
          value={relX}
          precision={decimalPrecision}
          variant="anchor"
          isCopying={isCopyingField?.('x')}
          onContextMenu={(e) => onContextMenuLabel?.('x', e)}
          {...historyEditHandlers}
          onChange={(val) => handleFieldChange('x', val)}
        />
        <TransformField
          label={t('inspector.field.localY')}
          fieldId="y"
          value={relY}
          precision={decimalPrecision}
          variant="anchor"
          isCopying={isCopyingField?.('y')}
          onContextMenu={(e) => onContextMenuLabel?.('y', e)}
          {...historyEditHandlers}
          onChange={(val) => handleFieldChange('y', val)}
        />
        <TransformField
          label={t('inspector.field.deltaZ')}
          fieldId="z"
          value={dz}
          precision={decimalPrecision}
          variant="anchor"
          isCopying={isCopyingField?.('z')}
          onContextMenu={(e) => onContextMenuLabel?.('z', e)}
          {...historyEditHandlers}
          onChange={(val) => handleFieldChange('z', val)}
        />
        <div className="col-span-3 grid grid-cols-2 gap-2">
          <TransformField
            label={t('inspector.field.deltaYawRad')}
            fieldId="yaw"
            value={relYaw}
            precision={decimalPrecision}
            step="0.01"
            variant="anchor"
            isCopying={isCopyingField?.('yaw')}
            onContextMenu={(e) => onContextMenuLabel?.('yaw', e)}
            {...historyEditHandlers}
            onChange={(val) => handleYawChange(val, false)}
          />
          <TransformField
            label={t('inspector.field.deltaYawDeg')}
            fieldId="yaw"
            value={relYaw * (180.0 / Math.PI)}
            precision={decimalPrecision}
            step="1"
            variant="anchor"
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
