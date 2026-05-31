import React from 'react';
import type { NodeProps } from '@xyflow/react';
import { ImageUp, Loader2 } from 'lucide-react';
import type { UpscaleImageData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

export const UpscaleImageNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const runNode = useWorkflowStore((state) => state.runNode);
  const nodeData = data as UpscaleImageData;

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<ImageUp size={15} className="text-cyan-300" />} minWidth={310} onRun={() => runNode(id)}>
      <PortHandle id="image" label="image" type="image" position="left" top={82} />
      <PortHandle id="image" label="image" type="image" position="right" top={82} />
      <div className="flex items-center gap-2">
        <select
          value={nodeData.config.outputSize}
          onChange={(event) => updateNodeData(id, { config: { ...nodeData.config, outputSize: event.target.value as '2k' | '4k' } } as Partial<UpscaleImageData>)}
          className="nodrag rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-400"
        >
          <option value="2k">2K</option>
          <option value="4k">4K</option>
        </select>
        {nodeData.status === 'running' && <Loader2 size={15} className="animate-spin text-cyan-300" />}
        <span className="text-xs text-slate-500">{nodeData.progress || nodeData.error || nodeData.status}</span>
      </div>
      <div className="mt-3 h-36 overflow-hidden rounded-md border border-slate-800 bg-slate-900">
        {nodeData.imageUrl ? (
          <img src={nodeData.imageUrl} alt="Upscaled result" className="h-full w-full object-contain" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-600">Upscaled image preview</div>
        )}
      </div>
    </BaseNode>
  );
};
