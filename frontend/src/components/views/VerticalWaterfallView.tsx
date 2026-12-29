import { ArrowDown } from 'lucide-react';
import type { ServiceId } from '../../../../shared/types';
import { getServiceRole } from '../../i18n/translations';
import type { LiveViewProps } from './types';

/**
 * View G: Vertical Waterfall (Top-to-Bottom — Portrait Monitor, Tablet & Mobile)
 */
export function VerticalWaterfallView({
  snapshot,
  pulseNodes,
  lang,
  selectedServiceId,
  onSelectService,
}: LiveViewProps) {
  const floors: Array<{
    num: number;
    titleNl: string;
    titleEn: string;
    main: ServiceId[];
    sidecar?: ServiceId[];
  }> = [
    { num: 1, titleNl: 'Aanvraag & Regels', titleEn: 'Requests & Rules', main: ['seerr', 'episeerr'], sidecar: ['profilarr'] },
    { num: 2, titleNl: '*arr Beheer', titleEn: '*arr Managers', main: ['sonarr', 'radarr', 'lidarr'], sidecar: ['prowlarr'] },
    { num: 3, titleNl: 'Download Clients', titleEn: 'Download Clients', main: ['sabnzbd', 'qbittorrent'], sidecar: ['cleanuparr'] },
    { num: 4, titleNl: 'Nabewerking (Ondertitels)', titleEn: 'Post-Processing (Subtitles)', main: ['bazarr'] },
    { num: 5, titleNl: 'Afspelen & Lifecycle', titleEn: 'Playback & Lifecycle', main: ['plex', 'tautulli'], sidecar: ['maintainerr'] },
  ];

  const renderCard = (id: ServiceId, compact = false) => {
    const def = snapshot.definitions.find((d) => d.id === id)!;
    const rt = snapshot.runtime[id];
    const isErr = rt.errorCount > 0 || rt.status === 'offline';
    const isWarn = !isErr && rt.warningCount > 0;
    const isHot = Boolean(pulseNodes[id]) || selectedServiceId === id;

    return (
      <button
        key={id}
        onClick={() => onSelectService(id)}
        className={`text-left rounded-xl border transition ${compact ? 'px-3 py-2' : 'p-3'} ${
          isErr
            ? 'border-rose-500 bg-rose-500/15'
            : isWarn
              ? 'border-amber-400/70 bg-amber-500/10'
              : isHot
                ? 'border-sky-400 bg-sky-500/15'
                : 'border-slate-800 bg-slate-900/90 hover:border-slate-600'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: isErr ? '#f43f5e' : def.accentColor }} />
            <span className="text-xs font-bold text-slate-100 truncate">{def.name}</span>
          </div>
          <span className="text-[11px] font-mono text-slate-300 shrink-0">{rt.badgeText}</span>
        </div>
        {!compact && (
          <div className="text-[11px] text-slate-400 truncate mt-1">{getServiceRole(id, def.role, lang)}</div>
        )}
      </button>
    );
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-slate-950 p-4">
      <div className="max-w-2xl mx-auto space-y-2.5">
        {floors.map((floor, idx) => (
          <div key={floor.num} className="space-y-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-sky-400">
                  {floor.num}. {lang === 'en' ? floor.titleEn : floor.titleNl}
                </span>
                {floor.sidecar && (
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-mono">
                    + Sidecar
                  </span>
                )}
              </div>

              <div className={`grid gap-2.5 ${floor.main.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : floor.main.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                {floor.main.map((id) => renderCard(id, false))}
              </div>

              {floor.sidecar && (
                <div className="pt-2 border-t border-dashed border-slate-800 grid grid-cols-1 gap-2">
                  {floor.sidecar.map((id) => renderCard(id, true))}
                </div>
              )}
            </div>

            {idx < floors.length - 1 && (
              <div className="flex justify-center py-0.5 text-sky-500/70">
                <ArrowDown className="w-4 h-4 animate-bounce" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
