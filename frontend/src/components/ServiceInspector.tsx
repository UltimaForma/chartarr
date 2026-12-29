import { CheckCircle2, ExternalLink, Settings, Webhook } from 'lucide-react';
import type { AppSnapshot, DiagnosticIssue, Lang, ServiceId } from '../../../shared/types';
import { getServiceRole } from '../i18n/translations';
import { DiagnosticsPanel } from './DiagnosticsPanel';

interface ServiceInspectorProps {
  lang: Lang;
  snapshot: AppSnapshot;
  serviceId: ServiceId;
  onSelectService: (id: ServiceId) => void;
  onAnalyzeIssue: (issue: DiagnosticIssue) => void;
  onOpenSetup: () => void;
}

export function ServiceInspector({
  lang,
  snapshot,
  serviceId,
  onSelectService,
  onAnalyzeIssue,
  onOpenSetup,
}: ServiceInspectorProps) {
  const def = snapshot.definitions.find((d) => d.id === serviceId);
  const cfg = snapshot.configs[serviceId];
  const rt = snapshot.runtime[serviceId];

  if (!def || !cfg || !rt) return null;

  const serviceIssues = snapshot.diagnostics.filter((i) => i.service === serviceId);
  const webhookEndpoint = `${snapshot.chartarrBaseUrl}/api/webhooks/${serviceId}`;

  return (
    <div className="p-3.5 space-y-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: def.accentColor }} />
              <h3 className="text-sm font-semibold text-white">{def.name}</h3>
              {rt.version && <span className="text-[11px] font-mono text-slate-500">v{rt.version}</span>}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{getServiceRole(serviceId, def.role, lang)}</p>
          </div>
          <span className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-800 text-slate-200">
            {rt.badgeText}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800 text-[11px]">
          <div>
            <div className="text-slate-500">{lang === 'en' ? 'Connection' : 'Koppelmethode'}</div>
            <div className="text-slate-200 font-medium mt-0.5">{def.connectionLabel}</div>
          </div>
          <div>
            <div className="text-slate-500">API Key</div>
            <div className="text-slate-200 font-medium mt-0.5">
              {cfg.hasApiKey
                ? cfg.apiKeySource === 'auto-config'
                  ? lang === 'en'
                    ? 'Auto-read ✓'
                    : 'Auto uitgelezen ✓'
                  : lang === 'en'
                    ? 'Configured ✓'
                    : 'Ingesteld ✓'
                : lang === 'en'
                  ? 'Not required / empty'
                  : 'Niet vereist / leeg'}
            </div>
          </div>
          <div className="col-span-2">
            <div className="text-slate-500">{lang === 'en' ? 'Container / Internal URL' : 'Container / Interne URL'}</div>
            <code className="text-sky-300 font-mono text-[11px] break-all">{cfg.url}</code>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
          <button
            onClick={onOpenSetup}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition"
          >
            <Settings className="w-3.5 h-3.5" /> {lang === 'en' ? 'Configure' : 'Configureer'}
          </button>
          {(cfg.externalUrl || cfg.url) && (
            <a
              href={cfg.externalUrl || cfg.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-medium text-sky-300 transition"
            >
              Open UI <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-200 flex items-center gap-1.5">
            <Webhook className="w-3.5 h-3.5 text-sky-400" /> Chartarr Webhook URL
          </span>
          {cfg.webhookRegistered && (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
              <CheckCircle2 className="w-3 h-3" /> {lang === 'en' ? 'Connected' : 'Gekoppeld'}
            </span>
          )}
        </div>
        <code className="block p-2 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 break-all">
          {webhookEndpoint}
        </code>
        <p className="text-[11px] text-slate-500">Config: {def.configHint}</p>
      </div>

      <div>
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1 mb-1">
          {lang === 'en' ? `Diagnostics for ${def.name}` : `Diagnose voor ${def.name}`} ({serviceIssues.length})
        </h4>
        <div className="-mx-3">
          <DiagnosticsPanel
            lang={lang}
            issues={serviceIssues}
            onSelectService={onSelectService}
            onAnalyzeIssue={onAnalyzeIssue}
          />
        </div>
      </div>
    </div>
  );
}
