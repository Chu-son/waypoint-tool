/**
 * The generator input editor (`generator_input_edit`): which generator and which of its inputs the canvas edits.
 */
import type { AppState } from './appStore';
import type { PluginInputDef } from '../types/plugin';
import { interactionKeyOf, isCoordinateInput } from '../utils/pluginInputTransform';

type EditState = Pick<AppState, 'appMode' | 'nodes' | 'plugins' | 'selectedNodeIds'>;

export type GeneratorInputEditTarget = {
  nodeId: string;
  /** The input a press on empty canvas gives a new value. */
  inputKey: string;
  /** The coordinate inputs of the generator's plugin: what the canvas draws and lets the pointer grab. */
  inputs: PluginInputDef[];
};

/**
 * The coordinate inputs of generator `nodeId` that can be edited on the canvas. None for a node that is not
 * a generator, a pipeline output (re-run from the pipeline's inputs) or a generator whose plugin is missing.
 */
export function editableGeneratorInputs(state: Pick<AppState, 'nodes' | 'plugins'>, nodeId: string): PluginInputDef[] {
  const node = state.nodes[nodeId];
  if (!node || node.type !== 'generator' || node.pipeline_metadata || !node.plugin_id) return [];
  return (state.plugins[node.plugin_id]?.manifest.inputs ?? []).filter(isCoordinateInput);
}

/**
 * What the editor edits, or null when it is not open or has lost its target: the generator is gone, has no
 * input to edit, or is no longer the selection.
 */
export function generatorInputEditTarget(state: EditState): GeneratorInputEditTarget | null {
  const mode = state.appMode;
  if (mode.mode !== 'generator_input_edit') return null;
  if (state.selectedNodeIds.length !== 1 || state.selectedNodeIds[0] !== mode.nodeId) return null;
  const inputs = editableGeneratorInputs(state, mode.nodeId);
  if (!inputs.some((input) => interactionKeyOf(input) === mode.inputKey)) return null;
  return { nodeId: mode.nodeId, inputKey: mode.inputKey, inputs };
}
