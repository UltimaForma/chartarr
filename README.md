# Chartarr

**Realtime Media Pipeline Visualizer, 10 Live Views & AI Error Doctor for your `*arr` Stack.**

Chartarr connects live to your self-hosted Docker media stack and visualizes every movie, TV episode, and album traveling end-to-end across **14 services**:

**Seerr · Episeerr · Profilarr · Sonarr · Radarr · Lidarr · Prowlarr · SABnzbd · qBittorrent · Cleanuparr · Bazarr · Plex · Tautulli · Maintainerr**

---

## Features

### 10 Live Switchable Views (`A` – `J`)
Switch instantly between 10 real-time views (saved per browser, plus a **Fullscreen** mode for wallboards & second monitors):

| View | Style | Best For |
| :---: | :--- | :--- |
| **A** | **Mission Control & Feedback Rails** | 5-column React Flow swimlanes with dedicated top/bottom feedback rails & clickable bottleneck strip |
| **B** | **Chartarr Metro + Smart Lenses** | 45°/90° subway map with throughput-scaled lines and lenses (*All, Series, Movies, Music, Problem Focus*) |
| **C** | **Live Media Conveyor + Topology** | Media-first cards with 5-step micro-pipelines (errors pinned first) + 4-zone topology |
| **D** | **Sankey River Stream** | Calm always-on energy streams scaled by live MB/s with undercurrent return loops |
| **E** | **Radial Command Orbit** | Concentric radar rings around Plex with pulsing red radar-blips for errors |
| **F** | **Bento Homelab Cockpit** | TrueNAS / Homarr-style grid with live throughput sparkline, Plex streams & AI triage tile |
| **G** | **Vertical Waterfall** | Top-to-bottom 5-floor layout with zero horizontal scrolling for portrait monitors, tablets & mobile |
| **H** | **2.5D Isometric Homelab City** | 4 floating Docker districts in lightweight SVG with glowing bridges & 3D error beacons |
| **I** | **PCB Circuit Board** | 14 IC chips, 45° copper traces, SMD status LEDs, short-circuit alerts & dual-channel oscilloscope |
| **J** | **APM Trace Waterfall** | btop-style 2×7 container telemetry matrix + Jaeger-style span waterfall per media item |

### Zero-Touch Auto-Discovery & 1-Click Webhooks
- **Container Auto-Discovery:** Mount `/var/run/docker.sock:ro` to automatically detect running containers, internal Docker hostnames, and stream live container logs from **Cleanuparr**, **Episeerr**, and **Profilarr**.
- **Read-Only API Key Reader:** Optionally mount your configs folder read-only (`/host-configs:ro`) so Chartarr automatically reads existing API keys from `config.xml`, `sabnzbd.ini`, `config.yaml`, `config.ini`, `settings.json`, and `Preferences.xml`.
- **1-Click Webhook Registration:** Automatically registers the `Chartarr` webhook inside **Sonarr**, **Radarr**, **Lidarr**, **Prowlarr**, **Seerr**, and **Tautulli**.

### Root-Cause Diagnostics & BYO AI Error Doctor
- **Instant Diagnostics:** Translates `*arr` `/health` alerts, stuck queue `statusMessages`, Docker volume path mismatches, TrueNAS ACL/permission errors, Profilarr Custom Format rejections, SABnzbd DMCA/PAR2 failures, qBittorrent stalls, and Cleanuparr strikes into clear causes & concrete fixes.
- **BYO AI Error Doctor:** Connect **Ollama** (100% local & private), **Google Gemini**, **OpenAI / OpenRouter**, or **Anthropic Claude** to analyze cryptic errors and generate Docker Compose / Dockge fixes. API keys and tokens are automatically redacted before anything is sent.
- **Bilingual UI (`EN` / `NL`):** Switch live between English and Dutch in the top bar (applies to the UI, diagnostics, and AI responses).

---

## Quick Start (Docker Compose / Dockge)

### Option 1: Add to your existing `*arr` Compose stack (Recommended)

