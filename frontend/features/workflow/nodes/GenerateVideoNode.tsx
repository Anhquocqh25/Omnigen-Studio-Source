import React, { useState } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Download, Loader2, Video, Volume2, VolumeX } from 'lucide-react';
import type { GenerateVideoData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { MediaPreviewModal } from './MediaPreviewModal';
import { PortHandle } from './PortHandle';
import { getVideoModelCapabilities, normalizeVideoSettings } from '../../../services/geminiService';

const videoModels = [
  ['veo31_fast', 'Veo 3.1 Fast'],
  ['veo31', 'Veo 3.1'],
  ['veo30_fast', 'Veo 3.0 Fast'],
  ['veo20', 'Veo 2.0'],
];

export const GenerateVideoNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const runNode = useWorkflowStore((state) => state.runNode);
  const nodeData = data as GenerateVideoData;
  const [isPreviewOpen, setPreviewOpen] = useState(false);
  const selectedModel = videoModels.find(([value]) => value === nodeData.config.videoModel)?.[0] || nodeData.config.videoModel;
  const capabilities = getVideoModelCapabilities(selectedModel === 'veo31_fast' ? 'veo-3.1-fast-generate-001' : selectedModel === 'veo31' ? 'veo-3.1-generate-001' : selectedModel === 'veo30_fast' ? 'veo-3.0-fast-generate-001' : selectedModel === 'veo20' ? 'veo-2.0-generate-001' : selectedModel);

  const setConfig = (patch: Partial<GenerateVideoData['config']>) => {
    const nextConfig = { ...nodeData.config, ...patch };
    const mappedModel = nextConfig.videoModel === 'veo31_fast' ? 'veo-3.1-fast-generate-001' : nextConfig.videoModel === 'veo31' ? 'veo-3.1-generate-001' : nextConfig.videoModel === 'veo30_fast' ? 'veo-3.0-fast-generate-001' : nextConfig.videoModel === 'veo20' ? 'veo-2.0-generate-001' : nextConfig.videoModel;
    const normalized = normalizeVideoSettings({
      aspectRatio: nextConfig.ratio,
      durationSeconds: nextConfig.duration,
      resolution: nextConfig.resolution,
      includeAudio: nextConfig.includeAudio,
    }, mappedModel);
    updateNodeData(id, {
      config: {
        ...nextConfig,
        ratio: normalized.aspectRatio as GenerateVideoData['config']['ratio'],
        duration: normalized.durationSeconds as GenerateVideoData['config']['duration'],
        resolution: normalized.resolution as GenerateVideoData['config']['resolution'],
        includeAudio: Boolean(normalized.includeAudio),
      },
    } as Partial<GenerateVideoData>);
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
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<Video size={16} className="text-orange-300" />} minWidth={360} onRun={() => runNode(id)}>
      <PortHandle id="prompt" label="prompt" type="string" position="left" top={74} />
      <PortHandle id="Start Frame" label="Start Frame" type="image" position="left" top={104} />
      <PortHandle id="End Frame" label="End Frame" type="image" position="left" top={134} />
      <PortHandle id="video" label="video" type="video" position="right" top={104} />

      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        <select value={nodeData.config.ratio} onChange={(event) => setConfig({ ratio: event.target.value as GenerateVideoData['config']['ratio'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option>9:16</option>
          <option>16:9</option>
        </select>
        <span className="rounded bg-slate-800 px-2 py-1 text-slate-300">1 video</span>
        <span className="rounded bg-slate-800 px-2 py-1 text-slate-300">native</span>
        <select value={nodeData.config.resolution || '720p'} onChange={(event) => setConfig({ resolution: event.target.value as GenerateVideoData['config']['resolution'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option value="720p">720p</option>
          {capabilities.supportsResolution && <option value="1080p">1080p</option>}
        </select>
        <select value={nodeData.config.videoModel} onChange={(event) => setConfig({ videoModel: event.target.value })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          {videoModels.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select value={nodeData.config.videoMode} onChange={(event) => setConfig({ videoMode: event.target.value as GenerateVideoData['config']['videoMode'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          <option>FRAME</option>
          <option>TEXT</option>
        </select>
        <select value={nodeData.config.duration} onChange={(event) => setConfig({ duration: Number(event.target.value) as GenerateVideoData['config']['duration'] })} className="nodrag rounded bg-slate-800 px-2 py-1 text-slate-200">
          {capabilities.durationOptions.map((duration) => <option key={duration} value={duration}>{duration}s</option>)}
        </select>
        <button
          type="button"
          onClick={() => capabilities.supportsAudio && setConfig({ includeAudio: !nodeData.config.includeAudio })}
          disabled={!capabilities.supportsAudio}
          className={`nodrag inline-flex items-center gap-1 rounded px-2 py-1 ${nodeData.config.includeAudio ? 'bg-orange-500/20 text-orange-200' : 'bg-slate-800 text-slate-300'}`}
          title="Generate audio with video"
        >
          {nodeData.config.includeAudio ? <Volume2 size={13} /> : <VolumeX size={13} />}
          Audio
        </button>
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
          <div className="py-12 text-center text-xs text-slate-500">Video result preview</div>
        )}
      </div>
      {isPreviewOpen && nodeData.videoUrl && (
        <MediaPreviewModal
          type="video"
          src={nodeData.videoUrl}
          title={nodeData.customName || 'Generated video'}
          onClose={() => setPreviewOpen(false)}
          onDownload={downloadVideo}
        />
      )}
    </BaseNode>
  );
};
