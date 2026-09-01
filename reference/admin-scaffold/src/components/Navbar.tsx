import React from 'react';
import { Sliders, Server, ExternalLink, ShieldCheck } from 'lucide-react';
import { HouseSystem } from '../types/astro';

export type ActiveTab = 'rules' | 'deployment';

interface Props {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  houseSystem: HouseSystem;
  onToggleHouseSystem: (system: HouseSystem) => void;
  activeProfileName: string;
}

export const Navbar: React.FC<Props> = ({
  activeTab,
  onSelectTab,
  houseSystem,
  onToggleHouseSystem,
  activeProfileName,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 shadow-md shadow-blue-500/20 text-white font-bold text-base">
            ☕
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold text-slate-100 tracking-tight flex items-center gap-1.5">
                CoffeeWithAstro <span className="text-blue-400">Admin</span>
              </h1>
              <span className="rounded bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-blue-400 border border-blue-500/20 flex items-center gap-1">
                <ShieldCheck size={11} /> Admin UI
              </span>
            </div>
            <p className="text-[10px] text-slate-400">
              Rule Builder & Deployment Management Hub
            </p>
          </div>
        </div>

        {/* Center Nav Tabs: Only Rule Builder and Deployment Hub */}
        <nav className="hidden sm:flex items-center gap-1.5 rounded-xl bg-slate-900/90 p-1 border border-slate-800 text-xs">
          <button
            onClick={() => onSelectTab('rules')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-medium transition-all ${
              activeTab === 'rules'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders size={14} />
            <span>Rule Builder</span>
          </button>

          <button
            onClick={() => onSelectTab('deployment')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-medium transition-all ${
              activeTab === 'deployment'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Server size={14} />
            <span>Deployment Hub</span>
          </button>
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2.5">
          {/* Active Test Chart Context */}
          {activeTab === 'rules' && (
            <div className="hidden lg:flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-slate-300 border border-slate-800 text-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span className="text-slate-400 text-[11px]">Test Chart:</span>
                <span className="font-medium truncate max-w-[110px]">{activeProfileName}</span>
              </span>

              {/* House System Switcher */}
              <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 text-[11px]">
                <button
                  onClick={() => onToggleHouseSystem('P')}
                  className={`px-2 py-1 rounded font-medium ${
                    houseSystem === 'P' ? 'bg-slate-800 text-blue-400 font-semibold' : 'text-slate-400'
                  }`}
                  title="Placidus House System"
                >
                  Placidus
                </button>
                <button
                  onClick={() => onToggleHouseSystem('W')}
                  className={`px-2 py-1 rounded font-medium ${
                    houseSystem === 'W' ? 'bg-slate-800 text-blue-400 font-semibold' : 'text-slate-400'
                  }`}
                  title="Whole Sign House System"
                >
                  Whole Sign
                </button>
              </div>
            </div>
          )}

          <a
            href="https://github.com/prateek-js/CoffeeWithAstro"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-medium transition-all"
            title="GitHub Repository"
          >
            <span className="hidden md:inline">GitHub</span>
            <ExternalLink size={13} className="text-slate-400" />
          </a>
        </div>
      </div>

      {/* Mobile Subnav */}
      <div className="flex sm:hidden border-t border-slate-800/80 bg-slate-950 px-4 py-2 justify-around text-xs">
        <button
          onClick={() => onSelectTab('rules')}
          className={`flex-1 py-1.5 text-center rounded-md font-medium flex items-center justify-center gap-1.5 ${
            activeTab === 'rules' ? 'bg-blue-600 text-white' : 'text-slate-400'
          }`}
        >
          <Sliders size={13} />
          Rule Builder
        </button>
        <button
          onClick={() => onSelectTab('deployment')}
          className={`flex-1 py-1.5 text-center rounded-md font-medium flex items-center justify-center gap-1.5 ${
            activeTab === 'deployment' ? 'bg-blue-600 text-white' : 'text-slate-400'
          }`}
        >
          <Server size={13} />
          Deployment Hub
        </button>
      </div>
    </header>
  );
};
