import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  getCustomGames,
  getCustomGameById,
  createCustomGame,
  updateCustomGame,
  deleteCustomGame,
  incrementGamePlay,
  incrementGameLike,
  getLeaderboard,
  submitScore
} from './store.js';
import { attachRoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '4mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

const roomManager = attachRoomManager(io);

function getLanIps() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    name: 'PlayForge Realtime Server',
    port: PORT,
    lanUrls: getLanIps().map((ip) => `http://${ip}:${PORT}`),
    ...roomManager.getStats()
  });
});

app.get('/api/games', (_req, res) => {
  res.json({ games: getCustomGames() });
});

app.get('/api/games/:id', (req, res) => {
  const game = getCustomGameById(req.params.id);
  if (!game) return res.status(404).json({ error: 'Không tìm thấy game.' });
  res.json({ game });
});

app.post('/api/games', (req, res) => {
  const { title, type } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Vui lòng nhập tên game.' });
  }
  if (type === 'code' && !req.body.code) {
    return res.status(400).json({ error: 'Mã nguồn HTML5 không được để trống.' });
  }
  if (type === 'url' && !req.body.url) {
    return res.status(400).json({ error: 'Đường dẫn URL game không được để trống.' });
  }
  const game = createCustomGame(req.body);
  io.emit('catalog:updated', { action: 'created', game });
  res.status(201).json({ game });
});

app.put('/api/games/:id', (req, res) => {
  const updated = updateCustomGame(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Không tìm thấy game.' });
  io.emit('catalog:updated', { action: 'updated', game: updated });
  res.json({ game: updated });
});

app.delete('/api/games/:id', (req, res) => {
  const ok = deleteCustomGame(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Không tìm thấy game.' });
  io.emit('catalog:updated', { action: 'deleted', id: req.params.id });
  res.json({ ok: true });
});

app.post('/api/games/:id/play', (req, res) => {
  const game = incrementGamePlay(req.params.id);
  if (!game) return res.status(404).json({ error: 'Không tìm thấy game.' });
  res.json({ game });
});

app.post('/api/games/:id/like', (req, res) => {
  const game = incrementGameLike(req.params.id);
  if (!game) return res.status(404).json({ error: 'Không tìm thấy game.' });
  io.emit('catalog:updated', { action: 'liked', game });
  res.json({ game });
});

app.get('/api/leaderboard', (req, res) => {
  const gameId = req.query.gameId ? String(req.query.gameId) : 'all';
  res.json({ entries: getLeaderboard(gameId) });
});

app.post('/api/leaderboard', (req, res) => {
  const entry = submitScore(req.body || {});
  if (!entry) return res.status(400).json({ error: 'Dữ liệu điểm không hợp lệ.' });
  io.emit('leaderboard:updated', entry);
  res.status(201).json({ entry });
});

// Serve built web app automatically when present (great for LAN mobile preview!)
const webDist = path.resolve(__dirname, '..', '..', 'app', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

server.listen(PORT, '0.0.0.0', () => {
  const lanUrls = getLanIps().map((ip) => `http://${ip}:${PORT}`);
  console.log(`\n🚀 PlayForge Realtime Server listening on http://localhost:${PORT}`);
  if (lanUrls.length) {
    console.log(`📱 Android LAN URL(s): ${lanUrls.join(', ')}`);
  }
});
