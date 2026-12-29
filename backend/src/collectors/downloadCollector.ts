import type { DiagnosticIssue, ServiceConfig, ServiceId, ServiceRuntimeState } from '../../../shared/types.js';
import { CorrelationEngine } from '../engine/correlationEngine.js';
import { DiagnosticsEngine } from '../engine/diagnosticsEngine.js';

function formatSpeed(bps: number): string {
  if (bps <= 0) return '0 B/s';
  const mb = bps / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB/s`;
  const kb = bps / 1024;
  return `${kb.toFixed(0)} KB/s`;
}

export class SabnzbdCollector {
  private seenFailedIds = new Set<string>();
  private seenCompletedIds = new Set<string>();
  private initialized = false;

  constructor(
    private correlation: CorrelationEngine,
    private diagnostics: DiagnosticsEngine,
    private onRuntime: (id: ServiceId, patch: Partial<ServiceRuntimeState>) => void
  ) {}

  async poll(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('sabnzbd', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }
    if (!cfg.apiKey) {
      this.onRuntime('sabnzbd', { status: 'warning', badgeText: 'API key mist', errorCount: 0, warningCount: 1 });
      return;
    }

    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      const [queueRes, historyRes] = await Promise.all([
        fetch(`${base}/api?mode=queue&output=json&apikey=${encodeURIComponent(cfg.apiKey)}`, {
          signal: AbortSignal.timeout(5000),
        }),
        fetch(`${base}/api?mode=history&limit=12&output=json&apikey=${encodeURIComponent(cfg.apiKey)}`, {
          signal: AbortSignal.timeout(5000),
        }),
      ]);

      if (!queueRes.ok) throw new Error(`HTTP ${queueRes.status}`);
      const qData = (await queueRes.json()) as {
        queue?: {
          kbpersec?: string;
          noofslots?: number;
          paused?: boolean;
          slots?: Array<{ filename: string; percentage: string; status: string; cat: string }>;
        };
      };
      const hData = historyRes.ok
        ? ((await historyRes.json()) as {
            history?: {
              slots?: Array<{ nzo_id: string; name: string; status: string; fail_message?: string; category?: string }>;
            };
          })
        : { history: { slots: [] } };

      const latencyMs = Date.now() - start;
      const kbPerSec = parseFloat(qData.queue?.kbpersec || '0') || 0;
      const bps = kbPerSec * 1024;
      const activeCount = qData.queue?.noofslots || 0;
      const topSlot = qData.queue?.slots?.[0];

      // Check failed downloads in history -> Diagnostics!
      const failIssues: DiagnosticIssue[] = [];
      const historySlots = hData.history?.slots || [];

      for (const slot of historySlots) {
        if (slot.status === 'Failed') {
          failIssues.push(
            this.diagnostics.diagnoseSabnzbdFailure(
              slot.name,
              slot.fail_message || 'Download mislukt in SABnzbd',
              cfg.externalUrl || cfg.url
            )
          );
          if (this.initialized && !this.seenFailedIds.has(slot.nzo_id)) {
            this.seenFailedIds.add(slot.nzo_id);
            this.correlation.emit({
              source: 'sabnzbd',
              target: 'cleanuparr',
              eventType: 'DOWNLOAD_FAILED',
              title: `SABnzbd download mislukt`,
              mediaTitle: slot.name,
              severity: 'error',
              details: slot.fail_message || 'Onbekende fout',
            });
          }
        } else if (slot.status === 'Completed' && this.initialized && !this.seenCompletedIds.has(slot.nzo_id)) {
          this.seenCompletedIds.add(slot.nzo_id);
          this.correlation.emit({
            source: 'sabnzbd',
            target: 'bazarr',
            eventType: 'DOWNLOAD_COMPLETE',
            title: `SABnzbd download voltooid & uitgepakt`,
            mediaTitle: slot.name,
            severity: 'success',
            progress: 78,
          });
        }
      }

      if (!this.initialized) {
        for (const s of historySlots) {
          if (s.status === 'Failed') this.seenFailedIds.add(s.nzo_id);
          if (s.status === 'Completed') this.seenCompletedIds.add(s.nzo_id);
        }
        this.initialized = true;
      }

      this.diagnostics.syncPrefix('sab-fail:', failIssues.slice(0, 5));
      this.diagnostics.syncPrefix('conn:sabnzbd:', []);

      const counts = this.diagnostics.getCountsForService('sabnzbd');
      const status: ServiceRuntimeState['status'] =
        counts.errors > 0 ? 'error' : activeCount > 0 ? 'active' : 'online';

      this.onRuntime('sabnzbd', {
        status,
        badgeText: activeCount > 0 ? `${formatSpeed(bps)}${topSlot ? ` • ${topSlot.percentage}%` : ''}` : 'Stand-by',
        subText: activeCount > 0 ? `${activeCount} in wachtrij` : qData.queue?.paused ? 'Gepauzeerd' : '0 actief',
        queueCount: activeCount,
        speedBps: bps,
        latencyMs,
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    } catch (err) {
      const msg = (err as Error).message;
      this.diagnostics.syncPrefix('conn:sabnzbd:', [
        {
          id: 'conn:sabnzbd:offline',
          service: 'sabnzbd',
          category: 'connection_error',
          severity: 'error',
          title: 'SABnzbd niet bereikbaar',
          explanation: `Kan geen verbinding maken met ${cfg.url} (${msg}).`,
          suggestedFix: 'Controleer de SABnzbd container, poort en API key.',
          rawMessage: msg,
          detectedAt: new Date().toISOString(),
          active: true,
        },
      ]);
      const counts = this.diagnostics.getCountsForService('sabnzbd');
      this.onRuntime('sabnzbd', {
        status: 'offline',
        badgeText: 'Offline',
        subText: msg.slice(0, 28),
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    }
  }
}

export class QBittorrentCollector {
  private cookie: string | null = null;

  constructor(
    private correlation: CorrelationEngine,
    private diagnostics: DiagnosticsEngine,
    private onRuntime: (id: ServiceId, patch: Partial<ServiceRuntimeState>) => void
  ) {}

  private async ensureAuth(cfg: ServiceConfig): Promise<void> {
    if (this.cookie || !cfg.username) return;
    const base = cfg.url.replace(/\/+$/, '');
    const res = await fetch(`${base}/api/v2/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        username: cfg.username || 'admin',
        password: cfg.password || '',
      }),
      signal: AbortSignal.timeout(5000),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      this.cookie = setCookie.split(';')[0];
    }
  }

  async poll(cfg: ServiceConfig): Promise<void> {
    if (!cfg.enabled || !cfg.url) {
      this.onRuntime('qbittorrent', { status: 'unconfigured', badgeText: 'Niet gekoppeld', errorCount: 0, warningCount: 0 });
      return;
    }

    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      await this.ensureAuth(cfg);
      const headers: Record<string, string> = {};
      if (this.cookie) headers.Cookie = this.cookie;

      let res = await fetch(`${base}/api/v2/sync/maindata`, {
        headers,
        signal: AbortSignal.timeout(5000),
      });

      if (res.status === 403 && cfg.username) {
        this.cookie = null;
        await this.ensureAuth(cfg);
        if (this.cookie) headers.Cookie = this.cookie;
        res = await fetch(`${base}/api/v2/sync/maindata`, {
          headers,
          signal: AbortSignal.timeout(5000),
        });
      }

      if (res.status === 403) {
        throw new Error('HTTP 403 — WebUI login vereist (of voeg Docker-subnet toe aan qBittorrent whitelist)');
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = (await res.json()) as {
        server_state?: { dl_info_speed?: number; up_info_speed?: number };
        torrents?: Record<
          string,
          { name: string; state: string; progress: number; dlspeed: number; num_seeds: number; category?: string }
        >;
      };

      const latencyMs = Date.now() - start;
      const torrents = Object.entries(data.torrents || {});
      const dlSpeed = data.server_state?.dl_info_speed || 0;

      const downloading = torrents.filter(([, t]) =>
        ['downloading', 'forcedDL', 'metaDL', 'allocating'].includes(t.state)
      );
      const stalled = torrents.filter(([, t]) => t.state === 'stalledDL');
      const errored = torrents.filter(([, t]) => ['error', 'missingFiles'].includes(t.state));

      const issues: DiagnosticIssue[] = [];
      for (const [hash, t] of errored.slice(0, 4)) {
        issues.push({
          id: `qbit:err:${hash.slice(0, 12)}`,
          service: 'qbittorrent',
          category: t.state === 'missingFiles' ? 'path_mismatch' : 'download_failed',
          severity: 'error',
          title: t.state === 'missingFiles' ? 'Bestanden ontbreken in qBittorrent' : 'Torrent foutstatus',
          mediaTitle: t.name,
          explanation:
            t.state === 'missingFiles'
              ? `qBittorrent kan de bestanden op schijf niet meer vinden (mogelijk verplaatst i.p.v. hardlinked).`
              : `qBittorrent meldt een fout bij deze torrent.`,
          suggestedFix: 'Controleer de download-map op TrueNAS en of hardlinks correct werken.',
          rawMessage: `state=${t.state}`,
          actionUrl: cfg.externalUrl || cfg.url,
          detectedAt: new Date().toISOString(),
          active: true,
        });
      }

      for (const [hash, t] of stalled.slice(0, 4)) {
        issues.push({
          id: `qbit:stalled:${hash.slice(0, 12)}`,
          service: 'qbittorrent',
          category: 'stalled_torrent',
          severity: 'warning',
          title: `Torrent vastgelopen (${t.num_seeds} seeders)`,
          mediaTitle: t.name,
          explanation: `De download staat stil op ${Math.round(t.progress * 100)}% zonder actieve seeders. Cleanuparr kan deze automatisch opruimen.`,
          suggestedFix: 'Wacht op Cleanuparr strike-verwijdering of zoek handmatig een andere release in Sonarr/Radarr.',
          rawMessage: `state=stalledDL, seeds=${t.num_seeds}`,
          actionUrl: cfg.externalUrl || cfg.url,
          detectedAt: new Date().toISOString(),
          active: true,
        });
      }

      this.diagnostics.syncPrefix('qbit:', issues);
      this.diagnostics.syncPrefix('conn:qbittorrent:', []);

      const counts = this.diagnostics.getCountsForService('qbittorrent');
      const status: ServiceRuntimeState['status'] =
        counts.errors > 0
          ? 'error'
          : counts.warnings > 0
            ? 'warning'
            : downloading.length > 0
              ? 'active'
              : 'online';

      this.onRuntime('qbittorrent', {
        status,
        badgeText:
          downloading.length > 0
            ? `${formatSpeed(dlSpeed)} • ${downloading.length} DL`
            : stalled.length > 0
              ? `${stalled.length} stalled`
              : `${torrents.length} torrents`,
        subText: `${downloading.length} actief • ${torrents.length - downloading.length} seed/klaar`,
        queueCount: downloading.length + stalled.length,
        speedBps: dlSpeed,
        latencyMs,
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    } catch (err) {
      const msg = (err as Error).message;
      this.diagnostics.syncPrefix('conn:qbittorrent:', [
        {
          id: 'conn:qbittorrent:offline',
          service: 'qbittorrent',
          category: 'connection_error',
          severity: 'error',
          title: 'qBittorrent niet bereikbaar',
          explanation: `Verbinding mislukt naar ${cfg.url}: ${msg}`,
          suggestedFix: 'Vul WebUI login in bij Setup of schakel Docker-subnet bypass in binnen qBittorrent.',
          rawMessage: msg,
          detectedAt: new Date().toISOString(),
          active: true,
        },
      ]);
      const counts = this.diagnostics.getCountsForService('qbittorrent');
      this.onRuntime('qbittorrent', {
        status: 'offline',
        badgeText: 'Offline',
        subText: msg.slice(0, 28),
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    }
  }
}
