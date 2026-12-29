import type { DiagnosticIssue, Lang, ServiceId, ServiceRuntimeState } from '../../../shared/types.js';
import { CorrelationEngine } from './correlationEngine.js';
import { DiagnosticsEngine } from './diagnosticsEngine.js';

interface DemoStep {
  source: ServiceId;
  target: ServiceId;
  eventType: string;
  titleNl: string;
  titleEn: string;
  detailsNl: string;
  detailsEn: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  progress: number;
  badgeSourceNl?: string;
  badgeSourceEn?: string;
  badgeTargetNl?: string;
  badgeTargetEn?: string;
  delayMs: number;
}

interface DemoScenario {
  mediaTitleNl: string;
  mediaTitleEn: string;
  mediaType: 'movie' | 'episode' | 'album';
  traceKey: string;
  steps: DemoStep[];
}

const DEMO_SCENARIOS: DemoScenario[] = [
  {
    mediaTitleNl: 'Dune: Part Two (2024)',
    mediaTitleEn: 'Dune: Part Two (2024)',
    mediaType: 'movie',
    traceKey: 'demo:dune-part-two',
    steps: [
      {
        source: 'seerr',
        target: 'radarr',
        eventType: 'MEDIA_APPROVED',
        titleNl: 'Filmaanvraag goedgekeurd in Seerr',
        titleEn: 'Movie request approved in Seerr',
        detailsNl: 'Aangevraagd door Frank — direct doorgestuurd naar Radarr.',
        detailsEn: 'Requested by Frank — forwarded directly to Radarr.',
        severity: 'info',
        progress: 12,
        badgeSourceNl: '1 nieuw',
        badgeSourceEn: '1 new',
        badgeTargetNl: 'Toegevoegd',
        badgeTargetEn: 'Added',
        delayMs: 1800,
      },
      {
        source: 'profilarr',
        target: 'radarr',
        eventType: 'PROFILE_SYNCED',
        titleNl: 'Profilarr 4K Remux profiel toegepast',
        titleEn: 'Profilarr 4K Remux profile applied',
        detailsNl: 'Custom Formats (HDR10+, TrueHD Atmos) gesynct — score vereist: +100.',
        detailsEn: 'Custom Formats (HDR10+, TrueHD Atmos) synced — min score: +100.',
        severity: 'info',
        progress: 22,
        badgeSourceNl: 'Synced ✓',
        badgeSourceEn: 'Synced ✓',
        badgeTargetNl: '4K Profiel',
        badgeTargetEn: '4K Profile',
        delayMs: 1600,
      },
      {
        source: 'radarr',
        target: 'prowlarr',
        eventType: 'INDEXER_QUERY',
        titleNl: 'Zoeken op 12 indexers via Prowlarr',
        titleEn: 'Searching 12 indexers via Prowlarr',
        detailsNl: 'Beste match: Dune.Part.Two.2024.2160p.REMUX (CF Score: +1850).',
        detailsEn: 'Best match: Dune.Part.Two.2024.2160p.REMUX (CF Score: +1850).',
        severity: 'info',
        progress: 35,
        badgeSourceNl: 'Zoeken...',
        badgeSourceEn: 'Searching...',
        badgeTargetNl: '14 hits',
        badgeTargetEn: '14 hits',
        delayMs: 1700,
      },
      {
        source: 'radarr',
        target: 'sabnzbd',
        eventType: 'GRAB',
        titleNl: 'NZB gestart in SABnzbd',
        titleEn: 'NZB started in SABnzbd',
        detailsNl: 'Downloaden op 96 MB/s — 64 GB — ETA 11 min.',
        detailsEn: 'Downloading at 96 MB/s — 64 GB — ETA 11 min.',
        severity: 'info',
        progress: 62,
        badgeSourceNl: 'Wachtrij: 1',
        badgeSourceEn: 'Queue: 1',
        badgeTargetNl: '96 MB/s • 64%',
        badgeTargetEn: '96 MB/s • 64%',
        delayMs: 2200,
      },
      {
        source: 'sabnzbd',
        target: 'bazarr',
        eventType: 'IMPORT_COMPLETE',
        titleNl: 'Geïmporteerd → Bazarr haalt ondertitels',
        titleEn: 'Imported → Bazarr fetching subtitles',
        detailsNl: 'Radarr hardlink naar /data/media/movies voltooid; Bazarr synct NL/EN .srt.',
        detailsEn: 'Radarr hardlink to /data/media/movies complete; Bazarr syncing NL/EN .srt.',
        severity: 'info',
        progress: 86,
        badgeSourceNl: 'Uitgepakt ✓',
        badgeSourceEn: 'Unpacked ✓',
        badgeTargetNl: 'Subs ✓',
        badgeTargetEn: 'Subs ✓',
        delayMs: 1800,
      },
      {
        source: 'bazarr',
        target: 'plex',
        eventType: 'LIBRARY_NEW',
        titleNl: 'Beschikbaar in Plex',
        titleEn: 'Available in Plex',
        detailsNl: 'Plex bibliotheekscan afgerond — direct klaar om te streamen.',
        detailsEn: 'Plex library scan complete — ready to stream immediately.',
        severity: 'success',
        progress: 96,
        badgeSourceNl: 'Gesynct',
        badgeSourceEn: 'Synced',
        badgeTargetNl: 'Nieuw item!',
        badgeTargetEn: 'New item!',
        delayMs: 1600,
      },
      {
        source: 'plex',
        target: 'tautulli',
        eventType: 'RECENTLY_ADDED',
        titleNl: 'Gelogd in Tautulli & Seerr bijgewerkt',
        titleEn: 'Logged in Tautulli & Seerr updated',
        detailsNl: 'Status in Seerr op Beschikbaar gezet.',
        detailsEn: 'Request status marked Available in Seerr.',
        severity: 'success',
        progress: 100,
        badgeSourceNl: '2 streams',
        badgeSourceEn: '2 streams',
        badgeTargetNl: 'Gelogd ✓',
        badgeTargetEn: 'Logged ✓',
        delayMs: 2600,
      },
    ],
  },
  {
    mediaTitleNl: 'Severance S02E04',
    mediaTitleEn: 'Severance S02E04',
    mediaType: 'episode',
    traceKey: 'demo:severance-s02e04',
    steps: [
      {
        source: 'plex',
        target: 'tautulli',
        eventType: 'WATCHED',
        titleNl: 'S02E03 afgekeken op Plex (95%)',
        titleEn: 'S02E03 finished on Plex (95%)',
        detailsNl: 'Tautulli detecteert scrobble van huiskamer-TV.',
        detailsEn: 'Tautulli detected watch scrobble on Living Room TV.',
        severity: 'info',
        progress: 10,
        badgeSourceNl: 'Afgekeken',
        badgeSourceEn: 'Watched',
        badgeTargetNl: 'Webhook →',
        badgeTargetEn: 'Webhook →',
        delayMs: 1700,
      },
      {
        source: 'tautulli',
        target: 'episeerr',
        eventType: 'EPISEERR_RULE',
        titleNl: 'Tautulli triggert Episeerr regel',
        titleEn: 'Tautulli triggers Episeerr rule',
        detailsNl: 'Regel "Keep 1 ahead, remove watched after 24h" geactiveerd.',
        detailsEn: 'Rule "Keep 1 ahead, remove watched after 24h" triggered.',
        severity: 'info',
        progress: 24,
        badgeSourceNl: 'Verstuurd',
        badgeSourceEn: 'Sent',
        badgeTargetNl: '+1 vooruit',
        badgeTargetEn: '+1 ahead',
        delayMs: 1800,
      },
      {
        source: 'episeerr',
        target: 'sonarr',
        eventType: 'MONITOR_NEXT',
        titleNl: 'Episeerr zet S02E04 op Monitored in Sonarr',
        titleEn: 'Episeerr monitors S02E04 in Sonarr',
        detailsNl: 'Sonarr start direct een automatische zoekopdracht.',
        detailsEn: 'Sonarr immediately starts an automatic search.',
        severity: 'info',
        progress: 38,
        badgeSourceNl: 'Regel OK',
        badgeSourceEn: 'Rule OK',
        badgeTargetNl: 'Zoekt S02E04',
        badgeTargetEn: 'Search S02E04',
        delayMs: 1600,
      },
      {
        source: 'sonarr',
        target: 'prowlarr',
        eventType: 'INDEXER_QUERY',
        titleNl: 'Prowlarr vindt WEB-DL 2160p release',
        titleEn: 'Prowlarr finds WEB-DL 2160p release',
        detailsNl: 'Gevonden via Usenet indexer in 310 ms.',
        detailsEn: 'Found via Usenet indexer in 310 ms.',
        severity: 'info',
        progress: 50,
        badgeSourceNl: 'Grabbed',
        badgeSourceEn: 'Grabbed',
        badgeTargetNl: '8 hits',
        badgeTargetEn: '8 hits',
        delayMs: 1500,
      },
      {
        source: 'sonarr',
        target: 'sabnzbd',
        eventType: 'DOWNLOADING',
        titleNl: 'SABnzbd downloadt S02E04 (2.8 GB)',
        titleEn: 'SABnzbd downloading S02E04 (2.8 GB)',
        detailsNl: 'Voltooid in 29 seconden — uitpakken OK.',
        detailsEn: 'Completed in 29 seconds — unpack OK.',
        severity: 'info',
        progress: 76,
        badgeSourceNl: 'Wachtrij: 1',
        badgeSourceEn: 'Queue: 1',
        badgeTargetNl: '88 MB/s',
        badgeTargetEn: '88 MB/s',
        delayMs: 1900,
      },
      {
        source: 'sabnzbd',
        target: 'bazarr',
        eventType: 'SUBTITLE_DOWNLOADED',
        titleNl: 'Bazarr downloadt ondertiteling',
        titleEn: 'Bazarr downloaded subtitles',
        detailsNl: 'Match score 98% via OpenSubtitles.',
        detailsEn: '98% match score via OpenSubtitles.',
        severity: 'info',
        progress: 90,
        badgeSourceNl: 'Import OK',
        badgeSourceEn: 'Import OK',
        badgeTargetNl: 'NL/EN .srt ✓',
        badgeTargetEn: 'EN/NL .srt ✓',
        delayMs: 1500,
      },
      {
        source: 'bazarr',
        target: 'plex',
        eventType: 'LIBRARY_NEW',
        titleNl: 'S02E04 staat klaar in Plex!',
        titleEn: 'S02E04 is ready in Plex!',
        detailsNl: 'Klaar om direct door te kijken.',
        detailsEn: 'Ready for next-episode playback.',
        severity: 'success',
        progress: 100,
        badgeSourceNl: 'Klaar',
        badgeSourceEn: 'Ready',
        badgeTargetNl: 'S02E04 ✓',
        badgeTargetEn: 'S02E04 ✓',
        delayMs: 2500,
      },
    ],
  },
  {
    mediaTitleNl: 'The Matrix (1999)',
    mediaTitleEn: 'The Matrix (1999)',
    mediaType: 'movie',
    traceKey: 'demo:the-matrix-recovery',
    steps: [
      {
        source: 'radarr',
        target: 'qbittorrent',
        eventType: 'TORRENT_STALLED',
        titleNl: 'Torrent blijft hangen in qBittorrent',
        titleEn: 'Torrent stalled in qBittorrent',
        detailsNl: '0 seeders + verdacht .lnk bestand gedetecteerd in payload.',
        detailsEn: '0 seeders + suspicious .lnk file detected in payload.',
        severity: 'warning',
        progress: 40,
        badgeSourceNl: 'Wachtrij: 1',
        badgeSourceEn: 'Queue: 1',
        badgeTargetNl: 'Stalled / .lnk!',
        badgeTargetEn: 'Stalled / .lnk!',
        delayMs: 1900,
      },
      {
        source: 'qbittorrent',
        target: 'cleanuparr',
        eventType: 'MALWARE_BLOCKED',
        titleNl: 'Cleanuparr verwijdert defecte torrent!',
        titleEn: 'Cleanuparr removed bad torrent!',
        detailsNl: 'Strike 3/3 bereikt + verdachte extensie (.lnk) automatisch verwijderd.',
        detailsEn: 'Strike 3/3 reached + suspicious extension (.lnk) auto-removed.',
        severity: 'warning',
        progress: 50,
        badgeSourceNl: 'Opgeruimd',
        badgeSourceEn: 'Cleaned',
        badgeTargetNl: 'Geblokkeerd!',
        badgeTargetEn: 'Blocked!',
        delayMs: 1900,
      },
      {
        source: 'cleanuparr',
        target: 'radarr',
        eventType: 'BLOCKLIST_RESEARCH',
        titleNl: 'Cleanuparr laat Radarr direct opnieuw zoeken',
        titleEn: 'Cleanuparr triggers Radarr re-search',
        detailsNl: 'Oude release op blocklist gezet — nieuwe zoekactie gestart.',
        detailsEn: 'Old release blocklisted — automatic search triggered.',
        severity: 'warning',
        progress: 58,
        badgeSourceNl: 'Herzoek ✓',
        badgeSourceEn: 'Re-search ✓',
        badgeTargetNl: 'Herzoeken...',
        badgeTargetEn: 'Searching...',
        delayMs: 1700,
      },
      {
        source: 'radarr',
        target: 'sabnzbd',
        eventType: 'FALLBACK_NZB',
        titleNl: 'Fallback Usenet-release via SABnzbd',
        titleEn: 'Fallback Usenet release via SABnzbd',
        detailsNl: 'Schone BluRay Remux binnengehaald zonder fouten.',
        detailsEn: 'Clean BluRay Remux downloaded with zero errors.',
        severity: 'info',
        progress: 82,
        badgeSourceNl: 'Fallback OK',
        badgeSourceEn: 'Fallback OK',
        badgeTargetNl: '100% klaar',
        badgeTargetEn: '100% done',
        delayMs: 1900,
      },
      {
        source: 'sabnzbd',
        target: 'bazarr',
        eventType: 'SUBTITLE_DOWNLOADED',
        titleNl: 'Geïmporteerd & ondertitels toegevoegd',
        titleEn: 'Imported & subtitles added',
        detailsNl: 'NL + EN ondertiteling gevonden en gesynct.',
        detailsEn: 'EN + NL subtitles downloaded and synced.',
        severity: 'info',
        progress: 92,
        badgeSourceNl: 'Import OK',
        badgeSourceEn: 'Import OK',
        badgeTargetNl: 'Subs OK',
        badgeTargetEn: 'Subs OK',
        delayMs: 1500,
      },
      {
        source: 'bazarr',
        target: 'plex',
        eventType: 'LIBRARY_NEW',
        titleNl: 'Herstelde film beschikbaar in Plex',
        titleEn: 'Recovered movie available in Plex',
        detailsNl: 'Volledig automatisch opgelost zonder handmatige actie.',
        detailsEn: 'Automatically recovered with zero manual intervention.',
        severity: 'success',
        progress: 100,
        badgeSourceNl: 'Klaar',
        badgeSourceEn: 'Done',
        badgeTargetNl: 'Beschikbaar ✓',
        badgeTargetEn: 'Available ✓',
        delayMs: 2400,
      },
    ],
  },
  {
    mediaTitleNl: 'Daft Punk — Random Access Memories (FLAC)',
    mediaTitleEn: 'Daft Punk — Random Access Memories (FLAC)',
    mediaType: 'album',
    traceKey: 'demo:daft-punk-ram',
    steps: [
      {
        source: 'lidarr',
        target: 'prowlarr',
        eventType: 'INDEXER_QUERY',
        titleNl: 'Lidarr zoekt FLAC 24-bit album',
        titleEn: 'Lidarr searching FLAC 24-bit album',
        detailsNl: 'Prowlarr vindt lossless Usenet-release.',
        detailsEn: 'Prowlarr matched lossless Usenet release.',
        severity: 'info',
        progress: 30,
        badgeSourceNl: 'Zoeken...',
        badgeSourceEn: 'Searching...',
        badgeTargetNl: 'FLAC hit',
        badgeTargetEn: 'FLAC hit',
        delayMs: 1600,
      },
      {
        source: 'lidarr',
        target: 'sabnzbd',
        eventType: 'GRAB',
        titleNl: 'Album downloaden via SABnzbd',
        titleEn: 'Downloading album via SABnzbd',
        detailsNl: '1.1 GB FLAC archief binnengehaald.',
        detailsEn: '1.1 GB FLAC archive downloaded.',
        severity: 'info',
        progress: 70,
        badgeSourceNl: 'Grabbed',
        badgeSourceEn: 'Grabbed',
        badgeTargetNl: '100% FLAC',
        badgeTargetEn: '100% FLAC',
        delayMs: 1800,
      },
      {
        source: 'lidarr',
        target: 'plex',
        eventType: 'RELEASE_IMPORT',
        titleNl: 'Lidarr tagt tracks & importeert naar Plex',
        titleEn: 'Lidarr tags tracks & imports to Plex',
        detailsNl: 'MusicBrainz tags toegepast — direct afspeelbaar in Plexamp.',
        detailsEn: 'MusicBrainz tags applied — ready to play in Plexamp.',
        severity: 'success',
        progress: 100,
        badgeSourceNl: 'Getagt ✓',
        badgeSourceEn: 'Tagged ✓',
        badgeTargetNl: 'Muziek +1',
        badgeTargetEn: 'Music +1',
        delayMs: 2300,
      },
    ],
  },
  {
    mediaTitleNl: 'Oude films (> 90 dagen onbekeken)',
    mediaTitleEn: 'Old movies (> 90 days unwatched)',
    mediaType: 'movie',
    traceKey: 'demo:maintainerr-cleanup',
    steps: [
      {
        source: 'tautulli',
        target: 'maintainerr',
        eventType: 'WATCH_CHECK',
        titleNl: 'Maintainerr checkt Tautulli kijkhistorie',
        titleEn: 'Maintainerr checks Tautulli watch history',
        detailsNl: '2 films al > 90 dagen onbekeken in collectie "Binnenkort weg".',
        detailsEn: '2 movies unwatched > 90 days in "Leaving Soon" collection.',
        severity: 'info',
        progress: 35,
        badgeSourceNl: '0 views',
        badgeSourceEn: '0 views',
        badgeTargetNl: '2 verlopen',
        badgeTargetEn: '2 expired',
        delayMs: 1700,
      },
      {
        source: 'maintainerr',
        target: 'radarr',
        eventType: 'MEDIA_REMOVED',
        titleNl: 'Maintainerr ruimt 38 GB op via Radarr',
        titleEn: 'Maintainerr freed 38 GB via Radarr',
        detailsNl: 'Bestanden verwijderd en ge-unmonitord — 38 GB vrij op TrueNAS.',
        detailsEn: 'Files removed and unmonitored — 38 GB reclaimed on TrueNAS.',
        severity: 'warning',
        progress: 75,
        badgeSourceNl: '38 GB vrij',
        badgeSourceEn: '38 GB freed',
        badgeTargetNl: 'Opgeruimd',
        badgeTargetEn: 'Cleaned',
        delayMs: 1800,
      },
      {
        source: 'maintainerr',
        target: 'seerr',
        eventType: 'REQUEST_RESET',
        titleNl: 'Aanvraagstatus gereset in Seerr',
        titleEn: 'Request status reset in Seerr',
        detailsNl: 'Films kunnen indien gewenst later opnieuw worden aangevraagd.',
        detailsEn: 'Movies can be requested again later if desired.',
        severity: 'success',
        progress: 100,
        badgeSourceNl: 'Regels OK',
        badgeSourceEn: 'Rules OK',
        badgeTargetNl: 'Status reset',
        badgeTargetEn: 'Status reset',
        delayMs: 2500,
      },
    ],
  },
];

