import React from 'react';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import { Trash2 } from 'lucide-react';
import { useWorkflowStore } from '../store/workflowStore';
import type { WorkflowEdge as WorkflowEdgeType } from '../types';

export const WorkflowEdge: React.FC<EdgeProps<WorkflowEdgeType>> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  markerEnd,
  style,
  selected,
}) => {
  const deleteEdge = useWorkflowStore((state) => state.deleteEdge);
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      <EdgeLabelRenderer>
        <button
          type="button"
          className={`workflow-edge-delete nodrag nopan${selected ? ' is-selected' : ''}`}
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          title="Delete connection"
          aria-label="Delete connection"
          onClick={(event) => {
            event.stopPropagation();
            deleteEdge(id);
          }}
        >
          <Trash2 size={12} strokeWidth={2.4} />
        </button>
      </EdgeLabelRenderer>
    </>
  );
};
