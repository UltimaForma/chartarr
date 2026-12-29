import type {
  DiagnosticCategory,
  DiagnosticIssue,
  DiagnosticSeverity,
  ServiceId,
} from '../../../shared/types.js';

export class DiagnosticsEngine {
  private issues = new Map<string, DiagnosticIssue>();
  private onChange: (issues: DiagnosticIssue[]) => void;

  constructor(onChange: (issues: DiagnosticIssue[]) => void) {
    this.onChange = onChange;
  }

  getAll(): DiagnosticIssue[] {
    return [...this.issues.values()].sort((a, b) => {
      const order: Record<DiagnosticSeverity, number> = { error: 0, warning: 1, info: 2 };
      if (order[a.severity] !== order[b.severity]) {
        return order[a.severity] - order[b.severity];
      }
      return b.detectedAt.localeCompare(a.detectedAt);
    });
  }

  getCountsForService(service: ServiceId): { errors: number; warnings: number } {
    let errors = 0;
    let warnings = 0;
    for (const issue of this.issues.values()) {
      if (issue.service !== service || !issue.active) continue;
      if (issue.severity === 'error') errors++;
      if (issue.severity === 'warning') warnings++;
    }
    return { errors, warnings };
  }

  /**
   * Replaces all issues matching a given prefix (e.g. "arr-health:sonarr:") so resolved issues disappear automatically.
   */
  syncPrefix(prefix: string, nextIssues: DiagnosticIssue[]): void {
    let changed = false;
    const nextIds = new Set(nextIssues.map((i) => i.id));

    for (const key of this.issues.keys()) {
      if (key.startsWith(prefix) && !nextIds.has(key)) {
        this.issues.delete(key);
        changed = true;
      }
    }

    for (const issue of nextIssues) {
      const existing = this.issues.get(issue.id);
      if (
        !existing ||
        existing.title !== issue.title ||
        existing.explanation !== issue.explanation ||
        existing.severity !== issue.severity
      ) {
        this.issues.set(issue.id, issue);
        changed = true;
      }
    }

    if (changed) {
      this.onChange(this.getAll());
    }
  }

  upsert(issue: DiagnosticIssue): void {
    this.issues.set(issue.id, issue);
    this.onChange(this.getAll());
  }

  clearAll(): void {
    if (this.issues.size === 0) return;
    this.issues.clear();
    this.onChange([]);
  }

