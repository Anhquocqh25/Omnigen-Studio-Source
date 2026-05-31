import type { Connection, Edge, Node } from '@xyflow/react';
import type { WorkflowNodeData, WorkflowNodeType, WorkflowPortType } from '../types';

type PortMap = Record<string, WorkflowPortType>;

const outputPorts: Record<WorkflowNodeType, PortMap> = {
  upload_image: { media: 'image' },
  upload_video: { video: 'video' },
  prompt: { text: 'string' },
  prompt_template: { text: 'string' },
  generate_image: { 'image 1': 'image', 'image 2': 'image' },
  generate_video: { video: 'video' },
  extend_video: { video: 'video' },
  upscale_image: { image: 'image' },
  upscale_video: { video: 'video' },
  download: {},
};

const inputPorts: Record<WorkflowNodeType, PortMap> = {
  upload_image: {},
  upload_video: {},
  prompt: { text_in: 'string' },
  prompt_template: { text_in: 'string' },
  generate_image: {
    prompt: 'string',
    'ref img 1': 'image',
    'ref img 2': 'image',
    'ref img 3': 'image',
  },
  generate_video: {
    prompt: 'string',
    'Start Frame': 'image',
    'End Frame': 'image',
  },
  extend_video: {
    prompt: 'string',
    sourceVideo: 'video',
  },
  upscale_image: {
    image: 'image',
  },
  upscale_video: {
    sourceVideo: 'video',
  },
  download: {},
};

export function getPortType(nodeType: WorkflowNodeType, handleId: string | null | undefined, direction: 'source' | 'target') {
  if (!handleId) return null;
  if (nodeType === 'download' && direction === 'target' && /^media \d+$/.test(handleId)) {
    return 'media';
  }
  const map = direction === 'source' ? outputPorts[nodeType] : inputPorts[nodeType];
  return map[handleId] || null;
}

export function isWorkflowConnectionValid(
  connection: Connection,
  nodes: Node<WorkflowNodeData, WorkflowNodeType>[],
  edges: Edge[]
) {
  return Boolean(normalizeWorkflowConnection(connection, nodes, edges));
}

export function normalizeWorkflowConnection(
  connection: Connection,
  nodes: Node<WorkflowNodeData, WorkflowNodeType>[],
  edges: Edge[]
): Connection | null {
  if (!connection.source || !connection.target || connection.source === connection.target) return null;

  if (isDirectionalConnectionValid(connection, nodes, edges)) return connection;

  const reversed: Connection = {
    source: connection.target,
    sourceHandle: connection.targetHandle,
    target: connection.source,
    targetHandle: connection.sourceHandle,
  };
  if (isDirectionalConnectionValid(reversed, nodes, edges)) return reversed;

  return null;
}

function isDirectionalConnectionValid(
  connection: Connection,
  nodes: Node<WorkflowNodeData, WorkflowNodeType>[],
  edges: Edge[]
) {
  if (!connection.source || !connection.target || connection.source === connection.target) return false;

  const source = nodes.find((node) => node.id === connection.source);
  const target = nodes.find((node) => node.id === connection.target);
  if (!source?.type || !target?.type) return false;

  const sourceType = getPortType(source.type, connection.sourceHandle, 'source');
  const targetType = getPortType(target.type, connection.targetHandle, 'target');
  const mediaTargetMatches = targetType === 'media' && (sourceType === 'image' || sourceType === 'video');
  if (!sourceType || !targetType || (!mediaTargetMatches && sourceType !== targetType)) return false;

  return !edges.some(
    (edge) =>
      edge.target === connection.target &&
      edge.targetHandle === connection.targetHandle &&
      edge.id !== `edge_${connection.source}_${connection.sourceHandle}_${connection.target}_${connection.targetHandle}`
  );
}

export function connectionDataType(connection: Connection, nodes: Node<WorkflowNodeData, WorkflowNodeType>[]) {
  const source = nodes.find((node) => node.id === connection.source);
  return getPortType(source?.type as WorkflowNodeType, connection.sourceHandle, 'source') || 'image';
}
