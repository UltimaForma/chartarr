import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  GitBranch,
  Maximize2,
  Minimize2,
  Play,
  Radio,
  Settings2,
  Sliders,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AiAnalysisRequest,
  AiAnalysisResponse,
  DiagnosticIssue,
  ServiceId,
} from '../../shared/types';
import { useChartarr } from './hooks/useChartarr';
import { TRANSLATIONS, VIEWS_META } from './i18n/translations';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { AiDoctorPanel } from './components/AiDoctorPanel';
import { EventStreamPanel } from './components/EventStreamPanel';
import { ServiceInspector } from './components/ServiceInspector';
import { SetupWizardModal } from './components/SetupWizardModal';
import { MissionControlView } from './components/views/MissionControlView';
import { MetroView } from './components/views/MetroView';
import { ConveyorView } from './components/views/ConveyorView';
import { SankeyRiverView } from './components/views/SankeyRiverView';
import { RadialOrbitView } from './components/views/RadialOrbitView';
import { BentoCockpitView } from './components/views/BentoCockpitView';
import { VerticalWaterfallView } from './components/views/VerticalWaterfallView';
import { IsometricCityView } from './components/views/IsometricCityView';
import { PcbCircuitView } from './components/views/PcbCircuitView';
import { ApmWaterfallView } from './components/views/ApmWaterfallView';
import type { LiveViewProps } from './components/views/types';

type SidebarTab = 'diagnostics' | 'ai' | 'traces' | 'events' | 'inspector';

