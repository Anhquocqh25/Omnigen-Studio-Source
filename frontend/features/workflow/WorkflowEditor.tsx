import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  ReactFlow,
  SelectionMode,
  useReactFlow,
  type EdgeTypes,
  type NodeTypes,
  type OnConnect,
  type OnNodeDrag,
  type OnNodesChange,
  type OnEdgesChange,
} from '@xyflow/react';
import { WorkflowMiniMap } from './WorkflowMiniMap';
import { UploadImageNode } from './nodes/UploadImageNode';
import { UploadVideoNode } from './nodes/UploadVideoNode';
import { PromptNode } from './nodes/PromptNode';
import { PromptTemplateNode } from './nodes/PromptTemplateNode';
import { GenerateImageNode } from './nodes/GenerateImageNode';
import { GenerateVideoNode } from './nodes/GenerateVideoNode';
import { ExtendVideoNode } from './nodes/ExtendVideoNode';
import { UpscaleImageNode } from './nodes/UpscaleImageNode';
import { UpscaleVideoNode } from './nodes/UpscaleVideoNode';
import { DownloadNode } from './nodes/DownloadNode';
import { WorkflowEdge } from './edges/WorkflowEdge';
import { useWorkflowStore } from './store/workflowStore';
import type { WorkflowEdge as WorkflowEdgeType, WorkflowNode, WorkflowNodeType } from './types';
import { isWorkflowConnectionValid } from './utils/connectionValidation';

const nodeTypes: NodeTypes = {
  upload_image: UploadImageNode,
  upload_video: UploadVideoNode,
  prompt: PromptNode,
  prompt_template: PromptTemplateNode,
  generate_image: GenerateImageNode,
  generate_video: GenerateVideoNode,
  extend_video: ExtendVideoNode,
  upscale_image: UpscaleImageNode,
  upscale_video: UpscaleVideoNode,
  download: DownloadNode,
};

const edgeTypes: EdgeTypes = {
  workflow: WorkflowEdge,
};

