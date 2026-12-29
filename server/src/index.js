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
  submitScore,
  upsertGoogleUser,
  getUserById,
  updateUserProfile,
  getUserProgress,
  saveGameProgress,
  clearGameCheckpoint,
  mergeGuestProgress
} from './store.js';
import {
  buildGoogleAuthUrl,
  consumeOAuthState,
  exchangeGoogleCode,
  extractBearerToken,
  getGoogleConfig,
  isGoogleOAuthConfigured,
  signSessionToken,
  verifyGoogleIdToken,
  verifySessionToken
} from './auth.js';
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

function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  const decoded = verifySessionToken(token);
  if (!decoded?.userId) {
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  }
  const user = getUserById(decoded.userId);
  if (!user) {
    return res.status(401).json({ error: 'Không tìm thấy tài khoản.' });
  }
  req.user = user;
  next();
}

// ==================== HEALTH ====================

function getPublicServerUrl() {
  if (process.env.PUBLIC_SERVER_URL && process.env.PUBLIC_SERVER_URL.trim()) {
    return process.env.PUBLIC_SERVER_URL.trim().replace(/\/+$/, '');
  }
  try {
    const filePath = path.resolve(__dirname, '..', '..', 'public-server.json');
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
      if (raw?.url && typeof raw.url === 'string') {
        return raw.url.trim().replace(/\/+$/, '');
      }
    }
  } catch {
    // ignore malformed json
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    name: 'PlayForge 3D Realtime Server',
    port: PORT,
    googleAuthConfigured: isGoogleOAuthConfigured(),
    publicUrl: getPublicServerUrl(),
    lanUrls: getLanIps().map((ip) => `http://${ip}:${PORT}`),
    ...roomManager.getStats()
  });
});

app.get('/api/stats', (_req, res) => {
  res.json({
    ok: true,
    customGamesCount: getCustomGames().length,
    leaderboardCount: getLeaderboard('all').length,
    ...roomManager.getStats()
  });
});

// ==================== GOOGLE AUTH & ACCOUNT ====================

app.get('/api/auth/config', (req, res) => {
  res.json(getGoogleConfig(req));
});

app.get('/api/auth/google/start', (req, res) => {
  const returnUrl = String(req.query.returnUrl || '/');
  const authUrl = buildGoogleAuthUrl(req, returnUrl);
  if (!authUrl) {
    return res.status(503).send(`<!DOCTYPE html>
<html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cấu hình Google OAuth</title>
<style>body{font-family:system-ui;background:#090B14;color:#e2e8f0;padding:24px;max-width:560px;margin:auto;line-height:1.6}
code{background:#1e293b;padding:2px 6px;border-radius:6px;color:#38bdf8}
a{color:#00F0FF}</style></head><body>
<h2>⚠️ Server chưa gắn GOOGLE_CLIENT_ID</h2>
<p>Để dùng đăng nhập Google thật, tạo file <code>server/.env</code> với <code>GOOGLE_CLIENT_ID</code> và <code>GOOGLE_CLIENT_SECRET</code> từ Google Cloud Console, sau đó khởi động lại server.</p>
<p><a href="${returnUrl.replace(/"/g, '&quot;')}">← Quay lại PlayForge</a></p>
</body></html>`);
  }
  res.redirect(authUrl);
});

app.get('/api/auth/google/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const stateParam = String(req.query.state || '');
  const error = req.query.error ? String(req.query.error) : '';
  const stateObj = consumeOAuthState(stateParam);
  const returnUrl = stateObj?.returnUrl || '/';

  const appendParams = (base, params) => {
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}${new URLSearchParams(params).toString()}`;
  };

  if (error || !code) {
    return res.redirect(appendParams(returnUrl, { authError: error || 'cancelled' }));
  }

  try {
    const googleProfile = await exchangeGoogleCode(req, code);
    const user = upsertGoogleUser({ ...googleProfile, provider: 'google' });
    const token = signSessionToken({ userId: user.id, email: user.email });
    return res.redirect(appendParams(returnUrl, { authToken: token }));
  } catch (err) {
    return res.redirect(
      appendParams(returnUrl, { authError: err?.message || 'google_auth_failed' })
    );
  }
});

app.post('/api/auth/google/id-token', async (req, res) => {
  try {
    const { idToken } = req.body || {};
    if (!idToken) return res.status(400).json({ error: 'Thiếu Google ID Token.' });
    const googleProfile = await verifyGoogleIdToken(idToken);
    const user = upsertGoogleUser({ ...googleProfile, provider: 'google' });
    const token = signSessionToken({ userId: user.id, email: user.email });
    res.json({ token, user, progress: getUserProgress(user.id) });
  } catch (err) {
    res.status(401).json({ error: err?.message || 'Xác thực Google thất bại.' });
  }
});

// Quick Google Email Sync (fallback when GOOGLE_CLIENT_ID is not yet configured so cloud save works right away)
app.post('/api/auth/google/quick', (req, res) => {
  const { email, name, avatar } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Vui lòng nhập địa chỉ Gmail / Email hợp lệ.' });
  }
  const user = upsertGoogleUser({
    email: cleanEmail,
    name: name || cleanEmail.split('@')[0],
    avatar: avatar || '🎮',
    provider: 'google-quick'
  });
  const token = signSessionToken({ userId: user.id, email: user.email });
  res.json({ token, user, progress: getUserProgress(user.id) });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    progress: getUserProgress(req.user.id)
  });
});

app.put('/api/auth/profile', requireAuth, (req, res) => {
  const updated = updateUserProfile(req.user.id, req.body || {});
  res.json({ user: updated });
});

// ==================== CLOUD PROGRESS SAVE ====================

app.get('/api/progress', requireAuth, (req, res) => {
  res.json({
    user: req.user,
    progress: getUserProgress(req.user.id)
  });
});

app.put('/api/progress/:gameId', requireAuth, (req, res) => {
  const saved = saveGameProgress(req.user.id, req.params.gameId, req.body || {});
  if (!saved) return res.status(400).json({ error: 'Không thể lưu quá trình chơi.' });
  res.json(saved);
});

app.delete('/api/progress/:gameId/checkpoint', requireAuth, (req, res) => {
  const progress = clearGameCheckpoint(req.user.id, req.params.gameId);
  res.json({ ok: true, progress });
});

app.post('/api/progress/merge', requireAuth, (req, res) => {
  const merged = mergeGuestProgress(req.user.id, req.body || {});
  res.json(merged || { user: req.user, progress: getUserProgress(req.user.id) });
});

// ==================== CUSTOM GAMES & LEADERBOARD ====================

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

// Serve built web app automatically when present
const webDist = path.resolve(__dirname, '..', '..', 'app', 'dist');
if (fs.existsSync(webDist)) {
  app.use(
    express.static(webDist, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      }
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

server.listen(PORT, '0.0.0.0', () => {
  const lanUrls = getLanIps().map((ip) => `http://${ip}:${PORT}`);
  console.log(`\n🚀 PlayForge Realtime Server listening on http://localhost:${PORT}`);
  console.log(
    `🔐 Google OAuth 2.0: ${isGoogleOAuthConfigured() ? 'ENABLED' : 'Not configured (Quick Gmail Sync enabled; set GOOGLE_CLIENT_ID in server/.env for Google OAuth)'}`
  );
  if (lanUrls.length) {
    console.log(`📱 Android LAN URL(s): ${lanUrls.join(', ')}`);
  }
});
