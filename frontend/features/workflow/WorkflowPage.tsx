import React, { useEffect, useRef } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './workflow.css';
import { WorkflowEditor } from './WorkflowEditor';
import { WorkflowRunPanel } from './WorkflowRunPanel';
import { WorkflowSidebar } from './WorkflowSidebar';
import { WorkflowToolbar } from './WorkflowToolbar';
import { useWorkflowStore } from './store/workflowStore';

export const WorkflowPage: React.FC = () => {
  const nodes = useWorkflowStore((state) => state.nodes);
  const edges = useWorkflowStore((state) => state.edges);
  const viewport = useWorkflowStore((state) => state.viewport);
  const name = useWorkflowStore((state) => state.name);
  const loadLocal = useWorkflowStore((state) => state.loadLocal);
  const saveLocal = useWorkflowStore((state) => state.saveLocal);
  const readyToSaveRef = useRef(false);

  useEffect(() => {
    loadLocal();
    readyToSaveRef.current = true;
  }, [loadLocal]);

  useEffect(() => {
    if (!readyToSaveRef.current) return;
    const timer = window.setTimeout(() => saveLocal(), 350);
    return () => window.clearTimeout(timer);
  }, [nodes, edges, viewport, name, saveLocal]);

  return (
    <ReactFlowProvider>
      <div className="flex h-full min-h-0 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
        <WorkflowSidebar />
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <WorkflowToolbar />
          <div className="h-full min-h-0 flex-1 overflow-hidden">
            <WorkflowEditor />
          </div>
        </div>
        <WorkflowRunPanel />
      </div>
    </ReactFlowProvider>
  );
};
