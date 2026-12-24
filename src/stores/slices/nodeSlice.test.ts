import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../appStore';
import { WaypointNode } from '../../types/store';
import { resetAppStore } from '../../test/store';

beforeEach(() => resetAppStore());

describe('NodeSlice - duplicateNodes', () => {
  it('duplicates a single manual waypoint without offset (same coordinates) and new id', () => {
    const original: WaypointNode = {
      id: 'node-1',
      type: 'manual',
      name: 'WP 1',
      transform: { x: 10, y: 20, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
      options: { speed: 1.2 },
    };

    useAppStore.setState({
      nodes: { 'node-1': original },
      rootNodeIds: ['node-1'],
      selectedNodeIds: ['node-1'],
    });

    const createdIds = useAppStore.getState().duplicateNodes(['node-1']);

    expect(createdIds).toHaveLength(1);
    const newId = createdIds[0];
    expect(newId).not.toBe('node-1');

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['node-1', newId]);
    expect(state.selectedNodeIds).toEqual([newId]);

    const duplicated = state.nodes[newId];
    expect(duplicated).toBeDefined();
    expect(duplicated.transform?.x).toBe(10);
    expect(duplicated.transform?.y).toBe(20);
    expect(duplicated.options?.speed).toBe(1.2);
    expect(duplicated.name).toBe('WP 1 (Copy)');
  });

  it('pastes waypoints without offset, preserving names if no conflict, or appending (Copy) if conflict', () => {
    const original: WaypointNode = {
      id: 'node-1',
      type: 'manual',
      name: 'WP 1',
      transform: { x: 5, y: 15, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
    };

    useAppStore.setState({
      nodes: { 'node-1': original },
      rootNodeIds: ['node-1'],
      selectedNodeIds: ['node-1'],
    });

    const payload = {
      elementType: 'waypoint' as const,
      topLevelIds: ['clip-1'],
      nodes: {
        'clip-1': {
          id: 'clip-1',
          type: 'manual' as const,
          name: 'WP 1',
          transform: { x: 50, y: 60, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
        },
      },
    };

    const createdIds = useAppStore.getState().pasteWaypoints(payload);
    expect(createdIds).toHaveLength(1);
    const newId = createdIds[0];
    expect(newId).not.toBe('clip-1');

    const state = useAppStore.getState();
    const pasted = state.nodes[newId];
    expect(pasted.transform?.x).toBe(50);
    expect(pasted.transform?.y).toBe(60);
    // WP 1 already exists, so it should get (Copy)
    expect(pasted.name).toBe('WP 1 (Copy)');
  });

  it('pastes waypoints as a new group when asGroup is true', () => {
    useAppStore.setState({
      nodes: {},
      rootNodeIds: [],
      selectedNodeIds: [],
    });

    const payload = {
      elementType: 'waypoint' as const,
      topLevelIds: ['w1', 'w2'],
      nodes: {
        w1: { id: 'w1', type: 'manual' as const, name: 'WP A', transform: { x: 1, y: 2, qx: 0, qy: 0, qz: 0, qw: 1 } },
        w2: { id: 'w2', type: 'manual' as const, name: 'WP B', transform: { x: 3, y: 4, qx: 0, qy: 0, qz: 0, qw: 1 } },
      },
    };

    const createdIds = useAppStore.getState().pasteWaypoints(payload, { asGroup: true });
    expect(createdIds).toHaveLength(1);
    const groupId = createdIds[0];

    const state = useAppStore.getState();
    const groupNode = state.nodes[groupId];
    expect(groupNode).toBeDefined();
    expect(groupNode.type).toBe('manual_group');
    expect(groupNode.name).toBe('Group 1');
    expect(groupNode.children_ids).toHaveLength(2);
    expect(state.selectedNodeIds).toContain(groupId);
  });

  it('keeps insertionTarget null if it was null before pasting with single selection', () => {
    useAppStore.setState({
      nodes: {
        'node-1': { id: 'node-1', type: 'manual', transform: { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 } },
      },
      rootNodeIds: ['node-1'],
      selectedNodeIds: ['node-1'],
      insertionTarget: null,
    });

    const payload = {
      elementType: 'waypoint' as const,
      topLevelIds: ['w1'],
      nodes: {
        w1: {
          id: 'w1',
          type: 'manual' as const,
          name: 'Pasted WP',
          transform: { x: 10, y: 10, qx: 0, qy: 0, qz: 0, qw: 1 },
        },
      },
    };

    useAppStore.getState().pasteWaypoints(payload);

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toHaveLength(2);
    // 元々 null だったので、青いバー（insertionTarget）は出現せず null のままであること
    expect(state.insertionTarget).toBeNull();
  });

  it('advances insertionTarget if it was explicitly set before pasting', () => {
    useAppStore.setState({
      nodes: {
        'node-1': { id: 'node-1', type: 'manual', transform: { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 } },
        'node-2': { id: 'node-2', type: 'manual', transform: { x: 5, y: 5, qx: 0, qy: 0, qz: 0, qw: 1 } },
      },
      rootNodeIds: ['node-1', 'node-2'],
      selectedNodeIds: [],
      insertionTarget: { parentId: null, index: 1 },
    });

    const payload = {
      elementType: 'waypoint' as const,
      topLevelIds: ['w1'],
      nodes: {
        w1: {
          id: 'w1',
          type: 'manual' as const,
          name: 'Pasted WP',
          transform: { x: 10, y: 10, qx: 0, qy: 0, qz: 0, qw: 1 },
        },
      },
    };

    useAppStore.getState().pasteWaypoints(payload);

    const state = useAppStore.getState();
    // 1件挿入されたので index は 1 + 1 = 2 に進む
    expect(state.insertionTarget).toEqual({ parentId: null, index: 2 });
  });

  it('duplicates multiple manual waypoints maintaining order', () => {
    const node1: WaypointNode = {
      id: 'node-1',
      type: 'manual',
      transform: { x: 1, y: 1, qx: 0, qy: 0, qz: 0, qw: 1 },
    };
    const node2: WaypointNode = {
      id: 'node-2',
      type: 'manual',
      transform: { x: 2, y: 2, qx: 0, qy: 0, qz: 0, qw: 1 },
    };
    const node3: WaypointNode = {
      id: 'node-3',
      type: 'manual',
      transform: { x: 3, y: 3, qx: 0, qy: 0, qz: 0, qw: 1 },
    };

    useAppStore.setState({
      nodes: { 'node-1': node1, 'node-2': node2, 'node-3': node3 },
      rootNodeIds: ['node-1', 'node-2', 'node-3'],
      selectedNodeIds: ['node-1', 'node-2'],
    });

    const createdIds = useAppStore.getState().duplicateNodes(['node-1', 'node-2']);

    expect(createdIds).toHaveLength(2);
    const [dup1, dup2] = createdIds;

    const state = useAppStore.getState();
    // with insertionTarget === null, cloned nodes are appended to root maintaining relative order
    expect(state.rootNodeIds).toEqual(['node-1', 'node-2', 'node-3', dup1, dup2]);
    expect(state.selectedNodeIds).toEqual([dup1, dup2]);
    expect(state.nodes[dup1].transform?.x).toBe(1);
    expect(state.nodes[dup2].transform?.x).toBe(2);
  });

  it('duplicates generator node along with its child waypoints', () => {
    const child1: WaypointNode = {
      id: 'child-1',
      type: 'manual',
      transform: { x: 5, y: 5, qx: 0, qy: 0, qz: 0, qw: 1 },
    };
    const gen1: WaypointNode = {
      id: 'gen-1',
      type: 'generator',
      plugin_id: 'sample_plugin',
      children_ids: ['child-1'],
    };

    useAppStore.setState({
      nodes: { 'gen-1': gen1, 'child-1': child1 },
      rootNodeIds: ['gen-1'],
      selectedNodeIds: ['gen-1'],
    });

    const createdIds = useAppStore.getState().duplicateNodes(['gen-1']);

    expect(createdIds).toHaveLength(1);
    const newGenId = createdIds[0];

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['gen-1', newGenId]);
    expect(state.selectedNodeIds).toEqual([newGenId]);

    const dupGen = state.nodes[newGenId];
    expect(dupGen.type).toBe('generator');
    expect(dupGen.children_ids).toHaveLength(1);

    const newChildId = dupGen.children_ids![0];
    expect(newChildId).not.toBe('child-1');
    const dupChild = state.nodes[newChildId];
    expect(dupChild.transform?.x).toBe(5);
    expect(dupChild.transform?.y).toBe(5);
  });

  it('updates multiple nodes simultaneously using updateNodes', () => {
    const node1: WaypointNode = {
      id: 'node-1',
      type: 'manual',
      transform: { x: 1, y: 1, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
    };
    const node2: WaypointNode = {
      id: 'node-2',
      type: 'manual',
      transform: { x: 2, y: 2, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
    };

    useAppStore.setState({
      nodes: { 'node-1': node1, 'node-2': node2 },
      rootNodeIds: ['node-1', 'node-2'],
    });

    useAppStore.getState().updateNodes({
      'node-1': { transform: { x: 10, y: 11, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 } },
      'node-2': { transform: { x: 20, y: 21, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 } },
    });

    const state = useAppStore.getState();
    expect(state.nodes['node-1'].transform?.x).toBe(10);
    expect(state.nodes['node-1'].transform?.y).toBe(11);
    expect(state.nodes['node-2'].transform?.x).toBe(20);
    expect(state.nodes['node-2'].transform?.y).toBe(21);
    expect(state.isDirty).toBe(true);
  });

  describe('reorderMultipleNodes', () => {
    it('moves non-contiguous nodes to after a target node in contiguous block', () => {
      // Setup [node-1, node-2, node-3, node-4, node-5, node-6, node-7]
      const ids = ['node-1', 'node-2', 'node-3', 'node-4', 'node-5', 'node-6', 'node-7'];
      const nodes: Record<string, WaypointNode> = {};
      ids.forEach((id) => {
        nodes[id] = { id, type: 'manual', transform: { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 } };
      });

      useAppStore.setState({
        nodes,
        rootNodeIds: [...ids],
        selectedNodeIds: ['node-2', 'node-4', 'node-6'],
      });

      // Move [node-2, node-4, node-6] to after node-7
      useAppStore.getState().reorderMultipleNodes(['node-2', 'node-4', 'node-6'], 'node-7', 'after');

      const state = useAppStore.getState();
      expect(state.rootNodeIds).toEqual(['node-1', 'node-3', 'node-5', 'node-7', 'node-2', 'node-4', 'node-6']);
      expect(state.isDirty).toBe(true);
    });

    it('moves non-contiguous nodes to before a target node', () => {
      const ids = ['node-1', 'node-2', 'node-3', 'node-4', 'node-5', 'node-6', 'node-7'];
      const nodes: Record<string, WaypointNode> = {};
      ids.forEach((id) => {
        nodes[id] = { id, type: 'manual', transform: { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 } };
      });

      useAppStore.setState({
        nodes,
        rootNodeIds: [...ids],
        selectedNodeIds: ['node-2', 'node-4', 'node-6'],
      });

      // Move [node-2, node-4, node-6] to before node-1
      useAppStore.getState().reorderMultipleNodes(['node-2', 'node-4', 'node-6'], 'node-1', 'before');

      const state = useAppStore.getState();
      expect(state.rootNodeIds).toEqual(['node-2', 'node-4', 'node-6', 'node-1', 'node-3', 'node-5', 'node-7']);
    });

    it('moves nodes to intermediate position correctly', () => {
      const ids = ['node-1', 'node-2', 'node-3', 'node-4', 'node-5'];
      const nodes: Record<string, WaypointNode> = {};
      ids.forEach((id) => {
        nodes[id] = { id, type: 'manual', transform: { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 } };
      });

      useAppStore.setState({
        nodes,
        rootNodeIds: [...ids],
      });

      // Move [node-1, node-5] to before node-3 -> [node-2, node-1, node-5, node-3, node-4]
      useAppStore.getState().reorderMultipleNodes(['node-1', 'node-5'], 'node-3', 'before');

      expect(useAppStore.getState().rootNodeIds).toEqual(['node-2', 'node-1', 'node-5', 'node-3', 'node-4']);
    });
  });
});

describe('NodeSlice - groupNodes and ungroupNode', () => {
  it('groups multiple manual waypoints into a new manual_group', () => {
    const node1: WaypointNode = { id: 'wp-1', type: 'manual', name: 'WP 1' };
    const node2: WaypointNode = { id: 'wp-2', type: 'manual', name: 'WP 2' };
    const node3: WaypointNode = { id: 'wp-3', type: 'manual', name: 'WP 3' };

    useAppStore.setState({
      nodes: { 'wp-1': node1, 'wp-2': node2, 'wp-3': node3 },
      rootNodeIds: ['wp-1', 'wp-2', 'wp-3'],
      selectedNodeIds: ['wp-1', 'wp-2'],
    });

    const newGroupId = useAppStore.getState().groupNodes(['wp-1', 'wp-2']);
    expect(newGroupId).toBeTruthy();

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual([newGroupId!, 'wp-3']);
    expect(state.selectedNodeIds).toEqual([newGroupId!, 'wp-1', 'wp-2']);

    const groupNode = state.nodes[newGroupId!];
    expect(groupNode).toBeDefined();
    expect(groupNode.type).toBe('manual_group');
    expect(groupNode.name).toBe('Group 1');
    expect(groupNode.children_ids).toEqual(['wp-1', 'wp-2']);
  });

  it('groups nested nodes at the shallowest level', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const subWp1: WaypointNode = { id: 'sub-wp-1', type: 'manual' };
    const subWp2: WaypointNode = { id: 'sub-wp-2', type: 'manual' };
    const group1: WaypointNode = {
      id: 'group-1',
      type: 'manual_group',
      name: 'Group 1',
      children_ids: ['sub-wp-1', 'sub-wp-2'],
    };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, 'wp-2': wp2, 'group-1': group1, 'sub-wp-1': subWp1, 'sub-wp-2': subWp2 },
      rootNodeIds: ['wp-1', 'group-1', 'wp-2'],
    });

    // Select wp-2 (root) and group-1 (root) -> placed at root
    const newGroupId = useAppStore.getState().groupNodes(['group-1', 'wp-2']);
    expect(newGroupId).toBeTruthy();

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-1', newGroupId!]);
    const createdGroup = state.nodes[newGroupId!];
    expect(createdGroup.children_ids).toEqual(['group-1', 'wp-2']);
    expect(createdGroup.name).toBe('Group 2'); // Group 1 already existed
  });

  it('ungroups a group and expands its children into the parent list', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const wp3: WaypointNode = { id: 'wp-3', type: 'manual' };
    const group1: WaypointNode = { id: 'group-1', type: 'manual_group', children_ids: ['wp-1', 'wp-2'] };

    useAppStore.setState({
      nodes: { 'group-1': group1, 'wp-1': wp1, 'wp-2': wp2, 'wp-3': wp3 },
      rootNodeIds: ['group-1', 'wp-3'],
    });

    useAppStore.getState().ungroupNode('group-1');

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-1', 'wp-2', 'wp-3']);
    expect(state.nodes['group-1']).toBeUndefined();
    expect(state.selectedNodeIds).toEqual(['wp-1', 'wp-2']);
  });

  it('renames a node using renameNode', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual', name: 'Old Name' };
    useAppStore.setState({
      nodes: { 'wp-1': wp1 },
      rootNodeIds: ['wp-1'],
    });

    useAppStore.getState().renameNode('wp-1', 'New Name');
    expect(useAppStore.getState().nodes['wp-1'].name).toBe('New Name');
  });

  it('removes the name when renamed to an empty or blank name, and records nothing when the name is unchanged', () => {
    useAppStore.setState({
      nodes: { 'wp-1': { id: 'wp-1', type: 'manual', name: 'Dock' } },
      rootNodeIds: ['wp-1'],
      historyPast: [],
    });

    useAppStore.getState().renameNode('wp-1', ' Dock ');
    expect(useAppStore.getState().historyPast).toHaveLength(0);

    useAppStore.getState().renameNode('wp-1', '   ');
    expect(useAppStore.getState().nodes['wp-1'].name).toBeUndefined();
    expect(useAppStore.getState().historyPast).toHaveLength(1);
  });

  it('removes group and all its descendants recursively', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const wp3: WaypointNode = { id: 'wp-3', type: 'manual' };
    const subGroup: WaypointNode = { id: 'sub-g', type: 'manual_group', children_ids: ['wp-2'] };
    const topGroup: WaypointNode = { id: 'top-g', type: 'manual_group', children_ids: ['wp-1', 'sub-g'] };

    useAppStore.setState({
      nodes: { 'top-g': topGroup, 'sub-g': subGroup, 'wp-1': wp1, 'wp-2': wp2, 'wp-3': wp3 },
      rootNodeIds: ['top-g', 'wp-3'],
    });

    useAppStore.getState().removeNodes(['top-g']);

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-3']);
    expect(state.nodes['top-g']).toBeUndefined();
    expect(state.nodes['sub-g']).toBeUndefined();
    expect(state.nodes['wp-1']).toBeUndefined();
    expect(state.nodes['wp-2']).toBeUndefined();
    expect(state.nodes['wp-3']).toBeDefined();
  });
});

