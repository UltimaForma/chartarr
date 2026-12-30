import type { ServiceId, WebhookRegistrationResult } from '../../../shared/types.js';
import { AppDatabase } from '../db.js';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    let cleanMsg = body.slice(0, 220);
    try {
      const parsed = JSON.parse(body) as Array<{ errorMessage?: string; propertyName?: string }> | { message?: string };
      if (Array.isArray(parsed) && parsed.length > 0) {
        cleanMsg = parsed.map((e) => `${e.propertyName ? `${e.propertyName}: ` : ''}${e.errorMessage || ''}`).join('; ');
      } else if (!Array.isArray(parsed) && parsed?.message) {
        cleanMsg = parsed.message;
      }
    } catch {
      // Strip HTML tags if a proxy or error page returned HTML
      if (body.includes('<')) {
        cleanMsg = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
      }
    }
    throw new Error(`HTTP ${res.status}: ${cleanMsg}`);
  }
  return (await res.json()) as T;
}

interface ArrNotificationSchema {
  id?: number;
  name?: string;
  implementation?: string;
  implementationName?: string;
  configContract?: string;
  fields?: Array<{ name: string; value?: unknown; [k: string]: unknown }>;
  tags?: number[];
  [key: string]: unknown;
}

async function registerArrWebhook(
  serviceId: 'sonarr' | 'radarr' | 'lidarr' | 'prowlarr',
  baseUrl: string,
  apiKey: string,
  webhookUrl: string
): Promise<WebhookRegistrationResult> {
  const apiVer = serviceId === 'sonarr' || serviceId === 'radarr' ? 'v3' : 'v1';
  const base = baseUrl.replace(/\/+$/, '');
  const endpoint = `${base}/api/${apiVer}/notification`;
  const headers = {
    'X-Api-Key': apiKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const existing = await fetchJson<ArrNotificationSchema[]>(endpoint, { headers });

  const already = existing.find(
    (n) =>
      (n.name || '').toLowerCase() === 'chartarr' ||
      n.fields?.some((f) => f.name === 'url' && String(f.value) === webhookUrl)
  );

  if (already) {
    return {
      serviceId,
      success: true,
      message: `Webhook "${already.name}" bestaat al en is actief.`,
    };
  }

  // Fetch the official Webhook schema directly from this exact *arr version!
  const schemas = await fetchJson<ArrNotificationSchema[]>(`${endpoint}/schema`, { headers });
  const webhookTemplate = schemas.find(
    (s) => (s.implementation || '').toLowerCase() === 'webhook'
  );

  if (!webhookTemplate) {
    throw new Error('Webhook schema niet gevonden in deze *arr versie.');
  }

  const desiredFlags: Record<string, boolean> = {
    onGrab: true,
    onDownload: true,
    onUpgrade: true,
    onImportComplete: true,
    onReleaseImport: true,
    onMovieAdded: true,
    onMovieDelete: true,
    onMovieFileDelete: true,
    onSeriesAdd: true,
    onSeriesDelete: true,
    onEpisodeFileDelete: true,
    onHealthIssue: true,
    onHealthRestored: true,
    onManualInteractionRequired: true,
    onDownloadFailure: true,
    onImportFailure: true,
    onRename: false,
    onApplicationUpdate: false,
    onMovieFileDeleteForUpgrade: false,
    onEpisodeFileDeleteForUpgrade: false,
    includeHealthWarnings: true,
  };

  const payload: ArrNotificationSchema = {
    ...webhookTemplate,
    name: 'Chartarr',
    tags: [],
    fields: (webhookTemplate.fields || []).map((field) => {
      if (field.name === 'url') return { ...field, value: webhookUrl };
      if (field.name === 'method') return { ...field, value: 1 }; // POST
      return field;
    }),
  };

  // Only enable event flags that this exact *arr version declares in its schema!
  for (const [flag, desiredValue] of Object.entries(desiredFlags)) {
    const supportKey = `supports${flag.charAt(0).toUpperCase()}${flag.slice(1)}`;
    if (flag in payload) {
      if (!(supportKey in payload) || payload[supportKey] === true) {
        payload[flag] = desiredValue;
      } else {
        payload[flag] = false;
      }
    }
  }

  await fetchJson(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  return {
    serviceId,
    success: true,
    message: 'Chartarr webhook automatisch geregistreerd!',
  };
}

async function registerSeerrWebhook(
  baseUrl: string,
  apiKey: string,
  webhookUrl: string
): Promise<WebhookRegistrationResult> {
  const endpoint = `${baseUrl.replace(/\/+$/, '')}/api/v1/settings/notifications/webhook`;
  const headers = {
    'X-Api-Key': apiKey,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const current = await fetchJson<{
    enabled?: boolean;
    types?: number;
    options?: { webhookUrl?: string; authHeader?: string; jsonPayload?: string };
  }>(endpoint, { headers });

  if (current.enabled && current.options?.webhookUrl === webhookUrl) {
    return {
      serviceId: 'seerr',
      success: true,
      message: 'Seerr webhook staat al ingesteld op Chartarr.',
    };
  }

  if (current.enabled && current.options?.webhookUrl && current.options.webhookUrl !== webhookUrl) {
    return {
      serviceId: 'seerr',
      success: false,
      message: `Seerr gebruikt al een andere webhook (${current.options.webhookUrl}). Chartarr pollt Seerr automatisch via API als veilig alternatief.`,
    };
  }

  const defaultPayload = JSON.stringify({
    notification_type: '{{notification_type}}',
    event: '{{event}}',
    subject: '{{subject}}',
    message: '{{message}}',
    media: {
      media_type: '{{media_type}}',
      tmdbId: '{{media_tmdbid}}',
      tvdbId: '{{media_tvdbid}}',
      status: '{{media_status}}',
    },
    request: {
      request_id: '{{request_id}}',
      requestedBy_username: '{{requestedBy_username}}',
    },
  });

  await fetchJson(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      enabled: true,
      types: 4095,
      options: {
        webhookUrl,
        authHeader: '',
        jsonPayload: current.options?.jsonPayload || defaultPayload,
      },
    }),
  });

  return {
    serviceId: 'seerr',
    success: true,
    message: 'Seerr webhook automatisch geactiveerd!',
  };
}

