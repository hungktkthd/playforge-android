import type {
  AuthConfig,
  BuiltinGame,
  CustomGame,
  LeaderboardEntry,
  PlayerProfile,
  SaveProgressPayload,
  ServerHealth,
  UserProgressStore,
} from '../types';
import { getAuthToken, getServerUrl } from './config';

export const BUILTIN_GAMES: BuiltinGame[] = [
  {
    id: 'caro',
    title: 'Cờ Caro Online',
    subtitle: 'Gomoku 15×15 • 2 Người / Bot AI',
    description: 'Đấu trí 5 quân thẳng hàng thời gian thực với bạn bè qua mã phòng hoặc luyện tập cùng AI (tự động lưu bàn cờ đang đánh).',
    icon: '⭕',
    gradient: 'from-cyan-500/25 via-blue-600/20 to-indigo-900/40',
    accent: '#00F0FF',
    minPlayers: 2,
    maxPlayers: 2,
    tags: ['Online 1v1', 'Lưu bàn cờ', 'Có Bot AI'],
  },
  {
    id: 'snake',
    title: 'Đấu Trường Rắn Neon',
    subtitle: 'Multiplayer 2–4 Người • 20Hz Realtime',
    description: 'Điều khiển rắn neon ăn năng lượng, lớn nhanh và cắt đầu đối thủ. Tự động lưu kỷ lục & điểm đang chơi.',
    icon: '🐍',
    gradient: 'from-emerald-500/25 via-teal-600/20 to-cyan-900/40',
    accent: '#22C55E',
    minPlayers: 1,
    maxPlayers: 4,
    tags: ['Online 4P', 'Arcade', 'Lưu kỷ lục'],
  },
  {
    id: 'quiz',
    title: 'Đố Vui Tốc Độ',
    subtitle: 'Quiz Arena • Tối đa 8 Người',
    description: 'Trả lời câu hỏi nhanh nhất để nhận thưởng tốc độ, tự động lưu câu hỏi đang làm dở để chơi tiếp.',
    icon: '🧠',
    gradient: 'from-violet-500/25 via-purple-600/20 to-fuchsia-900/40',
    accent: '#A855F7',
    minPlayers: 1,
    maxPlayers: 8,
    tags: ['Online 8P', 'Lưu tiến trình', 'Đua điểm'],
  },
];