describe('NodeSlice - moveNodesInTree', () => {
  it('moves nodes within the same group', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const wp3: WaypointNode = { id: 'wp-3', type: 'manual' };
    const grp: WaypointNode = { id: 'grp-1', type: 'manual_group', children_ids: ['wp-1', 'wp-2', 'wp-3'] };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, 'wp-2': wp2, 'wp-3': wp3, 'grp-1': grp },
      rootNodeIds: ['grp-1'],
    });

    // Move wp-3 before wp-1 in grp-1
    useAppStore.getState().moveNodesInTree(['wp-3'], 'wp-1', 'before');

    const updatedGrp = useAppStore.getState().nodes['grp-1'];
    expect(updatedGrp.children_ids).toEqual(['wp-3', 'wp-1', 'wp-2']);
  });

  it('moves a node from root into a group', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const grp: WaypointNode = { id: 'grp-1', type: 'manual_group', children_ids: ['wp-2'] };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, 'wp-2': wp2, 'grp-1': grp },
      rootNodeIds: ['wp-1', 'grp-1'],
    });

    // Move wp-1 before wp-2 (which is inside grp-1)
    useAppStore.getState().moveNodesInTree(['wp-1'], 'wp-2', 'before');

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['grp-1']);
    expect(state.nodes['grp-1'].children_ids).toEqual(['wp-1', 'wp-2']);
  });

  it('moves a node from a group out to root', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const grp: WaypointNode = { id: 'grp-1', type: 'manual_group', children_ids: ['wp-1', 'wp-2'] };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, 'wp-2': wp2, 'grp-1': grp },
      rootNodeIds: ['grp-1'],
    });

    // Move wp-2 after grp-1 (at root)
    useAppStore.getState().moveNodesInTree(['wp-2'], 'grp-1', 'after');

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['grp-1', 'wp-2']);
    expect(state.nodes['grp-1'].children_ids).toEqual(['wp-1']);
  });

  it('prevents circular reference when moving a parent into its child', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const grp: WaypointNode = { id: 'grp-1', type: 'manual_group', children_ids: ['wp-1'] };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, 'grp-1': grp },
      rootNodeIds: ['grp-1'],
    });

    // Attempt to move grp-1 into wp-1 -> should be blocked
    useAppStore.getState().moveNodesInTree(['grp-1'], 'wp-1', 'inside');

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['grp-1']);
    expect(state.nodes['grp-1'].children_ids).toEqual(['wp-1']);
  });
});

