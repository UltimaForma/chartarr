import { useState } from 'react';
import { Bot, Check, Copy, Loader2, Send, Settings, Sparkles } from 'lucide-react';
import type {
  AiAnalysisRequest,
  AiAnalysisResponse,
  DiagnosticIssue,
  Lang,
  PublicAiConfig,
} from '../../../shared/types';
import { TRANSLATIONS } from '../i18n/translations';

interface AiDoctorPanelProps {
  lang: Lang;
  aiConfig: PublicAiConfig;
  issues: DiagnosticIssue[];
  focusedIssue?: DiagnosticIssue | null;
  lastResult: AiAnalysisResponse | null;
  loading: boolean;
  onAnalyze: (req: Omit<AiAnalysisRequest, 'lang'>) => Promise<void>;
  onOpenAiSetup: () => void;
}

export function AiDoctorPanel({
  lang,
  aiConfig,
  issues,
  focusedIssue,
  lastResult,
  loading,
  onAnalyze,
  onOpenAiSetup,
}: AiDoctorPanelProps) {
  const t = TRANSLATIONS[lang];
  const [question, setQuestion] = useState('');
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    await onAnalyze({
      issueId: focusedIssue?.id,
      service: focusedIssue?.service,
      question: question.trim(),
    });
    setQuestion('');
  };

  const copySnippet = (snippet: string) => {
    void navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const providerBadge =
    aiConfig.provider === 'none'
      ? lang === 'en'
        ? 'Built-in'
        : 'Ingebouwd'
      : `${aiConfig.provider.toUpperCase()} • ${aiConfig.model}`;

  return (
    <div className="p-3.5 space-y-3.5">
      {/* Provider Header Card */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-violet-500/20 border border-violet-500/40 flex items-center justify-center text-violet-300 shrink-0">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100">{t.aiDoctorTitle}</div>
            <div className="text-[11px] font-mono text-violet-300 truncate">{providerBadge}</div>
          </div>
        </div>
        <button
          onClick={onOpenAiSetup}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-medium text-slate-200 transition"
        >
          <Settings className="w-3 h-3" /> {t.aiConfigureBtn}
        </button>
      </div>

      {/* Quick-Analyze Chips for Active Issues */}
      {issues.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-slate-400 px-0.5">
            {lang === 'en' ? 'Quick analyze active issues:' : 'Direct analyseren:'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {issues.slice(0, 5).map((iss) => (
              <button
                key={iss.id}
                disabled={loading}
                onClick={() => void onAnalyze({ issueId: iss.id, service: iss.service })}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border transition disabled:opacity-50 ${
                  iss.severity === 'error'
                    ? 'bg-rose-500/10 border-rose-500/35 text-rose-200 hover:bg-rose-500/20'
                    : 'bg-amber-500/10 border-amber-500/35 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span className="uppercase font-mono text-[10px]">{iss.service}:</span>
                <span className="truncate max-w-[155px]">{iss.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Ask / Paste Custom Error Form */}
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2">
        <label className="block text-[11px] text-slate-400">{t.aiDoctorHint}</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t.aiPlaceholder}
            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-semibold transition disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{t.aiAskBtn}</span>
          </button>
        </div>
      </form>

      {/* Loading Indicator */}
      {loading && (
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 flex items-center gap-3 text-xs text-violet-200">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{t.analyzingAi}</span>
        </div>
      )}

      {/* Structured AI Response Card */}
      {!loading && lastResult && (
        <div className="rounded-xl border border-violet-500/35 bg-slate-900/90 p-3.5 space-y-3 text-xs">
          {lastResult.error && (
            <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 text-[11px]">
              {lang === 'en' ? 'AI API error' : 'AI API fout'}: {lastResult.error}
            </div>
          )}

          {lastResult.usedFallback && (
            <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-200 text-[11px]">
              {t.aiFallbackNote}
            </div>
          )}

          <div>
            <div className="text-[11px] uppercase tracking-wider text-violet-400 font-semibold">
              {lastResult.provider === 'none' ? 'Chartarr' : lastResult.provider.toUpperCase()} ({lastResult.model})
            </div>
            <div className="text-sm font-semibold text-white mt-0.5">{lastResult.summary}</div>
          </div>

          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-300">{t.aiRootCause}</div>
            <p className="text-slate-300 leading-relaxed">{lastResult.rootCause}</p>
          </div>

          {lastResult.steps.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-300">{t.aiSteps}</div>
              <ol className="space-y-1.5 list-decimal list-inside text-slate-200">
                {lastResult.steps.map((s, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {s}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {lastResult.dockgeSnippet && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span className="font-semibold">{t.aiDockgeSnippet}</span>
                <button
                  onClick={() => copySnippet(lastResult.dockgeSnippet!)}
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? 'OK' : 'Copy'}
                </button>
              </div>
              <pre className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-emerald-300 overflow-x-auto">
                {lastResult.dockgeSnippet}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
