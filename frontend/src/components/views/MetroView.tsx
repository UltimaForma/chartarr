import { useState } from 'react';
import type { ServiceId } from '../../../../shared/types';
import { getLatestThroughput, type LiveViewProps } from './types';

type MetroLens = 'all' | 'series' | 'movies' | 'music' | 'problems';

/**
 * View B: Chartarr Metro — Octilinear 45°/90° Subway Map with Smart Lenses
 */
export function MetroView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
}: LiveViewProps) {
  const [lens, setLens] = useState<MetroLens>('all');
  const { sabMbps, qbitMbps } = getLatestThroughput(snapshot);

  const hasIssue = (id: ServiceId) => {
    const rt = snapshot.runtime[id];
    return Boolean(rt && (rt.errorCount > 0 || rt.warningCount > 0 || rt.status === 'offline'));
  };

  const stationVisible = (id: ServiceId, lines: MetroLens[]) => {
    if (lens === 'all') return true;
    if (lens === 'problems') return hasIssue(id) || id === 'cleanuparr';
    return lines.includes(lens);
  };

  const lineOpacity = (line: MetroLens) => {
    if (lens === 'all') return 0.92;
    if (lens === 'problems') return line === 'problems' ? 0.95 : 0.12;
    return lens === line ? 1 : 0.12;
  };

  const movieWidth = Math.max(5, Math.min(12, 5 + sabMbps / 22));
  const torrentWidth = Math.max(4, Math.min(9, 4 + qbitMbps / 6));

  const stations: Array<{
    id: ServiceId;
    x: number;
    y: number;
    interchange?: boolean;
    lines: MetroLens[];
    labelPos?: 'top' | 'bottom' | 'left' | 'right';
  }> = [
    { id: 'seerr', x: 92, y: 145, interchange: true, lines: ['series', 'movies'], labelPos: 'top' },
    { id: 'episeerr', x: 165, y: 240, lines: ['series', 'problems'], labelPos: 'left' },
    { id: 'profilarr', x: 165, y: 330, lines: ['series', 'movies'], labelPos: 'left' },
    { id: 'sonarr', x: 350, y: 95, lines: ['series', 'problems'], labelPos: 'top' },
    { id: 'radarr', x: 350, y: 205, lines: ['movies'], labelPos: 'bottom' },
    { id: 'lidarr', x: 350, y: 330, lines: ['music'], labelPos: 'bottom' },
    { id: 'prowlarr', x: 480, y: 50, lines: ['series', 'movies', 'music'], labelPos: 'right' },
    { id: 'sabnzbd', x: 580, y: 145, interchange: true, lines: ['series', 'movies'], labelPos: 'top' },
    { id: 'qbittorrent', x: 580, y: 255, lines: ['music', 'problems'], labelPos: 'right' },
    { id: 'cleanuparr', x: 580, y: 330, lines: ['problems'], labelPos: 'right' },
    { id: 'bazarr', x: 750, y: 145, interchange: true, lines: ['series', 'movies'], labelPos: 'top' },
    { id: 'plex', x: 930, y: 115, interchange: true, lines: ['series', 'movies', 'music'], labelPos: 'top' },
    { id: 'tautulli', x: 930, y: 255, lines: ['series', 'problems'], labelPos: 'left' },
    { id: 'maintainerr', x: 930, y: 355, lines: ['problems'], labelPos: 'left' },
  ];

  const lenses: Array<{ id: MetroLens; label: string }> = [
    { id: 'all', label: lang === 'en' ? 'All Lines' : 'Alle Lijnen' },
    { id: 'series', label: lang === 'en' ? 'Blue: Series' : 'Blauw: Series' },
    { id: 'movies', label: lang === 'en' ? 'Yellow: Movies' : 'Geel: Films' },
    { id: 'music', label: lang === 'en' ? 'Green: Music' : 'Groen: Muziek' },
    { id: 'problems', label: lang === 'en' ? '⚠ Problem Focus' : '⚠ Probleem-focus' },
  ];

  return (
    <div className="w-full h-full flex flex-col bg-slate-950 overflow-hidden">
      {/* Lens Bar */}
      <div className="shrink-0 px-4 py-2.5 border-b border-slate-800 bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-slate-400 font-semibold mr-1">{lang === 'en' ? 'Lens:' : 'Lens:'}</span>
          {lenses.map((item) => (
            <button
              key={item.id}
              onClick={() => setLens(item.id)}
              className={`px-2.5 py-1 rounded-lg font-medium border transition ${
                lens === item.id
                  ? item.id === 'problems'
                    ? 'bg-rose-500 text-white border-rose-400'
                    : 'bg-sky-500 text-slate-950 border-sky-400'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="font-mono text-[11px] text-slate-400">
          SAB {sabMbps} MB/s · qBit {qbitMbps} MB/s
        </span>
      </div>

      {/* Metro Canvas */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        <svg viewBox="0 0 1050 420" className="w-full max-w-[1160px] h-auto select-none">
          <defs>
            <style>{`
              @keyframes metroFlow { to { stroke-dashoffset: -36; } }
              .metro-dash { stroke-dasharray: 10 8; animation: metroFlow 0.9s linear infinite; }
            `}</style>
          </defs>

          {/* BLUE LINE: Series */}
          <g opacity={lineOpacity('series')} className="transition-opacity duration-300">
            <path
              d="M 92 138 L 245 138 L 288 95 L 440 95 L 480 50 M 440 95 L 490 138 L 580 138 L 750 138 L 785 103 L 930 103"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="6.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>

          {/* YELLOW LINE: Movies (width scales with live SAB MB/s!) */}
          <g opacity={lineOpacity('movies')} className="transition-opacity duration-300">
            <path
              d="M 92 152 L 245 152 L 298 205 L 470 205 L 525 152 L 580 152 L 750 152 L 792 118 L 930 118"
              fill="none"
              stroke="#fbbf24"
              strokeWidth={movieWidth}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <path
              d="M 165 330 L 235 330 L 298 205"
              fill="none"
              stroke="#c084fc"
              strokeWidth="3.5"
              strokeLinejoin="round"
              opacity="0.7"
            />
          </g>

          {/* GREEN LINE: Music */}
          <g opacity={lineOpacity('music')} className="transition-opacity duration-300">
            <path
              d="M 350 330 L 490 330 L 545 255 L 580 255 L 845 255 L 930 170 L 930 130"
              fill="none"
              stroke="#34d399"
              strokeWidth={torrentWidth}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>

          {/* CORAL/RED OUTER RING: Cleanuparr + Tautulli + Maintainerr */}
          <g opacity={lineOpacity('problems')} className="transition-opacity duration-300">
            <path
              d="M 930 135 L 930 355 L 620 355 L 580 330 L 530 355 L 165 355 L 165 240 L 288 95"
              fill="none"
              stroke="#fb7185"
              strokeWidth="4.5"
              strokeLinejoin="round"
              className="metro-dash"
            />
          </g>

          {/* Metro Stations */}
          {stations.map((st) => {
            const def = snapshot.definitions.find((d) => d.id === st.id)!;
            const rt = snapshot.runtime[st.id];
            const visible = stationVisible(st.id, st.lines);
            const isSelected = selectedServiceId === st.id;
            const isPulsing = Boolean(pulseNodes[st.id]);
            const isError = rt.errorCount > 0 || rt.status === 'offline';
            const isWarn = !isError && (rt.warningCount > 0 || rt.status === 'warning');

            const stroke = isError
              ? '#f43f5e'
              : isWarn
                ? '#fbbf24'
                : isSelected
                  ? '#38bdf8'
                  : def.accentColor;

            let lx = st.x;
            let ly = st.y - 24;
            let anchor: 'start' | 'middle' | 'end' = 'middle';
            if (st.labelPos === 'bottom') ly = st.y + 30;
            if (st.labelPos === 'left') {
              lx = st.x - 20;
              ly = st.y + 4;
              anchor = 'end';
            }
            if (st.labelPos === 'right') {
              lx = st.x + 22;
              ly = st.y + 4;
              anchor = 'start';
            }

            return (
              <g
                key={st.id}
                onClick={() => onSelectService(st.id)}
                opacity={visible ? 1 : 0.16}
                className="cursor-pointer transition-opacity duration-300"
              >
                {(isError || isPulsing) && (
                  <circle
                    cx={st.x}
                    cy={st.y}
                    r="23"
                    fill="none"
                    stroke={isError ? '#f43f5e' : '#38bdf8'}
                    strokeWidth="2"
                    opacity="0.55"
                    className="animate-ping"
                    style={{ transformOrigin: `${st.x}px ${st.y}px` }}
                  />
                )}

                {st.interchange ? (
                  <rect
                    x={st.x - 14}
                    y={st.y - 20}
                    width="28"
                    height="40"
                    rx="14"
                    fill="#020617"
                    stroke={stroke}
                    strokeWidth={isSelected || isError ? 4 : 3}
                  />
                ) : (
                  <circle
                    cx={st.x}
                    cy={st.y}
                    r={isSelected ? 14 : 12}
                    fill="#020617"
                    stroke={stroke}
                    strokeWidth={isSelected || isError ? 4 : 3}
                  />
                )}

                {/* Station Label */}
                <text x={lx} y={ly} textAnchor={anchor} fill="#f8fafc" fontSize="13" fontWeight="700">
                  {def.name}
                </text>
                <text
                  x={lx}
                  y={ly + 14}
                  textAnchor={anchor}
                  fill={isError ? '#fda4af' : isWarn ? '#fde68a' : '#94a3b8'}
                  fontSize="11"
                  fontFamily="monospace"
                >
                  {rt.badgeText}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