export function App() {
  const {
    snapshot,
    connected,
    packets,
    pulseNodes,
    lang,
    setLang,
    activeView,
    setActiveView,
    toggleDemoMode,
    runDiscovery,
    registerWebhooks,
    updateService,
    testService,
    updateAiConfig,
    testAi,
    analyzeWithAi,
    clearHistory,
  } = useChartarr();

  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<SidebarTab>('diagnostics');
  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId | null>(null);
  const [selectedTraceKey, setSelectedTraceKey] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [showSetup, setShowSetup] = useState(false);
  const [setupInitialTab, setSetupInitialTab] = useState<'services' | 'ai'>('services');

  // AI Doctor state
  const [aiFocusedIssue, setAiFocusedIssue] = useState<DiagnosticIssue | null>(null);
  const [aiResult, setAiResult] = useState<AiAnalysisResponse | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const selectedTrace = useMemo(() => {
    if (!snapshot || !selectedTraceKey) return null;
    return snapshot.traces.find((tr) => tr.traceKey === selectedTraceKey) || null;
  }, [snapshot, selectedTraceKey]);

  const handleSelectService = (id: ServiceId | null) => {
    setSelectedServiceId(id);
    if (id) {
      setFullscreen(false);
      setActiveTab('inspector');
    }
  };

  const handleAnalyzeRequest = async (req: Omit<AiAnalysisRequest, 'lang'>) => {
    setFullscreen(false);
    setActiveTab('ai');
    setAiLoading(true);
    try {
      const res = await analyzeWithAi(req);
      setAiResult(res);
    } finally {
      setAiLoading(false);
    }
  };

  const handleAnalyzeIssue = (issue: DiagnosticIssue) => {
    setAiFocusedIssue(issue);
    void handleAnalyzeRequest({ issueId: issue.id, service: issue.service });
  };

  if (!snapshot) {
    return (
      <div className="h-screen w-screen bg-slate-950 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Radio className="w-8 h-8 text-sky-400 animate-pulse" />
        <p className="text-sm font-medium">{t.connecting}</p>
      </div>
    );
  }

  const errorCount = snapshot.diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = snapshot.diagnostics.filter((d) => d.severity === 'warning').length;
  const onlineCount = Object.values(snapshot.runtime).filter((r) =>
    ['online', 'active', 'warning'].includes(r.status)
  ).length;

  const viewProps: LiveViewProps = {
    snapshot,
    packets,
    pulseNodes,
    lang,
    selectedServiceId,
    selectedTrace,
    onSelectService: handleSelectService,
    onSelectTrace: setSelectedTraceKey,
    onAnalyzeIssue: handleAnalyzeIssue,
    onSwitchView: setActiveView,
  };

  const renderActiveView = () => {
    switch (activeView) {
      case 'A':
        return <MissionControlView {...viewProps} />;
      case 'B':
        return <MetroView {...viewProps} />;
      case 'C':
        return <ConveyorView {...viewProps} />;
      case 'D':
        return <SankeyRiverView {...viewProps} />;
      case 'E':
        return <RadialOrbitView {...viewProps} />;
      case 'F':
        return <BentoCockpitView {...viewProps} />;
      case 'G':
        return <VerticalWaterfallView {...viewProps} />;
      case 'H':
        return <IsometricCityView {...viewProps} />;
      case 'I':
        return <PcbCircuitView {...viewProps} />;
      case 'J':
        return <ApmWaterfallView {...viewProps} />;
      default:
        return <MissionControlView {...viewProps} />;
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Header Bar */}
      <header className="h-14 shrink-0 px-4 border-b border-slate-800 bg-slate-900/95 backdrop-blur flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-500 via-indigo-500 to-violet-600 flex items-center justify-center shadow-lg shadow-sky-500/20 shrink-0">
            <GitBranch className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white">Chartarr</h1>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-800 text-slate-300">
                {onlineCount} / 14 {t.online}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden md:block">{t.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Live vs Demo Switch */}
          <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-xs">
            <button
              onClick={() => void toggleDemoMode(false)}
              className={`px-2 py-1 rounded-md font-medium transition flex items-center gap-1 ${
                !snapshot.demoMode
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Radio className="w-3 h-3" /> <span className="hidden sm:inline">{t.liveStack}</span>
            </button>
            <button
              onClick={() => void toggleDemoMode(true)}
              className={`px-2 py-1 rounded-md font-medium transition flex items-center gap-1 ${
                snapshot.demoMode
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Play className="w-3 h-3" /> {t.demo}
            </button>
          </div>

          {/* NL | EN Language Switcher */}
          <div className="flex items-center rounded-lg bg-slate-950 border border-slate-800 p-0.5 text-[11px] font-bold">
            <button
              onClick={() => setLang('nl')}
              className={`px-2 py-1 rounded-md transition ${
                lang === 'nl' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              NL
            </button>
            <button
              onClick={() => setLang('en')}
              className={`px-2 py-1 rounded-md transition ${
                lang === 'en' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              EN
            </button>
          </div>

          {/* Fullscreen Toggle */}
          <button
            onClick={() => setFullscreen((f) => !f)}
            className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition"
            title={fullscreen ? t.exitFullscreen : t.fullscreen}
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          {/* Setup & AI Button */}
          <button
            onClick={() => {
              setSetupInitialTab('services');
              setShowSetup(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>{t.setupBtn}</span>
          </button>

          {/* WS Indicator */}
          <div
            className={`p-1.5 rounded-lg border ${
              connected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
            }`}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          </div>
        </div>
      </header>

      {/* 10-View Live Switcher Strip (A through J) */}
      <nav className="shrink-0 px-3 py-1.5 border-b border-slate-800/90 bg-slate-950 flex items-center gap-1.5 overflow-x-auto">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1 shrink-0">
          {t.viewsLabel}:
        </span>
        {VIEWS_META.map((v) => {
          const isActive = activeView === v.id;
          return (
            <button
              key={v.id}
              onClick={() => setActiveView(v.id)}
              title={lang === 'en' ? `${v.nameEn} — ${v.descEn}` : `${v.nameNl} — ${v.descNl}`}
              className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                isActive
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-sm shadow-sky-500/15'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-600'
              }`}
            >
              {lang === 'en' ? v.shortEn : v.shortNl}
            </button>
          );
        })}
      </nav>

      {/* Main Split Workspace */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left: Active Live View (A..J) */}
        <main className="flex-1 min-h-[380px] lg:min-h-0 relative overflow-hidden">
          {renderActiveView()}
        </main>

        {/* Right Sidebar: Diagnose / AI Doctor / Traces / Live / Inspector */}
        {!fullscreen && (
          <aside className="w-full lg:w-[410px] xl:w-[440px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-slate-900/60 flex flex-col min-h-[300px] lg:min-h-0">
            <div className="grid grid-cols-5 border-b border-slate-800 bg-slate-900/90 text-[11px]">
              <button
                onClick={() => setActiveTab('diagnostics')}
                className={`py-2.5 px-1 font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'diagnostics'
                    ? 'border-sky-400 text-white bg-slate-800/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.tabDiagnose}</span>
                {errorCount + warningCount > 0 && (
                  <span className="px-1 rounded-full text-[9px] font-bold bg-rose-500 text-white">
                    {errorCount + warningCount}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('ai')}
                className={`py-2.5 px-1 font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'ai'
                    ? 'border-violet-400 text-violet-200 bg-violet-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Bot className="w-3.5 h-3.5 shrink-0 text-violet-400" />
                <span className="truncate">{t.tabAi}</span>
              </button>

              <button
                onClick={() => setActiveTab('traces')}
                className={`py-2.5 px-1 font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'traces'
                    ? 'border-sky-400 text-white bg-slate-800/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.tabTraces}</span>
              </button>

              <button
                onClick={() => setActiveTab('events')}
                className={`py-2.5 px-1 font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'events'
                    ? 'border-sky-400 text-white bg-slate-800/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.tabEvents}</span>
              </button>

              <button
                onClick={() => setActiveTab('inspector')}
                className={`py-2.5 px-1 font-medium flex items-center justify-center gap-1 border-b-2 transition ${
                  activeTab === 'inspector'
                    ? 'border-sky-400 text-white bg-slate-800/50'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.tabNode}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {activeTab === 'diagnostics' && (
                <DiagnosticsPanel
                  lang={lang}
                  issues={snapshot.diagnostics}
                  onSelectService={(id) => handleSelectService(id)}
                  onAnalyzeIssue={handleAnalyzeIssue}
                />
              )}

              {activeTab === 'ai' && (
                <AiDoctorPanel
                  lang={lang}
                  aiConfig={snapshot.aiConfig}
                  issues={snapshot.diagnostics}
                  focusedIssue={aiFocusedIssue}
                  lastResult={aiResult}
                  loading={aiLoading}
                  onAnalyze={handleAnalyzeRequest}
                  onOpenAiSetup={() => {
                    setSetupInitialTab('ai');
                    setShowSetup(true);
                  }}
                />
              )}

              {activeTab === 'traces' && (
                <EventStreamPanel
                  lang={lang}
                  mode="traces"
                  traces={snapshot.traces}
                  events={snapshot.events}
                  selectedTraceKey={selectedTraceKey}
                  onSelectTrace={setSelectedTraceKey}
                  onSelectService={(id) => handleSelectService(id)}
                  onClearHistory={() => void clearHistory()}
                />
              )}

              {activeTab === 'events' && (
                <EventStreamPanel
                  lang={lang}
                  mode="events"
                  traces={snapshot.traces}
                  events={snapshot.events}
                  selectedTraceKey={selectedTraceKey}
                  onSelectTrace={setSelectedTraceKey}
                  onSelectService={(id) => handleSelectService(id)}
                  onClearHistory={() => void clearHistory()}
                />
              )}

              {activeTab === 'inspector' &&
                (selectedServiceId ? (
                  <ServiceInspector
                    lang={lang}
                    snapshot={snapshot}
                    serviceId={selectedServiceId}
                    onSelectService={(id) => handleSelectService(id)}
                    onAnalyzeIssue={handleAnalyzeIssue}
                    onOpenSetup={() => {
                      setSetupInitialTab('services');
                      setShowSetup(true);
                    }}
                  />
                ) : (
                  <div className="p-6 text-center text-xs text-slate-500">{t.selectNodeHint}</div>
                ))}
            </div>
          </aside>
        )}
      </div>

      {/* Setup, Auto-Discovery & AI Error Doctor Modal */}
      {showSetup && (
        <SetupWizardModal
          lang={lang}
          initialTab={setupInitialTab}
          snapshot={snapshot}
          onClose={() => setShowSetup(false)}
          onRunDiscovery={runDiscovery}
          onRegisterWebhooks={registerWebhooks}
          onUpdateService={updateService}
          onTestService={testService}
          onUpdateAiConfig={updateAiConfig}
          onTestAi={testAi}
        />
      )}
    </div>
  );
}
