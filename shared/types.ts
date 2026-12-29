export type ServiceId =
  | 'seerr'
  | 'episeerr'
  | 'profilarr'
  | 'sonarr'
  | 'radarr'
  | 'lidarr'
  | 'prowlarr'
  | 'sabnzbd'
  | 'qbittorrent'
  | 'cleanuparr'
  | 'bazarr'
  | 'plex'
  | 'tautulli'
  | 'maintainerr';

export type ChartarrViewId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
export type Lang = 'nl' | 'en';
export type AiProvider = 'none' | 'ollama' | 'gemini' | 'openai' | 'anthropic';

export type StageNumber = 1 | 2 | 3 | 4 | 5;

export type ServiceHealthStatus =
  | 'unconfigured'
  | 'online'
  | 'active'
  | 'warning'
  | 'error'
  | 'offline';

export type DiagnosticSeverity = 'info' | 'warning' | 'error';

export type DiagnosticCategory =
  | 'path_mismatch'
  | 'permissions'
  | 'quality_rejected'
  | 'download_failed'
  | 'stalled_torrent'
  | 'malware_blocked'
  | 'indexer_error'
  | 'subtitle_error'
  | 'service_health'
  | 'lifecycle_cleanup'
  | 'import_blocked'
  | 'connection_error';

export interface ServiceDefinition {
  id: ServiceId;
  name: string;
  role: string;
  stage: StageNumber;
  stageLabel: string;
  defaultPort: number;
  connectionMethod: 'push' | 'poll' | 'hybrid';
  connectionLabel: string;
  supportsAutoWebhook: boolean;
  supportsConfigAutoRead: boolean;
  configHint: string;
  dockerImagePatterns: string[];
  accentColor: string;
  position: { x: number; y: number };
}

export interface ServiceConfig {
  id: ServiceId;
  enabled: boolean;
  url: string;
  externalUrl?: string;
  apiKey?: string;
  username?: string;
  password?: string;
  containerName?: string;
  containerId?: string;
  autoDiscovered?: boolean;
  apiKeySource?: 'auto-config' | 'env' | 'manual' | 'none';
  webhookRegistered?: boolean;
}

export interface ServiceRuntimeState {
  id: ServiceId;
  status: ServiceHealthStatus;
  badgeText: string;
  subText?: string;
  latencyMs?: number;
  version?: string;
  queueCount?: number;
  speedBps?: number;
  activeStreams?: number;
  lastChecked?: string;
  lastEventAt?: string;
  errorCount: number;
  warningCount: number;
}

export interface FlowEdgeDefinition {
  id: string;
  source: ServiceId;
  target: ServiceId;
  label?: string;
  edgeType?: 'normal' | 'feedback' | 'cleanup';
}

export interface FlowEvent {
  id: string;
  timestamp: string;
  source: ServiceId;
  target?: ServiceId;
  edgeId?: string;
  eventType: string;
  title: string;
  mediaTitle?: string;
  mediaType?: 'movie' | 'episode' | 'album' | 'system';
  traceKey?: string;
  severity: DiagnosticSeverity | 'success';
  details?: string;
  progress?: number;
}

export interface MediaTraceStep {
  timestamp: string;
  service: ServiceId;
  targetService?: ServiceId;
  edgeId?: string;
  label: string;
  details?: string;
  status: 'active' | 'success' | 'warning' | 'error';
}

export interface MediaTrace {
  traceKey: string;
  mediaTitle: string;
  mediaType: 'movie' | 'episode' | 'album' | 'system';
  currentStage: ServiceId;
  status: 'in_progress' | 'completed' | 'warning' | 'failed' | 'removed';
  progress: number;
  startedAt: string;
  updatedAt: string;
  steps: MediaTraceStep[];
}

export interface DiagnosticIssue {
  id: string;
  service: ServiceId;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  title: string;
  mediaTitle?: string;
  explanation: string;
  suggestedFix: string;
  rawMessage?: string;
  actionUrl?: string;
  detectedAt: string;
  active: boolean;
}

export interface ActivePacket {
  id: string;
  edgeId: string;
  source: ServiceId;
  target: ServiceId;
  severity: 'info' | 'success' | 'warning' | 'error';
  label?: string;
  createdAt: number;
}

export interface ThroughputPoint {
  ts: number;
  sabMbps: number;
  qbitMbps: number;
}

export interface AiConfig {
  provider: AiProvider;
  baseUrl: string;
  model: string;
  apiKey?: string;
  autoAnalyze: boolean;
}

export interface PublicAiConfig {
  provider: AiProvider;
  baseUrl: string;
  model: string;
  hasApiKey: boolean;
  autoAnalyze: boolean;
}

export interface AiAnalysisRequest {
  issueId?: string;
  service?: ServiceId;
  title?: string;
  rawError?: string;
  question?: string;
  lang: Lang;
}

export interface AiAnalysisResponse {
  ok: boolean;
  provider: AiProvider;
  model: string;
  summary: string;
  rootCause: string;
  steps: string[];
  dockgeSnippet?: string;
  usedFallback?: boolean;
  error?: string;
}

export interface DiscoveryResultItem {
  serviceId: ServiceId;
  foundContainer: boolean;
  containerName?: string;
  containerId?: string;
  suggestedUrl?: string;
  foundApiKey: boolean;
  apiKeyPreview?: string;
  configPathFound?: string;
  note?: string;
}

export interface DiscoveryReport {
  dockerAvailable: boolean;
  dockerError?: string;
  hostConfigsDir?: string;
  hostConfigsAvailable: boolean;
  items: DiscoveryResultItem[];
  scannedAt: string;
}

export interface WebhookRegistrationResult {
  serviceId: ServiceId;
  success: boolean;
  message: string;
}

export interface AppSnapshot {
  demoMode: boolean;
  chartarrBaseUrl: string;
  aiConfig: PublicAiConfig;
  definitions: ServiceDefinition[];
  edges: FlowEdgeDefinition[];
  configs: Record<ServiceId, Omit<ServiceConfig, 'apiKey' | 'password'> & { hasApiKey: boolean; hasPassword: boolean }>;
  runtime: Record<ServiceId, ServiceRuntimeState>;
  events: FlowEvent[];
  traces: MediaTrace[];
  diagnostics: DiagnosticIssue[];
  throughputHistory: ThroughputPoint[];
  discoveryReport?: DiscoveryReport;
}

export type WsMessage =
  | { type: 'snapshot'; payload: AppSnapshot }
  | { type: 'runtime_update'; payload: ServiceRuntimeState }
  | { type: 'event'; payload: FlowEvent }
  | { type: 'packet'; payload: ActivePacket }
  | { type: 'diagnostics_update'; payload: DiagnosticIssue[] }
  | { type: 'traces_update'; payload: MediaTrace[] }
  | { type: 'throughput_update'; payload: ThroughputPoint[] }
  | { type: 'demo_mode'; payload: { enabled: boolean } };