export const HTML5_TEMPLATES = [
  {
    id: 'meteor-dodge',
    name: 'Né Thiên Thạch (Cloud Save SDK)',
    icon: '☄️',
    accent: '#00F0FF',
    description: 'Di chuyển phi thuyền né mưa thiên thạch, tự lưu kỷ lục lên tài khoản Google.',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #070B16; color: #fff; font-family: system-ui, sans-serif; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
  #hud { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 800; pointer-events: none; font-size: 14px; }
  #ov { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(7,11,22,.82); text-align: center; padding: 20px; }
  button { margin-top: 16px; padding: 14px 30px; border: none; border-radius: 14px; font-weight: 800; font-size: 16px; background: linear-gradient(135deg,#00F0FF,#7C3AED); color: #fff; cursor: pointer; }
</style>
</head>
<body>
<div id="hud"><span>ĐIỂM: <b id="s">0</b></span><span>KỶ LỤC: <b id="best">0</b></span></div>
<div id="ov">
  <h1 style="color:#00F0FF;font-size:26px">☄️ NÉ THIÊN THẠCH</h1>
  <p id="m" style="color:#cbd5e1;margin-top:8px">Chạm & kéo ngang màn hình để né thiên thạch đỏ và ăn sao vàng!</p>
  <button id="b">BẮT ĐẦU</button>
</div>
<canvas id="c"></canvas>
<script>
const c = document.getElementById('c'), ctx = c.getContext('2d');
const sEl = document.getElementById('s'), bestEl = document.getElementById('best'), ov = document.getElementById('ov'), m = document.getElementById('m'), b = document.getElementById('b');
let W = 360, H = 640, px = 180, score = 0, best = 0, alive = false, items = [], t = 0;
function rs() { W = innerWidth; H = innerHeight; c.width = W; c.height = H; px = W / 2; }
addEventListener('resize', rs); rs();
window.PlayForge?.loadProgress().then(saved => {
  if (saved?.best) { best = saved.best; bestEl.textContent = best; }
});
addEventListener('pointermove', e => { if (alive) px = Math.max(24, Math.min(W - 24, e.clientX)); });
addEventListener('pointerdown', e => { if (alive) px = Math.max(24, Math.min(W - 24, e.clientX)); });
b.onclick = () => { score = 0; t = 0; items = []; alive = true; sEl.textContent = 0; ov.style.display = 'none'; };
(function loop() {
  requestAnimationFrame(loop);
  ctx.fillStyle = '#070B16'; ctx.fillRect(0, 0, W, H);
  if (alive) {
    t++;
    const mult = 1 + Math.min(2.5, t / 900);
    if (t % 22 === 0) items.push({ x: 20 + Math.random() * (W - 40), y: -20, vy: (3 + Math.random() * 2.5) * mult, star: Math.random() < 0.3 });
    if (t % 12 === 0) { score += 5; sEl.textContent = score; window.PlayForge?.reportLiveScore(score); }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; it.y += it.vy;
      if (Math.hypot(it.x - px, it.y - (H - 80)) < 28) {
        if (it.star) { score += 50; sEl.textContent = score; items.splice(i, 1); continue; }
        alive = false;
        if (score > best) { best = score; bestEl.textContent = best; }
        window.PlayForge?.saveProgress({ best }, 'Kỷ lục: ' + best + ' điểm');
        window.PlayForge?.submitScore(score);
        m.textContent = 'Va chạm! Bạn đạt ' + score + ' điểm (Đã lưu tiến trình).';
        b.textContent = 'CHƠI LẠI'; ov.style.display = 'flex';
      }
      if (it.y > H + 30) items.splice(i, 1);
    }
  }
  for (const it of items) {
    ctx.fillStyle = it.star ? '#FACC15' : '#F43F5E';
    ctx.beginPath(); ctx.arc(it.x, it.y, it.star ? 11 : 14, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#00F0FF';
  ctx.beginPath(); ctx.moveTo(px, H - 98); ctx.lineTo(px - 18, H - 64); ctx.lineTo(px + 18, H - 64); ctx.closePath(); ctx.fill();
})();
</script>
</body>
</html>`
  },
  {
    id: 'multiplayer-clicker',
    name: 'Đua Bấm Năng Lượng (Online + Save)',
    icon: '⚡',
    accent: '#22C55E',
    description: 'Tận dụng PlayForge.saveProgress(), loadProgress() và sendEvent() cho phòng Online!',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; background: radial-gradient(circle,#172554,#090B14); color: #fff; font-family: system-ui,sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 20px; text-align: center; }
  #orb { width: 170px; height: 170px; border-radius: 50%; border: 4px solid #00F0FF; background: radial-gradient(circle at 35% 35%,#38BDF8,#7C3AED); box-shadow: 0 0 45px rgba(0,240,255,.5); font-size: 46px; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .06s; }
  #orb:active { transform: scale(.9); }
  #feed { font-size: 13px; color: #94A3B8; min-height: 22px; }
  #save { padding: 10px 22px; border-radius: 12px; border: 1px solid #22C55E; background: rgba(34,197,94,.2); color: #4ADE80; font-weight: 800; cursor: pointer; }
</style>
</head>
<body>
  <h2 style="color:#00F0FF">⚡ SẠC LÕI NĂNG LƯỢNG</h2>
  <div style="font-size:44px;font-weight:900" id="sc">0</div>
  <div id="orb">⚡</div>
  <div id="feed">Đang tải tiến trình đã lưu...</div>
  <button id="save">💾 LƯU TIẾN TRÌNH & ĐIỂM</button>
<script>
let score = 0;
const sc = document.getElementById('sc');
const feed = document.getElementById('feed');
window.PlayForge?.loadProgress().then(saved => {
  if (saved?.score) {
    score = saved.score;
    sc.textContent = score;
    feed.textContent = '☁️ Đã khôi phục ' + score + ' năng lượng từ tài khoản của bạn!';
  } else {
    feed.textContent = 'Chạm liên tục để tích năng lượng & lưu tự động!';
  }
});
document.getElementById('orb').addEventListener('pointerdown', () => {
  score += 10;
  sc.textContent = score;
  window.PlayForge?.reportLiveScore(score);
  if (score % 100 === 0) {
    window.PlayForge?.saveProgress({ score }, 'Đang có ' + score + ' năng lượng');
    window.PlayForge?.sendEvent({ type: 'burst', score });
  }
});
document.getElementById('save').addEventListener('click', () => {
  if (score > 0) {
    window.PlayForge?.saveProgress({ score }, 'Đang có ' + score + ' năng lượng');
    window.PlayForge?.submitScore(score);
    feed.textContent = '✅ Đã lưu ' + score + ' điểm vào quá trình chơi!';
  }
});
window.PlayForge?.onEvent((ev) => {
  if (ev?.data?.type === 'burst') {
    feed.textContent = '🔥 Một người chơi trong phòng vừa đạt mốc ' + ev.data.score + ' điểm!';
  }
});
</script>
</body>
</html>`
  }
];

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getServerUrl();
  const token = getAuthToken();
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Lỗi kết nối (${res.status})`);
  }
  return data as T;
}

export async function fetchHealth(customBase?: string): Promise<ServerHealth> {
  const base = (customBase || getServerUrl()).replace(/\/+$/, '');
  const res = await fetch(`${base}/api/health`);
  if (!res.ok) throw new Error('Server không phản hồi');
  return res.json();
}

// ==================== GOOGLE AUTH & CLOUD SAVE API ====================

export async function fetchAuthConfig(): Promise<AuthConfig> {
  return request<AuthConfig>('/api/auth/config');
}

export async function fetchCurrentAccount(): Promise<{
  user: PlayerProfile;
  progress: UserProgressStore;
}> {
  return request('/api/auth/me');
}

export async function quickGoogleSignIn(payload: {
  email: string;
  name?: string;
  avatar?: string;
}): Promise<{ token: string; user: PlayerProfile; progress: UserProgressStore }> {
  return request('/api/auth/google/quick', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateCloudProfile(payload: {
  name?: string;
  avatar?: string;
}): Promise<{ user: PlayerProfile }> {
  return request('/api/auth/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function saveCloudProgress(
  gameId: string,
  payload: SaveProgressPayload
): Promise<{ user: PlayerProfile; progress: UserProgressStore }> {
  return request(`/api/progress/${encodeURIComponent(gameId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function clearCloudCheckpoint(
  gameId: string
): Promise<{ ok: boolean; progress: UserProgressStore }> {
  return request(`/api/progress/${encodeURIComponent(gameId)}/checkpoint`, {
    method: 'DELETE',
  });
}

export async function mergeLocalProgressToCloud(
  localStore: UserProgressStore
): Promise<{ user: PlayerProfile; progress: UserProgressStore }> {
  return request('/api/progress/merge', {
    method: 'POST',
    body: JSON.stringify(localStore),
  });
}

// ==================== GAMES & LEADERBOARD ====================

export async function fetchCustomGames(): Promise<CustomGame[]> {
  const data = await request<{ games: CustomGame[] }>('/api/games');
  return data.games || [];
}

export async function publishCustomGame(payload: Partial<CustomGame>): Promise<CustomGame> {
  const data = await request<{ game: CustomGame }>('/api/games', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.game;
}

export async function editCustomGame(id: string, payload: Partial<CustomGame>): Promise<CustomGame> {
  const data = await request<{ game: CustomGame }>(`/api/games/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.game;
}

export async function removeCustomGame(id: string): Promise<void> {
  await request(`/api/games/${id}`, { method: 'DELETE' });
}

export async function recordGamePlay(id: string): Promise<void> {
  await request(`/api/games/${id}/play`, { method: 'POST' }).catch(() => {});
}

export async function likeCustomGame(id: string): Promise<CustomGame> {
  const data = await request<{ game: CustomGame }>(`/api/games/${id}/like`, {
    method: 'POST',
  });
  return data.game;
}

export async function fetchLeaderboard(gameId = 'all'): Promise<LeaderboardEntry[]> {
  const data = await request<{ entries: LeaderboardEntry[] }>(
    `/api/leaderboard?gameId=${encodeURIComponent(gameId)}`
  );
  return data.entries || [];
}

export async function postScore(payload: {
  gameId: string;
  gameName: string;
  playerName: string;
  avatar: string;
  score: number;
}): Promise<LeaderboardEntry> {
  const data = await request<{ entry: LeaderboardEntry }>('/api/leaderboard', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.entry;
}
