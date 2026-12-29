# Chartarr — Realtime *arr Media Pipeline, 10 Live Views & AI Error Doctor

Realtime interactieve visualisatie en foutdiagnose voor je volledige 14-tool `*arr` mediastack op TrueNAS / Dockge:
**Seerr, Episeerr, Profilarr, Sonarr, Radarr, Lidarr, Prowlarr, SABnzbd, qBittorrent, Cleanuparr, Bazarr, Plex, Tautulli & Maintainerr**.

## Highlights
- **10 Live Schakelbare Weergaves (A t/m J)**:
  - **A** Mission Control Swimlanes & Feedback Rails
  - **B** Chartarr Metro + Slimme Lenzen
  - **C** Live Media Conveyor + Topology Map
  - **D** Sankey River / Live Energy Stream
  - **E** Radial Command Orbit (Orbital Radar)
  - **F** Bento Homelab Cockpit (TrueNAS / Homarr stijl)
  - **G** Verticale Waterval (Portretmonitor, Tablet & Mobiel)
  - **H** 2.5D Isometrische Homelab-Stad
  - **I** PCB Printplaat + Live Dual-Channel Oscilloscoop
  - **J** APM Trace Waterfall & btop Telemetry Grid
- **BYO AI Error Doctor**: Koppel je eigen **Ollama (lokaal)**, **Gemini**, **OpenAI** of **Anthropic Claude** om foutmeldingen en container-logs direct te laten analyseren (incl. concrete TrueNAS/Dockge oplossingen en vervolgvragen).
- **NL / EN Taalwisselaar**: 1-klik wisselen tussen Nederlands en Engels in de hele UI én AI-diagnoses.
- **Zero-Touch Auto-Discovery & 1-Klik Webhooks**: Vindt automatisch Docker-containers, leest optioneel API-keys read-only uit en registreert zelf de `Chartarr` webhooks.

## Installatie in Dockge op TrueNAS
1. Kopieer de map `chartarr` naar je Dockge stacks-map (bijv. `/mnt/pool/stacks/chartarr`).
2. Pas in `docker-compose.yml` het read-only pad voor `/host-configs:ro` en je Docker-netwerk aan.
3. Klik in Dockge op **Deploy** en open `http://<truenas-ip>:8787`.
4. Klik op **Setup & Auto-Discovery** → **Scan & Ga Live** → **Registreer Webhooks** (en koppel optioneel je AI-provider onder de tab **AI Doctor**).
