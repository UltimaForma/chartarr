import { io as socketIoClient, type Socket } from 'socket.io-client';
import WebSocket from 'ws';
import type { DiagnosticIssue, ServiceConfig, ServiceId, ServiceRuntimeState } from '../../../shared/types.js';
import { CorrelationEngine } from '../engine/correlationEngine.js';
import { DiagnosticsEngine } from '../engine/diagnosticsEngine.js';

export class MediaServicesCollector {
  private plexWs: WebSocket | null = null;
  private bazarrSocket: Socket | null = null;
  private lastSeerrRequestId = 0;

  constructor(
    private correlation: CorrelationEngine,
    private diagnostics: DiagnosticsEngine,
    private onRuntime: (id: ServiceId, patch: Partial<ServiceRuntimeState>) => void
  ) {}

  disconnectAll(): void {
    if (this.plexWs) {
      this.plexWs.close();
      this.plexWs = null;
    }
    if (this.bazarrSocket) {
      this.bazarrSocket.disconnect();
      this.bazarrSocket = null;
    }
  }

  connectRealtime(configs: Record<ServiceId, ServiceConfig>): void {
    this.disconnectAll();

    // 1. Plex Notification WebSocket
    const plex = configs.plex;
    if (plex?.enabled && plex.url && plex.apiKey) {
      try {
        const wsBase = plex.url.replace(/^http/i, 'ws').replace(/\/+$/, '');
        const ws = new WebSocket(`${wsBase}/:/websockets/notifications?X-Plex-Token=${encodeURIComponent(plex.apiKey)}`);
        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(raw.toString()) as {
              NotificationContainer?: { type?: string; TimelineEntry?: Array<{ title?: string; state?: number }> };
            };
            const type = msg.NotificationContainer?.type;
            if (type === 'timeline') {
              const entry = msg.NotificationContainer?.TimelineEntry?.find((e) => e.state === 5 && e.title);
              if (entry?.title) {
                this.correlation.emit({
                  source: 'plex',
                  target: 'tautulli',
                  eventType: 'LIBRARY_NEW',
                  title: 'Nieuw item gescand door Plex',
                  mediaTitle: entry.title,
                  severity: 'success',
                  progress: 100,
                });
              }
            }
          } catch {
            // ignore malformed frames
          }
        });
        ws.on('error', () => {
          // polling keeps Plex status fresh
        });
        this.plexWs = ws;
      } catch {
        // optional realtime enhancement
      }
    }

    // 2. Bazarr Socket.IO
    const bazarr = configs.bazarr;
    if (bazarr?.enabled && bazarr.url && bazarr.apiKey) {
      try {
        const sock = socketIoClient(bazarr.url.replace(/\/+$/, ''), {
          path: '/api/socket.io',
          extraHeaders: { 'X-API-KEY': bazarr.apiKey },
          reconnectionAttempts: 5,
          timeout: 6000,
        });
        sock.on('data', (payload: { type?: string; action?: string }) => {
          if (payload?.type === 'episode-history' || payload?.type === 'movie-history') {
            this.correlation.emit({
              source: 'bazarr',
              target: 'plex',
              eventType: 'SUBTITLE_DOWNLOADED',
              title: 'Bazarr ondertiteling bijgewerkt',
              severity: 'success',
              progress: 92,
            });
          }
        });
        this.bazarrSocket = sock;
      } catch {
        // polling fallback active
      }
    }
  }

  async pollSeerr(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('seerr', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const headers: Record<string, string> = cfg.apiKey ? { 'X-Api-Key': cfg.apiKey } : {};
      const statusRes = await fetch(`${base}/api/v1/status`, { headers, signal: AbortSignal.timeout(6000) });
      if (!statusRes.ok) throw new Error(`HTTP ${statusRes.status}`);
      const statusData = (await statusRes.json()) as { version?: string };

      let pendingCount = 0;
      if (cfg.apiKey) {
        const reqRes = await fetch(`${base}/api/v1/request?take=8&sort=added`, {
          headers,
          signal: AbortSignal.timeout(6000),
        });
        if (reqRes.ok) {
          const reqData = (await reqRes.json()) as {
            results?: Array<{ id: number; type: 'movie' | 'tv'; status: number; media?: { tmdbId?: number } }>;
          };
          const list = reqData.results || [];
          pendingCount = list.filter((r) => r.status === 1).length;
          if (list.length > 0) {
            if (this.lastSeerrRequestId === 0) {
              this.lastSeerrRequestId = list[0].id;
            } else {
              const fresh = list.filter((r) => r.id > this.lastSeerrRequestId).reverse();
              for (const req of fresh) {
                this.lastSeerrRequestId = Math.max(this.lastSeerrRequestId, req.id);
                this.correlation.emit({
                  source: 'seerr',
                  target: req.type === 'movie' ? 'radarr' : 'sonarr',
                  eventType: 'REQUEST_CREATED',
                  title: `Nieuwe ${req.type === 'movie' ? 'film' : 'serie'} aanvraag in Seerr`,
                  mediaTitle: `Seerr #${req.id}${req.media?.tmdbId ? ` (TMDB ${req.media.tmdbId})` : ''}`,
                  mediaType: req.type === 'movie' ? 'movie' : 'episode',
                  severity: 'info',
                  progress: 12,
                });
              }
            }
          }
        }
      }

      this.diagnostics.syncPrefix('conn:seerr:', []);
      this.onRuntime('seerr', {
        status: pendingCount > 0 ? 'active' : 'online',
        badgeText: pendingCount > 0 ? `${pendingCount} open` : 'Online',
        subText: statusData.version ? `v${statusData.version}` : 'Verbonden',
        version: statusData.version,
        latencyMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        errorCount: 0,
        warningCount: 0,
      });
    } catch (err) {
      this.markOffline('seerr', cfg.url, (err as Error).message);
    }
  }

  async pollBazarr(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('bazarr', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    if (!cfg.apiKey) {
      this.onRuntime('bazarr', { status: 'warning', badgeText: 'API key mist', errorCount: 0, warningCount: 1 });
      return;
    }
    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const headers = { 'X-API-KEY': cfg.apiKey };
      const [statusRes, healthRes] = await Promise.all([
        fetch(`${base}/api/system/status`, { headers, signal: AbortSignal.timeout(6000) }),
        fetch(`${base}/api/system/health`, { headers, signal: AbortSignal.timeout(6000) }).catch(() => null),
      ]);
      if (!statusRes.ok) throw new Error(`HTTP ${statusRes.status}`);
      const statusData = (await statusRes.json()) as { data?: { bazarr_version?: string } };

      const healthIssues: DiagnosticIssue[] = [];
      if (healthRes && healthRes.ok) {
        const hJson = (await healthRes.json()) as { data?: Array<{ object?: string; issue?: string }> };
        for (const h of hJson.data || []) {
          if (h.issue) {
            healthIssues.push(
              this.diagnostics.diagnoseHealthItem('bazarr', h.object || 'Bazarr', 'warning', h.issue, cfg.externalUrl || cfg.url)
            );
          }
        }
      }
      this.diagnostics.syncPrefix('health:bazarr:', healthIssues);
      this.diagnostics.syncPrefix('conn:bazarr:', []);

      const counts = this.diagnostics.getCountsForService('bazarr');
      this.onRuntime('bazarr', {
        status: counts.errors > 0 ? 'error' : counts.warnings > 0 ? 'warning' : 'online',
        badgeText: counts.warnings > 0 ? `${counts.warnings} alert` : 'NL / EN OK',
        subText: statusData.data?.bazarr_version ? `v${statusData.data.bazarr_version}` : 'Online',
        version: statusData.data?.bazarr_version,
        latencyMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    } catch (err) {
      this.markOffline('bazarr', cfg.url, (err as Error).message);
    }
  }

  async pollPlex(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('plex', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (cfg.apiKey) headers['X-Plex-Token'] = cfg.apiKey;
      const res = await fetch(`${base}/status/sessions`, { headers, signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { MediaContainer?: { size?: number } };
      const streams = data.MediaContainer?.size || 0;

      this.diagnostics.syncPrefix('conn:plex:', []);
      this.onRuntime('plex', {
        status: streams > 0 ? 'active' : 'online',
        badgeText: streams > 0 ? `${streams} stream${streams === 1 ? '' : 's'}` : '0 streams',
        subText: streams > 0 ? 'Actief aan het afspelen' : 'Klaar',
        activeStreams: streams,
        latencyMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        errorCount: 0,
        warningCount: 0,
      });
    } catch (err) {
      this.markOffline('plex', cfg.url, (err as Error).message);
    }
  }

  async pollTautulli(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('tautulli', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    if (!cfg.apiKey) {
      this.onRuntime('tautulli', { status: 'warning', badgeText: 'API key mist', errorCount: 0, warningCount: 1 });
      return;
    }
    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const res = await fetch(
        `${base}/api/v2?apikey=${encodeURIComponent(cfg.apiKey)}&cmd=get_activity`,
        { signal: AbortSignal.timeout(6000) }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { response?: { result?: string; data?: { stream_count?: string } } };
      if (data.response?.result === 'error') throw new Error('Ongeldige Tautulli API key');
      const streams = Number(data.response?.data?.stream_count || 0);

      this.diagnostics.syncPrefix('conn:tautulli:', []);
      this.onRuntime('tautulli', {
        status: streams > 0 ? 'active' : 'online',
        badgeText: streams > 0 ? `${streams} live` : 'Monitoring',
        subText: cfg.webhookRegistered ? 'Webhook actief' : 'API actief',
        activeStreams: streams,
        latencyMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        errorCount: 0,
        warningCount: 0,
      });
    } catch (err) {
      this.markOffline('tautulli', cfg.url, (err as Error).message);
    }
  }

  async pollMaintainerr(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('maintainerr', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const res = await fetch(`${base}/api/collections`, { signal: AbortSignal.timeout(6000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const cols = (await res.json()) as Array<{ title?: string; media?: unknown[] }>;
      const totalScheduled = Array.isArray(cols)
        ? cols.reduce((sum, c) => sum + (Array.isArray(c.media) ? c.media.length : 0), 0)
        : 0;

      this.diagnostics.syncPrefix('conn:maintainerr:', []);
      this.onRuntime('maintainerr', {
        status: totalScheduled > 0 ? 'active' : 'online',
        badgeText: `${cols.length || 0} collecties`,
        subText: totalScheduled > 0 ? `${totalScheduled} items op nominatie` : 'Regels OK',
        latencyMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        errorCount: 0,
        warningCount: 0,
      });
    } catch (err) {
      this.markOffline('maintainerr', cfg.url, (err as Error).message);
    }
  }

  async pollGenericHttp(
    serviceId: 'profilarr' | 'episeerr' | 'cleanuparr',
    cfg: ServiceConfig
  ): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime(serviceId, { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const res = await fetch(base, { signal: AbortSignal.timeout(5000) });
      // Any HTTP response < 500 proves container web UI/API is up (even 401/302 login redirect)
      if (res.status >= 500) throw new Error(`HTTP ${res.status}`);
      this.diagnostics.syncPrefix(`conn:${serviceId}:`, []);
      const counts = this.diagnostics.getCountsForService(serviceId);
      const labels: Record<typeof serviceId, string> = {
        profilarr: 'Profielen OK',
        episeerr: 'Regels actief',
        cleanuparr: 'Bewaking aan',
      };
      this.onRuntime(serviceId, {
        status: counts.errors > 0 ? 'error' : counts.warnings > 0 ? 'warning' : 'online',
        badgeText: labels[serviceId],
        subText: cfg.containerName ? 'Docker logs live' : 'Online',
        latencyMs: Date.now() - start,
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    } catch (err) {
      this.markOffline(serviceId, cfg.url, (err as Error).message);
    }
  }

  private markOffline(serviceId: ServiceId, url: string, msg: string): void {
    this.diagnostics.syncPrefix(`conn:${serviceId}:`, [
      {
        id: `conn:${serviceId}:offline`,
        service: serviceId,
        category: 'connection_error',
        severity: 'error',
        title: `${serviceId} niet bereikbaar`,
        explanation: `Geen reactie van ${url} (${msg}).`,
        suggestedFix: `Controleer of ${serviceId} draait in Dockge en op hetzelfde Docker-netwerk zit als Chartarr.`,
        rawMessage: msg,
        detectedAt: new Date().toISOString(),
        active: true,
      },
    ]);
    const counts = this.diagnostics.getCountsForService(serviceId);
    this.onRuntime(serviceId, {
      status: 'offline',
      badgeText: 'Offline',
      subText: msg.slice(0, 28),
      lastChecked: new Date().toISOString(),
      errorCount: counts.errors,
      warningCount: counts.warnings,
    });
  }
}
