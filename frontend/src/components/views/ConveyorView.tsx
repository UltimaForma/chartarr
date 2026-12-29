import { AlertCircle, CheckCircle2, Film, Music, Tv } from 'lucide-react';
import type { MediaTrace, ServiceId } from '../../../../shared/types';
import type { LiveViewProps } from './types';

function stepState(trace: MediaTrace, stepIdx: number): 'done' | 'active' | 'error' | 'idle' {
  const thresholds = [15, 35, 65, 85, 98];
  if (trace.status === 'failed' && trace.progress < thresholds[stepIdx] && (stepIdx === 0 || trace.progress >= thresholds[stepIdx - 1])) {
    return 'error';
  }
  if (trace.progress >= thresholds[stepIdx]) return 'done';
  if (stepIdx === 0 || trace.progress >= thresholds[stepIdx - 1]) return 'active';
  return 'idle';
}

/**
 * View C: Live Media Conveyor + Compact 4-Zone Topology Map
 */
export function ConveyorView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  selectedTrace,
  onSelectService,
  onSelectTrace,
  onAnalyzeIssue,
}: LiveViewProps) {
  // Sort: errors/warnings first, then in_progress, then recent
  const sortedTraces = [...snapshot.traces].sort((a, b) => {
    const rank = (s: MediaTrace['status']) => (s === 'failed' ? 0 : s === 'warning' ? 1 : s === 'in_progress' ? 2 : 3);
    if (rank(a.status) !== rank(b.status)) return rank(a.status) - rank(b.status);
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const zones: Array<{ titleNl: string; titleEn: string; accent: string; ids: ServiceId[] }> = [
    { titleNl: 'Zone 1 · Aanvraag & Regels', titleEn: 'Zone 1 · Requests & Rules', accent: 'border-indigo-500/40', ids: ['seerr', 'episeerr', 'profilarr'] },
    { titleNl: 'Zone 2 · *arr Kern', titleEn: 'Zone 2 · *arr Core', accent: 'border-sky-500/50', ids: ['sonarr', 'radarr', 'lidarr', 'prowlarr'] },
    { titleNl: 'Zone 3 · Downloads & Bewaking', titleEn: 'Zone 3 · Downloads & Guard', accent: 'border-amber-500/40', ids: ['sabnzbd', 'qbittorrent', 'cleanuparr'] },
    { titleNl: 'Zone 4 · Subs, Plex & Lifecycle', titleEn: 'Zone 4 · Subs, Plex & Lifecycle', accent: 'border-emerald-500/40', ids: ['bazarr', 'plex', 'tautulli', 'maintainerr'] },
  ];

  const microLabels = lang === 'en' ? ['Req', 'Search', 'DL', 'Subs', 'Plex'] : ['Aanvr', 'Zoek', 'DL', 'Subs', 'Plex'];

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-y-auto p-4 space-y-4">
      {/* Top 35%: Live Media Conveyor Belt */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold uppercase tracking-wider text-slate-300">
            {lang === 'en' ? 'Live Media Conveyor (Errors pinned left)' : 'Live Lopende Band (Fouten links gepind)'}
          </span>
          <span className="text-slate-500 font-mono">{sortedTraces.length} items</span>
        </div>

        {/* Pinned active diagnostic cards + traces */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {snapshot.diagnostics
            .filter((d) => d.severity === 'error')
            .slice(0, 2)
            .map((iss) => (
              <div
                key={iss.id}
                onClick={() => {
                  onSelectService(iss.service);
                  onAnalyzeIssue(iss);
                }}
                className="cursor-pointer rounded-xl border-2 border-rose-500/80 bg-rose-500/10 p-3 space-y-2 hover:bg-rose-500/15 transition"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-rose-100 truncate flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    {iss.mediaTitle || iss.title}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-bold uppercase shrink-0">
                    {iss.service}
                  </span>
                </div>
                <p className="text-[11px] text-rose-200/90 line-clamp-2">{iss.explanation}</p>
              </div>
            ))}

          {sortedTraces.slice(0, 6).map((tr) => {
            const Icon = tr.mediaType === 'movie' ? Film : tr.mediaType === 'album' ? Music : Tv;
            const isSelected = selectedTrace?.traceKey === tr.traceKey;
            return (
              <div
                key={tr.traceKey}
                onClick={() => {
                  onSelectTrace(isSelected ? null : tr.traceKey);
                  onSelectService(tr.currentStage);
                }}
                className={`cursor-pointer rounded-xl border p-3 space-y-2 transition ${
                  isSelected
                    ? 'border-sky-400 bg-sky-500/10'
                    : tr.status === 'warning'
                      ? 'border-amber-500/50 bg-slate-950/90'
                      : 'border-slate-800 bg-slate-950/90 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-100 truncate flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {tr.mediaTitle}
                  </span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 shrink-0">
                    {tr.progress}%
                  </span>
                </div>

                {/* 5-step micro pipeline */}
                <div className="grid grid-cols-5 gap-1 text-center text-[10px] font-mono">
                  {microLabels.map((lbl, idx) => {
                    const st = stepState(tr, idx);
                    const cls =
                      st === 'error'
                        ? 'bg-rose-500 text-white font-bold'
                        : st === 'done'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : st === 'active'
                            ? 'bg-sky-500 text-slate-950 font-bold'
                            : 'bg-slate-900 text-slate-500';
                    return (
                      <div key={lbl} className={`py-1 rounded ${cls}`}>
                        {lbl}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom 65%: Compact 4-Zone Topology Map */}
      <section className="flex-1 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">
            {lang === 'en' ? 'Compact 4-Zone Stack Topology' : 'Compacte 4-Zones Stack Topology'}
          </span>
          {selectedTrace && (
            <span className="px-2.5 py-0.5 rounded-full bg-sky-500/15 border border-sky-500/40 text-sky-300 font-mono">
              Focus: {selectedTrace.currentStage.toUpperCase()}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {zones.map((zone) => (
            <div key={zone.titleNl} className={`rounded-xl border ${zone.accent} bg-slate-950/90 p-3 space-y-2`}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {lang === 'en' ? zone.titleEn : zone.titleNl}
              </div>
              {zone.ids.map((id) => {
                const def = snapshot.definitions.find((d) => d.id === id)!;
                const rt = snapshot.runtime[id];
                const isSelected = selectedServiceId === id;
                const isTraceHit = selectedTrace?.currentStage === id;
                const isPulsing = Boolean(pulseNodes[id]);
                const hasErr = rt.errorCount > 0 || rt.status === 'offline';
                const hasWarn = !hasErr && rt.warningCount > 0;

                return (
                  <button
                    key={id}
                    onClick={() => onSelectService(id)}
                    className={`w-full text-left p-2.5 rounded-lg border transition flex items-center justify-between gap-2 ${
                      hasErr
                        ? 'border-rose-500 bg-rose-500/15'
                        : isTraceHit || isSelected || isPulsing
                          ? 'border-sky-400 bg-sky-500/15'
                          : hasWarn
                            ? 'border-amber-400/70 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: def.accentColor }} />
                      <span className="text-xs font-semibold text-slate-100 truncate">{def.name}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-300 shrink-0 flex items-center gap-1">
                      {hasErr ? (
                        <span className="text-rose-300 font-bold">⚠ {rt.errorCount || '!'}</span>
                      ) : rt.status === 'online' ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          <span>{rt.badgeText}</span>
                        </>
                      ) : (
                        rt.badgeText
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
