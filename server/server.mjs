// Optional zero-dependency global leaderboard HTTP server for self-hosting / LAN play.
// Run with: npm run server
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8787);
const DATA_FILE = path.resolve(process.cwd(), 'server', 'leaderboards.json');

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveData(rows) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(rows, null, 2));
  } catch (err) {
    console.error('Failed saving leaderboards:', err);
  }
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);

  if (url.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, game: 'SHELLSHOCK GP' }));
    return;
  }

  if (url.pathname === '/api/leaderboard' && req.method === 'GET') {
    const trackId = url.searchParams.get('trackId');
    const cc = Number(url.searchParams.get('cc') || 150);
    const rows = loadData()
      .filter((r) => (!trackId || r.trackId === trackId) && r.cc === cc)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, 50);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(rows));
    return;
  }

  if (url.pathname === '/api/leaderboard' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) req.destroy();
    });
    req.on('end', () => {
      try {
        const entry = JSON.parse(body);
        if (!entry || !entry.trackId || typeof entry.timeMs !== 'number') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid entry' }));
          return;
        }
        const rows = loadData();
        rows.push({
          ...entry,
          timeMs: Math.round(entry.timeMs),
          receivedAt: new Date().toISOString(),
        });
        rows.sort((a, b) => a.timeMs - b.timeMs);
        saveData(rows.slice(0, 1000));
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Malformed JSON' }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`SHELLSHOCK GP Leaderboard Server running on http://localhost:${PORT}`);
});
