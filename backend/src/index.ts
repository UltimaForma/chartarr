import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import type { WebSocket } from 'ws';
import type { WsMessage } from '../../shared/types.js';
import { AppDatabase } from './db.js';
import { CollectorManager } from './collectors/collectorManager.js';
import { runAutoDiscovery } from './discovery/dockerDiscovery.js';
import { registerApiRoutes } from './routes/api.js';
import { registerWebhookRoutes } from './routes/webhooks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.CHARTARR_PORT || process.env.ARRFLOW_PORT || 8787);
const HOST = process.env.CHARTARR_HOST || '0.0.0.0';

async function main(): Promise<void> {
  const db = new AppDatabase();
  await db.init();

  const clients = new Set<WebSocket>();
  const broadcast = (msg: WsMessage) => {
    const raw = JSON.stringify(msg);
    for (const sock of clients) {
      if (sock.readyState === 1) {
        sock.send(raw);
      }
    }
  };

  const manager = new CollectorManager(db, broadcast);

  const report = await runAutoDiscovery(db, true);
  manager.setDiscoveryReport(report);
  const discoveredCount = report.items.filter((i) => i.foundContainer || i.foundApiKey).length;
  if (discoveredCount > 0 && process.env.CHARTARR_DEMO_MODE !== 'true') {
    console.log(`[Chartarr AutoDiscovery] ${discoveredCount} services gevonden! Live modus geactiveerd.`);
    db.setDemoMode(false);
  } else {
    console.log(
      `[Chartarr AutoDiscovery] Docker: ${report.dockerAvailable}, gevonden: ${discoveredCount}, Demo: ${db.getDemoMode()}`
    );
  }

  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });
  await app.register(fastifyWebsocket);

  // Accept empty JSON bodies & form/text webhook payloads gracefully (used by *arr / Tautulli test pings)
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const str = String(body || '').trim();
    if (!str) return done(null, {});
    try {
      done(null, JSON.parse(str));
    } catch {
      done(null, { raw: str });
    }
  });
  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) => {
    const params = new URLSearchParams(String(body || ''));
    done(null, Object.fromEntries(params.entries()));
  });
  app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_req, body, done) => {
    const str = String(body || '').trim();
    try {
      done(null, JSON.parse(str));
    } catch {
      done(null, { message: str });
    }
  });

  app.get('/ws', { websocket: true }, (socket) => {
    clients.add(socket);
    socket.send(JSON.stringify({ type: 'snapshot', payload: manager.getSnapshot() } satisfies WsMessage));
    socket.on('close', () => clients.delete(socket));
  });

  registerApiRoutes(app, db, manager);
  registerWebhookRoutes(app, manager);

  const frontendCandidates = [
    path.resolve(__dirname, '../../../frontend/dist'),
    path.resolve(__dirname, '../../../../frontend/dist'),
    path.resolve(process.cwd(), 'frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
  ];
  const frontendDist = frontendCandidates.find((p) => fs.existsSync(path.join(p, 'index.html')));

  if (frontendDist) {
    await app.register(fastifyStatic, { root: frontendDist, prefix: '/' });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/ws')) {
        return reply.status(404).send({ error: 'Not found' });
      }
      return reply.sendFile('index.html');
    });
    console.log(`[Chartarr UI] Actief vanuit ${frontendDist}`);
  }

  manager.start();

  const shutdown = async () => {
    manager.stop();
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await app.listen({ port: PORT, host: HOST });
  console.log(`[Chartarr] Live op http://${HOST}:${PORT}`);
}

main().catch((err) => {
  console.error('[Chartarr] Fatale opstartfout:', err);
  process.exit(1);
});
