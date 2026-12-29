import type {
  ActivePacket,
  AppSnapshot,
  DiagnosticIssue,
  DiscoveryReport,
  FlowEvent,
  Lang,
  MediaTrace,
  ServiceId,
  ServiceRuntimeState,
  ThroughputPoint,
  WsMessage,
} from '../../../shared/types.js';
import { AppDatabase } from '../db.js';
import { FLOW_EDGES, SERVICE_DEFINITIONS } from '../services/catalog.js';
import { CorrelationEngine } from '../engine/correlationEngine.js';
import { DemoSimulator } from '../engine/demoSimulator.js';
import { DiagnosticsEngine } from '../engine/diagnosticsEngine.js';
import { ArrCollector } from './arrCollector.js';
import { QBittorrentCollector, SabnzbdCollector } from './downloadCollector.js';
import { MediaServicesCollector } from './mediaCollector.js';
import { DockerLogWatcher } from './dockerLogWatcher.js';

export class CollectorManager {
  public readonly diagnostics: DiagnosticsEngine;
  public readonly correlation: CorrelationEngine;

  private runtime: Record<ServiceId, ServiceRuntimeState>;
  private discoveryReport?: DiscoveryReport;
  private throughputHistory: ThroughputPoint[] = [];
  private demoPhase = 0;

  private arrCollectors: Record<'sonarr' | 'radarr' | 'lidarr' | 'prowlarr', ArrCollector>;
  private sabCollector: SabnzbdCollector;
  private qbitCollector: QBittorrentCollector;
  private mediaCollector: MediaServicesCollector;
  private logWatcher: DockerLogWatcher;
  private demoSimulator: DemoSimulator;

  private fastTimer: NodeJS.Timeout | null = null;
  private mediumTimer: NodeJS.Timeout | null = null;
  private slowTimer: NodeJS.Timeout | null = null;
  private throughputTimer: NodeJS.Timeout | null = null;

  constructor(
    private db: AppDatabase,
    private broadcast: (msg: WsMessage) => void
  ) {
    this.runtime = Object.fromEntries(
      SERVICE_DEFINITIONS.map((def) => [
        def.id,
        {
          id: def.id,
          status: 'unconfigured',
          badgeText: 'Niet gekoppeld',
          errorCount: 0,
          warningCount: 0,
        } satisfies ServiceRuntimeState,
      ])
    ) as Record<ServiceId, ServiceRuntimeState>;

    // Seed initial throughput history so sparklines/oscilloscope render immediately
    const now = Date.now();
    for (let i = 24; i >= 0; i--) {
      this.throughputHistory.push({
        ts: now - i * 2500,
        sabMbps: Number((65 + Math.sin(i * 0.45) * 24 + (i % 3) * 2.5).toFixed(1)),
        qbitMbps: Number((3.5 + Math.cos(i * 0.6) * 2.1).toFixed(1)),
      });
    }

    this.diagnostics = new DiagnosticsEngine((issues: DiagnosticIssue[]) => {
      this.broadcast({ type: 'diagnostics_update', payload: issues });
      for (const def of SERVICE_DEFINITIONS) {
        const counts = this.diagnostics.getCountsForService(def.id);
        const cur = this.runtime[def.id];
        if (cur.errorCount !== counts.errors || cur.warningCount !== counts.warnings) {
          this.updateRuntime(def.id, {
            errorCount: counts.errors,
            warningCount: counts.warnings,
            status:
              counts.errors > 0
                ? 'error'
                : counts.warnings > 0 && cur.status === 'online'
                  ? 'warning'
                  : cur.status,
          });
        }
      }
    });

    this.correlation = new CorrelationEngine(this.db, {
      onEvent: (event: FlowEvent) => this.broadcast({ type: 'event', payload: event }),
      onPacket: (packet: ActivePacket) => this.broadcast({ type: 'packet', payload: packet }),
      onTraces: (traces: MediaTrace[]) => this.broadcast({ type: 'traces_update', payload: traces }),
    });

    const onRuntime = (id: ServiceId, patch: Partial<ServiceRuntimeState>) => this.updateRuntime(id, patch);

    this.arrCollectors = {
      sonarr: new ArrCollector('sonarr', this.correlation, this.diagnostics, onRuntime),
      radarr: new ArrCollector('radarr', this.correlation, this.diagnostics, onRuntime),
      lidarr: new ArrCollector('lidarr', this.correlation, this.diagnostics, onRuntime),
      prowlarr: new ArrCollector('prowlarr', this.correlation, this.diagnostics, onRuntime),
    };
    this.sabCollector = new SabnzbdCollector(this.correlation, this.diagnostics, onRuntime);
    this.qbitCollector = new QBittorrentCollector(this.correlation, this.diagnostics, onRuntime);
    this.mediaCollector = new MediaServicesCollector(this.correlation, this.diagnostics, onRuntime);
    this.logWatcher = new DockerLogWatcher(this.correlation, this.diagnostics);
    this.demoSimulator = new DemoSimulator(this.correlation, this.diagnostics, onRuntime);
  }

