import type { ServiceId } from '../../../../shared/types';
import { getLatestThroughput, type LiveViewProps } from './types';

/**
 * View I: PCB Circuit Board Telemetry + Live Dual-Channel Oscilloscope
 */
export function PcbCircuitView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
  onAnalyzeIssue,
}: LiveViewProps) {
  const { sabMbps, qbitMbps } = getLatestThroughput(snapshot);
  const hist = snapshot.throughputHistory || [];
  const maxVal = Math.max(25, ...hist.map((p) => Math.max(p.sabMbps, p.qbitMbps)));

  const buildOscPath = (key: 'sabMbps' | 'qbitMbps') =>
    hist
      .map((p, i) => {
        const x = (i / Math.max(1, hist.length - 1)) * 680;
        const y = 48 - (p[key] / maxVal) * 40;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');

  const chips: Array<{ id: ServiceId; code: string; x: number; y: number }> = [
    { id: 'seerr', code: 'IC01', x: 24, y: 36 },
    { id: 'episeerr', code: 'IC02', x: 24, y: 126 },
    { id: 'profilarr', code: 'IC03', x: 24, y: 216 },
    { id: 'sonarr', code: 'IC04', x: 255, y: 26 },
    { id: 'radarr', code: 'IC05', x: 255, y: 112 },
    { id: 'lidarr', code: 'IC06', x: 255, y: 198 },
    { id: 'prowlarr', code: 'IC07', x: 255, y: 280 },
    { id: 'sabnzbd', code: 'IC08', x: 515, y: 42 },
    { id: 'qbittorrent', code: 'IC09', x: 515, y: 140 },
    { id: 'cleanuparr', code: 'IC10', x: 515, y: 238 },
    { id: 'bazarr', code: 'IC11', x: 755, y: 26 },
    { id: 'plex', code: 'IC12', x: 755, y: 112 },
    { id: 'tautulli', code: 'IC13', x: 755, y: 198 },
    { id: 'maintainerr', code: 'IC14', x: 755, y: 280 },
  ];

  const firstError = snapshot.diagnostics.find((d) => d.severity === 'error');

  return (
    <div className="w-full h-full flex flex-col bg-[#06100c] text-emerald-50 overflow-hidden">
      {/* PCB Silkscreen Top Header */}
      <div className="shrink-0 px-4 py-2 border-b border-emerald-900/70 bg-[#040b08] flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
        <span className="font-bold text-emerald-400">
          CHARTARR REV 2.0 — TRUENAS MOTHERBOARD PCB
        </span>
        {firstError ? (
          <button
            onClick={() => onAnalyzeIssue(firstError)}
            className="px-2.5 py-0.5 rounded bg-rose-500/20 border border-rose-500 text-rose-300 font-bold animate-pulse"
          >
            ⚡ SHORT-CIRCUIT: {firstError.service.toUpperCase()} → AI DOCTOR
          </button>
        ) : (
          <span className="text-emerald-400">● ALL CIRCUITS NOMINAL</span>
        )}
      </div>

      {/* Main PCB Canvas */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        <svg viewBox="0 0 920 356" className="w-full max-w-[1100px] h-auto select-none">
          <defs>
            <style>{`
              @keyframes pcbPulse { to { stroke-dashoffset: -28; } }
              .pcb-signal { stroke-dasharray: 8 6; animation: pcbPulse 0.75s linear infinite; }
            `}</style>
          </defs>

          {/* 45-degree Copper Traces */}
          <g fill="none" stroke="#115e59" strokeWidth="3" strokeLinejoin="round">
            <path d="M 164 62 L 210 62 L 235 52 L 255 52" />
            <path d="M 164 152 L 210 152 L 235 138 L 255 138" />
            <path d="M 164 242 L 210 242 L 235 224 L 255 224" />
            <path d="M 395 52 L 455 52 L 485 68 L 515 68" />
            <path d="M 395 138 L 455 138 L 485 166 L 515 166" />
            <path d="M 395 224 L 455 224 L 485 264 L 515 264" />
            <path d="M 655 68 L 705 68 L 730 52 L 755 52" />
            <path d="M 655 166 L 705 166 L 730 138 L 755 138" />
            <path d="M 655 264 L 705 264 L 730 224 L 755 224" />
          </g>

          {/* Active Signal Pulses */}
          <path d="M 164 62 L 210 62 L 235 138 L 255 138" fill="none" stroke="#38bdf8" strokeWidth="3" className="pcb-signal" />
          <path d="M 395 138 L 455 138 L 485 68 L 515 68 M 655 68 L 705 68 L 730 138 L 755 138" fill="none" stroke="#34d399" strokeWidth="3" className="pcb-signal" />
          {firstError && (
            <path d="M 395 52 L 455 52 L 485 166 L 515 166" fill="none" stroke="#f43f5e" strokeWidth="3.5" className="pcb-signal" />
          )}

          {/* Golden Copper Vias */}
          <g fill="#06100c" stroke="#f59e0b" strokeWidth="2">
            <circle cx="210" cy="62" r="4" />
            <circle cx="210" cy="152" r="4" />
            <circle cx="455" cy="52" r="4" />
            <circle cx="455" cy="138" r="4" />
            <circle cx="705" cy="68" r="4" />
            <circle cx="705" cy="166" r="4" />
          </g>

          {/* 14 IC Chips */}
          {chips.map((c) => {
            const def = snapshot.definitions.find((d) => d.id === c.id)!;
            const rt = snapshot.runtime[c.id];
            const isErr = rt.errorCount > 0 || rt.status === 'offline';
            const isWarn = !isErr && rt.warningCount > 0;
            const isSel = selectedServiceId === c.id;
            const isPulse = Boolean(pulseNodes[c.id]);

            const ledColor = isErr ? '#f43f5e' : isWarn ? '#fbbf24' : isPulse ? '#38bdf8' : '#34d399';

            return (
              <g key={c.id} transform={`translate(${c.x},${c.y})`} onClick={() => onSelectService(c.id)} className="cursor-pointer">
                {/* Metallic IC Pins */}
                <g stroke="#94a3b8" strokeWidth="2">
                  <line x1="-6" y1="12" x2="0" y2="12" />
                  <line x1="-6" y1="26" x2="0" y2="26" />
                  <line x1="-6" y1="40" x2="0" y2="40" />
                  <line x1="140" y1="12" x2="146" y2="12" />
                  <line x1="140" y1="26" x2="146" y2="26" />
                  <line x1="140" y1="40" x2="146" y2="40" />
                </g>

                <rect
                  width="140"
                  height="52"
                  rx="4"
                  fill={isErr ? '#2a0912' : '#0b1d17'}
                  stroke={isErr ? '#f43f5e' : isSel ? '#38bdf8' : isWarn ? '#fbbf24' : '#10b981'}
                  strokeWidth={isErr || isSel ? 2.2 : 1.4}
                />
                {/* SMD Status LED */}
                <circle cx="126" cy="14" r="4.5" fill={ledColor} className={isErr || isPulse ? 'animate-pulse' : undefined} />
                <text x="10" y="19" fill="#ecfdf5" fontSize="11.5" fontFamily="monospace" fontWeight="700">
                  {c.code} {def.name.toUpperCase()}
                </text>
                <text x="10" y="38" fill={isErr ? '#fda4af' : '#6ee7b7'} fontSize="10.5" fontFamily="monospace">
                  {isErr ? '⚡ SHORT-CIRC' : rt.badgeText.slice(0, 16)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Bottom Live Dual-Channel Oscilloscope */}
      <div className="shrink-0 px-4 py-2.5 border-t border-emerald-900/70 bg-[#040b08] flex flex-col sm:flex-row sm:items-center gap-3 font-mono text-xs">
        <div className="shrink-0 space-y-0.5 min-w-[180px]">
          <div className="text-sky-400">CH1 SABnzbd: {sabMbps} MB/s</div>
          <div className="text-amber-400">CH2 qBittorrent: {qbitMbps} MB/s</div>
          <div className="text-[10px] text-emerald-700">{lang === 'en' ? 'LIVE OSCILLOSCOPE' : 'LIVE OSCILLOSCOOP'}</div>
        </div>
        <svg viewBox="0 0 680 54" className="w-full h-12 bg-[#020705] rounded border border-emerald-950">
          <line x1="0" y1="27" x2="680" y2="27" stroke="#064e3b" strokeDasharray="3 4" />
          <path d={buildOscPath('sabMbps')} fill="none" stroke="#38bdf8" strokeWidth="2.2" />
          <path d={buildOscPath('qbitMbps')} fill="none" stroke="#fbbf24" strokeWidth="2" />
        </svg>
      </div>
    </div>
  );
}
