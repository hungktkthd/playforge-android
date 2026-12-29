import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QUIZ_BANK } from '../src/quizBank.js';
import { io } from '../../app/node_modules/socket.io-client/build/esm/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.join(__dirname, '..', 'src', 'index.js');
const TEST_PORT = 4199;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;

let tempDir;
let child;

async function waitForHealth(timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('Test server failed to start in time');
}

function connectSocket() {
  return new Promise((resolve, reject) => {
    const s = io(BASE_URL, { transports: ['websocket', 'polling'], forceNew: true });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve) => {
    if (payload === undefined) socket.emit(event, resolve);
    else socket.emit(event, payload, resolve);
  });
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'playforge-smoke-'));
  child = spawn(process.execPath, [SERVER_ENTRY], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      PLAYFORGE_DATA_DIR: tempDir,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForHealth();
});

after(async () => {
  if (child && !child.killed) {
    child.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 250));
  }
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('GET /api/health returns ok and metadata', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.port, TEST_PORT);

  const statsRes = await fetch(`${BASE_URL}/api/stats`);
  assert.equal(statsRes.status, 200);
  const stats = await statsRes.json();
  assert.equal(stats.ok, true);
  assert.ok(stats.customGamesCount >= 10);
  assert.ok(stats.leaderboardCount >= 30);
});

