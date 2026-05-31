import type { Viewport } from '@xyflow/react';
import type { SavedWorkflowVersion, WorkflowEdge, WorkflowJson, WorkflowNode, WorkflowPortType } from '../types';

const WORKFLOW_STORAGE_KEY = 'omnigen.workflow.v1';
const WORKFLOW_VERSIONS_STORAGE_KEY = 'omnigen.workflow.versions.v1';

export const defaultViewport: Viewport = { x: 0, y: 0, zoom: 0.35 };

export function toWorkflowJson(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  name = 'Untitled Workflow',
  viewport: Viewport = defaultViewport
): WorkflowJson {
  return {
    id: `wf_${Date.now()}`,
    name,
    version: 1,
    nodes: nodes.map((node) => {
      const data = stripVolatileWorkflowMedia({ ...node.data } as Record<string, unknown>, node.type);
      const config = (data.config || {}) as Record<string, unknown>;
      delete data.config;
      return {
        id: node.id,
        type: node.type,
        position: node.position,
        data,
        config,
      };
    }),
    connections: edges.map((edge) => ({
      id: edge.id,
      fromNode: edge.source,
      fromPort: edge.sourceHandle || edge.data?.sourcePort || '',
      toNode: edge.target,
      toPort: edge.targetHandle || edge.data?.targetPort || '',
    })),
    viewport,
  };
}

export function stripVolatileWorkflowMedia(data: Record<string, unknown>, type?: string): Record<string, unknown> {
  if (type === 'generate_image') {
    data.generatedImages = [];
  }
  if (type === 'generate_video' || type === 'extend_video') {
    delete data.videoBytes;
    delete data.videoUri;
    delete data.videoUrl;
  }
  if (type === 'upscale_image') {
    delete data.imageUrl;
  }
  if (type === 'upscale_video') {
    delete data.videoBytes;
    delete data.videoUrl;
  }
  if (type === 'upload_video') {
    delete data.videoUrl;
  }
  return data;
}

export function fromWorkflowJson(workflow: WorkflowJson): { nodes: WorkflowNode[]; edges: WorkflowEdge[]; viewport: Viewport; name: string } {
  return {
    name: workflow.name || 'Untitled Workflow',
    viewport: workflow.viewport || defaultViewport,
    nodes: workflow.nodes.map((node) => ({
      id: node.id,
      type: node.type,
      position: node.position,
      data: normalizeLoadedWorkflowData({
        ...node.data,
        config: node.config,
      } as WorkflowNode['data'], node.type),
    })),
    edges: workflow.connections.map((connection) => ({
      id: connection.id,
      source: connection.fromNode,
      sourceHandle: connection.fromPort,
      target: connection.toNode,
      targetHandle: connection.toPort,
      type: 'workflow',
      data: {
        dataType: inferConnectionType(connection.fromPort, connection.toPort),
        sourcePort: connection.fromPort,
        targetPort: connection.toPort,
      },
      style: { stroke: portColor(inferConnectionType(connection.fromPort, connection.toPort)), strokeWidth: 2 },
    })),
  };
}

function normalizeLoadedWorkflowData(data: WorkflowNode['data'], type?: string): WorkflowNode['data'] {
  const normalizedData = stripVolatileWorkflowMedia({ ...data } as Record<string, unknown>, type) as WorkflowNode['data'];
  if ('status' in normalizedData && normalizedData.status === 'running') {
    return { ...normalizedData, status: 'idle', error: undefined } as WorkflowNode['data'];
  }
  if ('status' in normalizedData && normalizedData.status === 'success' && !hasSavedOutput(normalizedData)) {
    return { ...normalizedData, status: 'idle', error: undefined } as WorkflowNode['data'];
  }
  return normalizedData;
}

function hasSavedOutput(data: WorkflowNode['data']) {
  if ('generatedImages' in data) return Array.isArray(data.generatedImages) && data.generatedImages.length > 0;
  if ('videoUri' in data || 'videoBytes' in data || 'videoUrl' in data) return Boolean(data.videoUri || data.videoBytes || data.videoUrl);
  if ('imageUrl' in data) return Boolean(data.imageUrl);
  return true;
}

export function saveWorkflowLocal(workflow: WorkflowJson) {
  localStorage.setItem(WORKFLOW_STORAGE_KEY, JSON.stringify(workflow, null, 2));
}

export function loadWorkflowLocal(): WorkflowJson | null {
  const raw = localStorage.getItem(WORKFLOW_STORAGE_KEY);
  if (!raw) return null;
  return JSON.parse(raw) as WorkflowJson;
}

export function listWorkflowVersions(): SavedWorkflowVersion[] {
  const raw = localStorage.getItem(WORKFLOW_VERSIONS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const versions = JSON.parse(raw) as SavedWorkflowVersion[];
    return Array.isArray(versions) ? versions.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

export function saveWorkflowVersion(workflow: WorkflowJson, name?: string): SavedWorkflowVersion {
  const now = Date.now();
  const trimmedName = (name || workflow.name || 'Untitled Workflow').trim() || 'Untitled Workflow';
  const existingVersions = listWorkflowVersions();
  const savedVersion: SavedWorkflowVersion = {
    id: `wfv_${now}_${Math.random().toString(36).slice(2)}`,
    name: trimmedName,
    createdAt: now,
    updatedAt: now,
    workflow: { ...workflow, name: trimmedName },
  };
  localStorage.setItem(WORKFLOW_VERSIONS_STORAGE_KEY, JSON.stringify([savedVersion, ...existingVersions].slice(0, 40), null, 2));
  return savedVersion;
}

export function loadWorkflowVersion(versionId: string): WorkflowJson | null {
  return listWorkflowVersions().find((version) => version.id === versionId)?.workflow || null;
}

export function deleteWorkflowVersion(versionId: string) {
  const versions = listWorkflowVersions().filter((version) => version.id !== versionId);
  localStorage.setItem(WORKFLOW_VERSIONS_STORAGE_KEY, JSON.stringify(versions, null, 2));
}

export function portColor(type: WorkflowPortType) {
  if (type === 'string') return '#a855f7';
  if (type === 'video') return '#f97316';
  if (type === 'media') return '#34d399';
  return '#22d3ee';
}

function inferConnectionType(fromPort: string, toPort: string): WorkflowPortType {
  const textPorts = ['text', 'text_in', 'prompt'];
  if (textPorts.includes(fromPort) || textPorts.includes(toPort)) return 'string';
  if (/^media \d+$/.test(toPort)) return fromPort === 'video' ? 'video' : 'image';
  if (toPort.startsWith('video ')) return 'video';
  if (toPort.startsWith('image ')) return 'image';
  if (fromPort === 'video' || toPort === 'video' || toPort === 'sourceVideo') return 'video';
  if (fromPort === 'image' || toPort === 'image') return 'image';
  return 'image';
}
