import type { FastifyInstance } from 'fastify';
import type { AiAnalysisRequest, AiConfig, Lang, ServiceConfig, ServiceId } from '../../../shared/types.js';
import { AppDatabase } from '../db.js';
import { CollectorManager } from '../collectors/collectorManager.js';
import { runAutoDiscovery } from '../discovery/dockerDiscovery.js';
import { registerWebhooksForStack } from '../discovery/webhookRegistrar.js';
import { analyzeErrorWithAi, testAiConnection } from '../engine/aiErrorDoctor.js';
import { SERVICE_MAP } from '../services/catalog.js';

export function registerApiRoutes(
  app: FastifyInstance,
  db: AppDatabase,
  manager: CollectorManager
): void {
  app.get('/api/snapshot', async () => manager.getSnapshot());

  app.get('/api/health', async () => ({
    name: 'Chartarr',
    status: 'ok',
    demoMode: db.getDemoMode(),
    timestamp: new Date().toISOString(),
  }));

  app.post<{ Body: { enabled: boolean } }>('/api/demo-mode', async (req) => {
    const enabled = Boolean(req.body?.enabled);
    manager.setDemoMode(enabled);
    return { ok: true, demoMode: enabled };
  });

  app.post<{ Body: { lang: Lang } }>('/api/lang', async (req) => {
    const lang: Lang = req.body?.lang === 'en' ? 'en' : 'nl';
    manager.setLang(lang);
    return { ok: true, lang, snapshot: manager.getSnapshot() };
  });

  app.post<{ Body: { chartarrBaseUrl?: string; arrflowBaseUrl?: string } }>(
    '/api/settings/base-url',
    async (req, reply) => {
      const url = (req.body?.chartarrBaseUrl || req.body?.arrflowBaseUrl || '').trim();
      if (!url) return reply.status(400).send({ error: 'chartarrBaseUrl is required' });
      db.setChartarrBaseUrl(url);
      return { ok: true, chartarrBaseUrl: db.getChartarrBaseUrl() };
    }
  );

  // AI Error Doctor Configuration & Analysis
  app.put<{ Body: Partial<AiConfig> }>('/api/ai/config', async (req) => {
    const patch: Partial<AiConfig> = {};
    if (req.body.provider) patch.provider = req.body.provider;
    if (typeof req.body.baseUrl === 'string') patch.baseUrl = req.body.baseUrl.trim();
    if (typeof req.body.model === 'string') patch.model = req.body.model.trim();
    if (typeof req.body.autoAnalyze === 'boolean') patch.autoAnalyze = req.body.autoAnalyze;
    if (typeof req.body.apiKey === 'string' && req.body.apiKey.trim() !== '') {
      patch.apiKey = req.body.apiKey.trim();
    }
    db.updateAiConfig(patch);
    return { ok: true, snapshot: manager.getSnapshot() };
  });

  app.post('/api/ai/test', async () => {
    return testAiConnection(db.getAiConfig());
  });

  app.post<{ Body: AiAnalysisRequest }>('/api/ai/analyze', async (req) => {
    const body = req.body || { lang: 'nl' };
    const issue = body.issueId
      ? manager.diagnostics.getAll().find((i) => i.id === body.issueId)
      : undefined;
    return analyzeErrorWithAi(db.getAiConfig(), body, issue);
  });

  // Auto-Discovery (Docker socket + read-only host config files)
  app.post<{ Body?: { apply?: boolean; switchToLive?: boolean } }>('/api/discovery/scan', async (req) => {
    const apply = req.body?.apply !== false;
    const report = await runAutoDiscovery(db, apply);
    manager.setDiscoveryReport(report);

    const discoveredCount = report.items.filter((i) => i.foundContainer || i.foundApiKey).length;
    if (req.body?.switchToLive && discoveredCount > 0) {
      manager.setDemoMode(false);
    } else if (!db.getDemoMode()) {
      manager.reloadLiveCollectors();
    }

    return { ok: true, report, snapshot: manager.getSnapshot() };
  });

  // 1-Click Auto-Webhook registration
  app.post<{ Body?: { services?: ServiceId[]; chartarrBaseUrl?: string } }>(
    '/api/webhooks/auto-register',
    async (req) => {
      if (req.body?.chartarrBaseUrl) {
        db.setChartarrBaseUrl(req.body.chartarrBaseUrl);
      }
      const results = await registerWebhooksForStack(db, req.body?.services);
      return { ok: true, results, snapshot: manager.getSnapshot() };
    }
  );

  // Update single service config
  app.put<{ Params: { id: string }; Body: Partial<ServiceConfig> }>('/api/services/:id', async (req, reply) => {
    const id = req.params.id as ServiceId;
    if (!SERVICE_MAP[id]) return reply.status(404).send({ error: `Unknown service: ${id}` });

    const patch: Partial<ServiceConfig> = {};
    if (typeof req.body.enabled === 'boolean') patch.enabled = req.body.enabled;
    if (typeof req.body.url === 'string') patch.url = req.body.url.trim();
    if (typeof req.body.externalUrl === 'string') patch.externalUrl = req.body.externalUrl.trim();
    if (typeof req.body.apiKey === 'string' && req.body.apiKey.trim() !== '') {
      patch.apiKey = req.body.apiKey.trim();
      patch.apiKeySource = 'manual';
    }
    if (typeof req.body.username === 'string') patch.username = req.body.username.trim();
    if (typeof req.body.password === 'string' && req.body.password !== '') {
      patch.password = req.body.password;
    }

    db.updateConfig(id, patch);
    manager.reloadLiveCollectors();
    return { ok: true, snapshot: manager.getSnapshot() };
  });

  // Test single service connection
  app.post<{ Params: { id: string } }>('/api/services/:id/test', async (req, reply) => {
    const id = req.params.id as ServiceId;
    if (!SERVICE_MAP[id]) return reply.status(404).send({ error: `Unknown service: ${id}` });
    const cfg = db.getConfig(id);
    if (!cfg.url) return { ok: false, message: 'No URL configured.' };

    const base = cfg.url.replace(/\/+$/, '');
    const start = Date.now();
    try {
      let testUrl = base;
      const headers: Record<string, string> = {};

      if (id === 'sonarr' || id === 'radarr') {
        testUrl = `${base}/api/v3/system/status`;
        if (cfg.apiKey) headers['X-Api-Key'] = cfg.apiKey;
      } else if (id === 'lidarr' || id === 'prowlarr') {
        testUrl = `${base}/api/v1/system/status`;
        if (cfg.apiKey) headers['X-Api-Key'] = cfg.apiKey;
      } else if (id === 'sabnzbd') {
        testUrl = `${base}/api?mode=version&output=json&apikey=${encodeURIComponent(cfg.apiKey || '')}`;
      } else if (id === 'qbittorrent') {
        testUrl = `${base}/api/v2/app/version`;
      } else if (id === 'bazarr') {
        testUrl = `${base}/api/system/status`;
        if (cfg.apiKey) headers['X-API-KEY'] = cfg.apiKey;
      } else if (id === 'seerr') {
        testUrl = `${base}/api/v1/status`;
        if (cfg.apiKey) headers['X-Api-Key'] = cfg.apiKey;
      } else if (id === 'plex') {
        testUrl = `${base}/identity`;
        headers.Accept = 'application/json';
        if (cfg.apiKey) headers['X-Plex-Token'] = cfg.apiKey;
      } else if (id === 'tautulli') {
        testUrl = `${base}/api/v2?apikey=${encodeURIComponent(cfg.apiKey || '')}&cmd=get_tautulli_info`;
      } else if (id === 'maintainerr') {
        testUrl = `${base}/api/collections`;
      }

      const res = await fetch(testUrl, { headers, signal: AbortSignal.timeout(6000) });
      const latencyMs = Date.now() - start;
      const isGenericWeb = id === 'profilarr' || id === 'episeerr' || id === 'cleanuparr';

      if (res.status === 401 || res.status === 403) {
        if (isGenericWeb) {
          return { ok: true, latencyMs, message: `Online (${latencyMs} ms)!` };
        }
        return {
          ok: false,
          latencyMs,
          message: `Reachable (${res.status}), but API key or login is invalid/required.`,
        };
      }
      if (!isGenericWeb && !res.ok) {
        const raw = await res.text().catch(() => '');
        const clean = raw
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 180);
        return {
          ok: false,
          latencyMs,
          message: `HTTP ${res.status}${clean ? `: ${clean}` : ''} (${testUrl})`,
        };
      }
      if (res.status >= 500) {
        return { ok: false, latencyMs, message: `Server error: HTTP ${res.status}` };
      }
      return { ok: true, latencyMs, message: `Connected (${latencyMs} ms)!` };
    } catch (err) {
      return { ok: false, message: `Unreachable: ${(err as Error).message}` };
    }
  });

  app.post('/api/history/clear', async () => {
    db.clearHistory();
    return { ok: true, snapshot: manager.getSnapshot() };
  });
}
