import type { FastifyInstance } from 'fastify';
import type { ServiceId } from '../../../shared/types.js';
import { CollectorManager } from '../collectors/collectorManager.js';
import { SERVICE_MAP } from '../services/catalog.js';

export function registerWebhookRoutes(app: FastifyInstance, manager: CollectorManager): void {
  app.post<{ Params: { service: string }; Body: Record<string, unknown> }>(
    '/api/webhooks/:service',
    async (req, reply) => {
      const serviceParam = req.params.service.toLowerCase() as ServiceId;
      if (!SERVICE_MAP[serviceParam]) {
        return reply.status(400).send({ error: `Onbekende service: ${req.params.service}` });
      }

      const body = (req.body || {}) as Record<string, unknown>;

      // 1. Seerr (Jellyseerr / Overseerr)
      if (serviceParam === 'seerr') {
        const notifType = String(body.notification_type || body.event || 'MEDIA_REQUEST');
        const subject = String(body.subject || 'Media aanvraag');
        const media = (body.media || {}) as Record<string, unknown>;
        const isMovie = String(media.media_type || '').toLowerCase() === 'movie';
        const target: ServiceId = isMovie ? 'radarr' : 'sonarr';
        const isAvailable = notifType.toLowerCase().includes('available');

        manager.correlation.emit({
          source: 'seerr',
          target: isAvailable ? undefined : target,
          eventType: notifType,
          title: isAvailable ? 'Aanvraag nu beschikbaar in Seerr' : `Seerr aanvraag → ${target}`,
          mediaTitle: subject,
          mediaType: isMovie ? 'movie' : 'episode',
          traceKey: media.tmdbId ? `tmdb:${media.tmdbId}` : undefined,
          severity: isAvailable ? 'success' : 'info',
          details: body.message ? String(body.message) : undefined,
          progress: isAvailable ? 100 : 12,
        });
      }

      // 2. Sonarr / Radarr / Lidarr / Prowlarr
      else if (
        serviceParam === 'sonarr' ||
        serviceParam === 'radarr' ||
        serviceParam === 'lidarr' ||
        serviceParam === 'prowlarr'
      ) {
        const eventType = String(body.eventType || 'Event');
        const evLower = eventType.toLowerCase();
        const movie = body.movie as { title?: string; tmdbId?: number } | undefined;
        const series = body.series as { title?: string; tvdbId?: number } | undefined;
        const artist = body.artist as { name?: string } | undefined;
        const release = body.release as { releaseTitle?: string; indexer?: string; quality?: string } | undefined;
        const dlClient = String(body.downloadClient || '').toLowerCase();

        const mediaTitle =
          movie?.title || series?.title || artist?.name || release?.releaseTitle || `${serviceParam} event`;
        const mediaType =
          serviceParam === 'radarr' ? 'movie' : serviceParam === 'lidarr' ? 'album' : 'episode';
        const traceKey = movie?.tmdbId
          ? `tmdb:${movie.tmdbId}`
          : series?.tvdbId
            ? `tvdb:${series.tvdbId}`
            : undefined;

        if (evLower === 'grab') {
          const dlTarget: ServiceId =
            dlClient.includes('qbit') || dlClient.includes('torrent') ? 'qbittorrent' : 'sabnzbd';
          manager.correlation.emit({
            source: serviceParam,
            target: dlTarget,
            eventType: 'GRAB',
            title: `${serviceParam} start download via ${dlTarget}`,
            mediaTitle,
            mediaType,
            traceKey,
            severity: 'info',
            details: release?.indexer ? `Indexer: ${release.indexer} • ${release.quality || ''}` : undefined,
            progress: 45,
          });
        } else if (evLower === 'download' || evLower === 'importcomplete' || evLower === 'releaseimport') {
          const nextTarget: ServiceId = serviceParam === 'lidarr' ? 'plex' : 'bazarr';
          manager.correlation.emit({
            source: serviceParam === 'lidarr' ? 'lidarr' : 'sabnzbd',
            target: nextTarget,
            eventType: 'IMPORT_COMPLETE',
            title: `${serviceParam} import voltooid`,
            mediaTitle,
            mediaType,
            traceKey,
            severity: 'success',
            progress: serviceParam === 'lidarr' ? 95 : 82,
          });
        } else if (evLower === 'health' || evLower === 'healthissue') {
          const msg = String(body.message || 'Health waarschuwing');
          manager.diagnostics.upsert(
            manager.diagnostics.diagnoseHealthItem(
              serviceParam,
              'WebhookHealth',
              String(body.level || 'warning'),
              msg
            )
          );
          manager.correlation.emit({
            source: serviceParam,
            eventType: 'HEALTH_ISSUE',
            title: `Health waarschuwing in ${serviceParam}`,
            severity: 'warning',
            details: msg,
          });
        } else if (evLower === 'manualinteractionrequired') {
          const msg = String(body.message || 'Handmatige import vereist');
          manager.diagnostics.upsert(
            manager.diagnostics.diagnoseArrQueueMessage(serviceParam, mediaTitle, msg)
          );
          manager.correlation.emit({
            source: serviceParam,
            eventType: 'MANUAL_INTERACTION',
            title: `Handmatige actie vereist in ${serviceParam}`,
            mediaTitle,
            mediaType,
            traceKey,
            severity: 'error',
            details: msg,
          });
        } else if (evLower.includes('delete')) {
          manager.correlation.emit({
            source: serviceParam,
            eventType: eventType,
            title: `Bestand verwijderd in ${serviceParam}`,
            mediaTitle,
            mediaType,
            traceKey,
            severity: 'warning',
            details: body.deleteReason ? `Reden: ${body.deleteReason}` : undefined,
          });
        } else {
          manager.correlation.emit({
            source: serviceParam,
            eventType,
            title: `${serviceParam}: ${eventType}`,
            mediaTitle,
            mediaType,
            traceKey,
            severity: 'info',
          });
        }
      }

      // 3. Tautulli
      else if (serviceParam === 'tautulli') {
        const ev = String(body.event || 'activity').toLowerCase();
        const title = String(body.show_name || body.title || 'Plex media');
        const isWatched = ev.includes('watch');
        const isEpisode = String(body.media_type || '').toLowerCase() === 'episode';

        manager.correlation.emit({
          source: 'tautulli',
          target: isWatched && isEpisode ? 'episeerr' : undefined,
          eventType: ev,
          title: isWatched
            ? `Bekeken door ${body.user || 'gebruiker'}${isEpisode ? ' → Episeerr' : ''}`
            : `Tautulli: ${ev} (${body.user || 'Plex'})`,
          mediaTitle: title,
          mediaType: isEpisode ? 'episode' : 'movie',
          severity: isWatched ? 'success' : 'info',
          progress: 100,
        });
      }

      // 4. Cleanuparr / Episeerr / Generic
      else {
        const msg = String(body.message || body.title || body.event || `${serviceParam} webhook ontvangen`);
        const target: ServiceId | undefined =
          serviceParam === 'cleanuparr' ? 'radarr' : serviceParam === 'episeerr' ? 'sonarr' : undefined;
        manager.correlation.emit({
          source: serviceParam,
          target,
          eventType: String(body.event || 'WEBHOOK'),
          title: msg.slice(0, 90),
          mediaTitle: body.mediaTitle ? String(body.mediaTitle) : undefined,
          severity: serviceParam === 'cleanuparr' ? 'warning' : 'info',
          details: msg,
        });
      }

      return reply.send({ ok: true, service: serviceParam });
    }
  );
}