  /**
   * Translates raw *arr queue statusMessages / errorMessage into plain Dutch root-cause diagnosis.
   */
  diagnoseArrQueueMessage(
    service: ServiceId,
    mediaTitle: string,
    rawMessage: string,
    serviceBaseUrl?: string
  ): DiagnosticIssue {
    const lower = rawMessage.toLowerCase();
    let category: DiagnosticCategory = 'import_blocked';
    let severity: DiagnosticSeverity = 'warning';
    let title = `Import geblokkeerd: ${mediaTitle}`;
    let explanation = `De download is klaar maar ${service} kan het bestand niet automatisch importeren.`;
    let suggestedFix = `Open Activity → Queue in ${service} en klik op het handmatige import-icoon om de exacte reden te bekijken.`;

    if (
      lower.includes('no files found are eligible') ||
      lower.includes('path does not exist') ||
      lower.includes('not a valid') ||
      lower.includes('cannot find')
    ) {
      category = 'path_mismatch';
      severity = 'error';
      title = `Docker pad-mismatch bij import`;
      explanation = `${service} zoekt het gedownloade bestand op een pad dat niet bestaat binnen de container. Dit gebeurt wanneer SABnzbd/qBittorrent een andere volume-mapping heeft dan ${service} in Dockge.`;
      suggestedFix = `Zorg dat je download client en ${service} in Dockge precies dezelfde root-map mounten (bijv. beide /mnt/pool/media:/data volgens de TRaSH-guides structuur).`;
    } else if (
      lower.includes('permission') ||
      lower.includes('access to the path') ||
      lower.includes('unauthorized') ||
      lower.includes('eacces') ||
      lower.includes('read-only')
    ) {
      category = 'permissions';
      severity = 'error';
      title = `TrueNAS permissie- / ACL-fout`;
      explanation = `${service} heeft geen schrijfrechten op de download- of mediamap op TrueNAS.`;
      suggestedFix = `Controleer of PUID/PGID (vaak 568:568 of 1000:1000) in Dockge overeenkomt met de dataset-eigenaar/ACL in TrueNAS.`;
    } else if (
      lower.includes('custom format') ||
      lower.includes('not an upgrade') ||
      lower.includes('quality') ||
      lower.includes('cutoff') ||
      lower.includes('score')
    ) {
      category = 'quality_rejected';
      severity = 'warning';
      title = `Afgewezen door Profilarr / Kwaliteitsprofiel`;
      explanation = `De binnengehaalde release voldoet niet aan je minimale Custom Format score of is geen upgrade t.o.v. het huidige bestand.`;
      suggestedFix = `Controleer het toegewezen kwaliteitsprofiel in ${service} of pas de Custom Format-scores aan in Profilarr.`;
    } else if (
      lower.includes('sample') ||
      lower.includes('executable') ||
      lower.includes('potentially dangerous') ||
      lower.includes('.lnk') ||
      lower.includes('rar') ||
      lower.includes('archive')
    ) {
      category = 'malware_blocked';
      severity = 'error';
      title = `Verdacht of onbruikbaar bestand gedetecteerd`;
      explanation = `De download bevat een sample, niet-uitgepakt archief of mogelijk schadelijk bestand (.lnk/.exe).`;
      suggestedFix = `Laat Cleanuparr deze automatisch verwijderen + blocklisten, of verwijder handmatig met 'Blocklist & Search'.`;
    } else if (
      lower.includes('unknown series') ||
      lower.includes('unable to parse') ||
      lower.includes('not a match') ||
      lower.includes('mismatch')
    ) {
      category = 'import_blocked';
      severity = 'warning';
      title = `Bestandsnaam niet herkend (${mediaTitle})`;
      explanation = `De releasenaam wijkt af van de verwachte titel of seizoen/aflevering-nummering in ${service}.`;
      suggestedFix = `Ga naar Activity → Queue in ${service} en koppel het bestand handmatig via Manual Import.`;
    }

    const slug = `${service}-${mediaTitle}-${category}`.replace(/[^a-z0-9-]/gi, '').slice(0, 72);
    return {
      id: `queue:${service}:${slug}`,
      service,
      category,
      severity,
      title,
      mediaTitle,
      explanation,
      suggestedFix,
      rawMessage,
      actionUrl: serviceBaseUrl ? `${serviceBaseUrl.replace(/\/+$/, '')}/activity/queue` : undefined,
      detectedAt: new Date().toISOString(),
      active: true,
    };
  }