async function registerTautulliWebhook(
  baseUrl: string,
  apiKey: string,
  webhookUrl: string
): Promise<WebhookRegistrationResult> {
  const api = `${baseUrl.replace(/\/+$/, '')}/api/v2`;
  const listRes = await fetchJson<{ response?: { data?: Array<{ id: number; friendly_name: string }> } }>(
    `${api}?apikey=${encodeURIComponent(apiKey)}&cmd=get_notifiers`
  );

  const existing = listRes.response?.data?.find((n) => n.friendly_name.toLowerCase() === 'chartarr');
  if (existing) {
    return {
      serviceId: 'tautulli',
      success: true,
      message: 'Tautulli Chartarr webhook bestaat al.',
    };
  }

  const addRes = await fetchJson<{ response?: { data?: { notifier_id?: number } } }>(
    `${api}?apikey=${encodeURIComponent(apiKey)}&cmd=add_notifier_config&agent_id=25`
  );
  const notifierId = addRes.response?.data?.notifier_id;
  if (!notifierId) {
    throw new Error('Kon geen nieuwe Tautulli webhook notifier aanmaken.');
  }

  const params = new URLSearchParams({
    apikey: apiKey,
    cmd: 'set_notifier_config',
    notifier_id: String(notifierId),
    agent_id: '25',
    friendly_name: 'Chartarr',
    webhook_hook: webhookUrl,
    webhook_method: 'POST',
    on_play: '1',
    on_stop: '1',
    on_watched: '1',
    on_created: '1',
    on_play_data: JSON.stringify({
      event: 'playback_start',
      user: '{user}',
      title: '{title}',
      media_type: '{media_type}',
      show_name: '{show_name}',
      season_num: '{season_num}',
      episode_num: '{episode_num}',
    }),
    on_watched_data: JSON.stringify({
      event: 'watched',
      user: '{user}',
      title: '{title}',
      media_type: '{media_type}',
      show_name: '{show_name}',
      season_num: '{season_num}',
      episode_num: '{episode_num}',
    }),
    on_created_data: JSON.stringify({
      event: 'recently_added',
      title: '{title}',
      media_type: '{media_type}',
    }),
  });

  await fetchJson(`${api}?${params.toString()}`);

  return {
    serviceId: 'tautulli',
    success: true,
    message: 'Tautulli webhook (Play / Watched / Added) automatisch ingesteld!',
  };
}

export async function registerWebhooksForStack(
  db: AppDatabase,
  serviceIds?: ServiceId[]
): Promise<WebhookRegistrationResult[]> {
  const baseChartarrUrl = db.getChartarrBaseUrl();
  const targets: ServiceId[] = serviceIds || ['sonarr', 'radarr', 'lidarr', 'prowlarr', 'seerr', 'tautulli'];
  const results: WebhookRegistrationResult[] = [];

  for (const id of targets) {
    const cfg = db.getConfig(id);
    if (!cfg.enabled || !cfg.url || !cfg.apiKey) {
      results.push({
        serviceId: id,
        success: false,
        message: 'Service niet ingeschakeld of API key ontbreekt.',
      });
      continue;
    }

    const webhookUrl = `${baseChartarrUrl}/api/webhooks/${id}`;
    try {
      let res: WebhookRegistrationResult;
      if (id === 'sonarr' || id === 'radarr' || id === 'lidarr' || id === 'prowlarr') {
        res = await registerArrWebhook(id, cfg.url, cfg.apiKey, webhookUrl);
      } else if (id === 'seerr') {
        res = await registerSeerrWebhook(cfg.url, cfg.apiKey, webhookUrl);
      } else if (id === 'tautulli') {
        res = await registerTautulliWebhook(cfg.url, cfg.apiKey, webhookUrl);
      } else {
        res = {
          serviceId: id,
          success: false,
          message: 'Deze service gebruikt automatische polling / Docker logs i.p.v. webhook registratie.',
        };
      }
      if (res.success) {
        db.updateConfig(id, { webhookRegistered: true });
      }
      results.push(res);
    } catch (err) {
      results.push({
        serviceId: id,
        success: false,
        message: `Fout bij registreren: ${(err as Error).message}`,
      });
    }
  }

  return results;
}
