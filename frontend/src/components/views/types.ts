import type {
  ActivePacket,
  AppSnapshot,
  ChartarrViewId,
  DiagnosticIssue,
  Lang,
  MediaTrace,
  ServiceId,
} from '../../../../shared/types';

export interface LiveViewProps {
  snapshot: AppSnapshot;
  packets: ActivePacket[];
  pulseNodes: Record<string, number>;
  lang: Lang;
  selectedServiceId: ServiceId | null;
  selectedTrace: MediaTrace | null;
  onSelectService: (id: ServiceId | null) => void;
  onSelectTrace: (traceKey: string | null) => void;
  onAnalyzeIssue: (issue: DiagnosticIssue) => void;
  onSwitchView: (view: ChartarrViewId) => void;
}

export function getLatestThroughput(snapshot: AppSnapshot): { sabMbps: number; qbitMbps: number; totalMbps: number } {
  const hist = snapshot.throughputHistory;
  const last = hist && hist.length > 0 ? hist[hist.length - 1] : { sabMbps: 0, qbitMbps: 0 };
  const sabMbps = last.sabMbps || 0;
  const qbitMbps = last.qbitMbps || 0;
  return { sabMbps, qbitMbps, totalMbps: Number((sabMbps + qbitMbps).toFixed(1)) };
}
