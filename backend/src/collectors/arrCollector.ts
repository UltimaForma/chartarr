import * as signalR from '@microsoft/signalr';
import type { DiagnosticIssue, ServiceConfig, ServiceId, ServiceRuntimeState } from '../../../shared/types.js';
import { CorrelationEngine } from '../engine/correlationEngine.js';
import { DiagnosticsEngine } from '../engine/diagnosticsEngine.js';

type ArrServiceId = 'sonarr' | 'radarr' | 'lidarr' | 'prowlarr';

interface ArrQueueRecord {
  id: number;
  title?: string;
  status?: string;
  trackedDownloadStatus?: string;
  trackedDownloadState?: string;
  statusMessages?: Array<{ title?: string; messages?: string[] }>;
  errorMessage?: string;
  protocol?: 'usenet' | 'torrent';
  downloadClient?: string;
  size?: number;
  sizeleft?: number;
}

interface ArrHealthRecord {
  source?: string;
  type?: string;
  message?: string;
}

interface ArrHistoryRecord {
  id: number;
  sourceTitle?: string;
  eventType?: string;
  date?: string;
  data?: Record<string, string>;
}

export class ArrCollector {
  private hubConnection: signalR.HubConnection | null = null;
  private lastHistoryId = 0;
  private apiVer: 'v3' | 'v1';

  constructor(
    public readonly serviceId: ArrServiceId,
    private correlation: CorrelationEngine,
    private diagnostics: DiagnosticsEngine,
    private onRuntime: (id: ServiceId, patch: Partial<ServiceRuntimeState>) => void
  ) {
    this.apiVer = serviceId === 'sonarr' || serviceId === 'radarr' ? 'v3' : 'v1';
  }