export class DemoSimulator {
  private timer: NodeJS.Timeout | null = null;
  private scenarioIdx = 0;
  private stepIdx = 0;
  private running = false;
  private lang: Lang = 'nl';

  constructor(
    private correlation: CorrelationEngine,
    private diagnostics: DiagnosticsEngine,
    private onRuntimeUpdate: (id: ServiceId, patch: Partial<ServiceRuntimeState>) => void
  ) {}

  setLang(lang: Lang): void {
    this.lang = lang;
    if (this.running) {
      this.seedDemoDiagnostics();
      this.seedInitialRuntime();
    }
  }

  start(lang: Lang = this.lang): void {
    this.lang = lang;
    if (this.running) return;
    this.running = true;
    this.seedDemoDiagnostics();
    this.seedInitialRuntime();
    this.scheduleNext(600);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.diagnostics.syncPrefix('demo:', []);
  }

  private seedInitialRuntime(): void {
    const en = this.lang === 'en';
    const defaults: Record<ServiceId, { badge: string; sub: string; status: ServiceRuntimeState['status'] }> = {
      seerr: { badge: 'Online', sub: en ? '3 requests' : '3 aanvragen', status: 'online' },
      episeerr: { badge: en ? 'Rules active' : 'Regels actief', sub: en ? '14 shows' : '14 series', status: 'online' },
      profilarr: { badge: 'Synced ✓', sub: 'TRaSH 4K/1080p', status: 'online' },
      sonarr: { badge: en ? 'Queue: 1' : 'Wachtrij: 1', sub: 'SignalR live', status: 'warning' },
      radarr: { badge: en ? 'Queue: 1' : 'Wachtrij: 1', sub: 'SignalR live', status: 'online' },
      lidarr: { badge: en ? 'Queue: 0' : 'Wachtrij: 0', sub: 'SignalR live', status: 'online' },
      prowlarr: { badge: '11/12 OK', sub: '1 rate-limit', status: 'warning' },
      sabnzbd: { badge: '92 MB/s', sub: en ? '1 active' : '1 actief', status: 'active' },
      qbittorrent: { badge: '1 stalled', sub: '4 seeding', status: 'warning' },
      cleanuparr: { badge: en ? 'Guarding' : 'Bewaking aan', sub: en ? '2 actions/24h' : '2 ingrepen/24u', status: 'online' },
      bazarr: { badge: en ? 'EN / NL' : 'NL / EN', sub: 'Socket.IO live', status: 'online' },
      plex: { badge: '2 streams', sub: 'Direct Play', status: 'active' },
      tautulli: { badge: en ? 'Active' : 'Actief', sub: 'Webhook OK', status: 'online' },
      maintainerr: { badge: en ? 'Rules OK' : 'Regels OK', sub: en ? '2 in collection' : '2 in collectie', status: 'online' },
    };

    (Object.keys(defaults) as ServiceId[]).forEach((id) => {
      const d = defaults[id];
      const counts = this.diagnostics.getCountsForService(id);
      this.onRuntimeUpdate(id, {
        status: counts.errors > 0 ? 'error' : counts.warnings > 0 ? 'warning' : d.status,
        badgeText: d.badge,
        subText: d.sub,
        latencyMs: 8 + Math.floor(Math.random() * 24),
        lastChecked: new Date().toISOString(),
        errorCount: counts.errors,
        warningCount: counts.warnings,
      });
    });
  }

