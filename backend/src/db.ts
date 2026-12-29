import fs from 'node:fs';
import path from 'node:path';
import type { AiConfig, AiProvider, FlowEvent, Lang, MediaTrace, ServiceConfig, ServiceId } from '../../shared/types.js';
import { SERVICE_DEFINITIONS } from './services/catalog.js';

interface PersistedData {
  demoMode: boolean;
  lang: Lang;
  chartarrBaseUrl: string;
  aiConfig: AiConfig;
  configs: Record<ServiceId, ServiceConfig>;
  events: FlowEvent[];
  traces: MediaTrace[];
}

type SqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    run: (...args: unknown[]) => unknown;
    get: (...args: unknown[]) => Record<string, unknown> | undefined;
    all: (...args: unknown[]) => Array<Record<string, unknown>>;
  };
};

export class AppDatabase {
  private dataDir: string;
  private jsonFallbackPath: string;
  private sqliteDb: SqliteDb | null = null;
  private cache: PersistedData;

  constructor(dataDir?: string) {
    this.dataDir =
      dataDir ||
      process.env.CHARTARR_DATA_DIR ||
      process.env.ARRFLOW_DATA_DIR ||
      path.resolve(process.cwd(), 'data');
    fs.mkdirSync(this.dataDir, { recursive: true });
    this.jsonFallbackPath = path.join(this.dataDir, 'chartarr-state.json');

    const defaultConfigs = Object.fromEntries(
      SERVICE_DEFINITIONS.map((def) => [
        def.id,
        {
          id: def.id,
          enabled: false,
          url: `http://${def.id}:${def.defaultPort}`,
          apiKeySource: 'none',
          webhookRegistered: false,
        } satisfies ServiceConfig,
      ])
    ) as Record<ServiceId, ServiceConfig>;

    const envProvider = (process.env.CHARTARR_AI_PROVIDER || 'none').toLowerCase() as AiProvider;
    const validProvider: AiProvider = ['none', 'ollama', 'gemini', 'openai', 'anthropic'].includes(envProvider)
      ? envProvider
      : 'none';

    const port = process.env.CHARTARR_PORT || process.env.ARRFLOW_PORT || 8787;

    this.cache = {
      demoMode: (process.env.CHARTARR_DEMO_MODE ?? process.env.ARRFLOW_DEMO_MODE) !== 'false',
      lang: process.env.CHARTARR_LANG === 'en' ? 'en' : 'nl',
      chartarrBaseUrl: process.env.CHARTARR_BASE_URL || process.env.ARRFLOW_BASE_URL || `http://chartarr:${port}`,
      aiConfig: {
        provider: validProvider,
        baseUrl: process.env.CHARTARR_AI_BASE_URL || 'http://ollama:11434',
        model:
          process.env.CHARTARR_AI_MODEL ||
          (validProvider === 'gemini'
            ? 'gemini-2.5-flash'
            : validProvider === 'openai'
              ? 'gpt-4o-mini'
              : validProvider === 'anthropic'
                ? 'claude-sonnet-4-20250514'
                : 'llama3.2'),
        apiKey: process.env.CHARTARR_AI_API_KEY || undefined,
        autoAnalyze: false,
      },
      configs: defaultConfigs,
      events: [],
      traces: [],
    };
  }

  async init(): Promise<void> {
    try {
      const sqliteModule = await import('node:sqlite');
      const dbPath = path.join(this.dataDir, 'chartarr.db');
      const db = new sqliteModule.DatabaseSync(dbPath) as unknown as SqliteDb;
      db.exec(`
        CREATE TABLE IF NOT EXISTS kv_store (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS events (
          id TEXT PRIMARY KEY,
          timestamp TEXT NOT NULL,
          payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS traces (
          trace_key TEXT PRIMARY KEY,
          updated_at TEXT NOT NULL,
          payload TEXT NOT NULL
        );
      `);
      this.sqliteDb = db;
      this.loadFromSqlite();
      console.log(`[Chartarr DB] SQLite actief: ${dbPath}`);
    } catch (err) {
      console.warn('[Chartarr DB] node:sqlite niet beschikbaar, val terug op JSON:', (err as Error).message);
      this.loadFromJson();
    }
  }

  private loadFromSqlite(): void {
    if (!this.sqliteDb) return;
    const getKv = this.sqliteDb.prepare('SELECT value FROM kv_store WHERE key = ?');

    const demoRow = getKv.get('demoMode');
    if (demoRow?.value) this.cache.demoMode = JSON.parse(String(demoRow.value));

    const langRow = getKv.get('lang');
    if (langRow?.value) this.cache.lang = JSON.parse(String(langRow.value)) === 'en' ? 'en' : 'nl';

    const baseUrlRow = getKv.get('chartarrBaseUrl') || getKv.get('arrflowBaseUrl');
    if (baseUrlRow?.value) this.cache.chartarrBaseUrl = JSON.parse(String(baseUrlRow.value));

    const aiRow = getKv.get('aiConfig');
    if (aiRow?.value) {
      this.cache.aiConfig = { ...this.cache.aiConfig, ...JSON.parse(String(aiRow.value)) };
    }

    const configsRow = getKv.get('configs');
    if (configsRow?.value) {
      const saved = JSON.parse(String(configsRow.value)) as Partial<Record<ServiceId, ServiceConfig>>;
      for (const def of SERVICE_DEFINITIONS) {
        if (saved[def.id]) {
          this.cache.configs[def.id] = { ...this.cache.configs[def.id], ...saved[def.id] };
        }
      }
    }

    const eventRows = this.sqliteDb
      .prepare('SELECT payload FROM events ORDER BY timestamp DESC LIMIT 250')
      .all();
    this.cache.events = eventRows.map((r) => JSON.parse(String(r.payload)) as FlowEvent);

    const traceRows = this.sqliteDb
      .prepare('SELECT payload FROM traces ORDER BY updated_at DESC LIMIT 80')
      .all();
    this.cache.traces = traceRows.map((r) => JSON.parse(String(r.payload)) as MediaTrace);
  }

