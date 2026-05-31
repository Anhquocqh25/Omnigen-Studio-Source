import React, { useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Download, Image, Loader2 } from 'lucide-react';
import type { GenerateImageData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { MediaPreviewModal } from './MediaPreviewModal';
import { PortHandle } from './PortHandle';

const imageModels = [
  ['nanobanana_pro', 'Nano Banana Pro'],
  ['nanobanana', 'Nano Banana'],
  ['imagen4', 'Imagen 4'],
  ['imagen4_fast', 'Imagen 4 Fast'],
  ['imagen4_ultra', 'Imagen 4 Ultra'],
];

export const GenerateImageNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const runNode = useWorkflowStore((state) => state.runNode);
  const nodeData = data as GenerateImageData;
  const [previewImage, setPreviewImage] = useState<{ url: string; index: number } | null>(null);

  const setConfig = (patch: Partial<GenerateImageData['config']>) =>
    updateNodeData(id, { config: { ...nodeData.config, ...patch } } as Partial<GenerateImageData>);

  const downloadImage = async (imageUrl: string, index: number) => {
    const fileName = `${nodeData.customName || 'omnigen-image'}-${index + 1}.png`;
    if (window.workflowApi?.saveImage) {
      await window.workflowApi.saveImage({ imageUrl, fileName });
      return;
    }

    const link = document.createElement('a');
    link.href = imageUrl;
    link.download = fileName;
    link.click();
  };

  const downloadAll = async () => {
    for (const [index, imageUrl] of nodeData.generatedImages.entries()) {
      await downloadImage(imageUrl, index);
    }
  };

  const hasGeneratedImages = nodeData.generatedImages.length > 0;

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<Image size={16} className="text-cyan-300" />} minWidth={320} onRun={() => runNode(id)}>
      <PortHandle id="prompt" label="prompt" type="string" position="left" top={70} />
      <PortHandle id="ref img 1" label="ref img 1" type="image" position="left" top={98} />
      <PortHandle id="ref img 2" label="ref img 2" type="image" position="left" top={126} />
      <PortHandle id="ref img 3" label="ref img 3" type="image" position="left" top={154} />
      <PortHandle id="image 1" label="image 1" type="image" position="right" top={88} />
      <PortHandle id="image 2" label="image 2" type="image" position="right" top={118} />

      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        <select value={nodeData.config.ratio} onChange={(event) => setConfig({ ratio: event.target.value as GenerateImageData['config']['ratio'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option>9:16</option>
          <option>16:9</option>
          <option>1:1</option>
        </select>
        <select value={nodeData.config.quantity} onChange={(event) => setConfig({ quantity: Number(event.target.value) })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option value={1}>1 image</option>
          <option value={2}>2 images</option>
        </select>
        <select value={nodeData.config.quality} onChange={(event) => setConfig({ quality: event.target.value as GenerateImageData['config']['quality'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option>native</option>
          <option>2K</option>
          <option>4K</option>
        </select>
        <select value={nodeData.config.imageModel} onChange={(event) => setConfig({ imageModel: event.target.value })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          {imageModels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <Status status={nodeData.status} error={nodeData.error} />
      <div className={`workflow-image-action-row nodrag ${selected && hasGeneratedImages ? 'is-visible' : ''}`}>
        <div className="flex items-center justify-between rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-1.5">
          <span className="text-xs text-cyan-100">{nodeData.generatedImages.length || 0} generated image(s)</span>
          <button
            onClick={downloadAll}
            disabled={!hasGeneratedImages}
            className="inline-flex items-center gap-1 rounded bg-cyan-500/20 px-2 py-1 text-xs font-medium text-cyan-100 hover:bg-cyan-500/30"
            title="Download all generated images"
          >
            <Download size={13} />
            Download all
          </button>
        </div>
      </div>
      <div className="workflow-image-preview-grid mt-3">
        {nodeData.generatedImages.map((url, index) => (
          <button
            key={url + index}
            onClick={() => setPreviewImage({ url, index })}
            className="workflow-image-preview-button nodrag"
            title="Open image preview"
          >
            <img src={url} className="workflow-image-preview" alt={`Generated image ${index + 1}`} />
            <span className="workflow-media-open-hint">Preview</span>
            {selected && (
              <span className="workflow-image-download-badge">
                View
              </span>
            )}
          </button>
        ))}
        {!nodeData.generatedImages.length && <div className="workflow-image-preview-placeholder">Generated images preview</div>}
      </div>
      {previewImage && (
        <MediaPreviewModal
          type="image"
          src={previewImage.url}
          title={`${nodeData.customName || 'Generated image'} ${previewImage.index + 1}`}
          onClose={() => setPreviewImage(null)}
          onDownload={() => downloadImage(previewImage.url, previewImage.index)}
        />
      )}
    </BaseNode>
  );
};

const Status: React.FC<{ status: string; error?: string }> = ({ status, error }) => (
  <div className="workflow-node-status-line flex items-center gap-2 text-xs text-slate-400">
    {status === 'running' && <Loader2 size={14} className="animate-spin text-emerald-300" />}
    <span className={status === 'error' ? 'text-red-300' : status === 'success' ? 'text-emerald-300' : ''}>{status}</span>
    {error && <span className="truncate text-slate-500">{error}</span>}
  </div>
);