test('Leaderboard seeds include bowling3d and whack3d', async () => {
  const bowlingRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=bowling3d`);
  const bowling = await bowlingRes.json();
  assert.ok(bowling.entries.length >= 1, 'bowling3d leaderboard should be seeded');
  assert.equal(bowling.entries[0].gameId, 'bowling3d');

  const whackRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=whack3d`);
  const whack = await whackRes.json();
  assert.ok(whack.entries.length >= 1, 'whack3d leaderboard should be seeded');
  assert.equal(whack.entries[0].gameId, 'whack3d');

  const bballRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=basketball3d`);
  const bball = await bballRes.json();
  assert.ok(bball.entries.length >= 1, 'basketball3d leaderboard should be seeded');
  assert.equal(bball.entries[0].gameId, 'basketball3d');

  const sliceRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=fruitslice3d`);
  const slice = await sliceRes.json();
  assert.ok(slice.entries.length >= 1, 'fruitslice3d leaderboard should be seeded');
  assert.equal(slice.entries[0].gameId, 'fruitslice3d');

  const flappyRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=flappy3d`);
  const flappy = await flappyRes.json();
  assert.ok(flappy.entries.length >= 1, 'flappy3d leaderboard should be seeded');
  assert.equal(flappy.entries[0].gameId, 'flappy3d');

  const crossyRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=crossy3d`);
  const crossy = await crossyRes.json();
  assert.ok(crossy.entries.length >= 1, 'crossy3d leaderboard should be seeded');
  assert.equal(crossy.entries[0].gameId, 'crossy3d');

  const mineRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=mine3d`);
  const mine = await mineRes.json();
  assert.ok(mine.entries.length >= 1, 'mine3d leaderboard should be seeded');
  assert.equal(mine.entries[0].gameId, 'mine3d');

  const targetRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=target3d`);
  const target = await targetRes.json();
  assert.ok(target.entries.length >= 1, 'target3d leaderboard should be seeded');
  assert.equal(target.entries[0].gameId, 'target3d');

  const g2048Res = await fetch(`${BASE_URL}/api/leaderboard?gameId=game2048`);
  const g2048 = await g2048Res.json();
  assert.ok(g2048.entries.length >= 1, 'game2048 leaderboard should be seeded');
  assert.equal(g2048.entries[0].gameId, 'game2048');

  const simonRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=simon3d`);
  const simon = await simonRes.json();
  assert.ok(simon.entries.length >= 1, 'simon3d leaderboard should be seeded');
  assert.equal(simon.entries[0].gameId, 'simon3d');

  const golfRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=golf3d`);
  const golf = await golfRes.json();
  assert.ok(golf.entries.length >= 1, 'golf3d leaderboard should be seeded');
  assert.equal(golf.entries[0].gameId, 'golf3d');

  const pianoRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=piano3d`);
  const piano = await pianoRes.json();
  assert.ok(piano.entries.length >= 1, 'piano3d leaderboard should be seeded');
  assert.equal(piano.entries[0].gameId, 'piano3d');

  const brickRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=brick3d`);
  const brick = await brickRes.json();
  assert.ok(brick.entries.length >= 1, 'brick3d leaderboard should be seeded');
  assert.equal(brick.entries[0].gameId, 'brick3d');

  const slideRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=slide3d`);
  const slide = await slideRes.json();
  assert.ok(slide.entries.length >= 1, 'slide3d leaderboard should be seeded');
  assert.equal(slide.entries[0].gameId, 'slide3d');

  const doodleRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=doodle3d`);
  const doodle = await doodleRes.json();
  assert.ok(doodle.entries.length >= 1, 'doodle3d leaderboard should be seeded');
  assert.equal(doodle.entries[0].gameId, 'doodle3d');

  const matchRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=match3d`);
  const match = await matchRes.json();
  assert.ok(match.entries.length >= 1, 'match3d leaderboard should be seeded');
  assert.equal(match.entries[0].gameId, 'match3d');

  const tankRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=tank3d`);
  const tank = await tankRes.json();
  assert.ok(tank.entries.length >= 1, 'tank3d leaderboard should be seeded');
  assert.equal(tank.entries[0].gameId, 'tank3d');

  const mazeRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=mazeball3d`);
  const maze = await mazeRes.json();
  assert.ok(maze.entries.length >= 1, 'mazeball3d leaderboard should be seeded');
  assert.equal(maze.entries[0].gameId, 'mazeball3d');

  const poolRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=pool3d`);
  const pool = await poolRes.json();
  assert.ok(pool.entries.length >= 1, 'pool3d leaderboard should be seeded');
  assert.equal(pool.entries[0].gameId, 'pool3d');

  const runnerRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=runner3d`);
  const runner = await runnerRes.json();
  assert.ok(runner.entries.length >= 1, 'runner3d leaderboard should be seeded');
  assert.equal(runner.entries[0].gameId, 'runner3d');

  const archeryRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=archery3d`);
  const archery = await archeryRes.json();
  assert.ok(archery.entries.length >= 1, 'archery3d leaderboard should be seeded');
  assert.equal(archery.entries[0].gameId, 'archery3d');

  const sortRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=sort3d`);
  const sort = await sortRes.json();
  assert.ok(sort.entries.length >= 1, 'sort3d leaderboard should be seeded');
  assert.equal(sort.entries[0].gameId, 'sort3d');

  const defenseRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=defense3d`);
  const defense = await defenseRes.json();
  assert.ok(defense.entries.length >= 1, 'defense3d leaderboard should be seeded');
  assert.equal(defense.entries[0].gameId, 'defense3d');

  const reversiRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=reversi3d`);
  const reversi = await reversiRes.json();
  assert.ok(reversi.entries.length >= 1, 'reversi3d leaderboard should be seeded');
  assert.equal(reversi.entries[0].gameId, 'reversi3d');

  const hockeyRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=hockey3d`);
  const hockey = await hockeyRes.json();
  assert.ok(hockey.entries.length >= 1, 'hockey3d leaderboard should be seeded');
  assert.equal(hockey.entries[0].gameId, 'hockey3d');

  const connect4Res = await fetch(`${BASE_URL}/api/leaderboard?gameId=connect4_3d`);
  const connect4 = await connect4Res.json();
  assert.ok(connect4.entries.length >= 1, 'connect4_3d leaderboard should be seeded');
  assert.equal(connect4.entries[0].gameId, 'connect4_3d');

  const pinballRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=pinball3d`);
  const pinball = await pinballRes.json();
  assert.ok(pinball.entries.length >= 1, 'pinball3d leaderboard should be seeded');
  assert.equal(pinball.entries[0].gameId, 'pinball3d');

  const lightsRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=lights3d`);
  const lights = await lightsRes.json();
  assert.ok(lights.entries.length >= 1, 'lights3d leaderboard should be seeded');
  assert.equal(lights.entries[0].gameId, 'lights3d');

  const blockfitRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=blockfit3d`);
  const blockfit = await blockfitRes.json();
  assert.ok(blockfit.entries.length >= 1, 'blockfit3d leaderboard should be seeded');
  assert.equal(blockfit.entries[0].gameId, 'blockfit3d');

  const curlingRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=curling3d`);
  const curling = await curlingRes.json();
  assert.ok(curling.entries.length >= 1, 'curling3d leaderboard should be seeded');
  assert.equal(curling.entries[0].gameId, 'curling3d');

  const heliRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=heli3d`);
  const heli = await heliRes.json();
  assert.ok(heli.entries.length >= 1, 'heli3d leaderboard should be seeded');
  assert.equal(heli.entries[0].gameId, 'heli3d');

  const checkersRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=checkers3d`);
  const checkers = await checkersRes.json();
  assert.ok(checkers.entries.length >= 1, 'checkers3d leaderboard should be seeded');
  assert.equal(checkers.entries[0].gameId, 'checkers3d');

  const towerRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=tower3d`);
  const tower = await towerRes.json();
  assert.ok(tower.entries.length >= 1, 'tower3d leaderboard should be seeded');
  assert.equal(tower.entries[0].gameId, 'tower3d');

  const meteorRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=meteor3d`);
  const meteor = await meteorRes.json();
  assert.ok(meteor.entries.length >= 1, 'meteor3d leaderboard should be seeded');
  assert.equal(meteor.entries[0].gameId, 'meteor3d');

  const knifeRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=knife3d`);
  const knife = await knifeRes.json();
  assert.ok(knife.entries.length >= 1, 'knife3d leaderboard should be seeded');
  assert.equal(knife.entries[0].gameId, 'knife3d');

  const pipesRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=pipes3d`);
  const pipes = await pipesRes.json();
  assert.ok(pipes.entries.length >= 1, 'pipes3d leaderboard should be seeded');
  assert.equal(pipes.entries[0].gameId, 'pipes3d');

  const dartRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=dart3d`);
  const dart = await dartRes.json();
  assert.ok(dart.entries.length >= 1, 'dart3d leaderboard should be seeded');
  assert.equal(dart.entries[0].gameId, 'dart3d');

  const sudokuRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=sudoku3d`);
  const sudoku = await sudokuRes.json();
  assert.ok(sudoku.entries.length >= 1, 'sudoku3d leaderboard should be seeded');
  assert.equal(sudoku.entries[0].gameId, 'sudoku3d');

  const floodRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=flood3d`);
  const flood = await floodRes.json();
  assert.ok(flood.entries.length >= 1, 'flood3d leaderboard should be seeded');
  assert.equal(flood.entries[0].gameId, 'flood3d');

  const orbitRes = await fetch(`${BASE_URL}/api/leaderboard?gameId=orbit3d`);
  const orbit = await orbitRes.json();
  assert.ok(orbit.entries.length >= 1, 'orbit3d leaderboard should be seeded');
  assert.equal(orbit.entries[0].gameId, 'orbit3d');
});

test('Quiz bank has >= 50 questions and custom games seed >= 10 items', async () => {
  assert.ok(QUIZ_BANK.length >= 50, `Expected >= 50 quiz questions, got ${QUIZ_BANK.length}`);
  const res = await fetch(`${BASE_URL}/api/games`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(data.games.length >= 10, `Expected >= 10 seeded custom games, got ${data.games.length}`);
  assert.ok(data.games.some((g) => g.id === 'custom-forest-maze'));
  assert.ok(data.games.some((g) => g.id === 'custom-star-catcher'));
  assert.ok(data.games.some((g) => g.id === 'custom-cyber-citadel'));
  assert.ok(data.games.some((g) => g.id === 'custom-neon-dodger'));
  assert.ok(data.games.some((g) => g.id === 'custom-volcano-fortress'));
  assert.ok(data.games.some((g) => g.id === 'custom-speed-math'));
});

test('Custom games CRUD lifecycle works', async () => {
  const createRes = await fetch(`${BASE_URL}/api/games`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Smoke Test Game',
      description: 'Created by automated test',
      type: 'code',
      author: 'Tester',
      icon: '🧪',
      code: '<h1>Hi</h1>',
    }),
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()).game;
  assert.ok(created.id);

  const putRes = await fetch(`${BASE_URL}/api/games/${created.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Smoke Test Game Updated' }),
  });
  assert.equal(putRes.status, 200);
  assert.equal((await putRes.json()).game.title, 'Smoke Test Game Updated');

  const delRes = await fetch(`${BASE_URL}/api/games/${created.id}`, { method: 'DELETE' });
  assert.equal(delRes.status, 200);
});

