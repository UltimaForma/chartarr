import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { ServiceId } from '../../../../shared/types';
import type { LiveViewProps } from './types';

/**
 * View J: APM Trace Waterfall & btop 2×7 Live Telemetry Grid (Jaeger / btop style)
 */
export function ApmWaterfallView({
  snapshot,
  lang,
  selectedServiceId,
  selectedTrace,
  onSelectService,
  onSelectTrace,
  onAnalyzeIssue,
}: LiveViewProps) {
  const [filterService, setFilterService] = useState<ServiceId | null>(null);

  const visibleTraces = filterService
    ? snapshot.traces.filter((t) => t.steps.some((s) => s.service === filterService || s.targetService === filterService))
    : snapshot.traces;

  const activeTrace = selectedTrace || visibleTraces[0] || null;
  const activeIssues = filterService
    ? snapshot.diagnostics.filter((d) => d.service === filterService)
    : snapshot.diagnostics;

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-y-auto p-4 space-y-4">
      {/* Top 2x7 btop Telemetry Matrix */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-slate-200">
            {lang === 'en' ? '14-SERVICE TELEMETRY GRID (btop)' : '14-SERVICE TELEMETRY GRID (btop)'}
          </span>
          {filterService ? (
            <button onClick={() => setFilterService(null)} className="text-sky-400 hover:underline">
              {lang === 'en' ? `Filter: ${filterService} (reset)` : `Filter: ${filterService} (wis)`}
            </button>
          ) : (
            <span className="text-slate-500">
              {lang === 'en' ? 'Click any tile to filter waterfall' : 'Klik een tegel om de waterval te filteren'}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 font-mono text-xs">
          {snapshot.definitions.map((def) => {
            const rt = snapshot.runtime[def.id];
            const isErr = rt.errorCount > 0 || rt.status === 'offline';
            const isWarn = !isErr && rt.warningCount > 0;
            const isFiltered = filterService === def.id || selectedServiceId === def.id;

            return (
              <button
                key={def.id}
                onClick={() => {
                  setFilterService(filterService === def.id ? null : def.id);
                  onSelectService(def.id);
                }}
                className={`text-left p-2 rounded-lg border transition ${
                  isErr
                    ? 'border-rose-500 bg-rose-500/15 text-rose-200'
                    : isWarn
                      ? 'border-amber-400/70 bg-amber-500/10 text-amber-200'
                      : isFiltered
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-slate-800 bg-slate-950/90 text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold truncate text-[11px]">{def.name}</span>
                  <span className="text-[10px] opacity-80">
                    {isErr ? 'ERR' : typeof rt.latencyMs === 'number' ? `${rt.latencyMs}ms` : 'OK'}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">{rt.badgeText}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Jaeger / Datadog Distributed Trace Waterfall */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Left: Trace List */}
        <section className="xl:col-span-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-3 space-y-2 overflow-y-auto max-h-[380px] xl:max-h-none">
          <div className="text-xs font-mono font-semibold text-slate-400 px-1">
            TRACES ({visibleTraces.length})
          </div>
          {visibleTraces.length === 0 ? (
            <div className="text-xs text-slate-500 p-3">
              {lang === 'en' ? 'No traces for this filter yet.' : 'Nog geen traces voor dit filter.'}
            </div>
          ) : (
            visibleTraces.map((tr) => {
              const sel = activeTrace?.traceKey === tr.traceKey;
              return (
                <button
                  key={tr.traceKey}
                  onClick={() => onSelectTrace(tr.traceKey)}
                  className={`w-full text-left p-2.5 rounded-xl border transition font-mono text-xs ${
                    sel
                      ? 'border-sky-400 bg-sky-500/15'
                      : 'border-slate-800 bg-slate-950/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-sans font-semibold text-slate-100 truncate">{tr.mediaTitle}</span>
                    <span className="text-sky-300 shrink-0">{tr.progress}%</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {tr.steps.length} spans · stage: {tr.currentStage}
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* Right: Gantt Waterfall Spans + Inline AI Doctor */}
        <section className="xl:col-span-8 rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-4">
          {activeTrace ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div>
                  <div className="text-sm font-bold text-white">{activeTrace.mediaTitle}</div>
                  <div className="text-[11px] font-mono text-slate-400">
                    traceKey: {activeTrace.traceKey} · status: {activeTrace.status}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-slate-800 font-mono text-xs text-sky-300">
                  {activeTrace.steps.length} spans
                </span>
              </div>

              <div className="space-y-2 font-mono text-xs">
                {activeTrace.steps.map((step, i) => {
                  const total = Math.max(1, activeTrace.steps.length);
                  const leftPct = Math.round((i / total) * 86);
                  const widthPct = Math.max(12, Math.round(96 / total));
                  const barColor =
                    step.status === 'error'
                      ? 'bg-rose-500'
                      : step.status === 'warning'
                        ? 'bg-amber-400'
                        : step.status === 'success'
                          ? 'bg-emerald-400'
                          : 'bg-sky-400';

                  return (
                    <div
                      key={`${step.timestamp}-${i}`}
                      onClick={() => onSelectService(step.service)}
                      className="grid grid-cols-12 items-center gap-2 cursor-pointer hover:bg-slate-800/40 rounded p-1"
                    >
                      <span className="col-span-4 text-[11px] text-slate-200 truncate">
                        <span className="text-slate-500 mr-1.5">{i + 1}.</span>
                        <span className="uppercase text-sky-300">{step.service}</span>
                        {step.targetService ? ` → ${step.targetService}` : ''}
                      </span>
                      <div className="col-span-6 h-5 bg-slate-950 rounded border border-slate-800 relative overflow-hidden">
                        <div
                          className={`h-full rounded ${barColor} opacity-85`}
                          style={{ marginLeft: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                      <span className="col-span-2 text-right text-[10px] text-slate-400 truncate">
                        {new Date(step.timestamp).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">
              {lang === 'en' ? 'Select a trace on the left to inspect spans.' : 'Kies links een trace om de tijdsbalken te bekijken.'}
            </div>
          )}

          {/* Inline AI Error Trigger Bar */}
          {activeIssues.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2">
              {activeIssues.slice(0, 2).map((iss) => (
                <div
                  key={iss.id}
                  className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-rose-200">
                      [{iss.service.toUpperCase()}] {iss.title}
                    </div>
                    <div className="text-[11px] text-slate-300 truncate">{iss.rawMessage || iss.explanation}</div>
                  </div>
                  <button
                    onClick={() => onAnalyzeIssue(iss)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white font-semibold transition"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> {lang === 'en' ? 'AI Analyze' : 'AI Analyse'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