  private async fetchApi<T>(cfg: ServiceConfig, endpoint: string): Promise<T> {
    const base = cfg.url.replace(/\/+$/, '');
    const fullUrl = `${base}/api/${this.apiVer}${endpoint}`;
    const res = await fetch(fullUrl, {
      headers: {
        'X-Api-Key': cfg.apiKey || '',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      const rawBody = await res.text().catch(() => '');
      const cleanBody = rawBody
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 220);
      throw new Error(`HTTP ${res.status}${cleanBody ? `: ${cleanBody}` : ''} (${fullUrl})`);
    }
    return (await res.json()) as T;
  }

  async connectSignalR(cfg: ServiceConfig): Promise<void> {
    this.disconnectSignalR();
    if (!cfg.enabled || !cfg.url || !cfg.apiKey) return;

    try {
      const hubUrl = `${cfg.url.replace(/\/+$/, '')}/signalr/messages?access_token=${encodeURIComponent(cfg.apiKey)}`;
      const conn = new signalR.HubConnectionBuilder()
        .withUrl(hubUrl)
        .withAutomaticReconnect([2000, 5000, 15000, 30000])
        .configureLogging(signalR.LogLevel.Error)
        .build();

      conn.on('receiveMessage', (message: { name?: string; body?: { resource?: Record<string, unknown>; action?: string } }) => {
        const name = (message?.name || '').toLowerCase();
        if (name === 'queue' || name === 'queue/details' || name === 'history' || name === 'health') {
          void this.poll(cfg);
        }
      });

      await conn.start();
      this.hubConnection = conn;
    } catch {
      // SignalR is optional enhancement; polling still keeps everything live!
    }
  }

  disconnectSignalR(): void {
    if (this.hubConnection) {
      void this.hubConnection.stop().catch(() => {});
      this.hubConnection = null;
    }
  }

  async poll(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime(this.serviceId, { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    if (!cfg.apiKey) {
      this.onRuntime(this.serviceId, { status: 'warning', badgeText: 'API key mist', errorCount: 0, warningCount: 1 });
      return;
    }

    const start = Date.now();
    try {
      const status = await this.fetchApi<{ version?: string }>(cfg, '/system/status');
      const latencyMs = Date.now() - start;

      // 1. Health Checks -> Diagnostics Engine
      const healthItems = await this.fetchApi<ArrHealthRecord[]>(cfg, '/health').catch(() => []);
      const healthDiagnostics: DiagnosticIssue[] = healthItems.map((h) =>
        this.diagnostics.diagnoseHealthItem(
          this.serviceId,
          h.source || 'Health',
          h.type || 'warning',
          h.message || 'Onbekende health waarschuwing',
          cfg.externalUrl || cfg.url
        )
      );
      this.diagnostics.syncPrefix(`health:${this.serviceId}:`, healthDiagnostics);

      // 2. Active Queue (Sonarr / Radarr / Lidarr)
      let queueCount = 0;
      const queueDiagnostics: DiagnosticIssue[] = [];

      if (this.serviceId !== 'prowlarr') {
        const queueRes = await this.fetchApi<{ totalRecords?: number; records?: ArrQueueRecord[] }>(
          cfg,
          '/queue?page=1&pageSize=30&includeUnknownSeriesItems=true&includeUnknownMovieItems=true'
        ).catch(() => ({ totalRecords: 0, records: [] }));

        const records = queueRes.records || [];
        queueCount = queueRes.totalRecords ?? records.length;

        for (const rec of records) {
          const isProblem =
            rec.trackedDownloadStatus === 'warning' ||
            rec.trackedDownloadStatus === 'error' ||
            rec.trackedDownloadState === 'importBlocked' ||
            rec.trackedDownloadState === 'importPending' ||
            Boolean(rec.errorMessage);

          if (isProblem) {
            const msgs = [
              rec.errorMessage,
              ...(rec.statusMessages || []).flatMap((sm) => [sm.title, ...(sm.messages || [])]),
            ]
              .filter(Boolean)
              .join(' — ');

            if (msgs) {
              queueDiagnostics.push(
                this.diagnostics.diagnoseArrQueueMessage(
                  this.serviceId,
                  rec.title || 'Onbekend item',
                  msgs,
                  cfg.externalUrl || cfg.url
                )
              );
            }
          }
        }
        this.diagnostics.syncPrefix(`queue:${this.serviceId}:`, queueDiagnostics);
      }

      // 3. Recent History delta -> Live Flow Events!
      const historyRes = await this.fetchApi<{ records?: ArrHistoryRecord[] }>(
        cfg,
        '/history?page=1&pageSize=8&sortKey=date&sortDirection=descending'
      ).catch(() => ({ records: [] }));

      const histRecords = historyRes.records || [];
      if (histRecords.length > 0) {
        if (this.lastHistoryId === 0) {
          this.lastHistoryId = histRecords[0].id;
        } else {
          const fresh = histRecords.filter((r) => r.id > this.lastHistoryId).reverse();
          for (const item of fresh) {
            this.lastHistoryId = Math.max(this.lastHistoryId, item.id);
            this.emitHistoryEvent(item);
          }
        }
      }

      const counts = this.diagnostics.getCountsForService(this.serviceId);
      const computedStatus: ServiceRuntimeState['status'] =
        counts.errors > 0
          ? 'error'
          : counts.warnings > 0
            ? 'warning'
            : queueCount > 0
              ? 'active'
              : 'online';

      this.onRuntime(this.serviceId, {
        status: computedStatus,
        badgeText:
          this.serviceId === 'prowlarr'
            ? counts.warnings + counts.errors > 0
              ? `${counts.warnings + counts.errors} alert`
              : 'Indexers OK'
            : `Queue: ${queueCount}`,
        subText: status.version ? `v${status.version}` : 'Online',
        version: status.version,
        queueCount,
        latencyMs,
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });

      this.diagnostics.syncPrefix(`conn:${this.serviceId}:`, []);
    } catch (err) {
      const msg = (err as Error).message;
      const isHostBlock = /invalid host|allowed\s*hosts|bad request/i.test(msg);
      this.diagnostics.syncPrefix(`conn:${this.serviceId}:`, [
        {
          id: `conn:${this.serviceId}:offline`,
          service: this.serviceId,
          category: 'connection_error',
          severity: 'error',
          title: `${this.serviceId} niet bereikbaar`,
          explanation: isHostBlock
            ? `Chartarr kreeg een HTTP 400 van ${cfg.url}. Waarschijnlijk blokkeert ${this.serviceId} de interne Docker-hostnaam (${this.serviceId}) of verwacht hij een andere URL/AllowedHosts.`
            : `Chartarr kan geen verbinding maken met ${cfg.url} (${msg}).`,
          suggestedFix: isHostBlock
            ? `Open ${this.serviceId} → Settings → General → Security (of config.xml) en controleer AllowedHosts / UrlBase, of vul in Chartarr Setup het TrueNAS IP-adres (http://<truenas-ip>:${this.serviceId === 'sonarr' ? 8989 : this.serviceId === 'radarr' ? 7878 : 8686}) in.`
            : `Controleer of de container draait in Dockge, in hetzelfde Docker-netwerk zit en de juiste poort/API-key heeft.`,
          rawMessage: msg,
          detectedAt: new Date().toISOString(),
          active: true,
        },
      ]);
      const counts = this.diagnostics.getCountsForService(this.serviceId);
      this.onRuntime(this.serviceId, {
        status: 'offline',
        badgeText: 'Offline',
        subText: msg.slice(0, 34),
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    }
  }

  private emitHistoryEvent(item: ArrHistoryRecord): void {
    const ev = (item.eventType || '').toLowerCase();
    const mediaTitle = item.sourceTitle || 'Media item';
    const mediaType =
      this.serviceId === 'radarr' ? 'movie' : this.serviceId === 'lidarr' ? 'album' : 'episode';

    if (this.serviceId === 'prowlarr') {
      this.correlation.emit({
        source: 'prowlarr',
        eventType: item.eventType || 'INDEXER_EVENT',
        title: `Prowlarr: ${item.eventType || 'zoekopdracht'}`,
        mediaTitle,
        severity: 'info',
        details: item.data?.indexer ? `Indexer: ${item.data.indexer}` : undefined,
      });
      return;
    }

    if (ev.includes('grab')) {
      const dlClient = (item.data?.downloadClient || '').toLowerCase();
      const target: ServiceId = dlClient.includes('qbit') || dlClient.includes('torrent') ? 'qbittorrent' : 'sabnzbd';
      this.correlation.emit({
        source: this.serviceId,
        target,
        eventType: 'GRAB',
        title: `${this.serviceId} stuurt release naar ${target}`,
        mediaTitle,
        mediaType,
        severity: 'info',
        details: item.data?.indexer ? `Via indexer ${item.data.indexer}` : undefined,
      });
    } else if (ev.includes('import') || ev.includes('downloaded')) {
      const target: ServiceId = this.serviceId === 'lidarr' ? 'plex' : 'bazarr';
      this.correlation.emit({
        source: this.serviceId === 'lidarr' ? 'lidarr' : 'sabnzbd',
        target,
        eventType: 'IMPORT_COMPLETE',
        title: `${this.serviceId} import voltooid`,
        mediaTitle,
        mediaType,
        severity: 'success',
      });
    } else if (ev.includes('fail')) {
      this.correlation.emit({
        source: this.serviceId,
        eventType: 'DOWNLOAD_FAILED',
        title: `Download mislukt in ${this.serviceId}`,
        mediaTitle,
        mediaType,
        severity: 'error',
        details: item.data?.message,
      });
    }
  }
}
