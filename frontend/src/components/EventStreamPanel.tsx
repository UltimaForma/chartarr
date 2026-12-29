import { Activity, ArrowRight, Film, Music, Trash2, Tv } from 'lucide-react';
import type { FlowEvent, Lang, MediaTrace, ServiceId } from '../../../shared/types';
import { TRANSLATIONS } from '../i18n/translations';

interface EventStreamPanelProps {
  lang: Lang;
  mode: 'traces' | 'events';
  traces: MediaTrace[];
  events: FlowEvent[];
  selectedTraceKey: string | null;
  onSelectTrace: (key: string | null) => void;
  onSelectService: (id: ServiceId) => void;
  onClearHistory: () => void;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('nl-NL', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function EventStreamPanel({
  lang,
  mode,
  traces,
  events,
  selectedTraceKey,
  onSelectTrace,
  onSelectService,
  onClearHistory,
}: EventStreamPanelProps) {
  const t = TRANSLATIONS[lang];

  if (mode === 'traces') {
    if (traces.length === 0) {
      return <div className="p-6 text-center text-xs text-slate-500">{t.noTraces}</div>;
    }

    return (
      <div className="p-3 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] text-slate-400">{t.tracesHint}</span>
          <button
            onClick={onClearHistory}
            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-rose-400 transition"
          >
            <Trash2 className="w-3 h-3" /> {t.clearHistory}
          </button>
        </div>

        {traces.map((trace) => {
          const isSelected = selectedTraceKey === trace.traceKey;
          const Icon = trace.mediaType === 'movie' ? Film : trace.mediaType === 'album' ? Music : Tv;
          const statusColor =
            trace.status === 'completed'
              ? 'text-emerald-400 bg-emerald-500/15'
              : trace.status === 'failed'
                ? 'text-rose-400 bg-rose-500/15'
                : trace.status === 'warning' || trace.status === 'removed'
                  ? 'text-amber-300 bg-amber-500/15'
                  : 'text-sky-300 bg-sky-500/15';

          return (
            <button
              key={trace.traceKey}
              type="button"
              onClick={() => onSelectTrace(isSelected ? null : trace.traceKey)}
              className={`w-full text-left rounded-xl border p-3 transition space-y-2 ${
                isSelected
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-100 truncate">{trace.mediaTitle}</span>
                </div>
                <span className={`shrink-0 text-[10px] font-mono px-1.5 py-0.5 rounded ${statusColor}`}>
                  {trace.progress}%
                </span>
              </div>

              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    trace.status === 'completed'
                      ? 'bg-emerald-400'
                      : trace.status === 'failed'
                        ? 'bg-rose-500'
                        : trace.status === 'warning'
                          ? 'bg-amber-400'
                          : 'bg-sky-400'
                  }`}
                  style={{ width: `${trace.progress}%` }}
                />
              </div>

              <div className="space-y-1 pt-1">
                {trace.steps.slice(-4).map((step, i) => (
                  <div key={`${step.timestamp}-${i}`} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-300 truncate">
                      <span className="font-mono text-slate-500 mr-1.5">{formatTime(step.timestamp)}</span>
                      {step.label}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500 uppercase">
                      {step.service}
                    </span>
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  if (events.length === 0) {
    return <div className="p-6 text-center text-xs text-slate-500">{t.noEvents}</div>;
  }

  return (
    <div className="p-3 space-y-2">
      {events.slice(0, 60).map((ev) => {
        const dotColor =
          ev.severity === 'error'
            ? 'bg-rose-500'
            : ev.severity === 'warning'
              ? 'bg-amber-400'
              : ev.severity === 'success'
                ? 'bg-emerald-400'
                : 'bg-sky-400';

        return (
          <div
            key={ev.id}
            onClick={() => onSelectService(ev.source)}
            className="rounded-lg border border-slate-800/90 bg-slate-900/60 hover:border-slate-700 p-2.5 cursor-pointer transition space-y-1"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 font-medium text-slate-200 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                <span className="uppercase text-[10px] font-mono text-slate-300">{ev.source}</span>
                {ev.target && (
                  <>
                    <ArrowRight className="w-3 h-3 text-slate-500 shrink-0" />
                    <span className="uppercase text-[10px] font-mono text-sky-300">{ev.target}</span>
                  </>
                )}
              </div>
              <span className="font-mono text-[10px] text-slate-500 shrink-0">{formatTime(ev.timestamp)}</span>
            </div>

            <div className="text-xs text-slate-100 font-medium flex items-center gap-1.5">
              <Activity className="w-3 h-3 text-slate-500 shrink-0" />
              <span className="truncate">{ev.title}</span>
            </div>

            {ev.mediaTitle && (
              <div className="text-[11px] text-sky-300/90 font-mono truncate">{ev.mediaTitle}</div>
            )}
            {ev.details && <div className="text-[11px] text-slate-400 leading-snug">{ev.details}</div>}
          </div>
        );
      })}
    </div>
  );
}
