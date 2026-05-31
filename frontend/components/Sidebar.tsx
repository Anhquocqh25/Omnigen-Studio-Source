import React from 'react';
import { GitBranch, MessageSquare, Image as ImageIcon, Video, Plus } from 'lucide-react';
import { ToolType } from '../types.ts';

interface SidebarProps {
  onOpenTool: (tool: ToolType) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenTool }) => {
  const navItems = [
    { id: ToolType.TEXT, label: 'Text Chat', icon: MessageSquare, color: 'text-blue-400' },
    { id: ToolType.IMAGE_GEN, label: 'Generate Image', icon: ImageIcon, color: 'text-purple-400' },
    { id: ToolType.VIDEO_GEN, label: 'Generate Video', icon: Video, color: 'text-orange-400' },
    { id: ToolType.WORKFLOW, label: 'Workflow Editor', icon: GitBranch, color: 'text-cyan-400' },
  ];

  return (
    <div className="w-64 bg-slate-900 border-r border-slate-800 flex flex-col h-full shrink-0">
      <div className="p-6">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
          OmniGen
        </h1>
        <p className="text-xs text-slate-500 mt-1">Studio</p>
      </div>
      
      <div className="px-4 pb-2">
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">New Stream</p>
      </div>

      <nav className="flex-1 px-4 space-y-2 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onOpenTool(item.id)}
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all text-slate-400 hover:bg-slate-800/50 hover:text-slate-200 group"
              title={`Open new ${item.label} stream`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 ${item.color}`} />
                <span className="font-medium">{item.label}</span>
              </div>
              <Plus className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          );
        })}
      </nav>
      
      <div className="p-4 border-t border-slate-800">
        <div className="text-xs text-slate-500 text-center">
          Powered by Google Gemini
        </div>
      </div>
    </div>
  );
};
