import React from 'react';
import type { NodeProps } from '@xyflow/react';
import { ClipboardList } from 'lucide-react';
import type { PromptTemplateData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

export const PromptTemplateNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const nodeData = data as PromptTemplateData;

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<ClipboardList size={15} className="text-purple-300" />} minWidth={300}>
      <PortHandle id="text_in" label="text in" type="string" position="left" top={86} />
      <PortHandle id="text" label="text" type="string" position="right" top={86} />
      <textarea
        value={nodeData.template}
        onChange={(event) => updateNodeData(id, { template: event.target.value } as Partial<PromptTemplateData>)}
        placeholder="Template prompt. Use {input} to include connected text."
        className="nodrag min-h-32 w-full resize-y rounded-md border border-slate-800 bg-slate-900 px-3 py-2 text-xs leading-5 text-slate-100 outline-none focus:border-purple-400"
      />
      <p className="mt-2 text-[11px] leading-4 text-slate-500">
        If connected text exists, {`{input}`} is replaced with it. Without {`{input}`}, connected text is appended.
      </p>
    </BaseNode>
  );
};
