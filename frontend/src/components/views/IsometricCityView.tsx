import type { ServiceId } from '../../../../shared/types';
import { getLatestThroughput, type LiveViewProps } from './types';

/**
 * View H: 2.5D Isometric Homelab City (Pure Lightweight SVG, 60fps)
 */
export function IsometricCityView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
}: LiveViewProps) {
  const { totalMbps } = getLatestThroughput(snapshot);

  const renderCube = (
    id: ServiceId,
    x: number,
    y: number,
    scale = 1,
    labelOffsetY = -28
  ) => {
    const def = snapshot.definitions.find((d) => d.id === id)!;
    const rt = snapshot.runtime[id];
    const isErr = rt.errorCount > 0 || rt.status === 'offline';
    const isWarn = !isErr && rt.warningCount > 0;
    const isSel = selectedServiceId === id;
    const isPulse = Boolean(pulseNodes[id]);

    const topColor = isErr ? '#f43f5e' : isWarn ? '#f59e0b' : def.accentColor;
    const w = 24 * scale;
    const h = 12 * scale;
    const depth = (isErr ? 24 : isPulse ? 22 : 16) * scale;

    return (
      <g
        key={id}
        transform={`translate(${x},${y})`}
        onClick={() => onSelectService(id)}
        className="cursor-pointer"
      >
        {/* Top Face */}
        <polygon
          points={`0,${-h} ${w},0 0,${h} ${-w},0`}
          fill={topColor}
          stroke={isSel ? '#fff' : '#020617'}
          strokeWidth={isSel ? 2 : 1}
        />
        {/* Left Face */}
        <polygon
          points={`${-w},0 0,${h} 0,${h + depth} ${-w},${depth}`}
          fill={topColor}
          opacity="0.65"
        />
        {/* Right Face */}
        <polygon
          points={`${w},0 0,${h} 0,${h + depth} ${w},${depth}`}
          fill={topColor}
          opacity="0.42"
        />

        {/* Pulsing Red Roof Beacon on Error! */}
        {isErr && (
          <g>
            <circle cx="0" cy={-h - 6} r="10" fill="#f43f5e" opacity="0.45" className="animate-ping" />
            <circle cx="0" cy={-h - 6} r="4.5" fill="#fff" stroke="#f43f5e" strokeWidth="2" />
          </g>
        )}

        <text
          x="0"
          y={labelOffsetY}
          textAnchor="middle"
          fill={isErr ? '#fda4af' : '#f8fafc'}
          fontSize="11.5"
          fontWeight="700"
        >
          {isErr ? `⚠ ${def.name}` : def.name}
        </text>
      </g>
    );
  };

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-hidden">
      <div className="shrink-0 px-4 py-2.5 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-200">
          {lang === 'en' ? '2.5D Isometric Homelab City (4 Docker Districts)' : '2.5D Isometrische Homelab-Stad (4 Docker-wijken)'}
        </span>
        <span className="font-mono text-sky-300">{totalMbps} MB/s</span>
      </div>

      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        <svg viewBox="0 0 980 480" className="w-full max-w-[1140px] h-auto select-none">
          <defs>
            <style>{`
              @keyframes isoPulse { to { stroke-dashoffset: -30; } }
              .iso-bridge { stroke-dasharray: 8 6; animation: isoPulse 0.8s linear infinite; }
            `}</style>
          </defs>

          {/* ISLAND 1: Request Island (Left) */}
          <g transform="translate(175, 240)">
            <polygon points="0,-78 145,0 0,78 -145,0" fill="#0f172a" stroke="#818cf8" strokeWidth="2" />
            <polygon points="-145,0 0,78 0,96 -145,18" fill="#818cf8" opacity="0.2" />
            <polygon points="145,0 0,78 0,96 145,18" fill="#818cf8" opacity="0.1" />
            <text x="0" y="114" textAnchor="middle" fill="#a5b4fc" fontSize="12" fontWeight="700">
              {lang === 'en' ? '1. REQUEST ISLAND' : '1. AANVRAAG-EILAND'}
            </text>
            {renderCube('seerr', 0, -28, 1.05, -24)}
            {renderCube('episeerr', -58, 10, 0.9, 44)}
            {renderCube('profilarr', 56, 10, 0.9, 44)}
          </g>

          {/* ISLAND 2: *arr Tower (Top Center) */}
          <g transform="translate(490, 128)">
            <polygon points="0,-82 175,0 0,82 -175,0" fill="#0f172a" stroke="#fbbf24" strokeWidth="2" />
            <polygon points="-175,0 0,82 0,100 -175,18" fill="#fbbf24" opacity="0.2" />
            <polygon points="175,0 0,82 0,100 175,18" fill="#fbbf24" opacity="0.1" />
            <text x="0" y="-92" textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="700">
              {lang === 'en' ? '2. *ARR TOWER' : '2. *ARR-TOREN'}
            </text>
            {renderCube('prowlarr', 0, -40, 0.85, -20)}
            {renderCube('sonarr', -76, -4, 1.0, -24)}
            {renderCube('radarr', 0, 8, 1.05, 48)}
            {renderCube('lidarr', -42, 34, 0.85, 42)}
            {renderCube('bazarr', 78, -2, 0.95, -24)}
          </g>

          {/* ISLAND 3: Download Harbor (Bottom Center) */}
          <g transform="translate(490, 355)">
            <polygon points="0,-72 155,0 0,72 -155,0" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
            <polygon points="-155,0 0,72 0,90 -155,18" fill="#38bdf8" opacity="0.2" />
            <polygon points="155,0 0,72 0,90 155,18" fill="#38bdf8" opacity="0.1" />
            <text x="0" y="108" textAnchor="middle" fill="#7dd3fc" fontSize="12" fontWeight="700">
              {lang === 'en' ? '3. DOWNLOAD HARBOR' : '3. DOWNLOAD-HAVEN'}
            </text>
            {renderCube('sabnzbd', -56, -8, 1.05, -24)}
            {renderCube('qbittorrent', 54, -8, 1.0, -24)}
            {renderCube('cleanuparr', 0, 26, 0.9, 44)}
          </g>

          {/* ISLAND 4: Plex Cinema (Right) */}
          <g transform="translate(805, 240)">
            <polygon points="0,-78 145,0 0,78 -145,0" fill="#0f172a" stroke="#34d399" strokeWidth="2" />
            <polygon points="-145,0 0,78 0,96 -145,18" fill="#34d399" opacity="0.2" />
            <polygon points="145,0 0,78 0,96 145,18" fill="#34d399" opacity="0.1" />
            <text x="0" y="114" textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="700">
              {lang === 'en' ? '4. PLEX CINEMA' : '4. PLEX-BIOSCOOP'}
            </text>
            {renderCube('plex', 0, -24, 1.15, -28)}
            {renderCube('tautulli', -56, 16, 0.9, 44)}
            {renderCube('maintainerr', 56, 16, 0.9, 44)}
          </g>

          {/* Glowing Bridges */}
          <path d="M 285 205 L 360 165" fill="none" stroke="#818cf8" strokeWidth="4" className="iso-bridge" />
          <path d="M 490 226 L 490 284" fill="none" stroke="#fbbf24" strokeWidth="4.5" className="iso-bridge" />
          <path d="M 620 165 L 695 205" fill="none" stroke="#34d399" strokeWidth="4" className="iso-bridge" />
          <path d="M 610 320 L 700 280" fill="none" stroke="#38bdf8" strokeWidth="3.5" className="iso-bridge" />
        </svg>
      </div>
    </div>
  );
}
