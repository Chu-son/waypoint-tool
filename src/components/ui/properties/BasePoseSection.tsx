import { useMemo } from 'react';
import { Crosshair, Move, RotateCcw, RotateCw } from 'lucide-react';
import { useAppStore } from '../../../stores/appStore';
import { historyEditHandlers } from '../../../stores/history/historyEditHandlers';
import { effectiveBasePose, groupMoveScope, type GroupDomain } from '../../../stores/groupMove';
import { useBasePose } from '../../../hooks/useBasePose';
import { useT } from '../../../hooks/useT';
import { followingOf } from '../../../utils/pluginInputTransform';
import { transformBetweenPoses, type RigidTransform } from '../../../utils/rigidTransform';
import type { Pose2D } from '../../../types/geometry';
import { AlertBox } from '../common/AlertBox';
import { Button } from '../common/Button';
import { LabeledNumericInput } from '../common/LabeledNumericInput';
import { PoseAdjuster, type PoseNudge } from '../common/PoseAdjuster';
import { InspectorGroup } from './InspectorGroup';

const toRadians = (deg: number) => (deg * Math.PI) / 180;

/** What the user should know before moving: how a rerun treats the move, and what else moves along. */
function useNotes(domain: GroupDomain, id: string) {
  const nodes = useAppStore((state) => state.nodes);
  const annotationGroups = useAppStore((state) => state.annotationGroups);
  const annotationObjects = useAppStore((state) => state.annotationObjects);
  const customLayers = useAppStore((state) => state.customLayers);
  const plugins = useAppStore((state) => state.plugins);

  return useMemo(() => {
    const state = { nodes, annotationGroups, annotationObjects, customLayers, plugins };
    const item = domain === 'node' ? nodes[id] : annotationGroups[id];
    const isGenerator = item?.type === 'generator';
    const pluginMissing = isGenerator && !(item.plugin_id && plugins[item.plugin_id]);
    const following = isGenerator ? followingOf(item, plugins) : undefined;

    const scope = groupMoveScope(state, domain, id);
    const otherDomainMoves = domain === 'node' ? scope.groupIds.length > 0 : scope.nodeIds.length > 0;
    const movesOthers = otherDomainMoves || scope.layerIds.length > 0;
    const insidePipeline =
      scope.nodeIds.some((n) => n !== id && nodes[n].pipeline_metadata) ||
      scope.groupIds.some((g) => g !== id && annotationGroups[g].pipeline_metadata);
    return { pluginMissing, following, movesOthers, insidePipeline };
  }, [domain, id, nodes, annotationGroups, annotationObjects, customLayers, plugins]);
}

/**
 * The reference pose of a waypoint group/generator or an annotation group, and the controls that move the
 * whole group with it: typed X / Y / Yaw (the new pose), quarter turns and a nudge pad, all turning around
 * the reference pose. A held nudge or a number being typed is one undo step.
 */
export function BasePoseSection({ domain, id }: { domain: GroupDomain; id: string }) {
  const t = useT();
  const { pose, isStored } = useBasePose(domain, id);
  const notes = useNotes(domain, id);

  if (!pose) return null;
  if (notes.pluginMissing) {
    return (
      <AlertBox variant="warning" title={t('inspector.basePose.cannotAdjust')}>
        {t('inspector.basePose.cannotAdjustBody')}
      </AlertBox>
    );
  }

  const move = (build: (current: Pose2D) => RigidTransform) => {
    const state = useAppStore.getState();
    const current = effectiveBasePose(state, domain, id);
    if (!current) return;
    const rigid = build(current);
    if (domain === 'node') state.transformNodeGroup(id, rigid);
    else state.transformAnnotationGroup(id, rigid);
  };

  const turn = (dyawDeg: number) => move((current) => ({ dx: 0, dy: 0, dyaw: toRadians(dyawDeg), pivot: current }));
  const nudge = ({ dx, dy, dyawDeg }: PoseNudge) =>
    move((current) => ({ dx, dy, dyaw: toRadians(dyawDeg), pivot: current }));
  /** A typed value is the new reference pose: the group moves (and turns around it) to get there. */
  const setPose = (changes: Partial<Pose2D>) =>
    move((current) => transformBetweenPoses(current, { ...current, ...changes }, current));
  const recenter = () => {
    const state = useAppStore.getState();
    if (domain === 'node') state.clearNodeBasePose(id);
    else state.clearAnnotationBasePose(id);
  };

  return (
    <InspectorGroup
      id="group.basePose"
      title={
        <>
          <Move className="size-icon-sm shrink-0" />
          <span title={t('inspector.basePose.titleHint')}>{t('inspector.basePose.title')}</span>
        </>
      }
    >
      <div className="grid grid-cols-3 gap-1.5">
        <LabeledNumericInput
          label={t('inspector.basePose.x')}
          value={pose.x}
          step={0.05}
          precision={3}
          {...historyEditHandlers}
          onChange={(x) => setPose({ x })}
        />
        <LabeledNumericInput
          label={t('inspector.basePose.y')}
          value={pose.y}
          step={0.05}
          precision={3}
          {...historyEditHandlers}
          onChange={(y) => setPose({ y })}
        />
        <LabeledNumericInput
          label={t('inspector.basePose.yaw')}
          value={(pose.yaw * 180) / Math.PI}
          step={1}
          precision={1}
          {...historyEditHandlers}
          onChange={(deg) => setPose({ yaw: toRadians(deg) })}
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() => turn(-90)}
          title={t('inspector.basePose.turnLeft')}
        >
          <RotateCcw className="size-icon-sm" />
          <span>-90°</span>
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-7 text-caption text-text-muted hover:text-text-base gap-1"
          onClick={() => turn(90)}
          title={t('inspector.basePose.turnRight')}
        >
          <RotateCw className="size-icon-sm" />
          <span>+90°</span>
        </Button>
      </div>

      <div title={t('inspector.basePose.nudgeHint')}>
        <PoseAdjuster onNudge={nudge} {...historyEditHandlers} />
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-6 w-full text-caption text-text-muted hover:text-text-base gap-1"
        disabled={!isStored}
        onClick={recenter}
        title={t('inspector.basePose.recenterHint')}
      >
        <Crosshair className="size-icon-sm" />
        <span>{t('inspector.basePose.recenter')}</span>
      </Button>

      {notes.movesOthers && (
        <AlertBox variant="info" title={t('inspector.basePose.movesOthers')}>
          {t('inspector.basePose.movesOthersBody')}
        </AlertBox>
      )}
      {notes.following === 'partial' && (
        <AlertBox variant="info" title={t('inspector.basePose.partial')}>
          {t('inspector.basePose.partialBody')}
        </AlertBox>
      )}
      {notes.following === 'none' && (
        <AlertBox variant="warning" title={t('inspector.basePose.none')}>
          {domain === 'node' ? t('inspector.basePose.noneBodyNode') : t('inspector.basePose.noneBodyGroup')}
        </AlertBox>
      )}
      {notes.insidePipeline && (
        <AlertBox variant="warning" title={t('inspector.basePose.pipeline')}>
          {t('inspector.basePose.pipelineBody')}
        </AlertBox>
      )}
    </InspectorGroup>
  );
}
