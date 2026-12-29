import { useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Radar,
  RefreshCw,
  Server,
  Webhook,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AiConfig,
  AiProvider,
  AppSnapshot,
  DiscoveryReport,
  Lang,
  ServiceConfig,
  ServiceId,
  WebhookRegistrationResult,
} from '../../../shared/types';
import { getServiceRole, TRANSLATIONS } from '../i18n/translations';

interface SetupWizardModalProps {
  lang: Lang;
  initialTab?: 'services' | 'ai';
  snapshot: AppSnapshot;
  onClose: () => void;
  onRunDiscovery: (switchToLive?: boolean) => Promise<DiscoveryReport | null>;
  onRegisterWebhooks: (baseUrl?: string) => Promise<WebhookRegistrationResult[]>;
  onUpdateService: (id: ServiceId, patch: Partial<ServiceConfig>) => Promise<void>;
  onTestService: (id: ServiceId) => Promise<{ ok: boolean; message: string; latencyMs?: number }>;
  onUpdateAiConfig: (patch: Partial<AiConfig>) => Promise<void>;
  onTestAi: () => Promise<{ ok: boolean; message: string }>;
}

const AI_PRESETS: Record<AiProvider, { baseUrl: string; model: string; hintNl: string; hintEn: string }> = {
  none: {
    baseUrl: '',
    model: 'built-in',
    hintNl: 'Gebruikt alleen de ingebouwde TrueNAS/Dockge foutregels van Chartarr.',
    hintEn: 'Uses Chartarr built-in TrueNAS/Dockge troubleshooting rules only.',
  },
  ollama: {
    baseUrl: 'http://ollama:11434',
    model: 'llama3.2',
    hintNl: '100% lokaal & gratis (bijv. Ollama in Dockge op TrueNAS of op je eigen PC). Geen API-key nodig.',
    hintEn: '100% local & free (e.g. Ollama container in Dockge on TrueNAS or your PC). No API key required.',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com',
    model: 'gemini-2.5-flash',
    hintNl: 'Razendsnel en slim met Google AI Studio API-key (heeft een royale gratis tier).',
    hintEn: 'Fast & accurate with a Google AI Studio API key (generous free tier).',
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hintNl: 'Werkt met OpenAI, OpenRouter (https://openrouter.ai/api/v1) en LM Studio.',
    hintEn: 'Works with OpenAI, OpenRouter (https://openrouter.ai/api/v1), and LM Studio.',
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet-4-20250514',
    hintNl: 'Diepgaande log-analyse met Anthropic Claude API-key.',
    hintEn: 'Deep log analysis using your Anthropic Claude API key.',
  },
};