  private loadFromJson(): void {
    if (!fs.existsSync(this.jsonFallbackPath)) return;
    try {
      const raw = JSON.parse(fs.readFileSync(this.jsonFallbackPath, 'utf-8')) as Partial<PersistedData>;
      if (typeof raw.demoMode === 'boolean') this.cache.demoMode = raw.demoMode;
      if (raw.chartarrBaseUrl) this.cache.chartarrBaseUrl = raw.chartarrBaseUrl;
      if (raw.aiConfig) this.cache.aiConfig = { ...this.cache.aiConfig, ...raw.aiConfig };
      if (raw.configs) {
        for (const def of SERVICE_DEFINITIONS) {
          if (raw.configs[def.id]) {
            this.cache.configs[def.id] = { ...this.cache.configs[def.id], ...raw.configs[def.id] };
          }
        }
      }
      if (Array.isArray(raw.events)) this.cache.events = raw.events.slice(0, 250);
      if (Array.isArray(raw.traces)) this.cache.traces = raw.traces.slice(0, 80);
    } catch {
      // ignore
    }
  }

  private persistKv(key: string, value: unknown): void {
    if (this.sqliteDb) {
      this.sqliteDb
        .prepare('INSERT OR REPLACE INTO kv_store (key, value) VALUES (?, ?)')
        .run(key, JSON.stringify(value));
    } else {
      this.persistJson();
    }
  }

  private persistJson(): void {
    try {
      fs.writeFileSync(this.jsonFallbackPath, JSON.stringify(this.cache, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  getDemoMode(): boolean {
    return this.cache.demoMode;
  }

  setDemoMode(enabled: boolean): void {
    this.cache.demoMode = enabled;
    this.persistKv('demoMode', enabled);
  }

  getLang(): Lang {
    return this.cache.lang;
  }

  setLang(lang: Lang): void {
    this.cache.lang = lang === 'en' ? 'en' : 'nl';
    this.persistKv('lang', this.cache.lang);
  }

  getChartarrBaseUrl(): string {
    return this.cache.chartarrBaseUrl;
  }

  setChartarrBaseUrl(url: string): void {
    this.cache.chartarrBaseUrl = url.replace(/\/+$/, '');
    this.persistKv('chartarrBaseUrl', this.cache.chartarrBaseUrl);
  }

  getAiConfig(): AiConfig {
    return this.cache.aiConfig;
  }

  updateAiConfig(patch: Partial<AiConfig>): AiConfig {
    this.cache.aiConfig = {
      ...this.cache.aiConfig,
      ...patch,
    };
    this.persistKv('aiConfig', this.cache.aiConfig);
    return this.cache.aiConfig;
  }

  getConfigs(): Record<ServiceId, ServiceConfig> {
    return this.cache.configs;
  }

  getConfig(id: ServiceId): ServiceConfig {
    return this.cache.configs[id];
  }

  updateConfig(id: ServiceId, partial: Partial<ServiceConfig>): ServiceConfig {
    this.cache.configs[id] = {
      ...this.cache.configs[id],
      ...partial,
      id,
    };
    this.persistKv('configs', this.cache.configs);
    return this.cache.configs[id];
  }

  getEvents(): FlowEvent[] {
    return this.cache.events;
  }

  addEvent(event: FlowEvent): void {
    this.cache.events.unshift(event);
    if (this.cache.events.length > 250) this.cache.events.length = 250;
    if (this.sqliteDb) {
      this.sqliteDb
        .prepare('INSERT OR REPLACE INTO events (id, timestamp, payload) VALUES (?, ?, ?)')
        .run(event.id, event.timestamp, JSON.stringify(event));
      this.sqliteDb
        .prepare('DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY timestamp DESC LIMIT 250)')
        .run();
    } else {
      this.persistJson();
    }
  }

  getTraces(): MediaTrace[] {
    return this.cache.traces;
  }

  upsertTrace(trace: MediaTrace): void {
    const idx = this.cache.traces.findIndex((t) => t.traceKey === trace.traceKey);
    if (idx >= 0) this.cache.traces.splice(idx, 1);
    this.cache.traces.unshift(trace);
    if (this.cache.traces.length > 80) this.cache.traces.length = 80;
    if (this.sqliteDb) {
      this.sqliteDb
        .prepare('INSERT OR REPLACE INTO traces (trace_key, updated_at, payload) VALUES (?, ?, ?)')
        .run(trace.traceKey, trace.updatedAt, JSON.stringify(trace));
      this.sqliteDb
        .prepare('DELETE FROM traces WHERE trace_key NOT IN (SELECT trace_key FROM traces ORDER BY updated_at DESC LIMIT 80)')
        .run();
    } else {
      this.persistJson();
    }
  }

  clearHistory(): void {
    this.cache.events = [];
    this.cache.traces = [];
    if (this.sqliteDb) {
      this.sqliteDb.exec('DELETE FROM events; DELETE FROM traces;');
    } else {
      this.persistJson();
    }
  }
}