test('Quick Gmail Auth, progress badge unlock & merge work', async () => {
  const authRes = await fetch(`${BASE_URL}/api/auth/google/quick`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'smoke@gmail.com', name: 'Smoke Tester', avatar: '🎳' }),
  });
  assert.equal(authRes.status, 200);
  const { token } = await authRes.json();
  assert.ok(token);

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const meRes = await fetch(`${BASE_URL}/api/auth/me`, { headers });
  assert.equal(meRes.status, 200);
  assert.equal((await meRes.json()).user.email, 'smoke@gmail.com');

  const progRes = await fetch(`${BASE_URL}/api/progress/bowling3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Bowling Neon 3D',
      gameIcon: '🎳',
      score: 360,
      incrementPlay: true,
      addXp: 40,
      recordHistory: true,
      result: 'Strike!',
    }),
  });
  assert.equal(progRes.status, 200);
  const progData = await progRes.json();
  assert.ok(progData.user.badges.includes('🎳 Vua Strike 3D'));

  const mergeRes = await fetch(`${BASE_URL}/api/progress/merge`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      games: {
        whack3d: {
          gameId: 'whack3d',
          gameTitle: 'Đập Robot Neon 3D',
          gameIcon: '🤖',
          bestScore: 300,
          playCount: 2,
          wins: 0,
          completed: false,
          checkpoint: null,
          checkpointLabel: '',
          updatedAt: new Date().toISOString(),
        },
      },
      history: [],
    }),
  });
  assert.equal(mergeRes.status, 200);
  const merged = await mergeRes.json();
  assert.ok(merged.user.badges.includes('🤖 Thợ Săn Robot 3D'));

  const bballProg = await fetch(`${BASE_URL}/api/progress/basketball3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Bóng Rổ Neon 3D',
      gameIcon: '🏀',
      score: 280,
      incrementPlay: true,
      addXp: 30,
    }),
  });
  assert.equal(bballProg.status, 200);
  const bballData = await bballProg.json();
  assert.ok(bballData.user.badges.includes('🏀 Vua Bóng Rổ 3D'));

  const flappyProg = await fetch(`${BASE_URL}/api/progress/flappy3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Bay Vượt Cổng 3D',
      gameIcon: '🦅',
      score: 220,
      incrementPlay: true,
      addXp: 30,
    }),
  });
  assert.equal(flappyProg.status, 200);
  const flappyData = await flappyProg.json();
  assert.ok(flappyData.user.badges.includes('🦅 Phi Công Cừ Khôi 3D'));

  const targetProg = await fetch(`${BASE_URL}/api/progress/target3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Bắn Bia Phản Xạ 3D',
      gameIcon: '🎯',
      score: 340,
      incrementPlay: true,
      addXp: 30,
    }),
  });
  assert.equal(targetProg.status, 200);
  const targetData = await targetProg.json();
  assert.ok(targetData.user.badges.includes('🎯 Xạ Thủ Siêu Hạng 3D'));

  const g2048Prog = await fetch(`${BASE_URL}/api/progress/game2048`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: '2048 Neon 3D',
      gameIcon: '🔢',
      score: 540,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(g2048Prog.status, 200);
  const g2048Data = await g2048Prog.json();
  assert.ok(g2048Data.user.badges.includes('🔢 Bậc Thầy 2048 3D'));

  const golfProg = await fetch(`${BASE_URL}/api/progress/golf3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Mini Golf Neon 3D',
      gameIcon: '⛳',
      score: 360,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(golfProg.status, 200);
  const golfData = await golfProg.json();
  assert.ok(golfData.user.badges.includes('⛳ Tay Golf Siêu Hạng 3D'));

  const pianoProg = await fetch(`${BASE_URL}/api/progress/piano3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Đàn Phím Neon 3D',
      gameIcon: '🎹',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(pianoProg.status, 200);
  const pianoData = await pianoProg.json();
  assert.ok(pianoData.user.badges.includes('🎹 Nhạc Công Neon 3D'));

  const brickProg = await fetch(`${BASE_URL}/api/progress/brick3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Đập Gạch Neon 3D',
      gameIcon: '🧱',
      score: 340,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(brickProg.status, 200);
  const brickData = await brickProg.json();
  assert.ok(brickData.user.badges.includes('🧱 Phá Gạch Thần Tốc 3D'));

  const slideProg = await fetch(`${BASE_URL}/api/progress/slide3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Trượt Số Neon 3D',
      gameIcon: '🧩',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(slideProg.status, 200);
  const slideData = await slideProg.json();
  assert.ok(slideData.user.badges.includes('🧩 Cao Thủ Trượt Số 3D'));

  const doodleProg = await fetch(`${BASE_URL}/api/progress/doodle3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Nhảy Đệm Neon 3D',
      gameIcon: '🦘',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(doodleProg.status, 200);
  const doodleData = await doodleProg.json();
  assert.ok(doodleData.user.badges.includes('🦘 Vua Nhảy Cao 3D'));

  const matchProg = await fetch(`${BASE_URL}/api/progress/match3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Xếp Kim Cương 3D',
      gameIcon: '💎',
      score: 360,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(matchProg.status, 200);
  const matchData = await matchProg.json();
  assert.ok(matchData.user.badges.includes('💎 Bậc Thầy Kim Cương 3D'));

  const tankProg = await fetch(`${BASE_URL}/api/progress/tank3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Đấu Trường Xe Tăng 3D',
      gameIcon: '🛡️',
      score: 280,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(tankProg.status, 200);
  const tankData = await tankProg.json();
  assert.ok(tankData.user.badges.includes('🛡️ Chỉ Huy Xe Tăng 3D'));

  const mazeProg = await fetch(`${BASE_URL}/api/progress/mazeball3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Mê Cung Bi Lăn 3D',
      gameIcon: '🌀',
      score: 330,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(mazeProg.status, 200);
  const mazeData = await mazeProg.json();
  assert.ok(mazeData.user.badges.includes('🌀 Bậc Thầy Bi Lăn 3D'));

  const poolProg = await fetch(`${BASE_URL}/api/progress/pool3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Bi-a Neon 3D',
      gameIcon: '🎱',
      score: 350,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(poolProg.status, 200);
  const poolData = await poolProg.json();
  assert.ok(poolData.user.badges.includes('🎱 Cơ Thủ Neon 3D'));

  const runnerProg = await fetch(`${BASE_URL}/api/progress/runner3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Chạy Vượt Chướng Ngại 3D',
      gameIcon: '🏃',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(runnerProg.status, 200);
  const runnerData = await runnerProg.json();
  assert.ok(runnerData.user.badges.includes('🏃 Thần Tốc Runner 3D'));

  const archeryProg = await fetch(`${BASE_URL}/api/progress/archery3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Bắn Cung Gió 3D',
      gameIcon: '🏹',
      score: 390,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(archeryProg.status, 200);
  const archeryData = await archeryProg.json();
  assert.ok(archeryData.user.badges.includes('🏹 Thần Tiễn Bắn Cung 3D'));

  const sortProg = await fetch(`${BASE_URL}/api/progress/sort3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Phân Loại Nước Neon 3D',
      gameIcon: '🧪',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(sortProg.status, 200);
  const sortData = await sortProg.json();
  assert.ok(sortData.user.badges.includes('🧪 Bậc Thầy Phân Loại 3D'));

  const defenseProg = await fetch(`${BASE_URL}/api/progress/defense3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Phòng Không Laser 3D',
      gameIcon: '✈️',
      score: 340,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(defenseProg.status, 200);
  const defenseData = await defenseProg.json();
  assert.ok(defenseData.user.badges.includes('✈️ Lá Chắn Bầu Trời 3D'));

  const reversiProg = await fetch(`${BASE_URL}/api/progress/reversi3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Cờ Lật Neon 3D',
      gameIcon: '⚫',
      score: 340,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(reversiProg.status, 200);
  const reversiData = await reversiProg.json();
  assert.ok(reversiData.user.badges.includes('⚫ Kỳ Thủ Cờ Lật 3D'));

  const hockeyProg = await fetch(`${BASE_URL}/api/progress/hockey3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Khúc Côn Cầu Neon 3D',
      gameIcon: '🏒',
      score: 260,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(hockeyProg.status, 200);
  const hockeyData = await hockeyProg.json();
  assert.ok(hockeyData.user.badges.includes('🏒 Vua Khúc Côn Cầu 3D'));

  const connect4Prog = await fetch(`${BASE_URL}/api/progress/connect4_3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Cờ Nối 4 Neon 3D',
      gameIcon: '🔴',
      score: 300,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(connect4Prog.status, 200);
  const connect4Data = await connect4Prog.json();
  assert.ok(connect4Data.user.badges.includes('🔴 Bậc Thầy Nối 4 3D'));

  const pinballProg = await fetch(`${BASE_URL}/api/progress/pinball3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Pinball Neon 3D',
      gameIcon: '🕹️',
      score: 350,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(pinballProg.status, 200);
  const pinballData = await pinballProg.json();
  assert.ok(pinballData.user.badges.includes('🕹️ Cao Thủ Pinball 3D'));

  const lightsProg = await fetch(`${BASE_URL}/api/progress/lights3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Tắt Đèn Ma Trận 3D',
      gameIcon: '💡',
      score: 300,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(lightsProg.status, 200);
  const lightsData = await lightsProg.json();
  assert.ok(lightsData.user.badges.includes('💡 Bậc Thầy Ma Trận 3D'));

  const blockfitProg = await fetch(`${BASE_URL}/api/progress/blockfit3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Xếp Khối Neon 3D',
      gameIcon: '🔷',
      score: 340,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(blockfitProg.status, 200);
  const blockfitData = await blockfitProg.json();
  assert.ok(blockfitData.user.badges.includes('🔷 Kiến Tạo Khối 3D'));

  const curlingProg = await fetch(`${BASE_URL}/api/progress/curling3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Đẩy Đá Băng 3D',
      gameIcon: '🥌',
      score: 320,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(curlingProg.status, 200);
  const curlingData = await curlingProg.json();
  assert.ok(curlingData.user.badges.includes('🥌 Cao Thủ Đẩy Đá 3D'));

  const heliProg = await fetch(`${BASE_URL}/api/progress/heli3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Trực Thăng Hầm Neon 3D',
      gameIcon: '🚁',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(heliProg.status, 200);
  const heliData = await heliProg.json();
  assert.ok(heliData.user.badges.includes('🚁 Phi Công Hầm Neon 3D'));

  const checkersProg = await fetch(`${BASE_URL}/api/progress/checkers3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Cờ Đam Neon 3D',
      gameIcon: '♟️',
      score: 300,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(checkersProg.status, 200);
  const checkersData = await checkersProg.json();
  assert.ok(checkersData.user.badges.includes('♟️ Kiện Tướng Cờ Đam 3D'));

  const towerProg = await fetch(`${BASE_URL}/api/progress/tower3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Tháp Hà Nội Neon 3D',
      gameIcon: '🗼',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(towerProg.status, 200);
  const towerData = await towerProg.json();
  assert.ok(towerData.user.badges.includes('🗼 Trí Tuệ Tháp Hà Nội 3D'));

  const meteorProg = await fetch(`${BASE_URL}/api/progress/meteor3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Né Mưa Thiên Thạch 3D',
      gameIcon: '☄️',
      score: 280,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(meteorProg.status, 200);
  const meteorData = await meteorProg.json();
  assert.ok(meteorData.user.badges.includes('☄️ Kẻ Sống Sót Thiên Thạch 3D'));

  const knifeProg = await fetch(`${BASE_URL}/api/progress/knife3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Phi Dao Neon 3D',
      gameIcon: '🗡️',
      score: 300,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(knifeProg.status, 200);
  const knifeData = await knifeProg.json();
  assert.ok(knifeData.user.badges.includes('🗡️ Thần Phi Dao 3D'));

  const pipesProg = await fetch(`${BASE_URL}/api/progress/pipes3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Xoay Ống Năng Lượng 3D',
      gameIcon: '🔧',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(pipesProg.status, 200);
  const pipesData = await pipesProg.json();
  assert.ok(pipesData.user.badges.includes('🔧 Kỹ Sư Mạch Neon 3D'));

  const dartProg = await fetch(`${BASE_URL}/api/progress/dart3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Phi Tiêu 501 Neon 3D',
      gameIcon: '🎯',
      score: 380,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(dartProg.status, 200);
  const dartData = await dartProg.json();
  assert.ok(dartData.user.badges.includes('🎯 Cao Thủ Phi Tiêu 3D'));

  const sudokuProg = await fetch(`${BASE_URL}/api/progress/sudoku3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Sudoku Mini 6×6 3D',
      gameIcon: '🔢',
      score: 280,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(sudokuProg.status, 200);
  const sudokuData = await sudokuProg.json();
  assert.ok(sudokuData.user.badges.includes('🔢 Bậc Thầy Sudoku 3D'));

  const floodProg = await fetch(`${BASE_URL}/api/progress/flood3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Lấp Màu Lũy Tiến 3D',
      gameIcon: '🌈',
      score: 290,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(floodProg.status, 200);
  const floodData = await floodProg.json();
  assert.ok(floodData.user.badges.includes('🌈 Bậc Thầy Lấp Màu 3D'));

  const orbitProg = await fetch(`${BASE_URL}/api/progress/orbit3d`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      gameTitle: 'Vòng Quỹ Đạo Neon 3D',
      gameIcon: '🪐',
      score: 310,
      incrementPlay: true,
      addXp: 35,
    }),
  });
  assert.equal(orbitProg.status, 200);
  const orbitData = await orbitProg.json();
  assert.ok(orbitData.user.badges.includes('🪐 Vệ Tinh Quỹ Đạo 3D'));
});

test('Socket.io lobby chat, quick match, change game & Caro move work', async () => {
  const c1 = await connectSocket();
  const c2 = await connectSocket();
  try {
    const msgReceived = new Promise((resolve) => {
      c2.once('lobby:chat_msg', resolve);
    });
    c1.emit('lobby:chat', { text: 'Xin chào sảnh!', senderName: 'Player1', avatar: '🎮' });
    const msg = await msgReceived;
    assert.equal(msg.text, 'Xin chào sảnh!');

    const r1 = await emitAck(c1, 'room:quick_match', {
      gameId: 'caro',
      gameTitle: 'Cờ Caro 3D',
      gameIcon: '⭕',
      playerName: 'Player1',
      avatar: '⭕',
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.matched, false);

    const r2 = await emitAck(c2, 'room:quick_match', {
      gameId: 'caro',
      gameTitle: 'Cờ Caro 3D',
      gameIcon: '⭕',
      playerName: 'Player2',
      avatar: '❌',
    });
    assert.equal(r2.ok, true);
    assert.equal(r2.matched, true);
    assert.equal(r2.room.code, r1.room.code);
    assert.equal(r2.room.players.length, 2);

    const changed = await emitAck(c1, 'room:change_game', {
      gameId: 'bowling3d',
      gameTitle: 'Bowling Neon 3D',
      gameIcon: '🎳',
    });
    assert.equal(changed.ok, true);

    const backToCaro = await emitAck(c1, 'room:change_game', {
      gameId: 'caro',
      gameTitle: 'Cờ Caro 3D',
      gameIcon: '⭕',
    });
    assert.equal(backToCaro.ok, true);

    const moved = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for caro move')), 4000);
      const handler = (room) => {
        if (room.gameState?.movesCount === 1) {
          clearTimeout(timer);
          c2.off('room:update', handler);
          resolve(room);
        }
      };
      c2.on('room:update', handler);
    });
    const started = await emitAck(c1, 'room:start');
    assert.equal(started.ok, true);
    c1.emit('caro:move', { r: 7, c: 7 });
    const afterMove = await moved;
    assert.equal(afterMove.gameState.board[7][7], 'X');

    const reactReceived = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out waiting for room:reaction')), 3000);
      c2.once('room:reaction', (r) => {
        clearTimeout(timer);
        resolve(r);
      });
    });
    c1.emit('room:react', { emoji: '🔥' });
    const reaction = await reactReceived;
    assert.equal(reaction.emoji, '🔥');
    assert.equal(reaction.senderName, 'Player1');

    c1.emit('room:leave');
    c2.emit('room:leave');
  } finally {
    c1.disconnect();
    c2.disconnect();
  }
});
