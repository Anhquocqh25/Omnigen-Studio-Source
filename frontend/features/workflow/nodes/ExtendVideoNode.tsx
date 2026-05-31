import React, { useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Download, Loader2, Sparkles, Volume2, VolumeX } from 'lucide-react';
import type { ExtendVideoData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { MediaPreviewModal } from './MediaPreviewModal';
import { PortHandle } from './PortHandle';
import { getVideoModelCapabilities } from '../../../services/geminiService';

const videoModels = [
  ['veo31_fast', 'Veo 3.1 Fast'],
  ['veo31', 'Veo 3.1'],
  ['veo20', 'Veo 2.0'],
];

export const ExtendVideoNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const runNode = useWorkflowStore((state) => state.runNode);
  const nodeData = data as ExtendVideoData;
  const [isPreviewOpen, setPreviewOpen] = useState(false);
  const mappedModel = nodeData.config.videoModel === 'veo31_fast' ? 'veo-3.1-fast-generate-001' : nodeData.config.videoModel === 'veo31' ? 'veo-3.1-generate-001' : nodeData.config.videoModel === 'veo20' ? 'veo-2.0-generate-001' : nodeData.config.videoModel;
  const capabilities = getVideoModelCapabilities(mappedModel);

  const setConfig = (patch: Partial<ExtendVideoData['config']>) => {
    const nextVideoModel = patch.videoModel || nodeData.config.videoModel;
    const nextMappedModel = nextVideoModel === 'veo31_fast' ? 'veo-3.1-fast-generate-001' : nextVideoModel === 'veo31' ? 'veo-3.1-generate-001' : nextVideoModel === 'veo20' ? 'veo-2.0-generate-001' : nextVideoModel;
    const nextCapabilities = getVideoModelCapabilities(nextMappedModel);
    updateNodeData(id, {
      config: {
        ...nodeData.config,
        ...patch,
        duration: 7,
        resolution: '720p',
        includeAudio: Boolean((patch.includeAudio ?? nodeData.config.includeAudio) && nextCapabilities.supportsAudio),
      },
    } as Partial<ExtendVideoData>);
  };
  const downloadVideo = () => {
    if (!nodeData.videoUrl) return;
    const link = document.createElement('a');
    link.href = nodeData.videoUrl;
    link.download = `${nodeData.customName.replace(/\s+/g, '-')}-${Date.now()}.mp4`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<Sparkles size={16} className="text-orange-300" />} minWidth={360} onRun={() => runNode(id)}>
      <PortHandle id="prompt" label="prompt" type="string" position="left" top={76} />
      <PortHandle id="sourceVideo" label="source video" type="video" position="left" top={112} />
      <PortHandle id="video" label="video" type="video" position="right" top={112} />

      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        <select value={nodeData.config.ratio} onChange={(event) => setConfig({ ratio: event.target.value as ExtendVideoData['config']['ratio'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option>9:16</option>
          <option>16:9</option>
        </select>
        <span className="rounded bg-slate-800 px-2 py-1 text-slate-300">extend</span>
        <span className="rounded bg-slate-800 px-2 py-1 text-slate-300" title="Vertex AI video extension outputs 720p">720p</span>
        <select value={nodeData.config.videoModel} onChange={(event) => setConfig({ videoModel: event.target.value })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          {videoModels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <span className="rounded bg-slate-800 px-2 py-1 text-slate-300" title="Vertex AI video extension outputs 7 seconds">7s</span>
        <button
          type="button"
          onClick={() => capabilities.supportsAudio && setConfig({ includeAudio: !nodeData.config.includeAudio })}
          disabled={!capabilities.supportsAudio}
          className={`nodrag inline-flex items-center gap-1 rounded px-2 py-1 ${nodeData.config.includeAudio ? 'bg-orange-500/20 text-orange-200' : 'bg-slate-800 text-slate-300'}`}
          title="Generate audio with extended video"
        >
          {nodeData.config.includeAudio ? <Volume2 size={13} /> : <VolumeX size={13} />}
          Audio
        </button>
      </div>

      <div className="mb-2 rounded border border-orange-400/20 bg-orange-400/10 px-2 py-1 text-[10px] text-orange-100" title="Extend Video source video requirements">
        Input source video should be a Veo MP4 output or GCS URI.
      </div>

      <div className="flex items-center gap-2 text-xs text-slate-400">
        {nodeData.status === 'running' && <Loader2 size={14} className="animate-spin text-emerald-300" />}
        <span className={nodeData.status === 'error' ? 'text-red-300' : nodeData.status === 'success' ? 'text-emerald-300' : ''}>{nodeData.status}</span>
        {nodeData.error && <span className="truncate text-slate-500">{nodeData.error}</span>}
      </div>

      <div className="mt-3 overflow-hidden rounded-md border border-slate-800 bg-slate-900">
        {nodeData.videoUrl ? (
          <div
            className="workflow-video-preview-shell group nodrag"
            role="button"
            tabIndex={0}
            title="Open video preview"
            onClick={() => setPreviewOpen(true)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setPreviewOpen(true);
              }
            }}
          >
            <video src={nodeData.videoUrl} className="workflow-video-preview" muted loop />
            <span className="workflow-media-open-hint">Preview</span>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                downloadVideo();
              }}
              className="nodrag absolute right-2 top-2 inline-flex items-center gap-1 rounded bg-black/70 px-2 py-1 text-[10px] font-semibold text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/90 group-hover:opacity-100"
              title="Download video"
            >
              <Download size={12} />
              Download video
            </button>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-slate-500">Extended video preview</div>
        )}
      </div>
      {isPreviewOpen && nodeData.videoUrl && (
        <MediaPreviewModal
          type="video"
          src={nodeData.videoUrl}
          title={nodeData.customName || 'Extended video'}
          onClose={() => setPreviewOpen(false)}
          onDownload={downloadVideo}
        />
      )}
    </BaseNode>
  );
};