describe('NodeSlice - insertionTarget & group selection', () => {
  it('inserts node at root index specified by insertionTarget and advances index', () => {
    const nodeA: WaypointNode = { id: 'wp-a', type: 'manual' };
    const nodeB: WaypointNode = { id: 'wp-b', type: 'manual' };

    useAppStore.setState({
      nodes: { 'wp-a': nodeA, 'wp-b': nodeB },
      rootNodeIds: ['wp-a', 'wp-b'],
    });

    useAppStore.getState().setInsertionTarget({ parentId: null, index: 1 });

    useAppStore.getState().addNode({
      id: 'wp-new',
      type: 'manual',
      transform: { x: 5, y: 5, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
    });

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-a', 'wp-new', 'wp-b']);
    expect(state.insertionTarget).toEqual({ parentId: null, index: 2 });
  });

  it('inserts node inside a group specified by insertionTarget and advances index', () => {
    const child1: WaypointNode = { id: 'c-1', type: 'manual' };
    const group: WaypointNode = { id: 'grp-1', type: 'manual_group', children_ids: ['c-1'] };

    useAppStore.setState({
      nodes: { 'c-1': child1, 'grp-1': group },
      rootNodeIds: ['grp-1'],
    });

    useAppStore.getState().setInsertionTarget({ parentId: 'grp-1', index: 0 });

    useAppStore.getState().addNode({
      id: 'wp-child-new',
      type: 'manual',
      transform: { x: 3, y: 3, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
    });

    const state = useAppStore.getState();
    expect(state.nodes['grp-1'].children_ids).toEqual(['wp-child-new', 'c-1']);
    expect(state.insertionTarget).toEqual({ parentId: 'grp-1', index: 1 });
  });

  it('automatically selects all descendant nodes when a group is selected', () => {
    const leaf1: WaypointNode = { id: 'leaf-1', type: 'manual' };
    const leaf2: WaypointNode = { id: 'leaf-2', type: 'manual' };
    const subGrp: WaypointNode = { id: 'sub-grp', type: 'manual_group', children_ids: ['leaf-2'] };
    const parentGrp: WaypointNode = { id: 'parent-grp', type: 'manual_group', children_ids: ['leaf-1', 'sub-grp'] };

    useAppStore.setState({
      nodes: {
        'leaf-1': leaf1,
        'leaf-2': leaf2,
        'sub-grp': subGrp,
        'parent-grp': parentGrp,
      },
      rootNodeIds: ['parent-grp'],
      selectedNodeIds: [],
    });

    useAppStore.getState().selectNodes(['parent-grp']);

    const state = useAppStore.getState();
    expect(state.selectedNodeIds).toContain('parent-grp');
    expect(state.selectedNodeIds).toContain('leaf-1');
    expect(state.selectedNodeIds).toContain('sub-grp');
    expect(state.selectedNodeIds).toContain('leaf-2');
  });

  it('does NOT expand generator nodes when selecting a generator', () => {
    const genChild: WaypointNode = { id: 'gen-child-1', type: 'manual' };
    const genNode: WaypointNode = { id: 'gen-node-1', type: 'generator', children_ids: ['gen-child-1'] };

    useAppStore.setState({
      nodes: {
        'gen-child-1': genChild,
        'gen-node-1': genNode,
      },
      rootNodeIds: ['gen-node-1'],
      selectedNodeIds: [],
    });

    useAppStore.getState().selectNodes(['gen-node-1']);

    const state = useAppStore.getState();
    expect(state.selectedNodeIds).toEqual(['gen-node-1']);
    expect(state.selectedNodeIds).not.toContain('gen-child-1');
  });

  it('atomically toggles group selection when multi is true (Ctrl/Meta)', () => {
    const child1: WaypointNode = { id: 'c1', type: 'manual' };
    const child2: WaypointNode = { id: 'c2', type: 'manual' };
    const group: WaypointNode = { id: 'grp', type: 'manual_group', children_ids: ['c1', 'c2'] };

    useAppStore.setState({
      nodes: { c1: child1, c2: child2, grp: group },
      rootNodeIds: ['grp'],
      // Partial selection: only c1 is selected
      selectedNodeIds: ['c1'],
    });

    // Ctrl-clicking group: since not all are selected, all should become selected
    useAppStore.getState().selectNodes(['grp'], true);
    expect(useAppStore.getState().selectedNodeIds).toContain('grp');
    expect(useAppStore.getState().selectedNodeIds).toContain('c1');
    expect(useAppStore.getState().selectedNodeIds).toContain('c2');

    // Ctrl-clicking group again: now that all are selected, all should be deselected
    useAppStore.getState().selectNodes(['grp'], true);
    expect(useAppStore.getState().selectedNodeIds).toEqual([]);
  });

  it('prevents duplicate cloning of parent and descendant, and inserts at insertionTarget', () => {
    const child1: WaypointNode = { id: 'c1', type: 'manual', transform: { x: 1, y: 1, qx: 0, qy: 0, qz: 0, qw: 1 } };
    const group: WaypointNode = { id: 'grp', type: 'manual_group', children_ids: ['c1'] };
    const rootWp: WaypointNode = {
      id: 'root-wp',
      type: 'manual',
      transform: { x: 0, y: 0, qx: 0, qy: 0, qz: 0, qw: 1 },
    };

    useAppStore.setState({
      nodes: { c1: child1, grp: group, 'root-wp': rootWp },
      rootNodeIds: ['grp', 'root-wp'],
      insertionTarget: { parentId: null, index: 1 },
      selectedNodeIds: ['grp', 'c1'], // Both parent and child selected!
    });

    const clonedIds = useAppStore.getState().duplicateNodes(['grp', 'c1']);
    const state = useAppStore.getState();

    // Only one top-level clone should be created
    expect(clonedIds).toHaveLength(1);
    const clonedGrpId = clonedIds[0];
    const clonedGrp = state.nodes[clonedGrpId];
    expect(clonedGrp).toBeDefined();
    expect(clonedGrp.children_ids).toHaveLength(1);

    // The cloned child should be inside the cloned group, NOT in rootNodeIds
    const clonedChildId = clonedGrp.children_ids![0];
    expect(state.nodes[clonedChildId]).toBeDefined();
    expect(state.rootNodeIds).not.toContain(clonedChildId);

    // rootNodeIds should have ['grp', clonedGrpId, 'root-wp'] (inserted at index 1)
    expect(state.rootNodeIds).toEqual(['grp', clonedGrpId, 'root-wp']);

    // insertionTarget should be advanced to index 2
    expect(state.insertionTarget).toEqual({ parentId: null, index: 2 });
  });

  it('removeNodes immutably spreads parent nodes and corrects insertionTarget when parent is deleted', () => {
    const child: WaypointNode = { id: 'c1', type: 'manual' };
    const group: WaypointNode = { id: 'grp', type: 'manual_group', children_ids: ['c1'] };

    const initialNodes = { c1: child, grp: group };
    useAppStore.setState({
      nodes: initialNodes,
      rootNodeIds: ['grp'],
      insertionTarget: { parentId: 'grp', index: 1 },
      selectedNodeIds: ['grp'],
    });

    useAppStore.getState().removeNodes(['grp']);
    const state = useAppStore.getState();

    expect(state.nodes['grp']).toBeUndefined();
    expect(state.nodes['c1']).toBeUndefined();
    expect(state.rootNodeIds).toEqual([]);

    // insertionTarget was pointing to deleted 'grp', should safely fallback to root
    expect(state.insertionTarget).toEqual({ parentId: null, index: 0 });

    // Initial group node reference was not mutated
    expect(group.children_ids).toEqual(['c1']);
  });

  it('removeNodes retains insertionTarget at the position where deleted group was located in root', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const child1: WaypointNode = { id: 'c1', type: 'manual' };
    const group: WaypointNode = { id: 'grp', type: 'manual_group', children_ids: ['c1'] };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, c1: child1, grp: group, 'wp-2': wp2 },
      rootNodeIds: ['wp-1', 'grp', 'wp-2'],
      insertionTarget: { parentId: 'grp', index: 1 }, // Target was inside grp
      selectedNodeIds: ['grp'],
    });

    useAppStore.getState().removeNodes(['grp']);
    const state = useAppStore.getState();

    expect(state.rootNodeIds).toEqual(['wp-1', 'wp-2']);
    // insertionTarget must stay at root index 1 (between wp-1 and wp-2, where grp was), NOT 0!
    expect(state.insertionTarget).toEqual({ parentId: null, index: 1 });
  });

  it('ungroupNode and moveNodesInTree apply validateAndCorrectInsertionTarget', () => {
    const child1: WaypointNode = { id: 'c1', type: 'manual' };
    const child2: WaypointNode = { id: 'c2', type: 'manual' };
    const group: WaypointNode = { id: 'grp', type: 'manual_group', children_ids: ['c1', 'c2'] };

    useAppStore.setState({
      nodes: { c1: child1, c2: child2, grp: group },
      rootNodeIds: ['grp'],
      insertionTarget: { parentId: 'grp', index: 2 },
    });

    // Ungroup the group
    useAppStore.getState().ungroupNode('grp');
    const state = useAppStore.getState();

    // Group is deleted, insertionTarget should fallback to root index 2
    expect(state.insertionTarget).toEqual({ parentId: null, index: 2 });
  });

  it('addNodes adds multiple nodes in a single history transaction and preserves insertionTarget on explicit placement', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };
    const wp3: WaypointNode = { id: 'wp-3', type: 'manual' };

    useAppStore.setState({
      nodes: { 'wp-1': wp1 },
      rootNodeIds: ['wp-1'],
      insertionTarget: { parentId: null, index: 1 },
      historyPast: [],
      historyFuture: [],
    });

    // Explicit placement at Root index 0
    useAppStore.getState().addNodes([wp2, wp3], null, 0);

    let state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-2', 'wp-3', 'wp-1']);
    expect(state.nodes['wp-2']).toBeDefined();
    expect(state.nodes['wp-3']).toBeDefined();
    // InsertionTarget should NOT be corrupted by explicit root placement
    expect(state.insertionTarget).toEqual({ parentId: null, index: 1 });
    // History should have exactly 1 snapshot
    expect(state.historyPast).toHaveLength(1);

    // Undo should cleanly revert both nodes at once
    useAppStore.getState().undo();
    state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-1']);
    expect(state.nodes['wp-2']).toBeUndefined();
    expect(state.nodes['wp-3']).toBeUndefined();
  });

  it('addNodes advances insertionTarget when placement is NOT explicit', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const wp2: WaypointNode = { id: 'wp-2', type: 'manual' };

    useAppStore.setState({
      nodes: {},
      rootNodeIds: [],
      insertionTarget: { parentId: null, index: 0 },
    });

    useAppStore.getState().addNodes([wp1, wp2]);

    const state = useAppStore.getState();
    expect(state.rootNodeIds).toEqual(['wp-1', 'wp-2']);
    // insertionTarget should advance by 2
    expect(state.insertionTarget).toEqual({ parentId: null, index: 2 });
  });

  it('moveNodesInTree rejects moving inside generator or manual nodes or non-existent nodes', () => {
    const wp1: WaypointNode = { id: 'wp-1', type: 'manual' };
    const gen: WaypointNode = { id: 'gen-1', type: 'generator', children_ids: [] };
    const moving: WaypointNode = { id: 'moving-1', type: 'manual' };

    useAppStore.setState({
      nodes: { 'wp-1': wp1, 'gen-1': gen, 'moving-1': moving },
      rootNodeIds: ['wp-1', 'gen-1', 'moving-1'],
    });

    // 1. Attempt move inside generator -> should be rejected
    useAppStore.getState().moveNodesInTree(['moving-1'], 'gen-1', 'inside');
    expect(useAppStore.getState().rootNodeIds).toEqual(['wp-1', 'gen-1', 'moving-1']);
    expect(useAppStore.getState().nodes['gen-1'].children_ids).toEqual([]);

    // 2. Attempt move inside manual -> should be rejected
    useAppStore.getState().moveNodesInTree(['moving-1'], 'wp-1', 'inside');
    expect(useAppStore.getState().rootNodeIds).toEqual(['wp-1', 'gen-1', 'moving-1']);

    // 3. Attempt move inside non-existent node -> should be rejected
    useAppStore.getState().moveNodesInTree(['moving-1'], 'non-existent', 'inside');
    expect(useAppStore.getState().rootNodeIds).toEqual(['wp-1', 'gen-1', 'moving-1']);
  });

  it('setInsertionTarget validates and corrects invalid parent (e.g. inside generator)', () => {
    const gen: WaypointNode = { id: 'gen-1', type: 'generator', children_ids: ['c1'] };
    const c1: WaypointNode = { id: 'c1', type: 'manual' };

    useAppStore.setState({
      nodes: { 'gen-1': gen, c1 },
      rootNodeIds: ['gen-1'],
    });

    // Attempt to set insertionTarget inside generator
    useAppStore.getState().setInsertionTarget({ parentId: 'gen-1', index: 0 });

    // Should automatically escape outside generator (after gen-1 at Root index 1)
    expect(useAppStore.getState().insertionTarget).toEqual({ parentId: null, index: 1 });
  });
});

