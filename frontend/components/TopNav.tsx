import React from 'react';
import { FolderOpen, GitBranch, Image as ImageIcon, MessageSquareText, Settings, Video } from 'lucide-react';
import { ToolType } from '../types.ts';

type TopNavProps = {
  activeTool?: ToolType;
  onOpenTool: (tool: ToolType) => void;
};

const navItems = [
  { id: ToolType.TEXT, label: 'Prompt', icon: MessageSquareText },
  { id: ToolType.WORKFLOW, label: 'Builder', icon: GitBranch },
  { id: ToolType.IMAGE_GEN, label: 'Image', icon: ImageIcon },
  { id: ToolType.VIDEO_GEN, label: 'Video', icon: Video },
  { id: ToolType.LIBRARY, label: 'Library', icon: FolderOpen },
];

export const TopNav: React.FC<TopNavProps> = ({ activeTool, onOpenTool }) => {
  return (
    <header className="shrink-0 border-b border-slate-800 bg-[#10101a]">
      <div className="flex h-14 items-center gap-3 px-4">
        <button
          onClick={() => onOpenTool(ToolType.WORKFLOW)}
          className="flex h-full items-center gap-3 border-r border-slate-800 pr-5 text-left"
          title="Open Workflow Builder"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-purple-500/15 text-purple-200">
            <GitBranch size={18} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-bold text-slate-100">OmniGen Studio</span>
              <span className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-500">v0.1.0</span>
            </div>
          </div>
        </button>

        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTool === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onOpenTool(item.id)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-purple-600/60 text-white shadow-sm ring-1 ring-purple-400/40'
                    : 'text-slate-500 hover:bg-slate-800/70 hover:text-slate-200'
                }`}
                title={`Open ${item.label}`}
              >
                <Icon size={16} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center">
          <button
            onClick={() => onOpenTool(ToolType.SETTINGS)}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors ${
              activeTool === ToolType.SETTINGS
                ? 'bg-purple-600/60 text-white shadow-sm ring-1 ring-purple-400/40'
                : 'text-slate-500 hover:bg-slate-800/70 hover:text-slate-200'
            }`}
            title="Configuration"
            aria-label="Open configuration"
          >
            <Settings size={17} />
          </button>
        </div>
      </div>
    </header>
  );
};
