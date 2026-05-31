import React, { useRef } from 'react';
import type { NodeProps } from '@xyflow/react';
import { Link2, Upload, Video } from 'lucide-react';
import type { UploadVideoData, WorkflowNode } from '../types';
import { useWorkflowStore } from '../store/workflowStore';
import { BaseNode } from './BaseNode';
import { PortHandle } from './PortHandle';

export const UploadVideoNode: React.FC<NodeProps<WorkflowNode>> = ({ id, data, selected }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const updateNodeData = useWorkflowStore((state) => state.updateNodeData);
  const nodeData = data as UploadVideoData;

  const setVideo = (payload: Partial<UploadVideoData>) => updateNodeData(id, payload);
  const previewUrl = nodeData.videoUrl || nodeData.videoUri;

  return (
    <BaseNode id={id} selected={selected} title={nodeData.customName} icon={<Video size={16} className="text-orange-300" />}>
      <PortHandle id="video" label="video" type="video" position="right" top={64} />

      <label className="nodrag block">
        <span className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <Link2 size={12} />
          Video URI
        </span>
        <input
          value={nodeData.videoUri || ''}
          onChange={(event) => setVideo({ videoUri: event.target.value.trim(), videoUrl: event.target.value.trim() || nodeData.videoUrl })}
          placeholder="gs://bucket/path/video.mp4"
          className="w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-orange-300"
        />
      </label>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="nodrag mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-orange-500/40 bg-orange-500/5 px-3 py-3 text-sm text-orange-100 hover:bg-orange-500/10"
      >
        <Upload size={16} />
        Upload video preview
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/webm,video/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          const objectUrl = URL.createObjectURL(file);
          setVideo({ videoUrl: objectUrl, videoPath: file.name, mediaId: file.name });
        }}
      />

      {previewUrl && (
        <div className="mt-3 overflow-hidden rounded-md border border-slate-800 bg-slate-900">
          <video src={previewUrl} className="aspect-video w-full bg-black object-contain" controls muted />
        </div>
      )}
      {nodeData.videoPath && <p className="mt-2 truncate text-xs text-slate-500">{nodeData.videoPath}</p>}
      <p className="mt-2 text-[10px] leading-4 text-slate-500">
        Use a GCS URI for real generation. Local upload is preview-only and avoids large base64 payloads.
      </p>
    </BaseNode>
  );
};
