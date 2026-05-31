import React, { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Circle, Loader2, Trash2 } from 'lucide-react';
import { useWorkflowStore } from './store/workflowStore';
import type { ExtendVideoData, GenerateImageData, GenerateVideoData, UpscaleImageData, UpscaleVideoData, WorkflowRunEventLevel } from './types';

const runnableTypes = new Set(['generate_image', 'generate_video', 'extend_video', 'upscale_image', 'upscale_video']);

export const WorkflowRunPanel: React.FC = () => {
  const nodes = useWorkflowStore((state) => state.nodes);
  const events = useWorkflowStore((state) => state.runEvents);
  const isRunning = useWorkflowStore((state) => state.isRunning);
  const clearRunEvents = useWorkflowStore((state) => state.clearRunEvents);
  const panelOpen = useWorkflowStore((state) => state.runPanelOpen);
  const togglePanel = useWorkflowStore((state) => state.toggleRunPanel);
  const runnableNodes = nodes.filter((node) => runnableTypes.has(node.type));
  const hasRunningNodes = runnableNodes.some((node) => (node.data as GenerateImageData | GenerateVideoData | ExtendVideoData | UpscaleImageData | UpscaleVideoData).status === 'running');
  const lastRunSucceeded = runnableNodes.length > 0 && runnableNodes.every((node) => {
    const status = (node.data as GenerateImageData | GenerateVideoData | ExtendVideoData | UpscaleImageData | UpscaleVideoData).status;
    return status === 'success' || status === 'idle';
  });
  const lastError = [...events].reverse().find((event) => event.level === 'error');
  const logScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const logScroller = logScrollRef.current;
    if (!logScroller) return;
    logScroller.scrollTop = logScroller.scrollHeight;
  }, [events.length]);

  // Collapsed state uses a compact vertical toggle strip.
  if (!panelOpen) {
    return (
      <button
        onClick={togglePanel}
        className="flex w-10 shrink-0 flex-col items-center gap-2 border-l border-slate-800 bg-slate-950/90 py-4 hover:bg-slate-900 transition-colors"
        title="Open Run Monitor"
      >
        <ChevronLeft size={16} className="text-slate-400" />
        <span className="writing-mode-vertical text-xs font-semibold tracking-widest text-slate-500 [writing-mode:vertical-lr] rotate-180">
          RUN MONITOR
        </span>
        {hasRunningNodes && <Loader2 size={14} className="animate-spin text-emerald-300 mt-2" />}
        {lastError && !hasRunningNodes && <AlertCircle size={14} className="text-red-400 mt-2" />}
      </button>
    );
  }

  return (
    <aside className="workflow-run-panel transition-all duration-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-center gap-2">
          <button
            onClick={togglePanel}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
            title="Collapse panel"
          >
            <ChevronRight size={15} />
          </button>
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Run Monitor</h3>
            <p className={`mt-0.5 text-xs ${hasRunningNodes ? 'text-emerald-300' : lastError ? 'text-red-300' : lastRunSucceeded ? 'text-emerald-300' : 'text-slate-500'}`}>
              {hasRunningNodes ? 'Running...' : lastError ? 'Last run has errors' : lastRunSucceeded ? 'Last run completed' : 'Ready'}
            </p>
          </div>
        </div>
        <button
          onClick={clearRunEvents}
          className="rounded-md p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 transition-colors"
          title="Clear run log"
        >
          <Trash2 size={15} />
        </button>
      </div>

      {/* Error banner */}
      {lastError && (
        <div className="border-b border-red-500/20 bg-red-500/10 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-200">
            <AlertCircle size={14} />
            Latest Error
          </div>
          <p className="mt-2 text-xs leading-5 text-red-100 break-words">{lastError.message}</p>
          {lastError.nodeName && <p className="mt-1 truncate text-[11px] text-red-200/70">{lastError.nodeName}</p>}
        </div>
      )}

      {/* Node status cards */}
      <div className="max-h-80 shrink-0 overflow-y-auto border-b border-slate-800 px-4 py-3">
        <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Nodes</p>
        <div className="space-y-2">
          {runnableNodes.map((node) => {
            const data = node.data as GenerateImageData | GenerateVideoData | ExtendVideoData | UpscaleImageData | UpscaleVideoData;
            return (
              <div key={node.id} className="flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/70 px-3 py-2">
                <StatusIcon status={data.status} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-200">{data.customName}</p>
                  <p className={`truncate text-[11px] ${data.status === 'error' ? 'text-red-300' : data.status === 'running' ? 'text-emerald-300' : 'text-slate-500'}`}>
                    {('progress' in data && data.progress) || data.error || data.status}
                  </p>
                </div>
                {data.status === 'running' && (
                  <div className="h-1 w-12 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full w-1/2 animate-[pulse_2s_ease-in-out_infinite] rounded-full bg-emerald-500" />
                  </div>
                )}
              </div>
            );
          })}
          {runnableNodes.length === 0 && (
            <p className="rounded-md border border-dashed border-slate-800 py-4 text-center text-xs text-slate-500">
              No runnable nodes
            </p>
          )}
        </div>
      </div>

      {/* Event log */}
      <div ref={logScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Log</p>
        <div className="space-y-2">
          {events.map((event) => (
            <div key={event.id} className="rounded-md border border-slate-800 bg-slate-900/50 px-3 py-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <div className={`flex items-center gap-2 text-xs font-medium ${eventColor(event.level)}`}>
                  <LevelDot level={event.level} />
                  <span>{event.nodeName || event.level}</span>
                </div>
                <span className="text-[10px] text-slate-600">{formatTime(event.time)}</span>
              </div>
              <p className="break-words text-xs leading-5 text-slate-300">{event.message}</p>
            </div>
          ))}
          {!events.length && <p className="rounded-md border border-dashed border-slate-800 py-8 text-center text-xs text-slate-500">No run events yet</p>}
        </div>
      </div>
    </aside>
  );
};

const StatusIcon: React.FC<{ status: string }> = ({ status }) => {
  if (status === 'running') return <Loader2 size={15} className="shrink-0 animate-spin text-emerald-300" />;
  if (status === 'success') return <CheckCircle2 size={15} className="shrink-0 text-emerald-300" />;
  if (status === 'error') return <AlertCircle size={15} className="shrink-0 text-red-300" />;
  return <Circle size={15} className="shrink-0 text-slate-600" />;
};

const LevelDot: React.FC<{ level: WorkflowRunEventLevel }> = ({ level }) => {
  if (level === 'running') return <Loader2 size={12} className="animate-spin" />;
  if (level === 'success') return <CheckCircle2 size={12} />;
  if (level === 'error') return <AlertCircle size={12} />;
  return <Circle size={12} />;
};

function eventColor(level: WorkflowRunEventLevel) {
  if (level === 'error') return 'text-red-300';
  if (level === 'success') return 'text-emerald-300';
  if (level === 'running') return 'text-cyan-300';
  return 'text-slate-400';
}

function formatTime(time: number) {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(time);
}
