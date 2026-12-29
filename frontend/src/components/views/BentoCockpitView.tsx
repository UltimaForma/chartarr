import { Activity, Maximize2, Play, Sparkles, Trash2 } from 'lucide-react';
import type { ServiceId } from '../../../../shared/types';
import { getLatestThroughput, type LiveViewProps } from './types';

/**
 * View F: Bento Homelab Cockpit (TrueNAS / Homarr / Grafana Style)
 */
export function BentoCockpitView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
  onAnalyzeIssue,
  onSwitchView,
}: LiveViewProps) {
  const { sabMbps, qbitMbps, totalMbps } = getLatestThroughput(snapshot);
  const hist = snapshot.throughputHistory || [];
  const maxVal = Math.max(20, ...hist.map((p) => p.sabMbps + p.qbitMbps));

  const sparkPath = hist
    .map((p, i) => {
      const x = (i / Math.max(1, hist.length - 1)) * 280;
      const y = 52 - ((p.sabMbps + p.qbitMbps) / maxVal) * 44;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');

  const stageCols: Array<{ titleNl: string; titleEn: string; ids: ServiceId[] }> = [
    { titleNl: '1. Aanvraag', titleEn: '1. Requests', ids: ['seerr', 'episeerr', 'profilarr'] },
    { titleNl: '2. *arr Kern', titleEn: '2. *arr Core', ids: ['sonarr', 'radarr', 'lidarr'] },
    { titleNl: '3. Downloads', titleEn: '3. Downloads', ids: ['prowlarr', 'sabnzbd', 'qbittorrent', 'cleanuparr'] },
    { titleNl: '4. Subs', titleEn: '4. Subs', ids: ['bazarr'] },
    { titleNl: '5. Kijken', titleEn: '5. Playback', ids: ['plex', 'tautulli', 'maintainerr'] },
  ];

  return (
    <div className="w-full h-full overflow-y-auto bg-slate-950 p-4 space-y-4">
      {/* Top Bento Row: 8-col Pipeline Tile + 4-col AI Quick Triage */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Compact Interactive Pipeline Tile */}
        <section className="xl:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-white">
                {lang === 'en' ? '14-Tool Live Media Pipeline' : '14-Tool Live Media Pipeline'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {lang === 'en' ? 'Click any service to inspect or expand to full flowchart.' : 'Klik op een service voor details of klap uit naar de volledige flowchart.'}
              </p>
            </div>
            <button
              onClick={() => onSwitchView('A')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-sky-300 transition"
            >
              <Maximize2 className="w-3.5 h-3.5" /> {lang === 'en' ? 'Full Flowchart' : 'Volledige Flowchart'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {stageCols.map((col) => (
              <div key={col.titleNl} className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {lang === 'en' ? col.titleEn : col.titleNl}
                </div>
                {col.ids.map((id) => {
                  const def = snapshot.definitions.find((d) => d.id === id)!;
                  const rt = snapshot.runtime[id];
                  const isErr = rt.errorCount > 0 || rt.status === 'offline';
                  const isWarn = !isErr && rt.warningCount > 0;
                  const isPulse = Boolean(pulseNodes[id]) || selectedServiceId === id;

                  return (
                    <button
                      key={id}
                      onClick={() => onSelectService(id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition ${
                        isErr
                          ? 'border-rose-500 bg-rose-500/15'
                          : isWarn
                            ? 'border-amber-400/70 bg-amber-500/10'
                            : isPulse
                              ? 'border-sky-400 bg-sky-500/15'
                              : 'border-slate-800 bg-slate-950/90 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-100 truncate">{def.name}</span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: isErr ? '#f43f5e' : isWarn ? '#fbbf24' : def.accentColor }}
                        />
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate mt-1">{rt.badgeText}</div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        {/* Quick AI Error Triage Bento Tile */}
        <section className="xl:col-span-4 rounded-2xl border border-violet-500/30 bg-slate-900/70 p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-violet-400" /> AI Error Doctor
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">
                {snapshot.aiConfig.provider === 'none' ? 'Built-in' : snapshot.aiConfig.provider.toUpperCase()}
              </span>
            </div>

            {snapshot.diagnostics.length === 0 ? (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200">
                {lang === 'en' ? 'All 14 services report healthy.' : 'Alle 14 services melden gezond.'}
              </div>
            ) : (
              <div className="space-y-2">
                {snapshot.diagnostics.slice(0, 3).map((iss) => (
                  <button
                    key={iss.id}
                    onClick={() => onAnalyzeIssue(iss)}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      iss.severity === 'error'
                        ? 'bg-rose-500/10 border-rose-500/35 hover:bg-rose-500/20'
                        : 'bg-amber-500/10 border-amber-500/35 hover:bg-amber-500/20'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className={iss.severity === 'error' ? 'text-rose-200' : 'text-amber-200'}>{iss.title}</span>
                      <span className="uppercase font-mono text-[10px] text-slate-400">{iss.service}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{iss.explanation}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="text-[11px] text-slate-500">
            {lang === 'en' ? 'Click any alert above for instant AI Dockge fix.' : 'Klik op een melding voor directe AI Dockge-analyse.'}
          </div>
        </section>
      </div>

      {/* Bottom KPI Bento Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* KPI 1: Throughput Sparkline */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-sky-400" /> {lang === 'en' ? 'Live Throughput' : 'Live Snelheid'}
            </span>
            <span className="font-mono text-sky-300 font-bold">{totalMbps} MB/s</span>
          </div>
          <svg viewBox="0 0 280 56" className="w-full h-14">
            {sparkPath && (
              <>
                <path d={`${sparkPath} L 280 56 L 0 56 Z`} fill="#38bdf8" opacity="0.16" />
                <path d={sparkPath} fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
              </>
            )}
          </svg>
          <div className="flex justify-between text-[11px] font-mono text-slate-400">
            <span>SABnzbd: {sabMbps} MB/s</span>
            <span>qBittorrent: {qbitMbps} MB/s</span>
          </div>
        </div>

        {/* KPI 2: Plex & Tautulli */}
        <div
          onClick={() => onSelectService('plex')}
          className="cursor-pointer rounded-2xl border border-slate-800 hover:border-emerald-500/50 bg-slate-900/70 p-4 space-y-2 transition"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 text-emerald-400" /> Plex &amp; Tautulli
            </span>
            <span className="font-mono text-emerald-300">{snapshot.runtime.plex?.badgeText}</span>
          </div>
          <div className="text-xs text-slate-400 space-y-1">
            <div>Tautulli: <span className="text-slate-200">{snapshot.runtime.tautulli?.badgeText}</span></div>
            <div>Bazarr: <span className="text-slate-200">{snapshot.runtime.bazarr?.badgeText}</span></div>
            <div>Episeerr: <span className="text-sky-300">{snapshot.runtime.episeerr?.badgeText}</span></div>
          </div>
        </div>

        {/* KPI 3: Maintainerr & Cleanuparr */}
        <div
          onClick={() => onSelectService('maintainerr')}
          className="cursor-pointer rounded-2xl border border-slate-800 hover:border-rose-500/50 bg-slate-900/70 p-4 space-y-2 transition"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <Trash2 className="w-3.5 h-3.5 text-rose-400" /> {lang === 'en' ? 'Lifecycle & Cleanup' : 'Opschoning & Bewaking'}
            </span>
            <span className="font-mono text-rose-300">{snapshot.runtime.maintainerr?.badgeText}</span>
          </div>
          <div className="text-xs text-slate-400 space-y-1">
            <div>Maintainerr: <span className="text-slate-200">{snapshot.runtime.maintainerr?.subText || 'OK'}</span></div>
            <div>Cleanuparr: <span className="text-amber-300">{snapshot.runtime.cleanuparr?.badgeText}</span></div>
            <div>Profilarr: <span className="text-violet-300">{snapshot.runtime.profilarr?.badgeText}</span></div>
          </div>
        </div>
      </div>
    </div>
  );
}
