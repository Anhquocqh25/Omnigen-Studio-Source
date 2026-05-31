import React from 'react';
import type { NodeProps } from '@xyflow/react';
import { Clapperboard, Loader2 } from 'lucide-react';
import type { UpscaleVideoData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

export const UpscaleVideoNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const runNode = useWorkflowStore((state) => state.runNode);
  const nodeData = data as UpscaleVideoData;

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<Clapperboard size={15} className="text-orange-300" />} minWidth={330} onRun={() => runNode(id)}>
      <PortHandle id="sourceVideo" label="source video" type="video" position="left" top={82} />
      <PortHandle id="video" label="video" type="video" position="right" top={82} />
      <div className="flex items-center gap-2">
        <select
          value={nodeData.config.outputSize}
          onChange={(event) => updateNodeData(id, { config: { ...nodeData.config, outputSize: event.target.value as '2k' | '4k' } } as Partial<UpscaleVideoData>)}
          className="nodrag rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-orange-400"
        >
          <option value="2k">2K</option>
          <option value="4k">4K</option>
        </select>
        {nodeData.status === 'running' && <Loader2 size={15} className="animate-spin text-orange-300" />}
        <span className="text-xs text-slate-500">{nodeData.progress || nodeData.error || nodeData.status}</span>
      </div>
      <div className="mt-3 h-36 overflow-hidden rounded-md border border-slate-800 bg-slate-900">
        {nodeData.videoUrl ? (
          <video src={nodeData.videoUrl} className="h-full w-full object-contain" controls />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-600">Upscaled video preview</div>
        )}
      </div>
    </BaseNode>
  );
};