describe('NodeSlice - restoreGeneratorSource', () => {
  const t = (x: number) => ({ x, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1 });
  // The generator replaced: a, a group holding g1 and a nested generator (with its parameters), and b.
  const snapshot = {
    topLevelIds: ['a', 'grp', 'b'],
    nodes: {
      a: { id: 'a', type: 'manual', name: 'A', transform: t(0), options: { stop: true } },
      grp: { id: 'grp', type: 'group', name: 'Group', children_ids: ['g1', 'inner'] },
      g1: { id: 'g1', type: 'manual', name: 'G1', transform: t(1) },
      inner: {
        id: 'inner',
        type: 'generator',
        name: 'Inner',
        plugin_id: 'sweep',
        generator_params: { properties: { pitch: 2 } },
        children_ids: ['i1'],
      },
      i1: { id: 'i1', type: 'manual', transform: t(2) },
      b: { id: 'b', type: 'manual', name: 'B', transform: t(3) },
    },
  } as const;
  const generator = (id = 'gen'): WaypointNode => ({
    id,
    type: 'generator',
    children_ids: [`${id}-c0`, `${id}-c1`],
    source_snapshot: JSON.parse(JSON.stringify(snapshot)),
  });
  const withGenerator = (parentId?: string) => {
    const nodes: Record<string, WaypointNode> = {
      before: { id: 'before', type: 'manual', transform: t(-1) },
      gen: generator(),
      'gen-c0': { id: 'gen-c0', type: 'manual', transform: t(0) },
      'gen-c1': { id: 'gen-c1', type: 'manual', transform: t(3) },
      after: { id: 'after', type: 'manual', transform: t(9) },
    };
    if (parentId) {
      nodes[parentId] = { id: parentId, type: 'group', children_ids: ['before', 'gen', 'after'] };
      useAppStore.setState({ nodes, rootNodeIds: [parentId] });
    } else {
      useAppStore.setState({ nodes, rootNodeIds: ['before', 'gen', 'after'] });
    }
  };
  const state = () => useAppStore.getState();
  const named = (ids: string[]) => ids.map((id) => state().nodes[id].name);

  it('puts the original hierarchy back where the generator was, groups and nested generators included', () => {
    withGenerator();

    const restored = state().restoreGeneratorSource('gen');

    expect(state().rootNodeIds).toEqual(['before', ...restored, 'after']);
    expect(named(restored)).toEqual(['A', 'Group', 'B']);
    const group = state().nodes[restored[1]];
    expect(named(group.children_ids!)).toEqual(['G1', 'Inner']);
    const inner = state().nodes[group.children_ids![1]];
    expect(inner.generator_params).toEqual({ properties: { pitch: 2 } });
    expect(inner.children_ids).toHaveLength(1);
    expect(state().nodes[restored[0]].options).toEqual({ stop: true });
  });

  it('keeps the restored nodes out of the route when the generator was suppressed', () => {
    withGenerator();
    state().setNodesSuppressed(['gen'], true);

    const restored = state().restoreGeneratorSource('gen');

    expect(restored.map((id) => state().nodes[id].suppressed)).toEqual([true, true, true]);
  });

  it('removes the generator and its children', () => {
    withGenerator();

    state().restoreGeneratorSource('gen');

    expect(state().nodes['gen']).toBeUndefined();
    expect(state().nodes['gen-c0']).toBeUndefined();
    expect(state().nodes['gen-c1']).toBeUndefined();
  });

  it('restores inside the parent group when the generator sat in one', () => {
    withGenerator('outer');

    const restored = state().restoreGeneratorSource('gen');

    expect(state().rootNodeIds).toEqual(['outer']);
    expect(state().nodes['outer'].children_ids).toEqual(['before', ...restored, 'after']);
  });

  it('gives the restored nodes new ids, so restoring two copies of a generator does not collide', () => {
    withGenerator();

    const first = state().restoreGeneratorSource('gen');
    useAppStore.setState((s) => ({
      nodes: { ...s.nodes, gen2: generator('gen2') },
      rootNodeIds: [...s.rootNodeIds, 'gen2'],
    }));
    const second = state().restoreGeneratorSource('gen2');

    expect(first.some((id) => second.includes(id))).toBe(false);
    expect(first).not.toContain('a');
  });

  it('selects the restored nodes', () => {
    withGenerator();

    const restored = state().restoreGeneratorSource('gen');

    expect(state().selectedNodeIds).toEqual(expect.arrayContaining(restored));
  });

  it('is undone in one step', () => {
    withGenerator();

    state().restoreGeneratorSource('gen');
    state().undo();

    expect(state().rootNodeIds).toEqual(['before', 'gen', 'after']);
    expect(state().nodes['gen'].children_ids).toEqual(['gen-c0', 'gen-c1']);
  });

  it('does nothing for a generator without a snapshot', () => {
    useAppStore.setState({
      nodes: { gen: { id: 'gen', type: 'generator', children_ids: [] } },
      rootNodeIds: ['gen'],
    });

    expect(state().restoreGeneratorSource('gen')).toEqual([]);
    expect(state().rootNodeIds).toEqual(['gen']);
  });
});

