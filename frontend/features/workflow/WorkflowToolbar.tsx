import React, { useRef, useState } from 'react';
import { Download, FileDown, FileUp, Play, RotateCcw, Save, Square, Upload } from 'lucide-react';
import { useWorkflowStore } from './store/workflowStore';

export const WorkflowToolbar: React.FC = () => {
  const [message, setMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveLocal = useWorkflowStore((state) => state.saveLocal);
  const loadLocal = useWorkflowStore((state) => state.loadLocal);
  const resetDefault = useWorkflowStore((state) => state.resetDefault);
  const exportJson = useWorkflowStore((state) => state.exportJson);
  const importJson = useWorkflowStore((state) => state.importJson);
  const runAll = useWorkflowStore((state) => state.runAll);
  const stopRun = useWorkflowStore((state) => state.stopRun);
  const isRunning = useWorkflowStore((state) => state.isRunning);

  const notify = (text: string) => {
    setMessage(text);
    window.setTimeout(() => setMessage(''), 2400);
  };

  const exportWorkflow = async () => {
    const content = exportJson();
    if (window.workflowApi?.saveFile) {
      const result = await window.workflowApi.saveFile({ fileName: 'omnigen-workflow.json', content });
      if (!result.canceled) notify('Workflow exported');
      return;
    }
    const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'omnigen-workflow.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const importWorkflow = async () => {
    if (window.workflowApi?.openFile) {
      const result = await window.workflowApi.openFile();
      if (!result.canceled && result.content) {
        importJson(result.content);
        notify('Workflow imported');
      }
      return;
    }
    fileInputRef.current?.click();
  };

  return (
    <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-3">
      <div className="flex items-center gap-2">
        <button
          onClick={() => runAll().catch((error) => notify(error.message))}
          disabled={isRunning}
          className="flex items-center gap-2 rounded-md bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-emerald-900/60 disabled:text-emerald-100/60"
        >
          <Play size={16} />
          Run Workflow
        </button>
        <button
          onClick={() => {
            stopRun();
            notify('Workflow stopped');
          }}
          disabled={!isRunning}
          className="flex items-center gap-2 rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          title="Stop all running workflow nodes"
        >
          <Square size={15} />
          Stop
        </button>
        <button onClick={() => { saveLocal(); notify('Saved locally'); }} className="toolbar-btn"><Save size={15} />Save</button>
        <button onClick={() => notify(loadLocal() ? 'Loaded local workflow' : 'No local workflow found')} className="toolbar-btn"><Upload size={15} />Load</button>
        <button onClick={exportWorkflow} className="toolbar-btn"><FileDown size={15} />Export JSON</button>
        <button onClick={importWorkflow} className="toolbar-btn"><FileUp size={15} />Import JSON</button>
        <button onClick={resetDefault} className="toolbar-btn"><RotateCcw size={15} />Template</button>
      </div>
      <div className="text-xs text-slate-500">{message || 'Fashion review template ready'}</div>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          importJson(await file.text());
          notify('Workflow imported');
        }}
      />
      <button onClick={exportWorkflow} className="hidden"><Download size={16} /></button>
    </div>
  );
};