Add this service under `services:` in your existing `*arr` `docker-compose.yml` (so it automatically shares the same Docker network and `${CONFIG_ROOT}`):

```yaml
  chartarr:
    image: ghcr.io/ultimaforma/chartarr:latest
    container_name: chartarr
    pull_policy: always
    ports:
      - 8787:8787
    environment:
      - TZ=${TZ:-UTC}
      - CHARTARR_PORT=8787
      - CHARTARR_BASE_URL=http://chartarr:8787
      - HOST_CONFIGS_DIR=/host-configs
      - CHARTARR_DEMO_MODE=auto
    volumes:
      - ${CONFIG_ROOT}/chartarr:/app/data
      - /var/run/docker.sock:/var/run/docker.sock:ro
      - ${CONFIG_ROOT}:/host-configs:ro
    restart: unless-stopped
```

### Option 2: Standalone Stack

```yaml
services:
  chartarr:
    image: ghcr.io/ultimaforma/chartarr:latest
    container_name: chartarr
    restart: unless-stopped
    ports:
      - "8787:8787"
    extra_hosts:
      - "host.docker.internal:host-gateway"
    environment:
      - TZ=UTC
      - CHARTARR_PORT=8787
      - CHARTARR_BASE_URL=http://chartarr:8787
      - HOST_CONFIGS_DIR=/host-configs
      - CHARTARR_DEMO_MODE=auto
    volumes:
      - ./data:/app/data
      - /var/run/docker.sock:/var/run/docker.sock:ro
      # Optional: mount your apps config directory read-only for automatic API key discovery
      - /mnt/pool/apps:/host-configs:ro
    networks:
      - arr_default # Replace with your *arr stack network (check: docker network ls)

networks:
  arr_default:
    external: true
```

### First-Time Setup (30 seconds)
1. Open **`http://<your-server-ip>:8787`**.
2. Click **Setup & AI** in the top-right corner.
3. Click **Scan & Go Live** to auto-discover containers and API keys, then click **Register Webhooks**.
4. *(Optional)* Open the **AI Error Doctor** tab to connect Ollama, Gemini, OpenAI, or Claude.

---

## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `CHARTARR_PORT` | `8787` | Web UI & API port |
| `CHARTARR_BASE_URL` | `http://chartarr:8787` | Internal URL used when auto-registering webhooks |
| `CHARTARR_DATA_DIR` | `/app/data` | Persistent storage for SQLite DB (`chartarr.db`) |
| `HOST_CONFIGS_DIR` | `/host-configs` | Read-only mount path containing your `*arr` app configs |
| `CHARTARR_DEMO_MODE` | `auto` | `auto` switches to Live when containers are discovered; `true` forces Demo mode |
| `CHARTARR_LANG` | `nl` | Default backend language (`en` or `nl`) |
| `CHARTARR_AI_PROVIDER` | `none` | Optional preset: `ollama`, `gemini`, `openai`, or `anthropic` |
| `CHARTARR_AI_BASE_URL` | `http://ollama:11434` | Base URL for Ollama or OpenAI-compatible endpoints |
| `CHARTARR_AI_MODEL` | `llama3.2` | Model identifier for your chosen AI provider |
| `CHARTARR_AI_API_KEY` | *(empty)* | API key for cloud AI providers (can also be configured in the UI) |

---

## Security & Privacy
- Both `/var/run/docker.sock` and `/host-configs` are mounted **read-only (`:ro`)** — Chartarr never modifies your other containers or their config files.
- API keys are stored locally in `/app/data/chartarr.db` and are never exposed in frontend snapshots.
- When using the **AI Error Doctor**, API keys, tokens, and passwords are automatically redacted from error strings before sending anything to external AI providers (or stay 100% on your LAN with local **Ollama**).

---

## Local Development

```bash
npm run install:all
npm run build
npm run start
```

Open `http://localhost:8787`. Without a local Docker socket, Chartarr automatically starts in interactive **Demo Mode** so you can explore all 10 views and diagnostics right away.