  private seedDemoDiagnostics(): void {
    const now = new Date().toISOString();
    const en = this.lang === 'en';
    const demoIssues: DiagnosticIssue[] = [
      {
        id: 'demo:sonarr-path-mismatch',
        service: 'sonarr',
        category: 'path_mismatch',
        severity: 'error',
        title: en ? 'Docker path mismatch during import (Demo)' : 'Docker pad-mismatch bij import (Voorbeeld)',
        mediaTitle: 'Andor S02E01',
        explanation: en
          ? 'Sonarr is looking for the file in /downloads/complete while qBittorrent saves to /data/torrents. As a result, the episode stays stuck in the queue.'
          : 'Sonarr zoekt het bestand in /downloads/complete maar qBittorrent slaat op in /data/torrents. Hierdoor blijft de aflevering in de wachtrij hangen.',
        suggestedFix: en
          ? 'Mount the exact same TrueNAS dataset path as /data on both Sonarr and qBittorrent in Dockge (e.g. /mnt/pool/media:/data).'
          : 'Mount in Dockge bij zowel Sonarr als qBittorrent exact dezelfde TrueNAS-map als /data (bijv. /mnt/pool/media:/data).',
        rawMessage: 'No files found are eligible for import in /downloads/complete/Andor.S02E01',
        detectedAt: now,
        active: true,
      },
      {
        id: 'demo:prowlarr-ratelimit',
        service: 'prowlarr',
        category: 'indexer_error',
        severity: 'warning',
        title: en ? 'Indexer rate limit reached (HTTP 429)' : 'Indexer rate-limit bereikt (HTTP 429)',
        explanation: en
          ? 'Indexer NZBgeek temporarily hit its daily API limit and has been paused by Prowlarr for 30 minutes.'
          : 'Indexer NZBgeek heeft tijdelijk de dagelijkse API-limiet bereikt en is door Prowlarr 30 minuten gepauzeerd.',
        suggestedFix: en
          ? 'No action required — Prowlarr re-enables the indexer automatically. Lower your RSS sync frequency if this occurs often.'
          : 'Geen directe actie vereist — Prowlarr schakelt de indexer automatisch weer in. Verlaag eventueel het RSS-interval als dit vaak voorkomt.',
        rawMessage: 'Indexer NZBgeek disabled due to HTTP 429 Too Many Requests',
        detectedAt: now,
        active: true,
      },
      {
        id: 'demo:qbit-stalled',
        service: 'qbittorrent',
        category: 'stalled_torrent',
        severity: 'warning',
        title: en
          ? 'Torrent stalled (0 seeders) — Cleanuparr Strike 2/3'
          : 'Torrent vastgelopen (0 seeders) — Cleanuparr Strike 2/3',
        mediaTitle: 'The Matrix (1999)',
        explanation: en
          ? 'This torrent has had zero active seeders for 45 minutes. Cleanuparr logged strike 2/3 and will purge it at strike 3 so Radarr grabs another release.'
          : 'Deze torrent heeft al 45 minuten geen actieve seeders. Cleanuparr heeft strike 2/3 geregistreerd en verwijdert hem bij strike 3 waarna Radarr een nieuwe kiest.',
        suggestedFix: en
          ? 'Let Cleanuparr clean it up automatically, or trigger a manual re-search in Radarr.'
          : 'Laat Cleanuparr het automatisch oplossen, of forceer een herzoekopdracht in Radarr.',
        rawMessage: 'State: stalledDL (0 seeds, 0 B/s) — Cleanuparr strike 2/3',
        detectedAt: now,
        active: true,
      },
    ];

    this.diagnostics.syncPrefix('demo:', demoIssues);
  }