describe('NodeSlice - suppress and hide', () => {
  const state = () => useAppStore.getState();
  beforeEach(() => {
    useAppStore.setState({
      nodes: {
        a: { id: 'a', type: 'manual' },
        b: { id: 'b', type: 'manual', suppressed: true },
        g: { id: 'g', type: 'group', children_ids: ['c'] },
        c: { id: 'c', type: 'manual' },
      },
      rootNodeIds: ['a', 'b', 'g'],
      historyPast: [],
      historyFuture: [],
    });
  });

  it('suppresses several nodes in one undo step and stores only true', () => {
    state().setNodesSuppressed(['a', 'g'], true);
    expect(state().nodes.a.suppressed).toBe(true);
    expect(state().nodes.g.suppressed).toBe(true);

    state().setNodesSuppressed(['b'], false);
    expect('suppressed' in state().nodes.b).toBe(false);

    state().undo();
    expect(state().nodes.b.suppressed).toBe(true);
    state().undo();
    expect(state().nodes.a.suppressed).toBeUndefined();
    expect(state().nodes.g.suppressed).toBeUndefined();
  });

  it('records nothing when no node changes', () => {
    state().setNodesSuppressed(['b', 'missing'], true);
    state().setNodesHidden(['a'], false);
    expect(state().historyPast).toHaveLength(0);
  });

  it('hides and shows nodes without touching their suppression', () => {
    state().setNodesHidden(['b', 'c'], true);
    expect(state().nodes.b).toMatchObject({ hidden: true, suppressed: true });
    expect(state().nodes.c.hidden).toBe(true);

    state().setNodesHidden(['c'], false);
    expect(state().nodes.c.hidden).toBeUndefined();
  });

  it('keeps the selection when the selected nodes are suppressed', () => {
    state().selectNodes(['a']);
    state().setNodesSuppressed(['a'], true);
    expect(state().selectedNodeIds).toEqual(['a']);
  });

  it('keeps what was inside a suppressed or hidden group out of the route and off the canvas after ungrouping', () => {
    useAppStore.setState({
      nodes: {
        ...state().nodes,
        g: { id: 'g', type: 'group', suppressed: true, hidden: true, children_ids: ['c', 'd'] },
        d: { id: 'd', type: 'manual', hidden: true },
      },
      waypointSuppressionSets: [
        { id: 'short', name: 'Short', suppressed: { a: false, g: true } },
        { id: 'full', name: 'Full', suppressed: { a: false, g: false } },
      ],
    });

    state().ungroupNode('g');

    expect(state().rootNodeIds).toEqual(['a', 'b', 'c', 'd']);
    expect(state().nodes.c).toMatchObject({ suppressed: true, hidden: true });
    expect(state().nodes.d).toMatchObject({ suppressed: true, hidden: true });
    // A set that suppressed the group now suppresses what it held; a set that did not is left alone.
    expect(state().waypointSuppressionSets[0].suppressed).toMatchObject({ c: true, d: true });
    expect(state().waypointSuppressionSets[1].suppressed).toEqual({ a: false, g: false });

    state().undo();
    expect(state().nodes.g.suppressed).toBe(true);
    expect(state().nodes.c.suppressed).toBeUndefined();
    expect(state().waypointSuppressionSets[0].suppressed).toEqual({ a: false, g: true });
  });

  it('keeps the children of a suppressed generator out of the route after exploding it', () => {
    useAppStore.setState({
      nodes: {
        a: { id: 'a', type: 'manual' },
        gen: { id: 'gen', type: 'generator', suppressed: true, children_ids: ['g1'] },
        g1: { id: 'g1', type: 'manual' },
      },
      rootNodeIds: ['a', 'gen'],
    });

    state().explodeGenerator('gen');

    expect(state().nodes.g1.suppressed).toBe(true);
  });
});
