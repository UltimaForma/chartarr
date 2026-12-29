import type { ServiceId } from '../../../../shared/types';
import type { LiveViewProps } from './types';

/**
 * View E: Radial Command Orbit ("Orbital Radar")
 */
export function RadialOrbitView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
}: LiveViewProps) {
  const cx = 390;
  const cy = 240;

  const orbitNodes: Array<{ id: ServiceId; x: number; y: number; r: number }> = [
    // Core
    { id: 'plex', x: cx, y: cy, r: 42 },
    { id: 'tautulli', x: cx - 56, y: cy + 52, r: 16 },
    { id: 'maintainerr', x: cx + 56, y: cy + 52, r: 16 },
    // Ring 1 (r = 105)
    { id: 'sonarr', x: cx - 102, y: cy - 30, r: 20 },
    { id: 'radarr', x: cx, y: cy - 106, r: 20 },
    { id: 'bazarr', x: cx + 102, y: cy - 30, r: 18 },
    { id: 'lidarr', x: cx, y: cy + 108, r: 18 },
    // Ring 2 (r = 165)
    { id: 'sabnzbd', x: cx + 148, y: cy - 82, r: 21 },
    { id: 'qbittorrent', x: cx + 148, y: cy + 82, r: 20 },
    { id: 'cleanuparr', x: cx - 148, y: cy + 82, r: 18 },
    // Outer Ring (r = 215)
    { id: 'seerr', x: cx - 196, y: cy - 92, r: 19 },
    { id: 'episeerr', x: cx - 214, y: cy + 10, r: 18 },
    { id: 'profilarr', x: cx - 115, y: cy - 180, r: 17 },
    { id: 'prowlarr', x: cx + 125, y: cy - 178, r: 18 },
  ];

  const posMap = Object.fromEntries(orbitNodes.map((n) => [n.id, n])) as unknown as Record<
    ServiceId,
    { x: number; y: number }
  >;

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2.5 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-200">
          {lang === 'en' ? 'Orbital Radar — Outer Ring → Core (Plex)' : 'Orbital Radar — Buitenring → Kern (Plex)'}
        </span>
        <span className="font-mono text-rose-300">
          {snapshot.diagnostics.filter((d) => d.severity === 'error').length} radar-blips
        </span>
      </div>

      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        <svg viewBox="0 0 780 480" className="w-full max-w-[820px] h-auto select-none">
          <defs>
            <style>{`
              @keyframes orbitDash { to { stroke-dashoffset: -28; } }
              .orbit-flow { stroke-dasharray: 7 5; animation: orbitDash 0.9s linear infinite; }
            `}</style>
          </defs>

          {/* Concentric Radar Rings */}
          <circle cx={cx} cy={cy} r="215" fill="none" stroke="#1e293b" strokeDasharray="5 6" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r="165" fill="none" stroke="#1e293b" strokeDasharray="5 6" strokeWidth="1.5" />
          <circle cx={cx} cy={cy} r="106" fill="none" stroke="#334155" strokeWidth="1.5" />
          <line x1={cx - 230} y1={cy} x2={cx + 230} y2={cy} stroke="#0f172a" strokeWidth="1" />
          <line x1={cx} y1={cy - 225} x2={cx} y2={cy + 225} stroke="#0f172a" strokeWidth="1" />

          {/* Edges between Orbit Nodes */}
          {snapshot.edges.map((e) => {
            const a = posMap[e.source];
            const b = posMap[e.target];
            if (!a || !b) return null;
            const hot = Boolean(pulseNodes[e.source] && pulseNodes[e.target]);
            return (
              <line
                key={e.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={hot ? '#38bdf8' : '#1e293b'}
                strokeWidth={hot ? 2.5 : 1}
                opacity={hot ? 0.9 : 0.45}
                className={hot ? 'orbit-flow' : undefined}
              />
            );
          })}

          {/* Orbit Nodes */}
          {orbitNodes.map((n) => {
            const def = snapshot.definitions.find((d) => d.id === n.id)!;
            const rt = snapshot.runtime[n.id];
            const isErr = rt.errorCount > 0 || rt.status === 'offline';
            const isWarn = !isErr && rt.warningCount > 0;
            const isSel = selectedServiceId === n.id;
            const isPulse = Boolean(pulseNodes[n.id]);

            return (
              <g key={n.id} onClick={() => onSelectService(n.id)} className="cursor-pointer">
                {(isErr || isPulse) && (
                  <circle
                    cx={n.x}
                    cy={n.y}
                    r={n.r + 12}
                    fill="none"
                    stroke={isErr ? '#f43f5e' : '#38bdf8'}
                    strokeWidth="2"
                    opacity="0.6"
                    className="animate-ping"
                    style={{ transformOrigin: `${n.x}px ${n.y}px` }}
                  />
                )}
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r}
                  fill={isErr ? '#3b0a17' : '#020617'}
                  stroke={isErr ? '#f43f5e' : isWarn ? '#fbbf24' : isSel ? '#38bdf8' : def.accentColor}
                  strokeWidth={isErr || isSel ? 3.5 : 2.5}
                />
                {n.id === 'plex' ? (
                  <>
                    <text x={n.x} y={n.y - 2} textAnchor="middle" fill="#f8fafc" fontSize="14" fontWeight="800">
                      PLEX
                    </text>
                    <text x={n.x} y={n.y + 15} textAnchor="middle" fill="#34d399" fontSize="11" fontFamily="monospace">
                      {rt.badgeText}
                    </text>
                  </>
                ) : (
                  <>
                    <text
                      x={n.x}
                      y={n.y - n.r - 6}
                      textAnchor="middle"
                      fill={isErr ? '#fda4af' : '#f1f5f9'}
                      fontSize="12"
                      fontWeight="700"
                    >
                      {isErr ? `⚠ ${def.name}` : def.name}
                    </text>
                    <text
                      x={n.x}
                      y={n.y + 4}
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {rt.badgeText.slice(0, 7)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
