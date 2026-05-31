import React, { useRef } from 'react';
import type { NodeProps } from '@xyflow/react';
import { ImagePlus, Upload } from 'lucide-react';
import type { UploadImageData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

export const UploadImageNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const nodeData = data as UploadImageData;

  const setImage = (payload: Partial<UploadImageData>) => updateNodeData(id, payload);

  const chooseImage = async () => {
    if (window.workflowApi?.selectImage) {
      const result = await window.workflowApi.selectImage();
      if (!result.canceled && result.imageUrl) {
        setImage({ imageUrl: result.imageUrl, imagePath: result.imagePath, mediaId: result.name });
        return;
      }
    }
    inputRef.current?.click();
  };

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<ImagePlus size={16} className="text-cyan-300" />}>
      <PortHandle id="media" label="media" type="image" position="right" top={64} />
      <button
        onClick={chooseImage}
        className="nodrag flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-cyan-500/40 bg-cyan-500/5 px-3 py-3 text-sm text-cyan-100 hover:bg-cyan-500/10"
      >
        <Upload size={16} />
        Upload image
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setImage({ imageUrl: reader.result, imagePath: file.name, mediaId: file.name });
            }
          };
          reader.readAsDataURL(file);
        }}
      />
      {nodeData.imageUrl && (
        <div className="mt-3 overflow-hidden rounded-md border border-slate-800 bg-slate-900">
          <img src={nodeData.imageUrl} className="h-44 w-full object-cover" />
        </div>
      )}
      {nodeData.imagePath && <p className="mt-2 truncate text-xs text-slate-500">{nodeData.imagePath}</p>}
    </BaseNode>
  );
};
