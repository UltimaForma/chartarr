import fs from 'node:fs';
import path from 'node:path';
import Docker from 'dockerode';
import type { DiscoveryReport, DiscoveryResultItem, ServiceId } from '../../../shared/types.js';
import { SERVICE_DEFINITIONS } from '../services/catalog.js';
import { AppDatabase } from '../db.js';
import { readServiceConfigFromDisk } from './configReader.js';

export function createDockerClient(): Docker {
  if (process.env.DOCKER_HOST) {
    const u = new URL(process.env.DOCKER_HOST);
    return new Docker({
      host: u.hostname,
      port: Number(u.port) || 2375,
      protocol: u.protocol === 'https:' ? 'https' : 'http',
    });
  }
  const socketPath =
    process.platform === 'win32'
      ? '//./pipe/docker_engine'
      : process.env.DOCKER_SOCKET || '/var/run/docker.sock';
  return new Docker({ socketPath });
}

function maskApiKey(key?: string): string | undefined {
  if (!key) return undefined;
  if (key.length <= 8) return '••••••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export async function runAutoDiscovery(db: AppDatabase, applyResults = true): Promise<DiscoveryReport> {
  const hostConfigsDir = process.env.HOST_CONFIGS_DIR || '/host-configs';
  const hostConfigsAvailable = Boolean(hostConfigsDir && fs.existsSync(hostConfigsDir));
  const docker = createDockerClient();

  let dockerAvailable = false;
  let dockerError: string | undefined;
  let containers: Docker.ContainerInfo[] = [];

  try {
    containers = await docker.listContainers({ all: false });
    dockerAvailable = true;
  } catch (err) {
    dockerError = (err as Error).message;
  }

  const items: DiscoveryResultItem[] = [];

  for (const def of SERVICE_DEFINITIONS) {
    const isExcluded = (nameOrImage: string) =>
      def.id === 'seerr' && nameOrImage.includes('episeerr');

    // 1. Match running Docker container (prefer exact container name match before substring/image match!)
    const matched =
      containers.find((c) => {
        const names = (c.Names || []).map((n) => n.replace(/^\//, '').toLowerCase());
        return names.some((name) => !isExcluded(name) && def.dockerImagePatterns.includes(name));
      }) ||
      containers.find((c) => {
        const image = (c.Image || '').toLowerCase();
        const names = (c.Names || []).map((n) => n.replace(/^\//, '').toLowerCase());
        if (isExcluded(image) || names.some((n) => isExcluded(n))) return false;
        return def.dockerImagePatterns.some(
          (pattern) =>
            image.includes(pattern) || names.some((name) => name === pattern || name.includes(pattern))
        );
      });

    const containerName = matched?.Names?.[0]?.replace(/^\//, '');
    const containerId = matched?.Id;

    // Try mapping container's /config mount into HOST_CONFIGS_DIR if possible
    const mappedConfigDirs: string[] = [];
    if (matched && hostConfigsAvailable && matched.Mounts) {
      for (const m of matched.Mounts) {
        if (m.Destination && (m.Destination === '/config' || m.Destination === '/app/config' || m.Destination === '/app/data')) {
          const baseName = path.basename(m.Source);
          const parentName = path.basename(path.dirname(m.Source));
          mappedConfigDirs.push(path.join(hostConfigsDir, baseName));
          mappedConfigDirs.push(path.join(hostConfigsDir, parentName, baseName));
        }
      }
    }

    // 2. Read API key & port from mounted config files (read-only)
    const diskCfg = readServiceConfigFromDisk(def.id, hostConfigsDir, containerName, mappedConfigDirs);

    // 3. Check environment variable overrides (e.g. CHARTARR_URL_SONARR, CHARTARR_KEY_SONARR)
    const envPrefix = def.id.toUpperCase();
    const envUrl = process.env[`CHARTARR_URL_${envPrefix}`] || process.env[`ARRFLOW_URL_${envPrefix}`];
    const envKey = process.env[`CHARTARR_KEY_${envPrefix}`] || process.env[`ARRFLOW_KEY_${envPrefix}`];

    const resolvedPort = diskCfg.port || def.defaultPort;
    const urlBase = diskCfg.urlBase ? `/${diskCfg.urlBase.replace(/^\/+|\/+$/g, '')}` : '';

    // Prefer Docker container DNS name on shared network, fallback to existing configured URL
    const existingCfg = db.getConfig(def.id);
    let suggestedUrl = envUrl || existingCfg.url;
    if (!envUrl && containerName) {
      suggestedUrl = `http://${containerName}:${resolvedPort}${urlBase}`;
    }

    const foundApiKey = envKey || diskCfg.apiKey;

    const item: DiscoveryResultItem = {
      serviceId: def.id,
      foundContainer: Boolean(matched),
      containerName,
      containerId,
      suggestedUrl,
      foundApiKey: Boolean(foundApiKey),
      apiKeyPreview: maskApiKey(foundApiKey),
      configPathFound: diskCfg.configPath,
      note: diskCfg.note,
    };
    items.push(item);

    // 4. Apply discovered settings into DB (never overwrite manual API key unless empty)
    if (applyResults && (matched || foundApiKey || envUrl)) {
      const updates: Parameters<AppDatabase['updateConfig']>[1] = {
        autoDiscovered: Boolean(matched),
      };
      if (containerName) updates.containerName = containerName;
      if (containerId) updates.containerId = containerId;
      if (
        suggestedUrl &&
        (!existingCfg.url ||
          existingCfg.url === `http://${def.id}:${def.defaultPort}` ||
          existingCfg.autoDiscovered ||
          (def.id === 'seerr' && existingCfg.url.includes('episeerr')) ||
          envUrl)
      ) {
        updates.url = suggestedUrl;
      }
      if (foundApiKey && (!existingCfg.apiKey || existingCfg.apiKeySource !== 'manual')) {
        updates.apiKey = foundApiKey;
        updates.apiKeySource = envKey ? 'env' : 'auto-config';
      }
      // Enable service automatically if container was found OR API key was found
      if (matched || foundApiKey) {
        updates.enabled = true;
      }
      db.updateConfig(def.id, updates);
    }
  }

  return {
    dockerAvailable,
    dockerError,
    hostConfigsDir,
    hostConfigsAvailable,
    items,
    scannedAt: new Date().toISOString(),
  };
}
