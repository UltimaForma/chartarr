import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import type { ServiceId } from '../../../shared/types.js';

export interface AutoReadConfigResult {
  apiKey?: string;
  port?: number;
  urlBase?: string;
  configPath?: string;
  note?: string;
}

function safeReadFile(filePath: string): string | null {
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return fs.readFileSync(filePath, 'utf-8');
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Candidate directories inside the read-only host configs root (e.g. /host-configs).
 * Matches container name, service id, or common aliases (jellyseerr, overseerr, qbit).
 */
function findCandidateDirs(hostConfigsDir: string, serviceId: ServiceId, containerName?: string): string[] {
  if (!hostConfigsDir || !fs.existsSync(hostConfigsDir)) return [];
  const candidates: string[] = [];

  const aliases: Record<ServiceId, string[]> = {
    seerr: ['seerr', 'jellyseerr', 'overseerr'],
    episeerr: ['episeerr'],
    profilarr: ['profilarr', 'dictionarry'],
    sonarr: ['sonarr'],
    radarr: ['radarr'],
    lidarr: ['lidarr'],
    prowlarr: ['prowlarr'],
    sabnzbd: ['sabnzbd', 'sab'],
    qbittorrent: ['qbittorrent', 'qbit'],
    cleanuparr: ['cleanuparr', 'cleanuperr'],
    bazarr: ['bazarr'],
    plex: ['plex', 'plexmediaserver'],
    tautulli: ['tautulli'],
    maintainerr: ['maintainerr'],
  };

  const namesToTry = new Set<string>([
    ...(containerName ? [containerName, containerName.replace(/^\//, '')] : []),
    ...aliases[serviceId],
  ]);

  const isExcludedDir = (dirName: string) =>
    serviceId === 'seerr' && dirName.toLowerCase().includes('episeerr');

  // Direct subdirs & nested subdirs (max depth 2, e.g. /host-configs/sonarr/config or /host-configs/arr/sonarr)
  try {
    const entries = fs.readdirSync(hostConfigsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || isExcludedDir(entry.name)) continue;
      const lower = entry.name.toLowerCase();
      const fullPath = path.join(hostConfigsDir, entry.name);
      if ([...namesToTry].some((n) => lower === n.toLowerCase() || lower.includes(n.toLowerCase()))) {
        candidates.push(fullPath);
        candidates.push(path.join(fullPath, 'config'));
        candidates.push(path.join(fullPath, 'data'));
      } else {
        // Check 1 level deeper (e.g. /mnt/pool/apps/media/sonarr)
        try {
          const subEntries = fs.readdirSync(fullPath, { withFileTypes: true });
          for (const sub of subEntries) {
            if (!sub.isDirectory() || isExcludedDir(sub.name)) continue;
            const subLower = sub.name.toLowerCase();
            if ([...namesToTry].some((n) => subLower === n.toLowerCase() || subLower.includes(n.toLowerCase()))) {
              const subFull = path.join(fullPath, sub.name);
              candidates.push(subFull);
              candidates.push(path.join(subFull, 'config'));
            }
          }
        } catch {
          // ignore unreadable dir
        }
      }
    }
  } catch {
    return [];
  }

  return [...new Set(candidates)].filter((d) => fs.existsSync(d));
}

export function readServiceConfigFromDisk(
  serviceId: ServiceId,
  hostConfigsDir?: string,
  containerName?: string,
  mappedConfigDirs: string[] = []
): AutoReadConfigResult {
  const dirsToSearch = [
    ...mappedConfigDirs.filter((d) => fs.existsSync(d)),
    ...(hostConfigsDir ? findCandidateDirs(hostConfigsDir, serviceId, containerName) : []),
  ];

  for (const dir of dirsToSearch) {
    // 1. Sonarr / Radarr / Lidarr / Prowlarr -> config.xml
    if (serviceId === 'sonarr' || serviceId === 'radarr' || serviceId === 'lidarr' || serviceId === 'prowlarr') {
      const file = path.join(dir, 'config.xml');
      const xml = safeReadFile(file);
      if (xml) {
        const apiKey = xml.match(/<ApiKey>([^<]+)<\/ApiKey>/i)?.[1]?.trim();
        const portStr = xml.match(/<Port>(\d+)<\/Port>/i)?.[1];
        const urlBase = xml.match(/<UrlBase>([^<]*)<\/UrlBase>/i)?.[1]?.trim();
        if (apiKey) {
          return {
            apiKey,
            port: portStr ? Number(portStr) : undefined,
            urlBase: urlBase || undefined,
            configPath: file,
          };
        }
      }
    }

    // 2. SABnzbd -> sabnzbd.ini
    if (serviceId === 'sabnzbd') {
      const file = path.join(dir, 'sabnzbd.ini');
      const ini = safeReadFile(file);
      if (ini) {
        const apiKey = ini.match(/^\s*api_key\s*=\s*([^\r\n#]+)/m)?.[1]?.trim();
        const portStr = ini.match(/^\s*port\s*=\s*(\d+)/m)?.[1];
        if (apiKey) {
          return {
            apiKey,
            port: portStr ? Number(portStr) : undefined,
            configPath: file,
          };
        }
      }
    }

    // 3. Bazarr -> config/config.yaml or config.yaml
    if (serviceId === 'bazarr') {
      for (const rel of ['config/config.yaml', 'config.yaml']) {
        const file = path.join(dir, rel);
        const content = safeReadFile(file);
        if (content) {
          try {
            const parsed = yaml.load(content) as Record<string, Record<string, unknown>> | null;
            const apiKey = parsed?.auth?.apikey ? String(parsed.auth.apikey).trim() : undefined;
            const port = parsed?.general?.port ? Number(parsed.general.port) : undefined;
            if (apiKey) {
              return { apiKey, port, configPath: file };
            }
          } catch {
            // ignore parse error
          }
        }
      }
    }

    // 4. Tautulli -> config.ini
    if (serviceId === 'tautulli') {
      const file = path.join(dir, 'config.ini');
      const ini = safeReadFile(file);
      if (ini) {
        const apiKey = ini.match(/^\s*api_key\s*=\s*"?([^"\r\n#]+)"?/m)?.[1]?.trim();
        const portStr = ini.match(/^\s*http_port\s*=\s*(\d+)/m)?.[1];
        if (apiKey) {
          return {
            apiKey,
            port: portStr ? Number(portStr) : undefined,
            configPath: file,
          };
        }
      }
    }

    // 5. Seerr (Jellyseerr / Overseerr) -> settings.json
    if (serviceId === 'seerr') {
      for (const rel of ['settings.json', 'config/settings.json']) {
        const file = path.join(dir, rel);
        const content = safeReadFile(file);
        if (content) {
          try {
            const parsed = JSON.parse(content) as { main?: { apiKey?: string } };
            const apiKey = parsed?.main?.apiKey?.trim();
            if (apiKey) {
              return { apiKey, configPath: file };
            }
          } catch {
            // ignore parse error
          }
        }
      }
    }

    // 6. Plex -> Preferences.xml
    if (serviceId === 'plex') {
      for (const rel of [
        'Preferences.xml',
        'Library/Application Support/Plex Media Server/Preferences.xml',
      ]) {
        const file = path.join(dir, rel);
        const xml = safeReadFile(file);
        if (xml) {
          const token = xml.match(/PlexOnlineToken="([^"]+)"/)?.[1]?.trim();
          if (token) {
            return { apiKey: token, configPath: file };
          }
        }
      }
    }

    // 7. qBittorrent -> qBittorrent.conf
    if (serviceId === 'qbittorrent') {
      for (const rel of ['qBittorrent/qBittorrent.conf', 'qBittorrent.conf', 'config/qBittorrent.conf']) {
        const file = path.join(dir, rel);
        const conf = safeReadFile(file);
        if (conf) {
          const portStr = conf.match(/WebUI\\Port=(\d+)/)?.[1];
          const subnetBypass = /WebUI\\AuthSubnetWhitelistEnabled=true/i.test(conf);
          const localBypass = /WebUI\\LocalHostAuth=false/i.test(conf);
          return {
            port: portStr ? Number(portStr) : undefined,
            configPath: file,
            note:
              subnetBypass || localBypass
                ? 'Subnet-whitelist actief — werkt direct zonder wachtwoord!'
                : 'WebUI login vereist (vul eenmalig gebruiker/wachtwoord in).',
          };
        }
      }
    }
  }

  return {};
}
