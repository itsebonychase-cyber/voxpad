// Custom Next.js server with WebSocket support for VoxPad mobile companion
const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { WebSocketServer } = require('ws');

const dev = process.env.NODE_ENV !== 'production';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev });
const handle = app.getRequestHandler();

// ── WebSocket client registries (module-global so API routes can read them) ──
const desktopClients = new Set();
const mobileClients  = new Set();

function broadcast(targets, data) {
  const msg = JSON.stringify(data);
  for (const ws of targets) {
    try { if (ws.readyState === 1) ws.send(msg); } catch {}
  }
}

// Expose for API routes via global (Next.js server is single-process in dev)
global.__voxpad = { desktopClients, mobileClients, broadcast };

app.prepare().then(() => {
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url, true);
      await handle(req, res, parsedUrl);
    } catch (err) {
      console.error('Request error:', err);
      res.statusCode = 500;
      res.end('Internal server error');
    }
  });

  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws, req) => {
    const url  = new URL(req.url, 'http://localhost');
    const type = url.searchParams.get('type') ?? 'mobile';

    if (type === 'desktop') {
      desktopClients.add(ws);
      // Tell the desktop how many mobile clients are already connected
      ws.send(JSON.stringify({ type: 'init', mobileCount: mobileClients.size }));
      ws.on('close', () => desktopClients.delete(ws));
      ws.on('error', () => desktopClients.delete(ws));
    } else {
      // Mobile client connected
      mobileClients.add(ws);
      broadcast(desktopClients, { type: 'mobile_connected', count: mobileClients.size });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          // Forward transcript + status events to all desktop clients
          broadcast(desktopClients, { ...msg, source: 'mobile' });
        } catch {}
      });

      ws.on('close', () => {
        mobileClients.delete(ws);
        broadcast(desktopClients, { type: 'mobile_disconnected', count: mobileClients.size });
      });
      ws.on('error', () => mobileClients.delete(ws));
    }
  });

  // Upgrade HTTP → WebSocket for the /ws path only
  httpServer.on('upgrade', (req, socket, head) => {
    if (req.url?.startsWith('/ws')) {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    } else {
      socket.destroy();
    }
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`> VoxPad ready on http://localhost:${port}`);
    console.log(`> WebSocket endpoint: ws://localhost:${port}/ws`);
  });
});
