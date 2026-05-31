import React from 'react';
import { Copy, Play, Trash2 } from 'lucide-react';
import { useWorkflowStore } from '../store/workflowStore';

type BaseNodeProps = {
  id: string;
  selected?: boolean;
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  minWidth?: number;
  onRun?: () => void | Promise<void>;
};

export const BaseNode: React.FC<BaseNodeProps> = ({ id, selected, title, icon, children, minWidth = 280, onRun }) => {
  const renameNode = useWorkflowStore((state) => state.renameNode);
  const duplicateNode = useWorkflowStore((state) => state.duplicateNode);
  const deleteNode = useWorkflowStore((state) => state.deleteNode);
  const stopNodeAction = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      className={`relative rounded-lg border bg-slate-950/95 shadow-2xl backdrop-blur ${selected ? 'border-purple-500 ring-2 ring-purple-500/30' : 'border-slate-700'}`}
      style={{ width: minWidth, maxWidth: minWidth }}
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {icon}
          <input
            value={title}
            onChange={(event) => renameNode(id, event.target.value)}
            className="nodrag min-w-0 bg-transparent text-sm font-semibold text-slate-100 outline-none"
          />
        </div>
        <div className="nodrag flex items-center gap-1">
          {onRun && (
            <button
              onMouseDown={stopNodeAction}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void Promise.resolve(onRun()).catch(() => undefined);
              }}
              tabIndex={-1}
              className="rounded-md p-1.5 text-emerald-300 hover:bg-emerald-400/10"
              title="Run selected node"
            >
              <Play size={14} />
            </button>
          )}
          <button
            onMouseDown={stopNodeAction}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              duplicateNode(id);
            }}
            tabIndex={-1}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            title="Duplicate"
          >
            <Copy size={14} />
          </button>
          <button
            onMouseDown={stopNodeAction}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              deleteNode(id);
            }}
            tabIndex={-1}
            className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-300"
            title="Delete"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
};
