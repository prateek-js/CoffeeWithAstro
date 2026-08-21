import React, { useState } from 'react';
import { ExternalLink, GitBranch, Server, Smartphone, Layout, Copy, Check, Terminal, Database } from 'lucide-react';

export const DeploymentHub: React.FC = () => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const REPO_URL = 'https://github.com/prateek-js/CoffeeWithAstro';

  return (
    <div className="w-full space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-900 to-blue-950/40 p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 text-xs font-semibold">
                GitHub Connected
              </span>
              <span className="text-xs text-slate-400 font-mono">prateek-js / CoffeeWithAstro</span>
            </div>
            <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              CoffeeWithAstro Full-Stack & Mobile Deployment Hub
            </h2>
            <p className="text-xs text-slate-400 max-w-2xl leading-relaxed">
              Unified source repository containing the FastAPI astrology engine, Next.js rule-builder web dashboard, and React Native / Expo native mobile app.
            </p>
          </div>

          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 border border-slate-700 shadow-md transition-all shrink-0"
          >
            <GitBranch size={15} className="text-sky-400" />
            <span>View GitHub Repository</span>
            <ExternalLink size={13} className="text-slate-400" />
          </a>
        </div>
      </div>

      {/* 3 Architecture Components Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Backend Microservice */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <Server size={18} />
              </span>
              <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                Python 3.11+
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-100">FastAPI Backend</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              High-precision Swiss Ephemeris microservice with 243 KP sublord tables, 15 divisional charts, and recursive condition evaluator.
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
            <div className="text-[11px] text-slate-400 font-semibold">Recommended Deployment:</div>
            <div className="flex items-center justify-between bg-slate-950 p-2 rounded border border-slate-800 font-mono text-[11px] text-slate-300">
              <span>Railway / Cloud Run</span>
              <button
                onClick={() => copyToClipboard('railway up', 'railway')}
                className="text-slate-400 hover:text-white"
              >
                {copiedKey === 'railway' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              </button>
            </div>
          </div>
        </div>

        {/* Web Frontend */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <Layout size={18} />
              </span>
              <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                Next.js 15
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-100">Web Dashboard</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Next.js frontend with Prisma ORM, PostgreSQL integration, and React Flow visual DAG astrology rule-builder canvas.
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
            <div className="text-[11px] text-slate-400 font-semibold">Recommended Deployment:</div>
            <div className="flex items-center justify-between bg-slate-950 p-2 rounded border border-slate-800 font-mono text-[11px] text-slate-300">
              <span>Vercel / Next.js Host</span>
              <button
                onClick={() => copyToClipboard('vercel --prod', 'vercel')}
                className="text-slate-400 hover:text-white"
              >
                {copiedKey === 'vercel' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              </button>
            </div>
          </div>
        </div>

        {/* Mobile App */}
        <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="p-2 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20">
                <Smartphone size={18} />
              </span>
              <span className="text-[10px] font-mono bg-slate-800 text-slate-300 px-2 py-0.5 rounded">
                Expo SDK 52
              </span>
            </div>
            <h3 className="text-sm font-bold text-slate-100">React Native Mobile</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Cross-platform iOS and Android mobile client with high-performance `react-native-svg` North & South Indian chart renderers.
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-800 text-xs">
            <div className="text-[11px] text-slate-400 font-semibold">EAS Build Command:</div>
            <div className="flex items-center justify-between bg-slate-950 p-2 rounded border border-slate-800 font-mono text-[11px] text-slate-300">
              <span>eas build --platform all</span>
              <button
                onClick={() => copyToClipboard('eas build --platform all', 'eas')}
                className="text-slate-400 hover:text-white"
              >
                {copiedKey === 'eas' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Docker Compose Local Orchestration Box */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h4 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Terminal size={16} className="text-emerald-400" /> Multi-Container Local Orchestration
          </h4>
          <button
            onClick={() => copyToClipboard('docker compose up --build', 'docker')}
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-mono"
          >
            {copiedKey === 'docker' ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
            <span>Copy Command</span>
          </button>
        </div>

        <pre className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 text-xs font-mono overflow-x-auto leading-relaxed">
{`# 1. Start full multi-service stack (Database + FastAPI Backend + Next.js Frontend)
docker compose up --build

# 2. Access local endpoints:
# • Web Dashboard:    http://localhost:3001
# • FastAPI Swagger:  http://localhost:8000/docs
# • PostgreSQL DB:    localhost:5432 (user: astro, db: coffeewithastro)`}
        </pre>
      </div>
    </div>
  );
};
