import React, { useState, useMemo } from 'react';
import {
  SAMPLE_PROFILES,
  DEFAULT_PRESET_RULES,
  generateCompleteChart,
} from './lib/astroEngine';
import { HouseSystem, KundliProfile, RuleMeta } from './types/astro';
import { Navbar, ActiveTab } from './components/Navbar';
import { KundliManager } from './components/KundliManager';
import { RuleBuilder } from './components/RuleBuilder';
import { DeploymentHub } from './components/DeploymentHub';

export default function App() {
  const [profiles, setProfiles] = useState<KundliProfile[]>(SAMPLE_PROFILES);
  const [activeProfileId, setActiveProfileId] = useState<string>(SAMPLE_PROFILES[0].id);
  const [activeTab, setActiveTab] = useState<ActiveTab>('rules');
  const [houseSystem, setHouseSystem] = useState<HouseSystem>('P');
  const [rules, setRules] = useState<RuleMeta[]>(DEFAULT_PRESET_RULES);

  // Active Profile for Live Rule Evaluation / Verification
  const activeProfile = useMemo(() => {
    return profiles.find((p) => p.id === activeProfileId) || profiles[0];
  }, [profiles, activeProfileId]);

  // Calculated Astronomical Chart for Testing
  const chartData = useMemo(() => {
    return generateCompleteChart(activeProfile, houseSystem);
  }, [activeProfile, houseSystem]);

  const handleAddProfile = (newProfile: KundliProfile) => {
    setProfiles((prev) => [newProfile, ...prev]);
    setActiveProfileId(newProfile.id);
  };

  const handleSaveRule = (newRule: RuleMeta) => {
    setRules((prev) => [newRule, ...prev]);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Admin Navigation */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        houseSystem={houseSystem}
        onToggleHouseSystem={setHouseSystem}
        activeProfileName={activeProfile.name}
      />

      {/* Main Admin Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Tab 1: Visual Rule Builder & Astrological Logic Engine */}
        {activeTab === 'rules' && (
          <div className="space-y-6">
            {/* Test Chart Switcher for Live Rule Evaluation */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Active Test Chart / Kundli Profile (for Live Evaluation)
                </span>
                <span className="text-[11px] text-slate-500">
                  Select a chart to test condition logic & yogas in real time
                </span>
              </div>
              <KundliManager
                profiles={profiles}
                activeProfileId={activeProfileId}
                onSelectProfile={setActiveProfileId}
                onAddProfile={handleAddProfile}
              />
            </div>

            {/* Visual Rule Builder Component */}
            <RuleBuilder
              chartData={chartData}
              onSaveRule={handleSaveRule}
              existingRules={rules}
            />
          </div>
        )}

        {/* Tab 2: Deployment Hub */}
        {activeTab === 'deployment' && <DeploymentHub />}
      </main>

      {/* Admin Footer */}
      <footer className="border-t border-slate-800 bg-slate-950 py-5 text-center text-xs text-slate-400">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>CoffeeWithAstro Admin UI • Rule Engine & Multi-Platform Deployment</span>
          <a
            href="https://github.com/prateek-js/CoffeeWithAstro"
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-400 hover:text-sky-300 font-medium"
          >
            GitHub: prateek-js/CoffeeWithAstro
          </a>
        </div>
      </footer>
    </div>
  );
}
