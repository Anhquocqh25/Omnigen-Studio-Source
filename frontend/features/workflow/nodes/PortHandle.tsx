import React from 'react';
import { Handle, Position } from '@xyflow/react';
import type { WorkflowPortType } from '../types';

const colors: Record<WorkflowPortType, string> = {
  string: '#a855f7',
  image: '#22d3ee',
  video: '#f97316',
  media: '#34d399',
};

type PortHandleProps = {
  id: string;
  label: string;
  type: WorkflowPortType;
  position: 'left' | 'right';
  top: number;
};

export const PortHandle: React.FC<PortHandleProps> = ({ id, label, type, position, top }) => {
  const isSource = position === 'right';
  return (
    <div
      className={`absolute flex items-center gap-2 text-[10px] uppercase tracking-wide text-slate-400 ${isSource ? 'right-2 flex-row-reverse' : 'left-2'}`}
      style={{ top }}
      title={label}
    >
      <Handle
        id={id}
        type={isSource ? 'source' : 'target'}
        position={isSource ? Position.Right : Position.Left}
        className="workflow-port-handle !border-2 !border-slate-950"
        style={{ background: colors[type], [isSource ? 'right' : 'left']: -13 }}
      />
      <span className="workflow-port-label pointer-events-none">{label}</span>
    </div>
  );
};
