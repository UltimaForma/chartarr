import type { Readable } from 'node:stream';
import type { ServiceConfig, ServiceId } from '../../../shared/types.js';
import { createDockerClient } from '../discovery/dockerDiscovery.js';
import { CorrelationEngine } from '../engine/correlationEngine.js';
import { DiagnosticsEngine } from '../engine/diagnosticsEngine.js';

/**
 * Watches real-time Docker container logs (read-only) for companion tools that
 * don't always expose rich webhooks (Cleanuparr, Episeerr, Profilarr).
 */
export class DockerLogWatcher {
  private streams = new Map<ServiceId, Readable>();

  constructor(
    private correlation: CorrelationEngine,
    private diagnostics: DiagnosticsEngine
  ) {}

  stopAll(): void {
    for (const stream of this.streams.values()) {
      try {
        stream.destroy();
      } catch {
        // ignore
      }
    }
    this.streams.clear();
  }

  async startForConfigs(configs: Record<ServiceId, ServiceConfig>): Promise<void> {
    this.stopAll();
    const watchTargets: ServiceId[] = ['cleanuparr', 'episeerr', 'profilarr'];
    const docker = createDockerClient();

    for (const serviceId of watchTargets) {
      const cfg = configs[serviceId];
      if (!cfg?.enabled || !cfg.containerId) continue;

      try {
        const container = docker.getContainer(cfg.containerId);
        const logStream = (await container.logs({
          follow: true,
          stdout: true,
          stderr: true,
          tail: 0,
          since: Math.floor(Date.now() / 1000),
        })) as unknown as Readable;

        this.streams.set(serviceId, logStream);

        logStream.on('data', (chunk: Buffer) => {
          // Strip Docker multiplexed stream 8-byte header if present
          const text = chunk
            .toString('utf-8')
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
            .trim();
          if (!text) return;
          for (const line of text.split(/\r?\n/)) {
            if (line.trim()) {
              this.parseLogLine(serviceId, line.trim());
            }
          }
        });

        logStream.on('error', () => {
          this.streams.delete(serviceId);
        });
      } catch {
        // Docker socket unavailable or container stopped; silently skip
      }
    }
  }

  private parseLogLine(serviceId: ServiceId, line: string): void {
    const lower = line.toLowerCase();

    // 1. Cleanuparr log intelligence
    if (serviceId === 'cleanuparr') {
      if (lower.includes('malware') || lower.includes('blocked') || lower.includes('.lnk') || lower.includes('zipx')) {
        this.correlation.emit({
          source: 'qbittorrent',
          target: 'cleanuparr',
          eventType: 'MALWARE_BLOCKED',
          title: 'Cleanuparr blokkeert verdachte download',
          severity: 'warning',
          details: line.slice(0, 180),
        });
        this.diagnostics.upsert({
          id: `cleanuparr:malware:${Date.now()}`,
          service: 'cleanuparr',
          category: 'malware_blocked',
          severity: 'warning',
          title: 'Verdachte download geblokkeerd door Cleanuparr',
          explanation: 'Cleanuparr herkende een onveilig of nep-bestand in de downloadwachtrij en heeft deze automatisch verwijderd.',
          suggestedFix: 'Geen actie nodig — Sonarr/Radarr zoekt automatisch een schone vervanging.',
          rawMessage: line.slice(0, 240),
          detectedAt: new Date().toISOString(),
          active: true,
        });
      } else if (lower.includes('strike') || lower.includes('stalled') || lower.includes('removing') || lower.includes('deleted')) {
        const targetArr: ServiceId = lower.includes('sonarr') ? 'sonarr' : 'radarr';
        this.correlation.emit({
          source: 'cleanuparr',
          target: targetArr,
          eventType: 'QUEUE_CLEANUP',
          title: 'Cleanuparr ruimt vastgelopen download op',
          severity: 'warning',
          details: line.slice(0, 180),
        });
      }
    }

    // 2. Episeerr log intelligence
    if (serviceId === 'episeerr') {
      if (lower.includes('search') || lower.includes('monitor') || lower.includes('next episode') || lower.includes('grab')) {
        this.correlation.emit({
          source: 'episeerr',
          target: 'sonarr',
          eventType: 'EPISEERR_TRIGGER',
          title: 'Episeerr triggert volgende aflevering in Sonarr',
          mediaType: 'episode',
          severity: 'info',
          details: line.slice(0, 180),
        });
      } else if (lower.includes('delet') || lower.includes('cleanup') || lower.includes('unmonitor')) {
        this.correlation.emit({
          source: 'episeerr',
          target: 'sonarr',
          eventType: 'EPISEERR_CLEANUP',
          title: 'Episeerr ruimt bekeken aflevering op',
          mediaType: 'episode',
          severity: 'info',
          details: line.slice(0, 180),
        });
      }
    }

    // 3. Profilarr log intelligence
    if (serviceId === 'profilarr') {
      if (lower.includes('sync') || lower.includes('updated') || lower.includes('custom format')) {
        const target: ServiceId = lower.includes('sonarr') ? 'sonarr' : 'radarr';
        this.correlation.emit({
          source: 'profilarr',
          target,
          eventType: 'PROFILE_SYNCED',
          title: `Profilarr synchroniseert profielen naar ${target}`,
          severity: 'success',
          details: line.slice(0, 180),
        });
      }
    }
  }
}
