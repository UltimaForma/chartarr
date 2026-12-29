import { AlertCircle, AlertTriangle, ArrowDown, ArrowUp, Radio, Zap } from 'lucide-react';
import { PipelineCanvas } from '../PipelineCanvas';
import { getLatestThroughput, type LiveViewProps } from './types';

/**
 * View A: Mission Control Swimlanes & Dedicated Feedback Rails
 */
export function MissionControlView({
  snapshot,
  packets,
  pulseNodes,
  lang,
  selectedServiceId,
  selectedTrace,
  onSelectService,
  onSelectTrace,
  onAnalyzeIssue,
}: LiveViewProps) {
  const { totalMbps } = getLatestThroughput(snapshot);
  const streams = snapshot.runtime.plex?.activeStreams || (snapshot.demoMode ? 2 : 0);
  const topIssues = snapshot.diagnostics.slice(0, 3);

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-hidden">
      {/* Mission Control Live Telemetry & Bottleneck Strip */}
      <div className="shrink-0 px-3 py-2 border-b border-slate-800/90 bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1.5 font-mono text-sky-300 font-semibold">
            <Zap className="w-3.5 h-3.5" /> {totalMbps} MB/s
          </span>
          <span className="text-slate-700">|</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
            <Radio className="w-3.5 h-3.5" /> {streams} Plex {streams === 1 ? 'stream' : 'streams'}
          </span>
          <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-sky-400/90 px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/20">
            <ArrowUp className="w-3 h-3" /> {lang === 'en' ? 'Top Feedback Rail: Tautulli → Episeerr | Cleanuparr → *arr' : 'Bovenrail: Tautulli → Episeerr | Cleanuparr → *arr'}
          </span>
        </div>

        {/* Clickable Bottleneck Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {topIssues.map((iss) => (
            <button
              key={iss.id}
              onClick={() => {
                onSelectService(iss.service);
                onAnalyzeIssue(iss);
              }}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border transition ${
                iss.severity === 'error'
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-200 hover:bg-rose-500/25'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-200 hover:bg-amber-500/25'
              }`}
            >
              {iss.severity === 'error' ? <AlertCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
              <span className="uppercase font-mono">{iss.service}:</span>
              <span className="truncate max-w-[140px]">{iss.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main React Flow Swimlane Canvas */}
      <div className="flex-1 min-h-0">
        <PipelineCanvas
          lang={lang}
          snapshot={snapshot}
          packets={packets}
          pulseNodes={pulseNodes}
          selectedServiceId={selectedServiceId}
          selectedTrace={selectedTrace}
          onSelectService={onSelectService}
          onClearTrace={() => onSelectTrace(null)}
        />
      </div>

      {/* Dedicated Bottom Lifecycle Rail Footer */}
      <div className="shrink-0 px-3 py-1.5 border-t border-slate-800/80 bg-slate-900/70 flex items-center justify-between text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5 text-rose-300/90 font-medium">
          <ArrowDown className="w-3 h-3" />
          {lang === 'en'
            ? 'Bottom Lifecycle Rail: Maintainerr → Radarr / Sonarr / Seerr (auto cleanup & request reset)'
            : 'Onderrail (Lifecycle-bus): Maintainerr → Radarr / Sonarr / Seerr (opruimen & status-reset)'}
        </span>
        <span className="font-mono text-slate-500 hidden sm:inline">React Flow • 14 nodes</span>
      </div>
    </div>
  );
}