  private scheduleNext(delay: number): void {
    if (!this.running) return;
    this.timer = setTimeout(() => {
      this.tick();
    }, delay);
  }

  private tick(): void {
    if (!this.running) return;
    const en = this.lang === 'en';
    const scenario = DEMO_SCENARIOS[this.scenarioIdx];
    const step = scenario.steps[this.stepIdx];

    this.correlation.emit({
      source: step.source,
      target: step.target,
      eventType: step.eventType,
      title: en ? step.titleEn : step.titleNl,
      mediaTitle: en ? scenario.mediaTitleEn : scenario.mediaTitleNl,
      mediaType: scenario.mediaType,
      traceKey: scenario.traceKey,
      severity: step.severity,
      details: en ? step.detailsEn : step.detailsNl,
      progress: step.progress,
    });

    const srcCounts = this.diagnostics.getCountsForService(step.source);
    const tgtCounts = this.diagnostics.getCountsForService(step.target);

    this.onRuntimeUpdate(step.source, {
      status: srcCounts.errors > 0 ? 'error' : step.severity === 'warning' ? 'warning' : 'active',
      badgeText: (en ? step.badgeSourceEn : step.badgeSourceNl) || (en ? 'Active' : 'Actief'),
      lastEventAt: new Date().toISOString(),
      errorCount: srcCounts.errors,
      warningCount: srcCounts.warnings,
    });

    this.onRuntimeUpdate(step.target, {
      status: tgtCounts.errors > 0 ? 'error' : step.severity === 'warning' ? 'warning' : 'active',
      badgeText: (en ? step.badgeTargetEn : step.badgeTargetNl) || (en ? 'Received' : 'Ontvangen'),
      lastEventAt: new Date().toISOString(),
      errorCount: tgtCounts.errors,
      warningCount: tgtCounts.warnings,
    });

    this.stepIdx++;
    if (this.stepIdx >= scenario.steps.length) {
      this.stepIdx = 0;
      this.scenarioIdx = (this.scenarioIdx + 1) % DEMO_SCENARIOS.length;
    }

    this.scheduleNext(step.delayMs);
  }
}
