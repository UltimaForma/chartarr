import crypto from 'node:crypto';
import type {
  ActivePacket,
  FlowEvent,
  MediaTrace,
  ServiceId,
} from '../../../shared/types.js';
import { AppDatabase } from '../db.js';
import { findEdgeId } from '../services/catalog.js';

export interface EmitEventInput {
  source: ServiceId;
  target?: ServiceId;
  eventType: string;
  title: string;
  mediaTitle?: string;
  mediaType?: 'movie' | 'episode' | 'album' | 'system';
  traceKey?: string;
  severity?: 'info' | 'success' | 'warning' | 'error';
  details?: string;
  progress?: number;
}

function normalizeTraceKey(input: EmitEventInput): string | undefined {
  if (input.traceKey) return input.traceKey;
  if (!input.mediaTitle) return undefined;
  const clean = input.mediaTitle
    .toLowerCase()
    .replace(/\b(2160p|1080p|720p|4k|hdr|remux|bluray|web-dl|webrip|x265|x264|hevc|flac)\b/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return clean ? `${input.mediaType || 'media'}:${clean}` : undefined;
}

function computeProgressFromStage(service: ServiceId, eventType: string, explicit?: number): number {
  if (typeof explicit === 'number') return Math.max(0, Math.min(100, Math.round(explicit)));
  if (service === 'seerr' || service === 'episeerr') return 12;
  if (service === 'profilarr') return 18;
  if (service === 'sonarr' || service === 'radarr' || service === 'lidarr') {
    if (eventType.toLowerCase().includes('import') || eventType.toLowerCase().includes('download')) return 78;
    return 30;
  }
  if (service === 'prowlarr') return 40;
  if (service === 'sabnzbd' || service === 'qbittorrent') return 60;
  if (service === 'cleanuparr') return 45;
  if (service === 'bazarr') return 88;
  if (service === 'plex' || service === 'tautulli') return 100;
  if (service === 'maintainerr') return 100;
  return 50;
}

export class CorrelationEngine {
  private db: AppDatabase;
  private onEvent: (event: FlowEvent) => void;
  private onPacket: (packet: ActivePacket) => void;
  private onTraces: (traces: MediaTrace[]) => void;

  constructor(
    db: AppDatabase,
    callbacks: {
      onEvent: (event: FlowEvent) => void;
      onPacket: (packet: ActivePacket) => void;
      onTraces: (traces: MediaTrace[]) => void;
    }
  ) {
    this.db = db;
    this.onEvent = callbacks.onEvent;
    this.onPacket = callbacks.onPacket;
    this.onTraces = callbacks.onTraces;
  }

  emit(input: EmitEventInput): FlowEvent {
    const now = new Date().toISOString();
    const edgeId = findEdgeId(input.source, input.target);
    const traceKey = normalizeTraceKey(input);
    const severity = input.severity || 'info';

    const event: FlowEvent = {
      id: crypto.randomUUID(),
      timestamp: now,
      source: input.source,
      target: input.target,
      edgeId,
      eventType: input.eventType,
      title: input.title,
      mediaTitle: input.mediaTitle,
      mediaType: input.mediaType,
      traceKey,
      severity,
      details: input.details,
      progress: input.progress,
    };

    this.db.addEvent(event);
    this.onEvent(event);

    if (edgeId && input.target) {
      this.onPacket({
        id: crypto.randomUUID(),
        edgeId,
        source: input.source,
        target: input.target,
        severity,
        label: input.mediaTitle || input.title,
        createdAt: Date.now(),
      });
    }

    if (traceKey && input.mediaTitle) {
      const existing = this.db.getTraces().find((t) => t.traceKey === traceKey);
      const stepStatus =
        severity === 'error'
          ? 'error'
          : severity === 'warning'
            ? 'warning'
            : severity === 'success'
              ? 'success'
              : 'active';

      const nextStage = input.target || input.source;
      const progress = computeProgressFromStage(nextStage, input.eventType, input.progress);

      let traceStatus: MediaTrace['status'] = existing?.status || 'in_progress';
      if (severity === 'error') traceStatus = 'failed';
      else if (severity === 'warning') traceStatus = 'warning';
      else if (input.source === 'maintainerr' || input.eventType.toLowerCase().includes('delete')) {
        traceStatus = 'removed';
      } else if (progress >= 100 && (nextStage === 'plex' || nextStage === 'tautulli')) {
        traceStatus = 'completed';
      } else {
        traceStatus = 'in_progress';
      }

      const trace: MediaTrace = existing
        ? {
            ...existing,
            currentStage: nextStage,
            status: traceStatus,
            progress: Math.max(existing.progress, progress),
            updatedAt: now,
            steps: [
              ...existing.steps.slice(-24),
              {
                timestamp: now,
                service: input.source,
                targetService: input.target,
                edgeId,
                label: input.title,
                details: input.details,
                status: stepStatus,
              },
            ],
          }
        : {
            traceKey,
            mediaTitle: input.mediaTitle,
            mediaType: input.mediaType || 'movie',
            currentStage: nextStage,
            status: traceStatus,
            progress,
            startedAt: now,
            updatedAt: now,
            steps: [
              {
                timestamp: now,
                service: input.source,
                targetService: input.target,
                edgeId,
                label: input.title,
                details: input.details,
                status: stepStatus,
              },
            ],
          };

      this.db.upsertTrace(trace);
      this.onTraces(this.db.getTraces());
    }

    return event;
  }
}
