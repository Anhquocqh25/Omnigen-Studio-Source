import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TopNav } from './components/TopNav.tsx';
import { TextTool } from './components/TextTool.tsx';
import { ImageTool } from './components/ImageTool.tsx';
import { SettingsPage } from './components/SettingsPage.tsx';
import { VideoTool } from './components/VideoTool.tsx';
import { LibraryPage } from './components/LibraryPage.tsx';
import { AccessGate } from './components/AccessGate.tsx';
import { WorkflowPage } from './features/workflow/WorkflowPage.tsx';
import { ACCESS_UNLOCK_STORAGE_KEY } from './config/accessControl.ts';
import { ToolType, AppTab } from './types.ts';

const APP_SESSION_KEY = 'omnigen.sessionTabs.v1';

const toolTitles: Record<ToolType, string> = {
  [ToolType.TEXT]: 'Prompt',
  [ToolType.IMAGE_GEN]: 'Image',
  [ToolType.VIDEO_GEN]: 'Video',
  [ToolType.LIBRARY]: 'Library',
  [ToolType.WORKFLOW]: 'Builder',
  [ToolType.SETTINGS]: 'Configuration',
};

const orderedToolTypes = Object.values(ToolType);

function tabIdForTool(type: ToolType) {
  return `tool:${type}`;
}

function createToolTab(type: ToolType): AppTab {
  return {
    id: tabIdForTool(type),
    type,
    title: toolTitles[type],
  };
}

function normalizeTabs(tabs: AppTab[]) {
  const seen = new Set<ToolType>();
  return tabs
    .filter((tab) => orderedToolTypes.includes(tab.type) && !seen.has(tab.type) && seen.add(tab.type))
    .map((tab) => createToolTab(tab.type));
}

function loadSession() {
  try {
    const raw = localStorage.getItem(APP_SESSION_KEY);
    if (!raw) return { tabs: [] as AppTab[], activeTabId: null as string | null };
    const parsed = JSON.parse(raw) as { tabs?: AppTab[]; activeTabId?: string | null };
    const tabs = normalizeTabs(parsed.tabs || []);
    const activeTabId = tabs.some((tab) => tab.id === parsed.activeTabId) ? parsed.activeTabId || null : tabs[0]?.id || null;
    return { tabs, activeTabId };
  } catch {
    return { tabs: [] as AppTab[], activeTabId: null as string | null };
  }
}

const App: React.FC = () => {
  const [isUnlocked, setIsUnlocked] = useState(() => localStorage.getItem(ACCESS_UNLOCK_STORAGE_KEY) === 'true');
  const [tabs, setTabs] = useState<AppTab[]>(() => loadSession().tabs);
  const [activeTabId, setActiveTabId] = useState<string | null>(() => loadSession().activeTabId);

  useEffect(() => {
    localStorage.setItem(APP_SESSION_KEY, JSON.stringify({ tabs, activeTabId }));
  }, [tabs, activeTabId]);

  const handleOpenTool = (type: ToolType) => {
    const existingTab = tabs.find((tab) => tab.type === type);
    if (existingTab) {
      setActiveTabId(existingTab.id);
      return;
    }

    const newTab = createToolTab(type);
    setTabs([...tabs, newTab]);
    setActiveTabId(newTab.id);
  };

  const activeTab = tabs.find((tab) => tab.id === activeTabId);

  const handleCloseTab = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const newTabs = tabs.filter(t => t.id !== id);
    setTabs(newTabs);
    if (activeTabId === id) {
      setActiveTabId(newTabs.length > 0 ? newTabs[newTabs.length - 1].id : null);
    }
  };

  const unlockApp = () => {
    localStorage.setItem(ACCESS_UNLOCK_STORAGE_KEY, 'true');
    setIsUnlocked(true);
  };

  if (!isUnlocked) {
    return <AccessGate onUnlock={unlockApp} />;
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950">
      <TopNav activeTool={activeTab?.type} onOpenTool={handleOpenTool} />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tabs.length > 0 && (
          <div className="flex shrink-0 gap-2 overflow-x-auto border-b border-slate-800 bg-slate-950 px-4 py-2 custom-scrollbar">
            {tabs.map(tab => (
              <div 
                key={tab.id} 
                onClick={() => setActiveTabId(tab.id)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-4 py-2 transition-colors ${
                  activeTabId === tab.id 
                    ? 'bg-slate-800 border-slate-700 text-white shadow-sm' 
                    : 'bg-slate-900 border-transparent text-slate-400 hover:bg-slate-800/50'
                }`}
              >
                <span className="text-sm font-medium whitespace-nowrap">{tab.title}</span>
                <button 
                  onClick={(e) => handleCloseTab(e, tab.id)} 
                  className="hover:text-red-400 transition-colors p-0.5 rounded-full hover:bg-slate-700"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <main className="relative h-full flex-1 overflow-hidden p-5">
          {tabs.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-500">
              <div className="w-16 h-16 mb-4 rounded-2xl bg-slate-800 flex items-center justify-center">
                <span className="text-2xl">*</span>
              </div>
              <h2 className="text-xl font-medium text-slate-300 mb-2">Welcome to OmniGen Studio</h2>
              <p>Select a tool from the top bar to start a new stream.</p>
              <p className="text-sm mt-2 opacity-70">Your workspace tabs are restored after restart.</p>
            </div>
          ) : (
            tabs.map(tab => (
              <div 
                key={tab.id} 
                className={`h-full w-full ${activeTabId === tab.id ? 'block' : 'hidden'}`}
              >
                {tab.type === ToolType.TEXT && <TextTool />}
                {tab.type === ToolType.IMAGE_GEN && <ImageTool />}
                {tab.type === ToolType.VIDEO_GEN && <VideoTool />}
                {tab.type === ToolType.LIBRARY && <LibraryPage />}
                {tab.type === ToolType.WORKFLOW && <WorkflowPage />}
                {tab.type === ToolType.SETTINGS && <SettingsPage />}
              </div>
            ))
          )}
        </main>
      </div>
    </div>
  );
};

export default App;