  setDiscoveryReport(report: DiscoveryReport): void {
    this.discoveryReport = report;
  }

  updateRuntime(id: ServiceId, patch: Partial<ServiceRuntimeState>): void {
    this.runtime[id] = {
      ...this.runtime[id],
      ...patch,
      id,
    };
    this.broadcast({ type: 'runtime_update', payload: this.runtime[id] });
  }

  getSnapshot(): AppSnapshot {
    const rawConfigs = this.db.getConfigs();
    const safeConfigs = Object.fromEntries(
      SERVICE_DEFINITIONS.map((def) => {
        const { apiKey, password, ...rest } = rawConfigs[def.id];
        return [
          def.id,
          {
            ...rest,
            hasApiKey: Boolean(apiKey),
            hasPassword: Boolean(password),
          },
        ];
      })
    ) as AppSnapshot['configs'];

    const ai = this.db.getAiConfig();

    return {
      demoMode: this.db.getDemoMode(),
      chartarrBaseUrl: this.db.getChartarrBaseUrl(),
      aiConfig: {
        provider: ai.provider,
        baseUrl: ai.baseUrl,
        model: ai.model,
        hasApiKey: Boolean(ai.apiKey),
        autoAnalyze: ai.autoAnalyze,
      },
      definitions: SERVICE_DEFINITIONS,
      edges: FLOW_EDGES,
      configs: safeConfigs,
      runtime: this.runtime,
      events: this.db.getEvents(),
      traces: this.db.getTraces(),
      diagnostics: this.diagnostics.getAll(),
      throughputHistory: this.throughputHistory,
      discoveryReport: this.discoveryReport,
    };
  }

  start(): void {
    this.stop();

    this.throughputTimer = setInterval(() => {
      this.recordThroughputSample();
    }, 2500);

    if (this.db.getDemoMode()) {
      this.demoSimulator.start(this.db.getLang());
      return;
    }

    const configs = this.db.getConfigs();
    void this.arrCollectors.sonarr.connectSignalR(configs.sonarr);
    void this.arrCollectors.radarr.connectSignalR(configs.radarr);
    void this.arrCollectors.lidarr.connectSignalR(configs.lidarr);
    void this.arrCollectors.prowlarr.connectSignalR(configs.prowlarr);
    this.mediaCollector.connectRealtime(configs);
    void this.logWatcher.startForConfigs(configs);

    void this.pollFast();
    void this.pollMedium();
    void this.pollSlow();

    this.fastTimer = setInterval(() => void this.pollFast(), 2500);
    this.mediumTimer = setInterval(() => void this.pollMedium(), 8000);
    this.slowTimer = setInterval(() => void this.pollSlow(), 25000);
  }

