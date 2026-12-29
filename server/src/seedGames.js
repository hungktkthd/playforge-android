export const SEED_CUSTOM_GAMES = [
  {
    id: 'custom-cyber-flap',
    title: 'Cyber Flap Neon',
    description: 'Chạm màn hình để điều khiển drone bay qua cột laser neon. Tích hợp bảng xếp hạng Online!',
    category: 'arcade',
    type: 'code',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '🚀',
    accent: '#00F0FF',
    plays: 148,
    likes: 42,
    createdAt: '2026-12-20T08:00:00.000Z',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #070B16; font-family: system-ui, sans-serif; color: #fff; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
  #hud { position: fixed; top: 14px; left: 0; right: 0; display: flex; justify-content: space-between; padding: 0 18px; pointer-events: none; z-index: 2; }
  .pill { background: rgba(15,23,42,.75); border: 1px solid rgba(0,240,255,.35); padding: 6px 14px; border-radius: 999px; font-weight: 800; font-size: 15px; backdrop-filter: blur(8px); }
  #overlay { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(7,11,22,.72); backdrop-filter: blur(6px); z-index: 3; text-align: center; padding: 24px; }
  h1 { font-size: 28px; letter-spacing: .5px; background: linear-gradient(90deg,#00F0FF,#A855F7); -webkit-background-clip: text; color: transparent; margin-bottom: 8px; }
  p { color: #cbd5e1; font-size: 14px; margin-bottom: 18px; max-width: 280px; }
  button { background: linear-gradient(135deg,#00F0FF,#7C3AED); border: none; color: #fff; font-weight: 800; font-size: 16px; padding: 14px 32px; border-radius: 16px; cursor: pointer; box-shadow: 0 10px 30px rgba(0,240,255,.3); }
  button:active { transform: scale(.96); }
</style>
</head>
<body>
<div id="hud">
  <div class="pill">ĐIỂM: <span id="score">0</span></div>
  <div class="pill">CAO NHẤT: <span id="best">0</span></div>
</div>
<div id="overlay">
  <h1>CYBER FLAP NEON</h1>
  <p id="msg">Chạm bất kỳ đâu trên màn hình (hoặc phím Space) để bay vượt qua cột laser!</p>
  <button id="startBtn">BẮT ĐẦU CHƠI</button>
</div>
<canvas id="c"></canvas>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const msgEl = document.getElementById('msg');
const startBtn = document.getElementById('startBtn');

let W = 360, H = 640;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

let best = Number(localStorage.getItem('pf_cyberflap_best') || 0);
bestEl.textContent = best;
let state = 'idle';
let bird = { x: 90, y: 240, vy: 0, r: 15 };
let pipes = [];
let particles = [];
let score = 0;
let frame = 0;

function resetGame() {
  bird = { x: Math.min(110, W * 0.28), y: H * 0.45, vy: -5, r: 15 };
  pipes = [];
  particles = [];
  score = 0;
  frame = 0;
  scoreEl.textContent = '0';
  state = 'playing';
  overlay.style.display = 'none';
}

function flap() {
  if (state !== 'playing') return;
  bird.vy = -7.4;
  for (let i = 0; i < 6; i++) {
    particles.push({
      x: bird.x - 10, y: bird.y + 4,
      vx: -2 - Math.random() * 2, vy: (Math.random() - 0.5) * 3,
      life: 1, color: i % 2 ? '#00F0FF' : '#A855F7'
    });
  }
}

function gameOver() {
  if (state === 'over') return;
  state = 'over';
  if (score > best) {
    best = score;
    localStorage.setItem('pf_cyberflap_best', String(best));
    bestEl.textContent = best;
  }
  if (window.PlayForge && score > 0) {
    window.PlayForge.submitScore(score);
  }
  msgEl.textContent = 'Bạn đạt ' + score + ' điểm! Điểm đã được đồng bộ lên bảng xếp hạng.';
  startBtn.textContent = 'CHƠI LẠI';
  overlay.style.display = 'flex';
}

startBtn.addEventListener('click', (e) => { e.stopPropagation(); resetGame(); });
window.addEventListener('pointerdown', () => { if (state === 'playing') flap(); });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code === 'ArrowUp') {
    e.preventDefault();
    if (state === 'playing') flap();
    else resetGame();
  }
});

function loop() {
  requestAnimationFrame(loop);
  ctx.fillStyle = '#070B16';
  ctx.fillRect(0, 0, W, H);

  // Grid background
  ctx.strokeStyle = 'rgba(0,240,255,0.06)';
  ctx.lineWidth = 1;
  const offset = (frame * 1.5) % 36;
  for (let x = -offset; x < W; x += 36) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += 36) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  if (state === 'playing') {
    frame++;
    bird.vy += 0.36;
    bird.y += bird.vy;

    if (frame % 95 === 0) {
      const gap = Math.max(138, Math.min(170, H * 0.27));
      const topH = 65 + Math.random() * (H - gap - 130);
      pipes.push({ x: W + 30, w: 54, topH, gap, passed: false });
    }

    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= 2.85 + Math.min(1.6, score * 0.04);
      if (!p.passed && p.x + p.w < bird.x) {
        p.passed = true;
        score += 10;
        scoreEl.textContent = score;
        if (window.PlayForge) window.PlayForge.reportLiveScore(score);
      }
      if (p.x + p.w < -40) pipes.splice(i, 1);

      // Collision
      if (bird.x + bird.r - 3 > p.x && bird.x - bird.r + 3 < p.x + p.w) {
        if (bird.y - bird.r + 3 < p.topH || bird.y + bird.r - 3 > p.topH + p.gap) {
          gameOver();
        }
      }
    }

    if (bird.y + bird.r > H || bird.y - bird.r < 0) gameOver();
  }

  // Draw pipes
  for (const p of pipes) {
    const grad = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
    grad.addColorStop(0, '#4C1D95');
    grad.addColorStop(0.5, '#7C3AED');
    grad.addColorStop(1, '#3B0764');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#00F0FF';
    ctx.lineWidth = 2;
    ctx.fillRect(p.x, 0, p.w, p.topH);
    ctx.strokeRect(p.x, 0, p.w, p.topH);
    const botY = p.topH + p.gap;
    ctx.fillRect(p.x, botY, p.w, H - botY);
    ctx.strokeRect(p.x, botY, p.w, H - botY);
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx; pt.y += pt.vy; pt.life -= 0.04;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = pt.life;
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, 4 * pt.life, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Bird drone
  ctx.save();
  ctx.translate(bird.x, bird.y);
  ctx.rotate(Math.max(-0.5, Math.min(0.8, bird.vy * 0.07)));
  ctx.shadowColor = '#00F0FF';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#00F0FF';
  ctx.beginPath(); ctx.arc(0, 0, bird.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#090B14';
  ctx.beginPath(); ctx.arc(5, -3, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(7, -4, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
loop();
</script>
</body>
</html>`
  },
  {
    id: 'custom-neon-breaker',
    title: 'Neon Brick Breaker',
    description: 'Kéo ngón tay điều khiển thanh năng lượng phá vỡ toàn bộ khối gạch neon đa tầng!',
    category: 'arcade',
    type: 'code',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '🧱',
    accent: '#A855F7',
    plays: 112,
    likes: 35,
    createdAt: '2026-12-21T09:30:00.000Z',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #090B14; font-family: system-ui, sans-serif; color: #fff; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
  #hud { position: fixed; top: 12px; left: 16px; right: 16px; display: flex; justify-content: space-between; pointer-events: none; font-weight: 800; font-size: 14px; }
  .tag { background: rgba(18,23,40,.85); border: 1px solid rgba(168,85,247,.4); padding: 6px 12px; border-radius: 999px; }
  #banner { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(9,11,20,.78); text-align: center; padding: 20px; }
  button { margin-top: 16px; padding: 13px 30px; border-radius: 14px; border: none; font-weight: 800; font-size: 15px; color: #fff; background: linear-gradient(135deg,#A855F7,#EC4899); cursor: pointer; }
</style>
</head>
<body>
<div id="hud">
  <div class="tag">ĐIỂM: <span id="sc">0</span></div>
  <div class="tag">MẠNG: <span id="lv">❤️❤️❤️</span></div>
</div>
<div id="banner">
  <h2 style="font-size:26px;color:#E879F9">NEON BRICK BREAKER</h2>
  <p id="bmsg" style="color:#cbd5e1;margin-top:8px;font-size:14px">Vuốt ngang màn hình để đỡ bóng và phá sạch gạch!</p>
  <button id="btn">CHƠI NGAY</button>
</div>
<canvas id="c"></canvas>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const scEl = document.getElementById('sc');
const lvEl = document.getElementById('lv');
const banner = document.getElementById('banner');
const bmsg = document.getElementById('bmsg');
const btn = document.getElementById('btn');

let W = 360, H = 640;
let paddle = { x: 130, w: 96, h: 14 };
let ball = { x: 180, y: 400, vx: 3.8, vy: -4.4, r: 8 };
let bricks = [];
let score = 0, lives = 3, running = false, level = 1;
const colors = ['#F43F5E', '#F59E0B', '#22C55E', '#00F0FF', '#A855F7'];

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paddle.w = Math.min(115, Math.max(82, W * 0.25));
}
window.addEventListener('resize', resize);
resize();

function buildBricks() {
  bricks = [];
  const cols = W > 440 ? 8 : 6;
  const rows = 5;
  const pad = 8;
  const bw = (W - pad * (cols + 1)) / cols;
  const bh = 22;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      bricks.push({ x: pad + c * (bw + pad), y: 64 + r * (bh + pad), w: bw, h: bh, alive: true, color: colors[r % colors.length] });
    }
  }
}

function resetBall() {
  ball.x = W / 2;
  ball.y = H - 110;
  const speed = 4.2 + level * 0.4;
  ball.vx = (Math.random() > 0.5 ? 1 : -1) * speed * 0.78;
  ball.vy = -speed;
}

function startGame() {
  score = 0; lives = 3; level = 1;
  scEl.textContent = '0';
  lvEl.textContent = '❤️❤️❤️';
  paddle.x = W / 2 - paddle.w / 2;
  buildBricks();
  resetBall();
  running = true;
  banner.style.display = 'none';
}

btn.addEventListener('click', startGame);

function movePaddle(clientX) {
  paddle.x = Math.max(8, Math.min(W - paddle.w - 8, clientX - paddle.w / 2));
}
window.addEventListener('pointermove', (e) => movePaddle(e.clientX));
window.addEventListener('pointerdown', (e) => movePaddle(e.clientX));

function tick() {
  requestAnimationFrame(tick);
  ctx.fillStyle = '#090B14';
  ctx.fillRect(0, 0, W, H);

  if (running) {
    ball.x += ball.vx;
    ball.y += ball.vy;

    if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x + ball.r > W) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }

    const py = H - 72;
    if (ball.vy > 0 && ball.y + ball.r >= py && ball.y - ball.r <= py + paddle.h && ball.x >= paddle.x - 4 && ball.x <= paddle.x + paddle.w + 4) {
      const hit = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
      ball.vx = hit * 5.6;
      ball.vy = -Math.abs(ball.vy);
    }

    let remaining = 0;
    for (const b of bricks) {
      if (!b.alive) continue;
      remaining++;
      if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + b.w && ball.y + ball.r > b.y && ball.y - ball.r < b.y + b.h) {
        b.alive = false;
        remaining--;
        ball.vy *= -1;
        score += 20;
        scEl.textContent = score;
        if (window.PlayForge) window.PlayForge.reportLiveScore(score);
        break;
      }
    }

    if (remaining === 0) {
      level++;
      score += 100;
      scEl.textContent = score;
      buildBricks();
      resetBall();
    }

    if (ball.y > H + 20) {
      lives--;
      lvEl.textContent = '❤️'.repeat(Math.max(0, lives)) || '💀';
      if (lives <= 0) {
        running = false;
        if (window.PlayForge && score > 0) window.PlayForge.submitScore(score);
        bmsg.textContent = 'Hết mạng! Tổng điểm: ' + score + ' (Đã lưu bảng xếp hạng)';
        btn.textContent = 'CHƠI LẠI';
        banner.style.display = 'flex';
      } else {
        resetBall();
      }
    }
  }

  for (const b of bricks) {
    if (!b.alive) continue;
    ctx.fillStyle = b.color;
    ctx.shadowColor = b.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 6);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  const py = H - 72;
  const pg = ctx.createLinearGradient(paddle.x, py, paddle.x + paddle.w, py);
  pg.addColorStop(0, '#00F0FF'); pg.addColorStop(1, '#A855F7');
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.roundRect(paddle.x, py, paddle.w, paddle.h, 8); ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.shadowColor = '#00F0FF'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}
tick();
</script>
</body>
</html>`
  },
  {
    id: 'custom-lava-escape',
    title: 'Đảo Dung Nham (Map Tự Tạo)',
    description: 'Màn chơi thiết kế bằng Game Studio! Thu thập hết xu vàng, né dung nham & robot tuần tra để về đích.',
    category: 'platformer',
    type: 'map',
    author: 'Minh Khôi Dev',
    authorId: 'community-1',
    icon: '🌋',
    accent: '#F59E0B',
    plays: 96,
    likes: 29,
    createdAt: '2026-12-23T14:20:00.000Z',
    mapData: {
      cols: 15,
      rows: 11,
      theme: 'lava',
      mode: 'topdown',
      grid: [
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
        [1,2,0,0,4,1,0,0,0,4,0,0,0,3,1],
        [1,0,1,1,0,1,0,5,5,5,0,1,1,0,1],
        [1,0,0,4,0,0,0,4,0,0,0,4,1,0,1],
        [1,1,1,0,1,1,1,0,1,1,5,0,1,0,1],
        [1,4,0,0,0,6,0,0,0,0,0,0,0,4,1],
        [1,0,1,5,1,1,0,1,1,1,0,1,5,1,1],
        [1,0,0,0,0,4,0,0,4,1,0,0,0,4,1],
        [1,5,5,1,0,1,1,5,0,1,0,6,1,0,1],
        [1,4,0,0,0,0,0,0,0,0,0,0,4,0,1],
        [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
      ]
    }
  },
  {
    id: 'custom-reflex-duel',
    title: 'Tap Blitz 20 Giây',
    description: 'Bấm trúng các mục tiêu phát sáng nhanh nhất trong 20 giây! Hỗ trợ đua điểm trực tiếp trong phòng Online.',
    category: 'reflex',
    type: 'code',
    author: 'Linh Arcade',
    authorId: 'community-2',
    icon: '⚡',
    accent: '#22C55E',
    plays: 83,
    likes: 24,
    createdAt: '2026-12-25T16:10:00.000Z',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: radial-gradient(circle at top, #132A2E, #070B14); font-family: system-ui, sans-serif; color: #fff; display: flex; flex-direction: column; }
  .top { display: flex; justify-content: space-between; padding: 14px 16px; font-weight: 800; }
  .box { background: rgba(15,23,42,.8); border: 1px solid rgba(34,197,94,.4); border-radius: 14px; padding: 8px 14px; font-size: 14px; }
  #arena { flex: 1; position: relative; overflow: hidden; }
  .target { position: absolute; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 900; cursor: pointer; transform: translate(-50%,-50%) scale(1); transition: transform .08s; box-shadow: 0 0 24px currentColor; }
  .target:active { transform: translate(-50%,-50%) scale(.82); }
  #cover { position: fixed; inset: 0; background: rgba(7,11,20,.82); display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 24px; z-index: 10; }
  button { margin-top: 16px; background: linear-gradient(135deg,#22C55E,#06B6D4); border: none; color: #051314; font-weight: 900; font-size: 16px; padding: 14px 32px; border-radius: 16px; cursor: pointer; }
</style>
</head>
<body>
<div class="top">
  <div class="box">ĐIỂM: <span id="sc">0</span></div>
  <div class="box">COMBO: x<span id="cb">1</span></div>
  <div class="box">⏱ <span id="tm">20.0</span>s</div>
</div>
<div id="arena"></div>
<div id="cover">
  <h1 style="font-size:28px;color:#4ADE80">⚡ TAP BLITZ 20s</h1>
  <p id="cmsg" style="color:#cbd5e1;margin-top:8px;max-width:280px">Bấm nhanh các mục tiêu neon để tăng combo! Bấm hụt mục tiêu đỏ sẽ bị trừ điểm.</p>
  <button id="go">BẮT ĐẦU</button>
</div>
<script>
const arena = document.getElementById('arena');
const scEl = document.getElementById('sc');
const cbEl = document.getElementById('cb');
const tmEl = document.getElementById('tm');
const cover = document.getElementById('cover');
const cmsg = document.getElementById('cmsg');
const goBtn = document.getElementById('go');

let score = 0, combo = 1, timeLeft = 20, timer = null, spawner = null, active = false;

function spawn() {
  if (!active) return;
  const el = document.createElement('div');
  const isBomb = Math.random() < 0.18;
  const size = isBomb ? 58 : 54 + Math.random() * 24;
  const rect = arena.getBoundingClientRect();
  const x = 44 + Math.random() * Math.max(60, rect.width - 88);
  const y = 44 + Math.random() * Math.max(60, rect.height - 88);
  el.className = 'target';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  el.style.background = isBomb ? 'radial-gradient(#FB7185,#BE123C)' : 'radial-gradient(#4ADE80,#0891B2)';
  el.style.color = isBomb ? '#FB7185' : '#22C55E';
  el.innerHTML = '<span style="color:#fff;font-size:20px">' + (isBomb ? '💣' : '+' + (10 * combo)) + '</span>';

  const life = setTimeout(() => el.remove(), isBomb ? 1400 : 1250);
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    clearTimeout(life);
    el.remove();
    if (isBomb) {
      combo = 1;
      score = Math.max(0, score - 25);
    } else {
      score += 10 * combo;
      combo = Math.min(8, combo + 1);
    }
    scEl.textContent = score;
    cbEl.textContent = combo;
    if (window.PlayForge) window.PlayForge.reportLiveScore(score);
  });
  arena.appendChild(el);
}

function start() {
  score = 0; combo = 1; timeLeft = 20; active = true;
  scEl.textContent = '0'; cbEl.textContent = '1'; tmEl.textContent = '20.0';
  arena.innerHTML = '';
  cover.style.display = 'none';
  spawn(); spawn();
  spawner = setInterval(spawn, 420);
  timer = setInterval(() => {
    timeLeft = Math.max(0, timeLeft - 0.1);
    tmEl.textContent = timeLeft.toFixed(1);
    if (timeLeft <= 0) finish();
  }, 100);
}

function finish() {
  active = false;
  clearInterval(timer); clearInterval(spawner);
  arena.innerHTML = '';
  if (window.PlayForge && score > 0) window.PlayForge.submitScore(score);
  cmsg.textContent = 'Hết giờ! Bạn đạt ' + score + ' điểm!';
  goBtn.textContent = 'CHƠI LẠI';
  cover.style.display = 'flex';
}

goBtn.addEventListener('click', start);
</script>
</body>
</html>`
  },
  {
    id: 'custom-forest-maze',
    title: 'Mê Cung Rừng Đêm 3D',
    description: 'Khám phá mê cung rừng đêm 3D, thu thập toàn bộ xu vàng, né robot tuần tra & tiến vào cổng dịch chuyển!',
    category: 'platformer',
    type: 'map',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '🌲',
    accent: '#10B981',
    plays: 86,
    likes: 29,
    createdAt: '2026-12-29T04:00:00.000Z',
    mapData: {
      cols: 15,
      rows: 11,
      theme: 'forest',
      mode: 'topdown',
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 0, 0, 4, 1, 0, 0, 0, 0, 4, 0, 0, 0, 1],
        [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 4, 1, 6, 0, 0, 0, 0, 1],
        [1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 4, 1],
        [1, 4, 0, 0, 0, 5, 0, 0, 0, 0, 1, 0, 1, 0, 1],
        [1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 0, 0, 1],
        [1, 0, 0, 6, 0, 0, 4, 0, 0, 0, 5, 0, 1, 0, 1],
        [1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 1, 0, 1],
        [1, 4, 0, 0, 0, 0, 0, 4, 0, 0, 1, 0, 0, 3, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ]
    }
  },
  {
    id: 'custom-star-catcher',
    title: 'Hứng Sao Neon',
    description: 'Kéo giỏ năng lượng hứng thật nhiều sao vàng rơi từ vũ trụ & né thiên thạch đỏ nguy hiểm!',
    category: 'arcade',
    type: 'code',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '⭐',
    accent: '#FACC15',
    plays: 74,
    likes: 22,
    createdAt: '2026-12-29T04:15:00.000Z',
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
  #ov { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(7,11,22,.84); text-align: center; padding: 20px; }
  button { margin-top: 16px; padding: 14px 30px; border: none; border-radius: 14px; font-weight: 900; font-size: 15px; background: linear-gradient(135deg,#FACC15,#F97316); color: #090B14; cursor: pointer; }
</style>
</head>
<body>
<div id="hud"><span>⭐ <b id="s">0</b> đ</span><span>❤️ <b id="l">3</b></span></div>
<div id="ov">
  <h1 style="color:#FACC15;font-size:26px">⭐ HỨNG SAO NEON</h1>
  <p id="m" style="color:#cbd5e1;margin-top:8px">Kéo ngang để hứng sao vàng (+20đ) & né cầu lửa đỏ!</p>
  <button id="b">BẮT ĐẦU</button>
</div>
<canvas id="c"></canvas>
<script>
const c = document.getElementById('c'), ctx = c.getContext('2d');
const sEl = document.getElementById('s'), lEl = document.getElementById('l'), ov = document.getElementById('ov'), m = document.getElementById('m'), b = document.getElementById('b');
let W = 360, H = 640, px = 180, score = 0, lives = 3, active = false, items = [], tick = 0;
function rs() { W = innerWidth; H = innerHeight; c.width = W; c.height = H; px = Math.min(W - 40, Math.max(40, px)); }
addEventListener('resize', rs); rs();
addEventListener('pointermove', e => { if (active) px = Math.max(40, Math.min(W - 40, e.clientX)); });
addEventListener('pointerdown', e => { if (active) px = Math.max(40, Math.min(W - 40, e.clientX)); });
b.onclick = () => { score = 0; lives = 3; tick = 0; items = []; active = true; sEl.textContent = 0; lEl.textContent = 3; ov.style.display = 'none'; };
(function loop() {
  requestAnimationFrame(loop);
  ctx.fillStyle = '#070B16'; ctx.fillRect(0, 0, W, H);
  if (active) {
    tick++;
    if (tick % 24 === 0) {
      const bad = Math.random() < 0.28;
      items.push({ x: 20 + Math.random() * (W - 40), y: -20, vy: 3.2 + Math.min(3.5, tick / 400) + Math.random() * 1.4, bad });
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i]; it.y += it.vy;
      if (it.y > H - 90 && it.y < H - 56 && Math.abs(it.x - px) < 42) {
        if (it.bad) {
          lives--; lEl.textContent = lives;
          if (lives <= 0) {
            active = false;
            window.PlayForge?.submitScore(score);
            m.textContent = 'Hết mạng! Bạn đạt ' + score + ' điểm.';
            b.textContent = 'CHƠI LẠI'; ov.style.display = 'flex';
          }
        } else {
          score += 20; sEl.textContent = score;
          window.PlayForge?.reportLiveScore(score);
        }
        items.splice(i, 1); continue;
      }
      if (it.y > H + 24) items.splice(i, 1);
    }
  }
  for (const it of items) {
    ctx.fillStyle = it.bad ? '#F43F5E' : '#FACC15';
    ctx.beginPath(); ctx.arc(it.x, it.y, it.bad ? 13 : 11, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#00F0FF';
  ctx.fillRect(px - 38, H - 76, 76, 16);
})();
</script>
</body>
</html>`
  },
  {
    id: 'custom-cyber-citadel',
    title: 'Thành Trì Cyber 3D',
    description: 'Bản đồ 3D Neon vượt tường thành, né dung nham & robot tuần tra để gom 7 xu vàng tới cổng đích!',
    category: 'platformer',
    type: 'map',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '🏰',
    accent: '#00F0FF',
    plays: 64,
    likes: 19,
    createdAt: '2026-12-29T09:00:00.000Z',
    mapData: {
      cols: 15,
      rows: 11,
      theme: 'cyber',
      mode: 'topdown',
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 0, 0, 4, 0, 1, 0, 4, 0, 0, 0, 4, 0, 1],
        [1, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1],
        [1, 0, 0, 0, 0, 6, 0, 0, 0, 4, 0, 0, 1, 0, 1],
        [1, 1, 1, 0, 1, 1, 0, 5, 1, 1, 0, 0, 0, 4, 1],
        [1, 4, 0, 0, 0, 0, 0, 0, 0, 1, 0, 6, 0, 0, 1],
        [1, 0, 1, 1, 5, 1, 1, 0, 0, 0, 0, 1, 1, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
        [1, 1, 1, 0, 1, 0, 1, 4, 1, 1, 5, 1, 1, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ]
    }
  },
  {
    id: 'custom-neon-dodger',
    title: 'Né Laser Siêu Tốc',
    description: 'Di chuyển phi thuyền mini né tường laser đỏ & ăn lõi năng lượng xanh để leo Top bảng xếp hạng!',
    category: 'arcade',
    type: 'code',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '⚡',
    accent: '#A855F7',
    plays: 52,
    likes: 17,
    createdAt: '2026-12-29T09:15:00.000Z',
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
  button { margin-top: 16px; padding: 14px 30px; border: none; border-radius: 14px; font-weight: 900; font-size: 15px; background: linear-gradient(135deg,#00F0FF,#A855F7); color: #090B14; cursor: pointer; }
</style>
</head>
<body>
<div id="hud"><span>⚡ <b id="s">0</b> đ</span><span id="p">Player</span></div>
<div id="ov">
  <h1 style="color:#00F0FF;font-size:26px">⚡ NÉ LASER SIÊU TỐC</h1>
  <p id="m" style="color:#cbd5e1;margin-top:8px">Kéo ngón tay né tia laser đỏ càng lâu điểm càng cao!</p>
  <button id="b">BẮT ĐẦU</button>
</div>
<canvas id="c"></canvas>
<script>
const c = document.getElementById('c'), ctx = c.getContext('2d');
const sEl = document.getElementById('s'), pEl = document.getElementById('p'), ov = document.getElementById('ov'), m = document.getElementById('m'), b = document.getElementById('b');
if (window.PlayForge && window.PlayForge.getGameInfo) {
  window.PlayForge.getGameInfo().then(info => { if (info && info.playerName) pEl.textContent = info.playerName; }).catch(() => {});
}
let W = 360, H = 640, px = 180, py = 460, score = 0, active = false, lasers = [], tick = 0;
function rs() { W = innerWidth; H = innerHeight; c.width = W; c.height = H; py = H - 110; px = Math.min(W - 24, Math.max(24, px)); }
addEventListener('resize', rs); rs();
addEventListener('pointermove', e => { if (active) px = Math.max(20, Math.min(W - 20, e.clientX)); });
addEventListener('pointerdown', e => { if (active) px = Math.max(20, Math.min(W - 20, e.clientX)); });
b.onclick = () => { score = 0; tick = 0; lasers = []; active = true; sEl.textContent = 0; ov.style.display = 'none'; };
(function loop() {
  requestAnimationFrame(loop);
  ctx.fillStyle = '#070B16'; ctx.fillRect(0, 0, W, H);
  if (active) {
    tick++;
    if (tick % 18 === 0) {
      score += 10; sEl.textContent = score;
      window.PlayForge?.reportLiveScore(score);
    }
    if (tick % 34 === 0) {
      const gapX = 50 + Math.random() * Math.max(60, W - 180);
      lasers.push({ y: -18, gapX, gapW: Math.max(88, 128 - Math.min(34, score / 40)), spd: 3.4 + Math.min(3.8, score / 280) });
    }
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i]; l.y += l.spd;
      if (Math.abs(l.y - py) < 16 && (px < l.gapX + 12 || px > l.gapX + l.gapW - 12)) {
        active = false;
        window.PlayForge?.submitScore(score);
        m.textContent = 'Trúng laser! Điểm của bạn: ' + score + ' đ.';
        b.textContent = 'CHƠI LẠI'; ov.style.display = 'flex';
      }
      if (l.y > H + 24) lasers.splice(i, 1);
    }
  }
  ctx.fillStyle = '#F43F5E';
  for (const l of lasers) {
    ctx.fillRect(0, l.y, l.gapX, 12);
    ctx.fillRect(l.gapX + l.gapW, l.y, W - (l.gapX + l.gapW), 12);
  }
  ctx.fillStyle = '#00F0FF';
  ctx.beginPath(); ctx.arc(px, py, 14, 0, Math.PI * 2); ctx.fill();
})();
</script>
</body>
</html>`
  },
  {
    id: 'custom-volcano-fortress',
    title: 'Pháo Đài Dung Nham 3D',
    description: 'Bản đồ 3D dung nham rực lửa với 8 xu vàng & 2 robot tuần tra — tìm đường tới cổng thoát hiểm!',
    category: 'platformer',
    type: 'map',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '🌋',
    accent: '#F43F5E',
    plays: 78,
    likes: 26,
    createdAt: '2026-12-29T10:00:00.000Z',
    mapData: {
      cols: 15,
      rows: 11,
      theme: 'lava',
      mode: 'topdown',
      grid: [
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 2, 0, 0, 4, 0, 0, 5, 0, 4, 0, 0, 0, 4, 1],
        [1, 0, 1, 1, 0, 1, 0, 0, 0, 1, 1, 0, 1, 0, 1],
        [1, 0, 4, 0, 0, 6, 0, 5, 0, 0, 4, 0, 1, 0, 1],
        [1, 1, 1, 0, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        [1, 4, 0, 0, 0, 0, 0, 1, 0, 0, 0, 6, 5, 0, 1],
        [1, 0, 5, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0, 4, 1],
        [1, 0, 0, 0, 0, 4, 0, 5, 0, 1, 1, 0, 1, 0, 1],
        [1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],
        [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
      ]
    }
  },
  {
    id: 'custom-speed-math',
    title: 'Toán Tốc Độ 30 Giây',
    description: 'Thử thách tính nhẩm nhanh 30 giây! Cộng/trừ/nhân siêu tốc ghi điểm Online lên bảng xếp hạng!',
    category: 'arcade',
    type: 'code',
    author: 'PlayForge Studio',
    authorId: 'system-studio',
    icon: '⚡',
    accent: '#FACC15',
    plays: 69,
    likes: 21,
    createdAt: '2026-12-29T10:15:00.000Z',
    code: `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
  body { width: 100vw; height: 100vh; overflow: hidden; background: #070B16; color: #fff; font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px; gap: 18px; }
  #hud { position: fixed; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-weight: 800; font-size: 14px; }
  #q { font-size: 38px; font-weight: 900; color: #FACC15; text-shadow: 0 0 18px rgba(250,204,21,.45); }
  #opts { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%; max-width: 320px; }
  button.opt { padding: 18px; font-size: 22px; font-weight: 900; border-radius: 16px; border: 2px solid #38bdf8; background: #0f172a; color: #fff; cursor: pointer; }
  button.opt:active { transform: scale(.94); background: #0284c7; }
  #start { padding: 14px 32px; border: none; border-radius: 14px; font-size: 16px; font-weight: 900; background: linear-gradient(135deg,#FACC15,#00F0FF); color: #090B14; cursor: pointer; }
</style>
</head>
<body>
<div id="hud"><span>⚡ <b id="s">0</b> đ</span><span>⏱ <b id="t">30</b>s</span></div>
<div id="q">TOÁN TỐC ĐỘ</div>
<div id="opts"></div>
<button id="start">BẮT ĐẦU 30 GIÂY</button>
<script>
const sEl = document.getElementById('s'), tEl = document.getElementById('t'), qEl = document.getElementById('q'), optsEl = document.getElementById('opts'), stBtn = document.getElementById('start');
let score = 0, timeLeft = 30, timer = null, ans = 0;
function nextQ() {
  const op = ['+','-','×'][Math.floor(Math.random()*3)];
  let a = 2 + Math.floor(Math.random()*12), b = 2 + Math.floor(Math.random()*10);
  if (op === '+') ans = a + b;
  else if (op === '-') { if (a < b) [a,b] = [b,a]; ans = a - b; }
  else { a = 2 + Math.floor(Math.random()*8); b = 2 + Math.floor(Math.random()*8); ans = a * b; }
  qEl.textContent = a + ' ' + op + ' ' + b + ' = ?';
  const set = new Set([ans]);
  while (set.size < 4) set.add(Math.max(0, ans + Math.floor(Math.random()*9) - 4));
  optsEl.innerHTML = '';
  [...set].sort(() => Math.random()-0.5).forEach(v => {
    const btn = document.createElement('button');
    btn.className = 'opt'; btn.textContent = v;
    btn.onclick = () => {
      if (v === ans) { score += 50; sEl.textContent = score; window.PlayForge?.reportLiveScore(score); }
      nextQ();
    };
    optsEl.appendChild(btn);
  });
}
stBtn.onclick = () => {
  score = 0; timeLeft = 30; sEl.textContent = 0; tEl.textContent = 30; stBtn.style.display = 'none';
  if (timer) clearInterval(timer);
  nextQ();
  timer = setInterval(() => {
    timeLeft--; tEl.textContent = timeLeft;
    if (timeLeft <= 0) {
      clearInterval(timer); optsEl.innerHTML = '';
      qEl.textContent = 'ĐẠT ' + score + ' Đ!';
      window.PlayForge?.submitScore(score);
      stBtn.textContent = 'CHƠI LẠI'; stBtn.style.display = 'inline-block';
    }
  }, 1000);
};
</script>
</body>
</html>`
  }
];
