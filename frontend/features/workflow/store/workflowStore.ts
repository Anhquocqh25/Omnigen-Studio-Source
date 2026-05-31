import { create } from 'zustand';
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type Viewport,
} from '@xyflow/react';
import type { SavedWorkflowVersion, WorkflowEdge, WorkflowNode, WorkflowNodeData, WorkflowNodeType } from '../types';
import type { WorkflowRunEvent } from '../types';
import { connectionDataType, normalizeWorkflowConnection } from '../utils/connectionValidation';
import {
  defaultViewport,
  deleteWorkflowVersion,
  fromWorkflowJson,
  listWorkflowVersions,
  loadWorkflowLocal,
  loadWorkflowVersion,
  portColor,
  saveWorkflowLocal,
  saveWorkflowVersion,
  toWorkflowJson,
} from '../utils/workflowSerialization';
import { runSingleNode, runWorkflow } from '../utils/workflowRunner';

let activeRunController: AbortController | undefined;

type WorkflowState = {
  name: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  viewport: Viewport;
  runEvents: WorkflowRunEvent[];
  workflowVersions: SavedWorkflowVersion[];
  isRunning: boolean;
  runPanelOpen: boolean;
  selectedNodeId?: string;
  setNodes: (changes: NodeChange[]) => void;
  setEdges: (changes: EdgeChange[]) => void;
  connect: (connection: Connection) => void;
  addNode: (type: WorkflowNodeType, position: { x: number; y: number }) => void;
  updateNodeData: (nodeId: string, data: Partial<WorkflowNodeData>) => void;
  renameNode: (nodeId: string, customName: string) => void;
  duplicateNode: (nodeId: string) => void;
  pasteNodes: (copiedNodes: WorkflowNode[], copiedEdges: WorkflowEdge[], offset: { x: number; y: number }) => void;
  deleteNode: (nodeId: string) => void;
  deleteEdge: (edgeId: string) => void;
  setSelectedNode: (nodeId?: string) => void;
  selectAllNodes: () => void;
  setViewport: (viewport: Viewport) => void;
  newWorkflow: () => void;
  resetDefault: () => void;
  saveLocal: () => void;
  loadLocal: () => boolean;
  saveVersion: (name?: string) => void;
  loadVersion: (versionId: string) => boolean;
  deleteVersion: (versionId: string) => void;
  refreshVersions: () => void;
  exportJson: () => string;
  importJson: (content: string) => void;
  addRunEvent: (event: Omit<WorkflowRunEvent, 'id' | 'time'>) => void;
  clearRunEvents: () => void;
  toggleRunPanel: () => void;
  stopRun: () => void;
  runNode: (nodeId: string) => Promise<void>;
  runAll: () => Promise<void>;
};

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  name: 'Fashion Review Workflow',
  ...createDefaultWorkflow(),
  runEvents: [],
  workflowVersions: listWorkflowVersions(),
  isRunning: false,
  runPanelOpen: true,
  selectedNodeId: undefined,
  setNodes: (changes) => set({ nodes: applyNodeChanges(changes, get().nodes) as WorkflowNode[] }),
  setEdges: (changes) => set({ edges: applyEdgeChanges(changes, get().edges) as WorkflowEdge[] }),
  connect: (connection) => {
    const { nodes, edges } = get();
    const normalizedConnection = normalizeWorkflowConnection(connection, nodes, edges);
    if (!normalizedConnection) return;
    const dataType = connectionDataType(normalizedConnection, nodes);
    const edge: WorkflowEdge = {
      ...normalizedConnection,
      id: `edge_${normalizedConnection.source}_${normalizedConnection.sourceHandle}_${normalizedConnection.target}_${normalizedConnection.targetHandle}`,
      type: 'workflow',
      animated: false,
      data: {
        dataType,
        sourcePort: normalizedConnection.sourceHandle || '',
        targetPort: normalizedConnection.targetHandle || '',
      },
      style: { stroke: portColor(dataType), strokeWidth: 2 },
    } as WorkflowEdge;
    set({ edges: addEdge(edge, edges) as WorkflowEdge[] });
  },
  addNode: (type, position) => {
    const node = createNode(type, position);
    set({ nodes: [...get().nodes, node], selectedNodeId: node.id });
  },
  updateNodeData: (nodeId, data) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...data } as WorkflowNodeData } : node
      ),
    });
  },
  renameNode: (nodeId, customName) => {
    get().updateNodeData(nodeId, { customName } as Partial<WorkflowNodeData>);
  },
  duplicateNode: (nodeId) => {
    const source = get().nodes.find((node) => node.id === nodeId);
    if (!source) return;
    const duplicate: WorkflowNode = {
      ...source,
      id: `node_${Date.now()}`,
      selected: false,
      position: { x: source.position.x + 40, y: source.position.y + 40 },
      data: JSON.parse(JSON.stringify(source.data)),
    };
    set({ nodes: [...get().nodes, duplicate], selectedNodeId: duplicate.id });
  },
  pasteNodes: (copiedNodes, copiedEdges, offset) => {
    if (!copiedNodes.length) return;
    const now = Date.now();
    const idMap = new Map<string, string>();
    const pastedNodes = copiedNodes.map((node, index) => {
      const nextId = `node_${now}_${index}`;
      idMap.set(node.id, nextId);
      return {
        ...node,
        id: nextId,
        selected: true,
        position: { x: node.position.x + offset.x, y: node.position.y + offset.y },
        data: resetCopiedNodeData(JSON.parse(JSON.stringify(node.data)), node.type),
      } as WorkflowNode;
    });
    const pastedEdges = copiedEdges
      .filter((edge) => idMap.has(edge.source) && idMap.has(edge.target))
      .map((edge, index) => {
        const source = idMap.get(edge.source) || edge.source;
        const target = idMap.get(edge.target) || edge.target;
        return {
          ...edge,
          id: `edge_${source}_${edge.sourceHandle || ''}_${target}_${edge.targetHandle || ''}_${now}_${index}`,
          source,
          target,
          selected: false,
        } as WorkflowEdge;
      });
    set({
      nodes: [...get().nodes.map((node) => ({ ...node, selected: false })), ...pastedNodes],
      edges: [...get().edges, ...pastedEdges],
      selectedNodeId: pastedNodes[0]?.id,
    });
  },
  deleteNode: (nodeId) => {
    set({
      nodes: get().nodes.filter((node) => node.id !== nodeId),
      edges: get().edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId),
      selectedNodeId: undefined,
    });
  },
  deleteEdge: (edgeId) => {
    set({ edges: get().edges.filter((edge) => edge.id !== edgeId) });
  },
  setSelectedNode: (selectedNodeId) => set({ selectedNodeId }),
  selectAllNodes: () => {
    const nodes = get().nodes.map((node) => ({ ...node, selected: true }));
    set({ nodes, selectedNodeId: nodes[0]?.id });
  },
  setViewport: (viewport) => set({ viewport }),
  newWorkflow: () =>
    set({
      name: 'Untitled Workflow',
      ...createBlankWorkflow(),
      runEvents: [],
      selectedNodeId: undefined,
    }),
  resetDefault: () => set({ name: 'Fashion Review Workflow', ...createDefaultWorkflow(), selectedNodeId: undefined }),
  saveLocal: () => {
    const { nodes, edges, name, viewport } = get();
    saveWorkflowLocal(toWorkflowJson(nodes, edges, name, viewport));
  },
  loadLocal: () => {
    const workflow = loadWorkflowLocal();
    if (!workflow) return false;
    const restored = fromWorkflowJson(workflow);
    set({ name: restored.name, nodes: restored.nodes, edges: restored.edges, viewport: restored.viewport });
    return true;
  },
  saveVersion: (versionName) => {
    const { nodes, edges, name, viewport } = get();
    saveWorkflowVersion(toWorkflowJson(nodes, edges, name, viewport), versionName || name);
    set({ workflowVersions: listWorkflowVersions() });
  },
  loadVersion: (versionId) => {
    const workflow = loadWorkflowVersion(versionId);
    if (!workflow) return false;
    const restored = fromWorkflowJson(workflow);
    set({ name: restored.name, nodes: restored.nodes, edges: restored.edges, viewport: restored.viewport, selectedNodeId: undefined });
    return true;
  },
  deleteVersion: (versionId) => {
    deleteWorkflowVersion(versionId);
    set({ workflowVersions: listWorkflowVersions() });
  },
  refreshVersions: () => set({ workflowVersions: listWorkflowVersions() }),
  exportJson: () => {
    const { nodes, edges, name, viewport } = get();
    return JSON.stringify(toWorkflowJson(nodes, edges, name, viewport), null, 2);
  },
  importJson: (content) => {
    const workflow = JSON.parse(content);
    saveWorkflowVersion(workflow, workflow.name || 'Imported Workflow');
    const restored = fromWorkflowJson(workflow);
    set({ name: restored.name, nodes: restored.nodes, edges: restored.edges, viewport: restored.viewport, workflowVersions: listWorkflowVersions() });
  },
  addRunEvent: (event) => {
    const entry: WorkflowRunEvent = {
      ...event,
      id: `event_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      time: Date.now(),
    };
    set({ runEvents: [...get().runEvents, entry].slice(-80) });
  },
  clearRunEvents: () => set({ runEvents: [] }),
  toggleRunPanel: () => set((state) => ({ runPanelOpen: !state.runPanelOpen })),
  stopRun: () => {
    activeRunController?.abort();
    activeRunController = undefined;
    set({
      isRunning: false,
      nodes: get().nodes.map((node) => ({
        ...node,
        data: markRunningNodeStopped(node.data),
      })),
    });
    get().addRunEvent({ level: 'info', message: 'Workflow run stopped by user' });
  },
  runNode: async (nodeId) => {
    if (get().isRunning) {
      get().addRunEvent({ level: 'info', nodeId, message: 'A workflow run is already active. Press Stop before starting another run.' });
      return;
    }
    const controller = new AbortController();
    activeRunController = controller;
    set({ isRunning: true });
    try {
      const callbacks = {
        updateNodeData: (nodeId: string, data: Partial<WorkflowNodeData>) => {
          if (controller.signal.aborted && (data as { status?: string }).status === 'success') return;
          get().updateNodeData(nodeId, data);
        },
        onEvent: get().addRunEvent,
        signal: controller.signal,
      };
      await runSingleNode(nodeId, get().nodes, get().edges, callbacks);
    } finally {
      if (activeRunController === controller) activeRunController = undefined;
      set({ isRunning: false });
    }
  },
  runAll: async () => {
    if (get().isRunning) {
      get().addRunEvent({ level: 'info', message: 'A workflow run is already active. Press Stop before starting another run.' });
      return;
    }
    const controller = new AbortController();
    activeRunController = controller;
    set({ isRunning: true });
    try {
      const callbacks = {
        updateNodeData: (nodeId: string, data: Partial<WorkflowNodeData>) => {
          if (controller.signal.aborted && (data as { status?: string }).status === 'success') return;
          get().updateNodeData(nodeId, data);
        },
        onEvent: get().addRunEvent,
        signal: controller.signal,
      };
      await runWorkflow(get().nodes, get().edges, callbacks);
    } finally {
      if (activeRunController === controller) activeRunController = undefined;
      set({ isRunning: false });
    }
  },
}));

function createDefaultWorkflow(): Pick<WorkflowState, 'nodes' | 'edges' | 'viewport'> {
  const nodes: WorkflowNode[] = [
    {
      id: 'node_model',
      type: 'upload_image',
      position: { x: 80, y: 120 },
      data: { customName: 'người mẫu' },
    },
    {
      id: 'node_outfit',
      type: 'upload_image',
      position: { x: 80, y: 360 },
      data: { customName: 'mẫu đồ' },
    },
    {
      id: 'node_image_prompt',
      type: 'prompt',
      position: { x: 390, y: 150 },
      data: {
        customName: 'Image Prompt',
        text: 'Replace the outfit worn by the girl in reference image 1 with the dress from reference image 2. Keep the same girl, body shape, face, pose, and background. Remove any logo or handbag accessories. Give the girl a subtle natural smile. Create a realistic full-body fashion review image.',
      },
    },
    {
      id: 'node_generate_image',
      type: 'generate_image',
      position: { x: 780, y: 135 },
      data: {
        customName: 'Generate Image',
        status: 'idle',
        generatedImages: [],
        config: { ratio: '9:16', quantity: 2, quality: '4K', imageModel: 'nanobanana_pro' },
      },
    },
    {
      id: 'node_motion_prompt',
      type: 'prompt',
      position: { x: 390, y: 520 },
      data: {
        customName: 'Motion Prompt',
        text: 'Create an 8-second fashion review video. The girl keeps her face and outfit consistent, gently steps forward, turns slightly left and right to show the dress, lightly holds the skirt fabric, smiles naturally, and looks at the camera. Keep motion realistic, elegant, and smooth. No extra people, no distorted hands, no outfit changes.',
      },
    },
    {
      id: 'node_generate_video_1',
      type: 'generate_video',
      position: { x: 1180, y: 140 },
      data: {
        customName: 'Generate Video 1',
        status: 'idle',
        config: {
          ratio: '9:16',
          quantity: 1,
          quality: 'native',
          videoModel: 'veo31_fast',
          videoMode: 'FRAME',
          duration: 8,
          resolution: '720p',
          includeAudio: false,
        },
      },
    },
    {
      id: 'node_generate_video_2',
      type: 'generate_video',
      position: { x: 1180, y: 520 },
      data: {
        customName: 'Generate Video 2',
        status: 'idle',
        config: {
          ratio: '9:16',
          quantity: 1,
          quality: 'native',
          videoModel: 'veo31_fast',
          videoMode: 'FRAME',
          duration: 8,
          resolution: '720p',
          includeAudio: false,
        },
      },
    },
  ];

  const edges: WorkflowEdge[] = [
    edge('node_outfit', 'media', 'node_generate_image', 'ref img 1', 'image'),
    edge('node_model', 'media', 'node_generate_image', 'ref img 2', 'image'),
    edge('node_image_prompt', 'text', 'node_generate_image', 'prompt', 'string'),
    edge('node_generate_image', 'image 1', 'node_generate_video_1', 'Start Frame', 'image'),
    edge('node_generate_image', 'image 2', 'node_generate_video_2', 'Start Frame', 'image'),
    edge('node_motion_prompt', 'text', 'node_generate_video_1', 'prompt', 'string'),
    edge('node_motion_prompt', 'text', 'node_generate_video_2', 'prompt', 'string'),
  ];

  return { nodes, edges, viewport: defaultViewport };
}

function createBlankWorkflow(): Pick<WorkflowState, 'nodes' | 'edges' | 'viewport'> {
  return { nodes: [], edges: [], viewport: defaultViewport };
}

function edge(source: string, sourceHandle: string, target: string, targetHandle: string, dataType: 'string' | 'image' | 'video'): WorkflowEdge {
  return {
    id: `edge_${source}_${sourceHandle}_${target}_${targetHandle}`,
    source,
    sourceHandle,
    target,
    targetHandle,
    type: 'workflow',
    data: { dataType, sourcePort: sourceHandle, targetPort: targetHandle },
    style: { stroke: portColor(dataType), strokeWidth: 2 },
  };
}

function createNode(type: WorkflowNodeType, position: { x: number; y: number }): WorkflowNode {
  const id = `node_${Date.now()}`;
  if (type === 'upload_image') return { id, type, position, data: { customName: 'Upload Image' } };
  if (type === 'upload_video') return { id, type, position, data: { customName: 'Upload Video' } };
  if (type === 'prompt') return { id, type, position, data: { customName: 'Prompt', text: '' } };
  if (type === 'prompt_template') return { id, type, position, data: { customName: 'Prompt Template', template: '{input}' } };
  if (type === 'download') return { id, type, position, data: { customName: 'Download', status: 'idle', outputSize: 'original' } };
  if (type === 'upscale_image') {
    return {
      id,
      type,
      position,
      data: { customName: 'Upscale Image', status: 'idle', config: { outputSize: '2k' } },
    };
  }
  if (type === 'upscale_video') {
    return {
      id,
      type,
      position,
      data: { customName: 'Upscale Video', status: 'idle', config: { outputSize: '2k' } },
    };
  }
  if (type === 'generate_image') {
    return {
      id,
      type,
      position,
      data: {
        customName: 'Generate Image',
        status: 'idle',
        generatedImages: [],
        config: { ratio: '9:16', quantity: 2, quality: '4K', imageModel: 'nanobanana_pro' },
      },
    };
  }
  if (type === 'extend_video') {
    return {
      id,
      type,
      position,
      data: {
        customName: 'Extend Video',
        status: 'idle',
        config: {
          ratio: '9:16',
          quantity: 1,
          quality: 'native',
          videoModel: 'veo31_fast',
          duration: 7,
          resolution: '720p',
          includeAudio: false,
        },
      },
    };
  }
  return {
    id,
    type,
    position,
    data: {
      customName: 'Generate Video',
      status: 'idle',
      config: {
        ratio: '9:16',
        quantity: 1,
        quality: 'native',
        videoModel: 'veo31_fast',
        videoMode: 'FRAME',
        duration: 8,
        resolution: '720p',
        includeAudio: false,
      },
    },
  };
}

function resetCopiedNodeData(data: WorkflowNodeData, type: WorkflowNodeType): WorkflowNodeData {
  if (type === 'generate_image') {
    return { ...data, status: 'idle', error: undefined, generatedImages: [] } as WorkflowNodeData;
  }
  if (type === 'upscale_image') {
    const nextData = { ...data, status: 'idle', error: undefined, progress: undefined } as Record<string, unknown>;
    delete nextData.imageUrl;
    delete nextData.mimeType;
    return nextData as WorkflowNodeData;
  }
  if (type === 'generate_video' || type === 'extend_video' || type === 'upscale_video') {
    const nextData = { ...data, status: 'idle', error: undefined } as Record<string, unknown>;
    delete nextData.videoUrl;
    delete nextData.videoUri;
    delete nextData.videoBytes;
    delete nextData.mimeType;
    return nextData as WorkflowNodeData;
  }
  if (type === 'upload_video') {
    const nextData = { ...data } as Record<string, unknown>;
    delete nextData.videoUrl;
    return nextData as WorkflowNodeData;
  }
  return data;
}

function markRunningNodeStopped(data: WorkflowNodeData): WorkflowNodeData {
  if (!('status' in data) || data.status !== 'running') return data;
  return { ...data, status: 'error', error: 'Stopped by user' } as WorkflowNodeData;
}