  stop(): void {
    this.demoSimulator.stop();
    if (this.fastTimer) clearInterval(this.fastTimer);
    if (this.mediumTimer) clearInterval(this.mediumTimer);
    if (this.slowTimer) clearInterval(this.slowTimer);
    if (this.throughputTimer) clearInterval(this.throughputTimer);
    this.fastTimer = null;
    this.mediumTimer = null;
    this.slowTimer = null;
    this.throughputTimer = null;

    Object.values(this.arrCollectors).forEach((c) => c.disconnectSignalR());
    this.mediaCollector.disconnectAll();
    this.logWatcher.stopAll();
  }

  setDemoMode(enabled: boolean): void {
    this.db.setDemoMode(enabled);
    this.diagnostics.clearAll();
    this.broadcast({ type: 'demo_mode', payload: { enabled } });
    this.start();
    this.broadcast({ type: 'snapshot', payload: this.getSnapshot() });
  }

  setLang(lang: Lang): void {
    this.db.setLang(lang);
    if (this.db.getDemoMode()) {
      this.db.clearHistory();
      this.demoSimulator.setLang(lang);
    }
    this.broadcast({ type: 'snapshot', payload: this.getSnapshot() });
  }

  reloadLiveCollectors(): void {
    if (!this.db.getDemoMode()) {
      this.start();
    }
  }

  private recordThroughputSample(): void {
    let sabMbps = 0;
    let qbitMbps = 0;

    if (this.db.getDemoMode()) {
      this.demoPhase += 0.45;
      sabMbps = Number(Math.max(12, 78 + Math.sin(this.demoPhase) * 22 + (Math.random() - 0.5) * 9).toFixed(1));
      qbitMbps = Number(Math.max(0.4, 4.2 + Math.cos(this.demoPhase * 1.3) * 2.4 + (Math.random() - 0.5) * 1.5).toFixed(1));
    } else {
      sabMbps = Number(((this.runtime.sabnzbd?.speedBps || 0) / (1024 * 1024)).toFixed(1));
      qbitMbps = Number(((this.runtime.qbittorrent?.speedBps || 0) / (1024 * 1024)).toFixed(1));
    }

    this.throughputHistory = [
      ...this.throughputHistory.slice(-29),
      { ts: Date.now(), sabMbps, qbitMbps },
    ];
    this.broadcast({ type: 'throughput_update', payload: this.throughputHistory });
  }

  private async pollFast(): Promise<void> {
    if (this.db.getDemoMode()) return;
    const cfgs = this.db.getConfigs();
    await Promise.allSettled([
      this.sabCollector.poll(cfgs.sabnzbd),
      this.qbitCollector.poll(cfgs.qbittorrent),
    ]);
  }

  private async pollMedium(): Promise<void> {
    if (this.db.getDemoMode()) return;
    const cfgs = this.db.getConfigs();
    await Promise.allSettled([
      this.arrCollectors.sonarr.poll(cfgs.sonarr),
      this.arrCollectors.radarr.poll(cfgs.radarr),
      this.arrCollectors.lidarr.poll(cfgs.lidarr),
      this.arrCollectors.prowlarr.poll(cfgs.prowlarr),
      this.mediaCollector.pollPlex(cfgs.plex),
      this.mediaCollector.pollTautulli(cfgs.tautulli),
    ]);
  }

  private async pollSlow(): Promise<void> {
    if (this.db.getDemoMode()) return;
    const cfgs = this.db.getConfigs();
    await Promise.allSettled([
      this.mediaCollector.pollSeerr(cfgs.seerr),
      this.mediaCollector.pollBazarr(cfgs.bazarr),
      this.mediaCollector.pollMaintainerr(cfgs.maintainerr),
      this.mediaCollector.pollGenericHttp('profilarr', cfgs.profilarr),
      this.mediaCollector.pollGenericHttp('episeerr', cfgs.episeerr),
      this.mediaCollector.pollGenericHttp('cleanuparr', cfgs.cleanuparr),
    ]);
  }
}