export function SetupWizardModal({
  lang,
  initialTab = 'services',
  snapshot,
  onClose,
  onRunDiscovery,
  onRegisterWebhooks,
  onUpdateService,
  onTestService,
  onUpdateAiConfig,
  onTestAi,
}: SetupWizardModalProps) {
  const t = TRANSLATIONS[lang];
  const [modalTab, setModalTab] = useState<'services' | 'ai'>(initialTab);
  const [scanning, setScanning] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [report, setReport] = useState<DiscoveryReport | null>(snapshot.discoveryReport || null);
  const [webhookResults, setWebhookResults] = useState<WebhookRegistrationResult[] | null>(null);
  const [baseUrl, setBaseUrl] = useState(snapshot.chartarrBaseUrl);
  const [edits, setEdits] = useState<
    Partial<Record<ServiceId, { url?: string; apiKey?: string; username?: string; password?: string }>>
  >({});
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [testingId, setTestingId] = useState<ServiceId | null>(null);

  // AI Form State
  const [aiProvider, setAiProvider] = useState<AiProvider>(snapshot.aiConfig.provider);
  const [aiBaseUrl, setAiBaseUrl] = useState(snapshot.aiConfig.baseUrl || AI_PRESETS[snapshot.aiConfig.provider].baseUrl);
  const [aiModel, setAiModel] = useState(snapshot.aiConfig.model || AI_PRESETS[snapshot.aiConfig.provider].model);
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiTesting, setAiTesting] = useState(false);
  const [aiTestRes, setAiTestRes] = useState<{ ok: boolean; message: string } | null>(null);

  const handleProviderChange = (next: AiProvider) => {
    setAiProvider(next);
    setAiBaseUrl(AI_PRESETS[next].baseUrl);
    setAiModel(AI_PRESETS[next].model);
    setAiTestRes(null);
  };

  const handleSaveAndTestAi = async () => {
    setAiTesting(true);
    try {
      await onUpdateAiConfig({
        provider: aiProvider,
        baseUrl: aiBaseUrl,
        model: aiModel,
        ...(aiApiKey.trim() ? { apiKey: aiApiKey.trim() } : {}),
      });
      if (aiProvider === 'none') {
        setAiTestRes({ ok: true, message: lang === 'en' ? 'Saved (Built-in mode).' : 'Opgeslagen (Ingebouwde regels).' });
      } else {
        const res = await onTestAi();
        setAiTestRes(res);
      }
    } finally {
      setAiTesting(false);
    }
  };

  const handleScan = async (switchToLive: boolean) => {
    setScanning(true);
    try {
      const res = await onRunDiscovery(switchToLive);
      if (res) setReport(res);
    } finally {
      setScanning(false);
    }
  };

  const handleWebhooks = async () => {
    setRegistering(true);
    try {
      const res = await onRegisterWebhooks(baseUrl);
      setWebhookResults(res);
    } finally {
      setRegistering(false);
    }
  };

  const handleSaveAndTest = async (id: ServiceId) => {
    setTestingId(id);
    try {
      const draft = edits[id];
      if (draft) {
        await onUpdateService(id, {
          enabled: true,
          ...(draft.url ? { url: draft.url } : {}),
          ...(draft.apiKey ? { apiKey: draft.apiKey } : {}),
          ...(draft.username ? { username: draft.username } : {}),
          ...(draft.password ? { password: draft.password } : {}),
        });
      }
      const result = await onTestService(id);
      setTestResults((prev) => ({ ...prev, [id]: result }));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[90vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-white">{t.setupTitle}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{t.setupSub}</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="px-5 pt-3 border-b border-slate-800 flex items-center gap-2 bg-slate-950/40">
          <button
            onClick={() => setModalTab('services')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 inline-flex items-center gap-1.5 transition ${
              modalTab === 'services'
                ? 'border-sky-400 text-white bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Server className="w-3.5 h-3.5" /> {t.tabServices}
          </button>
          <button
            onClick={() => setModalTab('ai')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-t-lg border-b-2 inline-flex items-center gap-1.5 transition ${
              modalTab === 'ai'
                ? 'border-violet-400 text-white bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-violet-400" /> {t.tabAiConfig}
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {modalTab === 'ai' ? (
            <div className="max-w-2xl space-y-4">
              <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 text-xs text-slate-300 leading-relaxed">
                {lang === 'en'
                  ? 'Connect your own local or cloud AI so Chartarr can inspect cryptic errors, Docker path mismatches, TrueNAS ACL issues, and container logs — API keys and tokens are automatically redacted before sending.'
                  : 'Koppel je eigen lokale of cloud AI zodat Chartarr vage foutmeldingen, Docker pad-mismatches, TrueNAS ACL-problemen en container-logs direct voor je uitzoekt — API-keys en tokens worden vooraf automatisch weggefilterd.'}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-200">AI Provider</label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                  {(['ollama', 'gemini', 'openai', 'anthropic', 'none'] as AiProvider[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleProviderChange(p)}
                      className={`py-2 px-2.5 rounded-xl border font-semibold transition ${
                        aiProvider === p
                          ? 'bg-violet-500 text-white border-violet-400'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {p === 'none' ? (lang === 'en' ? 'Built-in' : 'Ingebouwd') : p.toUpperCase()}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400">
                  {lang === 'en' ? AI_PRESETS[aiProvider].hintEn : AI_PRESETS[aiProvider].hintNl}
                </p>
              </div>

              {aiProvider !== 'none' && (
                <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                  {(aiProvider === 'ollama' || aiProvider === 'openai') && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-300">Base URL</label>
                      <input
                        value={aiBaseUrl}
                        onChange={(e) => setAiBaseUrl(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Model</label>
                    <input
                      value={aiModel}
                      onChange={(e) => setAiModel(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-violet-400"
                    />
                  </div>

                  {aiProvider !== 'ollama' && (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-300">API Key</label>
                      <input
                        type="password"
                        value={aiApiKey}
                        onChange={(e) => setAiApiKey(e.target.value)}
                        placeholder={
                          snapshot.aiConfig.hasApiKey
                            ? lang === 'en'
                              ? '✓ Saved (type to replace)'
                              : '✓ Opgeslagen (typ om te wijzigen)'
                            : 'sk-... / AIza...'
                        }
                        className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-violet-400"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-3">
                <button
                  disabled={aiTesting}
                  onClick={() => void handleSaveAndTestAi()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-semibold transition disabled:opacity-50"
                >
                  {aiTesting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bot className="w-3.5 h-3.5" />}
                  {t.saveAndTest}
                </button>
              </div>

              {aiTestRes && (
                <div
                  className={`p-3 rounded-xl text-xs border ${
                    aiTestRes.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {aiTestRes.message}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Discovery & Webhook Action Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                      <Radar className="w-4 h-4 text-sky-400" /> 1. Auto-Discovery (Docker + Configs)
                    </h3>
                    {report && (
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full ${
                          report.dockerAvailable ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {report.dockerAvailable ? 'Docker OK' : 'No Docker socket'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {lang === 'en'
                      ? 'Scans running Dockge containers via /var/run/docker.sock:ro and reads API keys read-only from /host-configs.'
                      : 'Scant draaiende Dockge-containers via /var/run/docker.sock:ro en leest API-keys read-only uit /host-configs.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      disabled={scanning}
                      onClick={() => void handleScan(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition disabled:opacity-50"
                    >
                      {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      {t.scanAndGoLive}
                    </button>
                    <button
                      disabled={scanning}
                      onClick={() => void handleScan(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition disabled:opacity-50"
                    >
                      {t.scanOnly}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                    <Webhook className="w-4 h-4 text-violet-400" /> 2. 1-Click Webhooks
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {lang === 'en'
                      ? 'Automatically registers the Chartarr webhook inside Sonarr, Radarr, Lidarr, Prowlarr, Seerr & Tautulli.'
                      : 'Registreert automatisch een Chartarr webhook in Sonarr, Radarr, Lidarr, Prowlarr, Seerr en Tautulli.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="http://chartarr:8787"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      disabled={registering}
                      onClick={() => void handleWebhooks()}
                      className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-semibold transition disabled:opacity-50"
                    >
                      {registering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Webhook className="w-3.5 h-3.5" />}
                      {t.registerWebhooks}
                    </button>
                  </div>
                  {webhookResults && (
                    <div className="space-y-1 max-h-24 overflow-y-auto text-[11px] pt-1">
                      {webhookResults.map((r) => (
                        <div key={r.serviceId} className="flex items-center gap-1.5">
                          {r.success ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          )}
                          <span className="uppercase font-mono text-slate-300 w-20 shrink-0">{r.serviceId}</span>
                          <span className="text-slate-400 truncate">{r.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 14 Services List */}
              <div className="rounded-xl border border-slate-800 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">14 Services</span>
                </div>
                <div className="divide-y divide-slate-800/80">
                  {snapshot.definitions.map((def) => {
                    const cfg = snapshot.configs[def.id];
                    const draft = edits[def.id] || {};
                    const test = testResults[def.id];
                    const isQbit = def.id === 'qbittorrent';

                    return (
                      <div key={def.id} className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center bg-slate-900/40">
                        <div className="lg:col-span-3 flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={cfg.enabled}
                            onChange={(e) => void onUpdateService(def.id, { enabled: e.target.checked })}
                            className="accent-sky-400 w-4 h-4 rounded cursor-pointer"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-100">{def.name}</span>
                              {cfg.autoDiscovered && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                                  Auto
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {getServiceRole(def.id, def.role, lang)}
                            </div>
                          </div>
                        </div>

                        <div className="lg:col-span-4">
                          <input
                            type="text"
                            value={draft.url ?? cfg.url}
                            onChange={(e) =>
                              setEdits((prev) => ({
                                ...prev,
                                [def.id]: { ...prev[def.id], url: e.target.value },
                              }))
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-sky-400"
                          />
                        </div>

                        <div className="lg:col-span-3">
                          {isQbit ? (
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={draft.username ?? cfg.username ?? ''}
                                onChange={(e) =>
                                  setEdits((prev) => ({
                                    ...prev,
                                    [def.id]: { ...prev[def.id], username: e.target.value },
                                  }))
                                }
                                placeholder="user"
                                className="w-1/2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
                              />
                              <input
                                type="password"
                                value={draft.password ?? ''}
                                onChange={(e) =>
                                  setEdits((prev) => ({
                                    ...prev,
                                    [def.id]: { ...prev[def.id], password: e.target.value },
                                  }))
                                }
                                placeholder={cfg.hasPassword ? '••••••••' : 'pass'}
                                className="w-1/2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200"
                              />
                            </div>
                          ) : (
                            <input
                              type="password"
                              value={draft.apiKey ?? ''}
                              onChange={(e) =>
                                setEdits((prev) => ({
                                  ...prev,
                                  [def.id]: { ...prev[def.id], apiKey: e.target.value },
                                }))
                              }
                              placeholder={cfg.hasApiKey ? '✓ Key saved' : def.supportsConfigAutoRead ? 'API key / token' : 'Optional'}
                              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200"
                            />
                          )}
                        </div>

                        <div className="lg:col-span-2 flex justify-end">
                          <button
                            disabled={testingId === def.id}
                            onClick={() => void handleSaveAndTest(def.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition disabled:opacity-50"
                          >
                            {testingId === def.id ? '...' : t.saveAndTest}
                          </button>
                        </div>

                        {test && (
                          <div
                            className={`lg:col-span-12 text-[11px] px-2.5 py-1 rounded-md ${
                              test.ok
                                ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/20'
                                : 'bg-rose-500/10 text-rose-300 border border-rose-500/20'
                            }`}
                          >
                            {test.message}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
