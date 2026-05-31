import React, { useEffect, useState } from 'react';
import { Clapperboard, ClipboardList, Download, FileImage, FolderOpen, ImagePlus, ImageUp, MessageSquareText, Plus, Save, Sparkles, Trash2, Video } from 'lucide-react';
import type { WorkflowNodeType } from './types';
import { useWorkflowStore } from './store/workflowStore';

const nodeOptions: Array<{ type: WorkflowNodeType; label: string; icon: React.ReactNode; description: string }> = [
  { type: 'upload_image', label: 'Upload Image', icon: <FileImage size={16} />, description: 'Reference image source' },
  { type: 'upload_video', label: 'Upload Video', icon: <Video size={16} />, description: 'Reference/source video URI' },
  { type: 'prompt', label: 'Text Prompt', icon: <MessageSquareText size={16} />, description: 'Prompt or motion text' },
  { type: 'prompt_template', label: 'Prompt Template', icon: <ClipboardList size={16} />, description: 'Reusable prompt pattern' },
  { type: 'generate_image', label: 'Generate Image', icon: <ImagePlus size={16} />, description: 'Create output images' },
  { type: 'generate_video', label: 'Generate Video', icon: <Video size={16} />, description: 'Create fashion videos' },
  { type: 'extend_video', label: 'Extend Video', icon: <Sparkles size={16} />, description: 'Lengthen an existing Veo video' },
  { type: 'upscale_image', label: 'Upscale Image', icon: <ImageUp size={16} />, description: 'FFmpeg soft upscale image' },
  { type: 'upscale_video', label: 'Upscale Video', icon: <Clapperboard size={16} />, description: 'FFmpeg soft upscale video' },
  { type: 'download', label: 'Download', icon: <Download size={16} />, description: 'Download connected outputs' },
];

export const WorkflowSidebar: React.FC = () => {
  const workflowName = useWorkflowStore((state) => state.name);
  const workflowVersions = useWorkflowStore((state) => state.workflowVersions);
  const newWorkflow = useWorkflowStore((state) => state.newWorkflow);
  const saveVersion = useWorkflowStore((state) => state.saveVersion);
  const loadVersion = useWorkflowStore((state) => state.loadVersion);
  const deleteVersion = useWorkflowStore((state) => state.deleteVersion);
  const [versionName, setVersionName] = useState(workflowName);
  const [versionMessage, setVersionMessage] = useState('');

  useEffect(() => {
    setVersionName(workflowName);
  }, [workflowName]);

  const notify = (message: string) => {
    setVersionMessage(message);
    window.setTimeout(() => setVersionMessage(''), 2200);
  };

  const saveCurrentVersion = () => {
    saveVersion(versionName || workflowName);
    notify('Saved workflow version');
  };

  return (
    <aside className="w-72 shrink-0 overflow-y-auto border-r border-slate-800 bg-slate-950/95 p-4">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-white">Workflow Editor</h2>
        <p className="mt-1 text-xs text-slate-500">Drag nodes into the canvas and connect matching ports.</p>
      </div>
      <div className="space-y-2">
        {nodeOptions.map((option) => (
          <div
            key={option.type}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('application/omnigen-node', option.type);
              event.dataTransfer.effectAllowed = 'move';
            }}
            className="cursor-grab rounded-lg border border-slate-800 bg-slate-900 p-3 active:cursor-grabbing hover:border-purple-500/50 hover:bg-slate-800"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
              <span className="text-cyan-300">{option.icon}</span>
              {option.label}
            </div>
            <p className="mt-1 text-xs text-slate-500">{option.description}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-500">
        <p className="font-medium text-slate-300">Connection colors</p>
        <p className="mt-2"><span className="text-purple-300">Purple</span> prompt/text</p>
        <p><span className="text-cyan-300">Cyan</span> image/media</p>
        <p><span className="text-orange-300">Orange</span> video</p>
      </div>

      <div className="mt-4 rounded-lg border border-slate-800 bg-slate-900/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-slate-200">Workflow versions</p>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">{workflowVersions.length}</span>
        </div>
        <p className="mt-1 text-xs leading-5 text-slate-500">Save or reopen workflows you created or imported.</p>

        <input
          value={versionName}
          onChange={(event) => setVersionName(event.target.value)}
          placeholder="Version name"
          className="mt-3 w-full rounded-md border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-purple-400"
        />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            onClick={() => {
              newWorkflow();
              notify('Created new workflow');
            }}
            className="flex items-center justify-center gap-2 rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200"
          >
            <Plus size={14} />
            New workflow
          </button>
          <button
            onClick={saveCurrentVersion}
            className="flex items-center justify-center gap-2 rounded-md bg-purple-600 px-3 py-2 text-xs font-semibold text-white hover:bg-purple-500"
          >
            <Save size={14} />
            Save current workflow
          </button>
        </div>
        {versionMessage && <p className="mt-2 text-xs text-emerald-300">{versionMessage}</p>}

        <div className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
          {workflowVersions.map((version) => (
            <div key={version.id} className="rounded-md border border-slate-800 bg-slate-950/80 p-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-200">{version.name}</p>
                  <p className="mt-0.5 text-[10px] text-slate-500">{formatVersionTime(version.updatedAt)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => notify(loadVersion(version.id) ? 'Loaded workflow version' : 'Version not found')}
                    className="rounded p-1.5 text-cyan-300 hover:bg-slate-800"
                    title="Load workflow version"
                  >
                    <FolderOpen size={13} />
                  </button>
                  <button
                    onClick={() => {
                      deleteVersion(version.id);
                      notify('Deleted workflow version');
                    }}
                    className="rounded p-1.5 text-red-300 hover:bg-slate-800"
                    title="Delete workflow version"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {!workflowVersions.length && (
            <div className="rounded-md border border-dashed border-slate-800 px-3 py-4 text-center text-xs text-slate-500">
              No saved versions yet
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

function formatVersionTime(time: number) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(time);
}