  /**
   * Translates *arr / Prowlarr / Bazarr /health entries into clear Dutch diagnostics.
   */
  diagnoseHealthItem(
    service: ServiceId,
    sourceName: string,
    type: string,
    message: string,
    serviceBaseUrl?: string
  ): DiagnosticIssue {
    const lower = message.toLowerCase();
    const severity: DiagnosticSeverity = type.toLowerCase() === 'error' ? 'error' : 'warning';
    let category: DiagnosticCategory = 'service_health';
    let title = `${service}: Health waarschuwing`;
    let explanation = message;
    let suggestedFix = `Open System → Status in ${service} voor meer details.`;

    if (lower.includes('indexer') || lower.includes('429') || lower.includes('rate limit') || lower.includes('rss')) {
      category = 'indexer_error';
      title = `Indexer probleem / Rate-limit (${service})`;
      explanation = `Een of meer indexers reageren niet of hebben hun API-limiet bereikt: "${message}".`;
      suggestedFix = `Controleer de indexer-status en API-limieten in Prowlarr. Tijdelijke rate-limits herstellen meestal binnen enkele uren.`;
    } else if (lower.includes('download client') || lower.includes('sabnzbd') || lower.includes('qbittorrent')) {
      category = 'connection_error';
      title = `Download client niet bereikbaar vanuit ${service}`;
      explanation = `${service} kan geen verbinding maken met SABnzbd of qBittorrent.`;
      suggestedFix = `Controleer of alle containers in hetzelfde Dockge Docker-netwerk zitten en of de API-key/login nog klopt.`;
    } else if (lower.includes('root folder') || lower.includes('missing root')) {
      category = 'path_mismatch';
      title = `Ontbrekende mediamap in ${service}`;
      explanation = `Een ingestelde root-folder is niet bereikbaar of heeft geen schrijfrechten op TrueNAS.`;
      suggestedFix = `Controleer de volume-mounts van ${service} in Dockge en de TrueNAS dataset-permissies.`;
    } else if (lower.includes('disk space') || lower.includes('free space')) {
      category = 'service_health';
      title = `Schijfruimte bijna vol (${service})`;
      explanation = `De doel-dataset op TrueNAS heeft nog weinig vrije ruimte waardoor downloads of imports kunnen mislukken.`;
      suggestedFix = `Controleer je Maintainerr- en Episeerr-opruimregels of maak ruimte vrij op je TrueNAS pool.`;
    } else if (service === 'bazarr' && (lower.includes('provider') || lower.includes('throttl') || lower.includes('subtitle'))) {
      category = 'subtitle_error';
      title = `Ondertitel-provider probleem in Bazarr`;
      explanation = `Bazarr kan tijdelijk geen ondertitels ophalen bij een provider: "${message}".`;
      suggestedFix = `Controleer je inloggegevens of dagelijkse limiet bij de ondertitel-provider in Bazarr Settings → Providers.`;
    }

    const idKey = `${sourceName}-${message}`.replace(/[^a-z0-9]/gi, '').slice(0, 64);
    return {
      id: `health:${service}:${idKey}`,
      service,
      category,
      severity,
      title,
      explanation,
      suggestedFix,
      rawMessage: message,
      actionUrl: serviceBaseUrl ? `${serviceBaseUrl.replace(/\/+$/, '')}/system/status` : undefined,
      detectedAt: new Date().toISOString(),
      active: true,
    };
  }

  /**
   * Translates SABnzbd failure messages into Dutch diagnostics.
   */
  diagnoseSabnzbdFailure(
    mediaTitle: string,
    failMessage: string,
    serviceBaseUrl?: string
  ): DiagnosticIssue {
    const lower = failMessage.toLowerCase();
    let title = `Usenet download mislukt`;
    let explanation = `SABnzbd kon "${mediaTitle}" niet voltooien.`;
    let suggestedFix = `Sonarr/Radarr zet deze release normaal gesproken op de blocklist en zoekt automatisch een andere NZB.`;

    if (lower.includes('missing') || lower.includes('out of your server') || lower.includes('dmca') || lower.includes('incomplete')) {
      title = `Usenet artikelen ontbreken (DMCA / Retentie)`;
      explanation = `De NZB is incompleet op je Usenet-provider (vaak door een DMCA/NTD takedown of retentielimiet).`;
      suggestedFix = `Overweeg een tweede Usenet-backbone (block account) of laat *arr automatisch een alternatieve release/torrent kiezen.`;
    } else if (lower.includes('password') || lower.includes('encrypted')) {
      title = `Beveiligd met wachtwoord (nep-release)`;
      explanation = `Het gedownloade archief is versleuteld met een wachtwoord en kan niet uitgepakt worden.`;
      suggestedFix = `Zet in SABnzbd "Action when encrypted RAR is downloaded" op Abort zodat *arr direct een nieuwe release zoekt.`;
    } else if (lower.includes('par2') || lower.includes('repair') || lower.includes('unpack')) {
      title = `Uitpakken of PAR2-herstel mislukt`;
      explanation = `De bestanden waren te beschadigd voor reparatie of de schijf liep vol tijdens het uitpakken.`;
      suggestedFix = `Controleer vrije schijfruimte op je incomplete/complete map op TrueNAS.`;
    }

    const slug = mediaTitle.replace(/[^a-z0-9]/gi, '').slice(0, 48);
    return {
      id: `sab-fail:${slug}`,
      service: 'sabnzbd',
      category: 'download_failed',
      severity: 'error',
      title,
      mediaTitle,
      explanation,
      suggestedFix,
      rawMessage: failMessage,
      actionUrl: serviceBaseUrl,
      detectedAt: new Date().toISOString(),
      active: true,
    };
  }
}
