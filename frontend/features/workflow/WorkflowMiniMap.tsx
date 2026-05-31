import React from 'react';
import { MiniMap } from '@xyflow/react';

export const WorkflowMiniMap: React.FC = () => (
  <MiniMap
    pannable
    zoomable
    className="!rounded-lg !border !border-slate-700 !bg-slate-950/90"
    nodeColor={(node) => {
      if (node.type === 'prompt' || node.type === 'prompt_template') return '#a855f7';
      if (node.type === 'download') return '#22c55e';
      if (node.type === 'upload_video' || node.type === 'generate_video' || node.type === 'extend_video' || node.type === 'upscale_video') return '#f97316';
      return '#22d3ee';
    }}
    maskColor="rgba(2, 6, 23, 0.68)"
  />
);
