import React, { useEffect, useRef } from 'react';
import type { NodeProps } from '@xyflow/react';
import { MessageSquareText } from 'lucide-react';
import type { PromptData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

export const PromptNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const nodeData = data as PromptData;

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = 'auto';
    textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
  }, [nodeData.text]);

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<MessageSquareText size={16} className="text-purple-300" />} minWidth={320}>
      <PortHandle id="text_in" label="text in" type="string" position="left" top={76} />
      <PortHandle id="text" label="text" type="string" position="right" top={76} />
      <textarea
        ref={textareaRef}
        value={nodeData.text}
        placeholder="Double click để nhập"
        onChange={(event) => updateNodeData(id, { text: event.target.value })}
        className="nodrag max-h-72 min-h-28 w-full resize-none rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm leading-5 text-slate-100 outline-none focus:border-purple-500"
      />
    </BaseNode>
  );
};