export const WorkflowEditor: React.FC = () => {
  const reactFlow = useReactFlow();
  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);
  const setNodes = useWorkflowStore((state) => state.setNodes);
  const setEdges = useWorkflowStore((state) => state.setEdges);
  const viewport = useWorkflowStore((state) => state.viewport);
  const setViewport = useWorkflowStore((state) => state.setViewport);
  const connect = useWorkflowStore((state) => state.connect);
  const addNode = useWorkflowStore((state) => state.addNode);
  const duplicateNode = useWorkflowStore((state) => state.duplicateNode);
  const pasteNodes = useWorkflowStore((state) => state.pasteNodes);
  const deleteNode = useWorkflowStore((state) => state.deleteNode);
  const renameNode = useWorkflowStore((state) => state.renameNode);
  const setSelectedNode = useWorkflowStore((state) => state.setSelectedNode);
  const selectAllNodes = useWorkflowStore((state) => state.selectAllNodes);
  const [contextMenu, setContextMenu] = useState<{ nodeId: string; x: number; y: number } | null>(null);
  const [clipboard, setClipboard] = useState<{ nodes: WorkflowNode[]; edges: WorkflowEdgeType[] } | null>(null);
  const [pasteCount, setPasteCount] = useState(0);
  const hasAppliedInitialViewport = useRef(false);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      const type = event.dataTransfer.getData('application/omnigen-node') as WorkflowNodeType;
      if (!type) return;
      const position = reactFlow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      addNode(type, position);
    },
    [addNode, reactFlow]
  );

  const onConnect: OnConnect = useCallback((connection) => connect(connection), [connect]);
  const isValidConnection = useCallback(
    (connection) => isWorkflowConnectionValid(connection, nodes, edges),
    [nodes, edges]
  );
  const onNodesChange: OnNodesChange = useCallback((changes) => setNodes(changes), [setNodes]);
  const onEdgesChange: OnEdgesChange = useCallback((changes) => setEdges(changes), [setEdges]);
  const onNodeDrag: OnNodeDrag = useCallback((_event, node) => setSelectedNode(node.id), [setSelectedNode]);

  const selectedNode = useMemo(() => nodes.find((node) => node.id === contextMenu?.nodeId), [contextMenu, nodes]);

  useEffect(() => {
    const handleCanvasShortcuts = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const target = event.target;
      if (isEditableTarget(target)) return;
      const key = event.key.toLowerCase();
      if (key === 'a') {
        event.preventDefault();
        selectAllNodes();
      }
      if (key === '0') {
        event.preventDefault();
        reactFlow.fitView({ padding: 0.05, minZoom: 0.03, maxZoom: 0.55, duration: 220 });
      }
      if (key === 'c') {
        const selectedNodes = nodes.filter((node) => node.selected);
        if (!selectedNodes.length) return;
        const selectedIds = new Set(selectedNodes.map((node) => node.id));
        const selectedEdges = edges.filter((edge) => selectedIds.has(edge.source) && selectedIds.has(edge.target));
        setClipboard({
          nodes: JSON.parse(JSON.stringify(selectedNodes)),
          edges: JSON.parse(JSON.stringify(selectedEdges)),
        });
      }
      if (key === 'v') {
        if (!clipboard?.nodes.length) return;
        event.preventDefault();
        const nextPasteCount = pasteCount + 1;
        setPasteCount(nextPasteCount);
        pasteNodes(clipboard.nodes, clipboard.edges, { x: 70 * nextPasteCount, y: 70 * nextPasteCount });
      }
    };

    window.addEventListener('keydown', handleCanvasShortcuts);
    return () => window.removeEventListener('keydown', handleCanvasShortcuts);
  }, [clipboard, edges, nodes, pasteCount, pasteNodes, reactFlow, selectAllNodes]);

  useEffect(() => {
    if (hasAppliedInitialViewport.current || !nodes.length) return;
    hasAppliedInitialViewport.current = true;
    window.requestAnimationFrame(() => {
      reactFlow.setViewport(viewport, { duration: 0 });
    });
  }, [nodes.length, reactFlow, viewport]);

  return (
    <div
      className="h-full min-h-0 w-full overflow-hidden"
      onDrop={onDrop}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        isValidConnection={isValidConnection}
        onNodeDrag={onNodeDrag}
        onMoveEnd={(_event, viewport) => setViewport(viewport)}
        onSelectionChange={({ nodes }) => setSelectedNode(nodes[0]?.id)}
        onPaneClick={() => setContextMenu(null)}
        onNodeContextMenu={(event, node) => {
          event.preventDefault();
          setContextMenu({ nodeId: node.id, x: event.clientX, y: event.clientY });
        }}
        defaultViewport={viewport}
        minZoom={0.03}
        maxZoom={1.4}
        autoPanOnNodeFocus={false}
        nodesFocusable={false}
        edgesFocusable={false}
        deleteKeyCode={['Backspace', 'Delete']}
        multiSelectionKeyCode={['Control', 'Meta']}
        panOnDrag={[1, 2]}
        selectionKeyCode={null}
        selectionMode={SelectionMode.Partial}
        selectionOnDrag
        defaultEdgeOptions={{ type: 'workflow', animated: false }}
        connectionLineType="bezier"
        connectionMode={ConnectionMode.Loose}
        className="workflow-canvas"
        style={{ width: '100%', height: '100%' }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#334155" />
        <Controls className="!border !border-slate-700 !bg-slate-950/90 !shadow-xl" />
        <WorkflowMiniMap />
      </ReactFlow>

      {contextMenu && selectedNode && (
        <div className="fixed z-50 w-44 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 py-1 text-sm shadow-2xl" style={{ left: contextMenu.x, top: contextMenu.y }}>
          <button
            className="context-menu-item"
            onClick={() => {
              const nextName = window.prompt('Rename node', String((selectedNode.data as any).customName || selectedNode.type));
              if (nextName) renameNode(selectedNode.id, nextName);
              setContextMenu(null);
            }}
          >
            Rename
          </button>
          <button className="context-menu-item" onClick={() => { duplicateNode(selectedNode.id); setContextMenu(null); }}>Duplicate</button>
          <button
            className="context-menu-item"
            onClick={() => {
              setClipboard({ nodes: [JSON.parse(JSON.stringify(selectedNode))], edges: [] });
              setContextMenu(null);
            }}
          >
            Copy
          </button>
          <button className="context-menu-item text-red-300" onClick={() => { deleteNode(selectedNode.id); setContextMenu(null); }}>Delete</button>
        </div>
      )}
    </div>
  );
};

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  const tagName = target.tagName;
  return target.isContentEditable || tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
}
