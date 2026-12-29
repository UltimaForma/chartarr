import type { ServiceId } from '../../../../shared/types';
import { getLatestThroughput, type LiveViewProps } from './types';

/**
 * View D: Sankey River / Live Energy Stream
 */
export function SankeyRiverView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
}: LiveViewProps) {
  const { sabMbps, qbitMbps } = getLatestThroughput(snapshot);
  const sabW = Math.max(10, Math.min(34, 10 + sabMbps / 4));
  const qbitW = Math.max(8, Math.min(22, 8 + qbitMbps * 1.4));

  const pillars: Array<{ id: ServiceId; x: number; y: number; w: number; h: number }> = [
    { id: 'seerr', x: 24, y: 65, w: 108, h: 64 },
    { id: 'profilarr', x: 24, y: 170, w: 108, h: 56 },
    { id: 'sonarr', x: 215, y: 38, w: 112, h: 64 },
    { id: 'radarr', x: 215, y: 128, w: 112, h: 68 },
    { id: 'lidarr', x: 215, y: 222, w: 112, h: 56 },
    { id: 'prowlarr', x: 410, y: 26, w: 114, h: 52 },
    { id: 'sabnzbd', x: 410, y: 102, w: 114, h: 74 },
    { id: 'qbittorrent', x: 410, y: 202, w: 114, h: 64 },
    { id: 'bazarr', x: 605, y: 114, w: 104, h: 64 },
    { id: 'plex', x: 780, y: 74, w: 114, h: 78 },
    { id: 'tautulli', x: 780, y: 184, w: 114, h: 58 },
    // Undercurrent return capsules
    { id: 'episeerr', x: 140, y: 326, w: 126, h: 48 },
    { id: 'cleanuparr', x: 405, y: 326, w: 126, h: 48 },
    { id: 'maintainerr', x: 690, y: 326, w: 132, h: 48 },
  ];

  const isErr = (id: ServiceId) => snapshot.runtime[id]?.errorCount > 0 || snapshot.runtime[id]?.status === 'offline';

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2.5 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-200">
          {lang === 'en' ? 'Sankey River — Live Volume & Bottleneck Stream' : 'Sankey River — Live Datastromen & Knelpunten'}
        </span>
        <span className="font-mono text-sky-300">
          Usenet {sabMbps} MB/s · Torrent {qbitMbps} MB/s
        </span>
      </div>

      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        <svg viewBox="0 0 920 400" className="w-full max-w-[1120px] h-auto select-none">
          <defs>
            <style>{`
              @keyframes riverFlow { to { stroke-dashoffset: -32; } }
              .river-dash { stroke-dasharray: 10 6; animation: riverFlow 0.85s linear infinite; }
            `}</style>
          </defs>

          {/* Wide Flowing Sankey Ribbons */}
          {/* Radarr / Movies -> SABnzbd -> Bazarr -> Plex */}
          <path
            d="M 132 95 C 175 95, 175 160, 215 160 M 327 160 C 370 160, 370 138, 410 138 M 524 138 C 565 138, 565 144, 605 144 M 709 144 C 745 144, 745 112, 780 112"
            fill="none"
            stroke="#fbbf24"
            strokeWidth={sabW}
            opacity="0.22"
            strokeLinecap="round"
          />
          <path
            d="M 132 95 C 175 95, 175 160, 215 160 M 327 160 C 370 160, 370 138, 410 138 M 524 138 C 565 138, 565 144, 605 144 M 709 144 C 745 144, 745 112, 780 112"
            fill="none"
            stroke="#fbbf24"
            strokeWidth="3.5"
            className="river-dash"
          />

          {/* Sonarr / Series -> qBittorrent / SAB */}
          <path
            d="M 132 82 C 175 82, 175 70, 215 70 M 327 70 C 370 70, 370 232, 410 232"
            fill="none"
            stroke={isErr('sonarr') ? '#f43f5e' : '#38bdf8'}
            strokeWidth={qbitW}
            opacity="0.24"
            strokeLinecap="round"
          />
          <path
            d="M 132 82 C 175 82, 175 70, 215 70 M 327 70 C 370 70, 370 232, 410 232"
            fill="none"
            stroke={isErr('sonarr') ? '#f43f5e' : '#38bdf8'}
            strokeWidth="3"
            className="river-dash"
          />

          {/* Lidarr -> Plex */}
          <path
            d="M 327 250 C 480 295, 650 280, 780 135"
            fill="none"
            stroke="#34d399"
            strokeWidth="9"
            opacity="0.18"
          />

          {/* Undercurrent Return Channels (Episeerr / Cleanuparr / Maintainerr) */}
          <path
            d="M 835 242 C 835 310, 790 350, 755 350 L 205 350 C 180 350, 180 140, 215 80"
            fill="none"
            stroke="#fb7185"
            strokeWidth="2.5"
            strokeDasharray="6 5"
            opacity="0.55"
          />

          {/* Undercurrent Label */}
          <text x="26" y="355" fill="#64748b" fontSize="11" fontFamily="monospace">
            {lang === 'en' ? 'UNDERCURRENT:' : 'ONDERSTROOM:'}
          </text>

          {/* Nodes */}
          {pillars.map((p) => {
            const def = snapshot.definitions.find((d) => d.id === p.id)!;
            const rt = snapshot.runtime[p.id];
            const err = isErr(p.id);
            const warn = !err && rt.warningCount > 0;
            const active = Boolean(pulseNodes[p.id]) || selectedServiceId === p.id;

            return (
              <g key={p.id} onClick={() => onSelectService(p.id)} className="cursor-pointer">
                <rect
                  x={p.x}
                  y={p.y}
                  width={p.w}
                  height={p.h}
                  rx="10"
                  fill={err ? '#2a0a12' : '#0f172a'}
                  stroke={err ? '#f43f5e' : warn ? '#fbbf24' : active ? '#38bdf8' : def.accentColor}
                  strokeWidth={err || active ? 2.6 : 1.6}
                />
                <text x={p.x + 10} y={p.y + 22} fill="#f8fafc" fontSize="13" fontWeight="700">
                  {def.name}
                </text>
                <text
                  x={p.x + 10}
                  y={p.y + 40}
                  fill={err ? '#fda4af' : warn ? '#fde68a' : '#94a3b8'}
                  fontSize="11"
                  fontFamily="monospace"
                >
                  {err ? `⛔ ${rt.errorCount || 1} err` : rt.badgeText}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
