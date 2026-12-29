import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActivePacket,
  AiAnalysisRequest,
  AiAnalysisResponse,
  AiConfig,
  AppSnapshot,
  ChartarrViewId,
  DiscoveryReport,
  Lang,
  ServiceConfig,
  ServiceId,
  WebhookRegistrationResult,
  WsMessage,
} from '../../../shared/types';

export function useChartarr() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [packets, setPackets] = useState<ActivePacket[]>([]);
  const [pulseNodes, setPulseNodes] = useState<Record<string, number>>({});
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('chartarr_lang');
    return saved === 'en' ? 'en' : 'nl';
  });
  const [activeView, setActiveViewState] = useState<ChartarrViewId>(() => {
    const saved = localStorage.getItem('chartarr_view') as ChartarrViewId | null;
    const valid: ChartarrViewId[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
    return saved && valid.includes(saved) ? saved : 'A';
  });

  const wsRef = useRef<WebSocket | null>(null);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    localStorage.setItem('chartarr_lang', next);
    document.documentElement.lang = next;
    void fetch('/api/lang', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: next }),
    })
      .then((r) => r.json())
      .then((data: { snapshot?: AppSnapshot }) => {
        if (data.snapshot) setSnapshot(data.snapshot);
      })
      .catch(() => {});
  }, []);

  const setActiveView = useCallback((view: ChartarrViewId) => {
    setActiveViewState(view);
    localStorage.setItem('chartarr_view', view);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      setPackets((prev) => prev.filter((p) => now - p.createdAt < 1800));
      setPulseNodes((prev) => {
        const next: Record<string, number> = {};
        let changed = false;
        for (const [k, ts] of Object.entries(prev)) {
          if (now - ts < 1900) next[k] = ts;
          else changed = true;
        }
        return changed ? next : prev;
      });
    }, 350);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!closed) {
          setConnected(true);
          // Sync saved browser language to backend immediately
          const savedLang = localStorage.getItem('chartarr_lang') === 'en' ? 'en' : 'nl';
          void fetch('/api/lang', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lang: savedLang }),
          }).catch(() => {});
        }
      };

      ws.onclose = () => {
        if (!closed) {
          setConnected(false);
          reconnectTimer = setTimeout(connect, 2000);
        }
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as WsMessage;
          if (msg.type === 'snapshot') {
            setSnapshot(msg.payload);
          } else if (msg.type === 'runtime_update') {
            setSnapshot((prev) =>
              prev ? { ...prev, runtime: { ...prev.runtime, [msg.payload.id]: msg.payload } } : prev
            );
          } else if (msg.type === 'event') {
            setSnapshot((prev) =>
              prev ? { ...prev, events: [msg.payload, ...prev.events].slice(0, 200) } : prev
            );
            const now = Date.now();
            setPulseNodes((prev) => ({
              ...prev,
              [msg.payload.source]: now,
              ...(msg.payload.target ? { [msg.payload.target]: now } : {}),
            }));
          } else if (msg.type === 'packet') {
            setPackets((prev) => [...prev.slice(-24), msg.payload]);
          } else if (msg.type === 'diagnostics_update') {
            setSnapshot((prev) => (prev ? { ...prev, diagnostics: msg.payload } : prev));
          } else if (msg.type === 'traces_update') {
            setSnapshot((prev) => (prev ? { ...prev, traces: msg.payload } : prev));
          } else if (msg.type === 'throughput_update') {
            setSnapshot((prev) => (prev ? { ...prev, throughputHistory: msg.payload } : prev));
          } else if (msg.type === 'demo_mode') {
            setSnapshot((prev) => (prev ? { ...prev, demoMode: msg.payload.enabled } : prev));
          }
        } catch {
          // ignore
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const toggleDemoMode = useCallback(async (enabled: boolean) => {
    await fetch('/api/demo-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
  }, []);

  const runDiscovery = useCallback(async (switchToLive = false): Promise<DiscoveryReport | null> => {
    const res = await fetch('/api/discovery/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apply: true, switchToLive }),
    });
    const data = (await res.json()) as { report?: DiscoveryReport; snapshot?: AppSnapshot };
    if (data.snapshot) setSnapshot(data.snapshot);
    return data.report || null;
  }, []);

  const registerWebhooks = useCallback(
    async (chartarrBaseUrl?: string): Promise<WebhookRegistrationResult[]> => {
      const res = await fetch('/api/webhooks/auto-register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chartarrBaseUrl }),
      });
      const data = (await res.json()) as { results?: WebhookRegistrationResult[]; snapshot?: AppSnapshot };
      if (data.snapshot) setSnapshot(data.snapshot);
      return data.results || [];
    },
    []
  );

  const updateService = useCallback(async (id: ServiceId, patch: Partial<ServiceConfig>) => {
    const res = await fetch(`/api/services/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as { snapshot?: AppSnapshot };
    if (data.snapshot) setSnapshot(data.snapshot);
  }, []);

  const testService = useCallback(
    async (id: ServiceId): Promise<{ ok: boolean; message: string; latencyMs?: number }> => {
      const res = await fetch(`/api/services/${id}/test`, { method: 'POST' });
      return (await res.json()) as { ok: boolean; message: string; latencyMs?: number };
    },
    []
  );

  const updateAiConfig = useCallback(async (patch: Partial<AiConfig>) => {
    const res = await fetch('/api/ai/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = (await res.json()) as { snapshot?: AppSnapshot };
    if (data.snapshot) setSnapshot(data.snapshot);
  }, []);

  const testAi = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const res = await fetch('/api/ai/test', { method: 'POST' });
    return (await res.json()) as { ok: boolean; message: string };
  }, []);

  const analyzeWithAi = useCallback(
    async (req: Omit<AiAnalysisRequest, 'lang'>): Promise<AiAnalysisResponse> => {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...req, lang }),
      });
      return (await res.json()) as AiAnalysisResponse;
    },
    [lang]
  );

  const clearHistory = useCallback(async () => {
    const res = await fetch('/api/history/clear', { method: 'POST' });
    const data = (await res.json()) as { snapshot?: AppSnapshot };
    if (data.snapshot) setSnapshot(data.snapshot);
  }, []);

  return {
    snapshot,
    connected,
    packets,
    pulseNodes,
    lang,
    setLang,
    activeView,
    setActiveView,
    toggleDemoMode,
    runDiscovery,
    registerWebhooks,
    updateService,
    testService,
    updateAiConfig,
    testAi,
    analyzeWithAi,
    clearHistory,
  };
}
