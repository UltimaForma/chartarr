import { AlertCircle, AlertTriangle, CheckCircle2, ExternalLink, Sparkles, Wrench } from 'lucide-react';
import type { DiagnosticIssue, Lang, ServiceId } from '../../../shared/types';
import { TRANSLATIONS } from '../i18n/translations';

interface DiagnosticsPanelProps {
  lang: Lang;
  issues: DiagnosticIssue[];
  onSelectService: (id: ServiceId) => void;
  onAnalyzeIssue: (issue: DiagnosticIssue) => void;
}

export function DiagnosticsPanel({
  lang,
  issues,
  onSelectService,
  onAnalyzeIssue,
}: DiagnosticsPanelProps) {
  const t = TRANSLATIONS[lang];

  if (issues.length === 0) {
    return (
      <div className="p-4">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-semibold text-emerald-200">{t.allHealthyTitle}</h3>
            <p className="text-xs text-emerald-300/80 mt-1 leading-relaxed">{t.allHealthyBody}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-3">
      {issues.map((issue) => {
        const isError = issue.severity === 'error';
        return (
          <div
            key={issue.id}
            className={`rounded-xl border p-3.5 space-y-2.5 transition ${
              isError ? 'border-rose-500/40 bg-rose-500/[0.07]' : 'border-amber-500/40 bg-amber-500/[0.07]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                {isError ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 leading-snug">{issue.title}</div>
                  {issue.mediaTitle && (
                    <div className="text-[11px] font-mono text-slate-300 truncate mt-0.5">{issue.mediaTitle}</div>
                  )}
                </div>
              </div>
              <button
                onClick={() => onSelectService(issue.service)}
                className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 uppercase tracking-wide"
              >
                {issue.service}
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">{issue.explanation}</p>

            <div className="rounded-lg bg-slate-900/80 border border-slate-800 p-2.5 flex items-start gap-2">
              <Wrench className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              <div className="text-[11px] text-sky-100/90 leading-relaxed">
                <span className="font-semibold text-sky-300">{t.solutionLabel} </span>
                {issue.suggestedFix}
              </div>
            </div>

            {/* AI Error Doctor Trigger + Raw Message + App Deep Link */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                onClick={() => onAnalyzeIssue(issue)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-[11px] font-semibold text-violet-200 transition"
              >
                <Sparkles className="w-3 h-3" /> {t.analyzeWithAi}
              </button>

              <div className="flex items-center gap-3">
                {issue.actionUrl && (
                  <a
                    href={issue.actionUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 font-medium"
                  >
                    {t.openApp} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {issue.rawMessage && (
              <details className="text-[11px] text-slate-500">
                <summary className="cursor-pointer hover:text-slate-300">{t.techMsg}</summary>
                <code className="block mt-1 p-1.5 rounded bg-slate-950 text-slate-400 break-all font-mono text-[10px]">
                  {issue.rawMessage}
                </code>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}
