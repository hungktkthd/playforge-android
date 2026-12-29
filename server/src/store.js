import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_CUSTOM_GAMES } from './seedGames.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.PLAYFORGE_DATA_DIR || path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const DEFAULT_LEADERBOARD = [
  { id: 'lb-1', gameId: 'snake', gameName: 'Đấu Trường Rắn Neon', playerName: 'Hoàng Pro', avatar: '🐉', score: 420, date: '2026-12-26T10:00:00.000Z' },
  { id: 'lb-2', gameId: 'snake', gameName: 'Đấu Trường Rắn Neon', playerName: 'Linh Gamer', avatar: '🦊', score: 350, date: '2026-12-27T11:30:00.000Z' },
  { id: 'lb-3', gameId: 'quiz', gameName: 'Đố Vui Tốc Độ', playerName: 'Minh Trí', avatar: '🧠', score: 4850, date: '2026-12-27T14:00:00.000Z' },
  { id: 'lb-4', gameId: 'caro', gameName: 'Cờ Caro Online', playerName: 'Kỳ Thủ 99', avatar: '👑', score: 1200, date: '2026-12-27T18:20:00.000Z' },
  { id: 'lb-5', gameId: 'custom-cyber-flap', gameName: 'Cyber Flap Neon', playerName: 'SkyPilot', avatar: '🚀', score: 190, date: '2026-12-28T07:15:00.000Z' },
  { id: 'lb-6', gameId: 'custom-neon-breaker', gameName: 'Neon Brick Breaker', playerName: 'NeonKing', avatar: '⚡', score: 640, date: '2026-12-28T09:40:00.000Z' },
  { id: 'lb-7', gameId: 'custom-lava-escape', gameName: 'Đảo Dung Nham (Map Tự Tạo)', playerName: 'SpeedRunner', avatar: '🔥', score: 920, date: '2026-12-28T12:00:00.000Z' },
  { id: 'lb-8', gameId: 'custom-reflex-duel', gameName: 'Tap Blitz 20 Giây', playerName: 'FlashVN', avatar: '⚡', score: 1450, date: '2026-12-28T15:00:00.000Z' },
  { id: 'lb-9', gameId: 'racing3d', gameName: 'Đua Xe Neon 3D', playerName: 'TurboVN', avatar: '🏎️', score: 860, date: '2026-12-28T16:30:00.000Z' },
  { id: 'lb-10', gameId: 'stack3d', gameName: 'Xếp Tháp 3D', playerName: 'SkyBuilder', avatar: '🧱', score: 420, date: '2026-12-28T17:15:00.000Z' },
  { id: 'lb-11', gameId: 'shooter3d', gameName: 'Bắn Thiên Thạch 3D', playerName: 'StarAce', avatar: '🚀', score: 950, date: '2026-12-28T18:00:00.000Z' },
  { id: 'lb-12', gameId: 'pong3d', gameName: 'Bóng Bàn Neon 3D', playerName: 'CyberPaddle', avatar: '🏓', score: 580, date: '2026-12-28T19:00:00.000Z' },
  { id: 'lb-13', gameId: 'memory3d', gameName: 'Lật Thẻ Trí Nhớ 3D', playerName: 'MemoryKing', avatar: '🧊', score: 980, date: '2026-12-28T20:00:00.000Z' },
  { id: 'lb-14', gameId: 'tetris3d', gameName: 'Xếp Gạch 3D', playerName: 'BlockMaster', avatar: '🧩', score: 1650, date: '2026-12-28T20:30:00.000Z' },
  { id: 'lb-15', gameId: 'penalty3d', gameName: 'Sút Phạt 3D', playerName: 'StrikerVN', avatar: '⚽', score: 720, date: '2026-12-28T21:00:00.000Z' },
  { id: 'lb-16', gameId: 'bowling3d', gameName: 'Bowling Neon 3D', playerName: 'StrikeKing', avatar: '🎳', score: 940, date: '2026-12-29T01:00:00.000Z' },
  { id: 'lb-17', gameId: 'whack3d', gameName: 'Đập Robot Neon 3D', playerName: 'CyberTap', avatar: '🤖', score: 780, date: '2026-12-29T01:30:00.000Z' },
  { id: 'lb-18', gameId: 'basketball3d', gameName: 'Bóng Rổ Neon 3D', playerName: 'HoopsKing', avatar: '🏀', score: 840, date: '2026-12-29T02:00:00.000Z' },
  { id: 'lb-19', gameId: 'fruitslice3d', gameName: 'Chém Hoa Quả 3D', playerName: 'BladeVN', avatar: '⚔️', score: 920, date: '2026-12-29T02:30:00.000Z' },
  { id: 'lb-20', gameId: 'flappy3d', gameName: 'Bay Vượt Cổng 3D', playerName: 'CyberWing', avatar: '🦅', score: 680, date: '2026-12-29T03:00:00.000Z' },
  { id: 'lb-21', gameId: 'crossy3d', gameName: 'Vượt Đường 3D', playerName: 'NeonHopper', avatar: '🐸', score: 740, date: '2026-12-29T03:30:00.000Z' },
  { id: 'lb-22', gameId: 'mine3d', gameName: 'Dò Mìn 3D Neon', playerName: 'MinePro', avatar: '💣', score: 640, date: '2026-12-29T04:00:00.000Z' },
  { id: 'lb-23', gameId: 'target3d', gameName: 'Bắn Bia Phản Xạ 3D', playerName: 'SniperVN', avatar: '🎯', score: 880, date: '2026-12-29T04:30:00.000Z' },
  { id: 'lb-24', gameId: 'game2048', gameName: '2048 Neon 3D', playerName: 'Cube2048', avatar: '🔢', score: 2048, date: '2026-12-29T05:00:00.000Z' },
  { id: 'lb-25', gameId: 'simon3d', gameName: 'Nhớ Chuỗi Ánh Sáng 3D', playerName: 'FlashMind', avatar: '⚡', score: 650, date: '2026-12-29T05:30:00.000Z' },
  { id: 'lb-26', gameId: 'custom-forest-maze', gameName: 'Mê Cung Rừng Đêm 3D', playerName: 'ForestNinja', avatar: '🌲', score: 880, date: '2026-12-29T05:45:00.000Z' },
  { id: 'lb-27', gameId: 'custom-star-catcher', gameName: 'Hứng Sao Neon', playerName: 'StarCatcher', avatar: '⭐', score: 760, date: '2026-12-29T06:00:00.000Z' },
  { id: 'lb-28', gameId: 'golf3d', gameName: 'Mini Golf Neon 3D', playerName: 'EaglePro', avatar: '⛳', score: 960, date: '2026-12-29T06:30:00.000Z' },
  { id: 'lb-29', gameId: 'piano3d', gameName: 'Đàn Phím Neon 3D', playerName: 'RhythmVN', avatar: '🎹', score: 890, date: '2026-12-29T06:45:00.000Z' },
  { id: 'lb-30', gameId: 'brick3d', gameName: 'Đập Gạch Neon 3D', playerName: 'BreakerVN', avatar: '🧱', score: 980, date: '2026-12-29T07:00:00.000Z' },
  { id: 'lb-31', gameId: 'slide3d', gameName: 'Trượt Số Neon 3D', playerName: 'PuzzleAce', avatar: '🧩', score: 760, date: '2026-12-29T07:15:00.000Z' },
  { id: 'lb-32', gameId: 'doodle3d', gameName: 'Nhảy Đệm Neon 3D', playerName: 'SkyJumper', avatar: '🦘', score: 940, date: '2026-12-29T07:30:00.000Z' },
  { id: 'lb-33', gameId: 'match3d', gameName: 'Xếp Kim Cương 3D', playerName: 'GemMaster', avatar: '💎', score: 1120, date: '2026-12-29T07:45:00.000Z' },
  { id: 'lb-34', gameId: 'tank3d', gameName: 'Đấu Trường Xe Tăng 3D', playerName: 'TankAce', avatar: '🛡️', score: 960, date: '2026-12-29T08:00:00.000Z' },
  { id: 'lb-35', gameId: 'mazeball3d', gameName: 'Mê Cung Bi Lăn 3D', playerName: 'LabyrinthPro', avatar: '🌀', score: 890, date: '2026-12-29T08:15:00.000Z' },
  { id: 'lb-36', gameId: 'pool3d', gameName: 'Bi-a Neon 3D', playerName: 'PoolShark', avatar: '🎱', score: 1050, date: '2026-12-29T08:30:00.000Z' },
  { id: 'lb-37', gameId: 'runner3d', gameName: 'Chạy Vượt Chướng Ngại 3D', playerName: 'CyberSprint', avatar: '🏃', score: 990, date: '2026-12-29T08:45:00.000Z' },
  { id: 'lb-38', gameId: 'archery3d', gameName: 'Bắn Cung Gió 3D', playerName: 'RobinNeon', avatar: '🏹', score: 860, date: '2026-12-29T09:00:00.000Z' },
  { id: 'lb-39', gameId: 'sort3d', gameName: 'Phân Loại Nước Neon 3D', playerName: 'AlchemistVN', avatar: '🧪', score: 920, date: '2026-12-29T09:15:00.000Z' },
  { id: 'lb-40', gameId: 'defense3d', gameName: 'Phòng Không Laser 3D', playerName: 'SkyShield', avatar: '✈️', score: 980, date: '2026-12-29T09:30:00.000Z' },
  { id: 'lb-41', gameId: 'reversi3d', gameName: 'Cờ Lật Neon 3D', playerName: 'OthelloVN', avatar: '⚫', score: 940, date: '2026-12-29T09:45:00.000Z' },
  { id: 'lb-42', gameId: 'hockey3d', gameName: 'Khúc Côn Cầu Neon 3D', playerName: 'IceStriker', avatar: '🏒', score: 960, date: '2026-12-29T10:00:00.000Z' },
  { id: 'lb-43', gameId: 'connect4_3d', gameName: 'Cờ Nối 4 Neon 3D', playerName: 'GridMaster', avatar: '🔴', score: 920, date: '2026-12-29T10:15:00.000Z' },
  { id: 'lb-44', gameId: 'pinball3d', gameName: 'Pinball Neon 3D', playerName: 'PinballPro', avatar: '🕹️', score: 1180, date: '2026-12-29T10:30:00.000Z' },
  { id: 'lb-45', gameId: 'lights3d', gameName: 'Tắt Đèn Ma Trận 3D', playerName: 'MatrixSolver', avatar: '💡', score: 960, date: '2026-12-29T10:45:00.000Z' },
  { id: 'lb-46', gameId: 'blockfit3d', gameName: 'Xếp Khối Neon 3D', playerName: 'BlockGenius', avatar: '🔷', score: 1240, date: '2026-12-29T11:00:00.000Z' },
  { id: 'lb-47', gameId: 'curling3d', gameName: 'Đẩy Đá Băng 3D', playerName: 'IceCaptain', avatar: '🥌', score: 1020, date: '2026-12-29T11:15:00.000Z' },
  { id: 'lb-48', gameId: 'heli3d', gameName: 'Trực Thăng Hầm Neon 3D', playerName: 'HeliAce', avatar: '🚁', score: 1080, date: '2026-12-29T11:30:00.000Z' },
  { id: 'lb-49', gameId: 'checkers3d', gameName: 'Cờ Đam Neon 3D', playerName: 'KingMaker', avatar: '♟️', score: 980, date: '2026-12-29T11:45:00.000Z' },
  { id: 'lb-50', gameId: 'custom-cyber-citadel', gameName: 'Thành Trì Cyber 3D', playerName: 'CitadelRunner', avatar: '🏰', score: 950, date: '2026-12-29T12:00:00.000Z' },
  { id: 'lb-51', gameId: 'custom-neon-dodger', gameName: 'Né Laser Siêu Tốc', playerName: 'LaserNinja', avatar: '⚡', score: 890, date: '2026-12-29T12:15:00.000Z' },
  { id: 'lb-52', gameId: 'tower3d', gameName: 'Tháp Hà Nội Neon 3D', playerName: 'HanoiSage', avatar: '🗼', score: 1060, date: '2026-12-29T12:30:00.000Z' },
  { id: 'lb-53', gameId: 'meteor3d', gameName: 'Né Mưa Thiên Thạch 3D', playerName: 'StarSurvivor', avatar: '☄️', score: 1120, date: '2026-12-29T12:45:00.000Z' },
  { id: 'lb-54', gameId: 'knife3d', gameName: 'Phi Dao Neon 3D', playerName: 'BladeMaster', avatar: '🗡️', score: 1140, date: '2026-12-29T13:00:00.000Z' },
  { id: 'lb-55', gameId: 'pipes3d', gameName: 'Xoay Ống Năng Lượng 3D', playerName: 'CircuitWiz', avatar: '🔧', score: 1040, date: '2026-12-29T13:15:00.000Z' },
  { id: 'lb-56', gameId: 'dart3d', gameName: 'Phi Tiêu 501 Neon 3D', playerName: 'BullseyeVN', avatar: '🎯', score: 1180, date: '2026-12-29T13:30:00.000Z' },
  { id: 'lb-57', gameId: 'sudoku3d', gameName: 'Sudoku Mini 6×6 3D', playerName: 'LogicQueen', avatar: '🔢', score: 1090, date: '2026-12-29T13:45:00.000Z' },
  { id: 'lb-58', gameId: 'flood3d', gameName: 'Lấp Màu Lũy Tiến 3D', playerName: 'PrismLord', avatar: '🌈', score: 1120, date: '2026-12-29T14:00:00.000Z' },
  { id: 'lb-59', gameId: 'orbit3d', gameName: 'Vòng Quỹ Đạo Neon 3D', playerName: 'OrbitStar', avatar: '🪐', score: 1260, date: '2026-12-29T14:15:00.000Z' },
  { id: 'lb-60', gameId: 'custom-volcano-fortress', gameName: 'Pháo Đài Dung Nham 3D', playerName: 'LavaKing', avatar: '🌋', score: 970, date: '2026-12-29T14:30:00.000Z' },
  { id: 'lb-61', gameId: 'custom-speed-math', gameName: 'Toán Tốc Độ 30 Giây', playerName: 'MathFlash', avatar: '⚡', score: 910, date: '2026-12-29T14:45:00.000Z' }
];

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = {
      customGames: SEED_CUSTOM_GAMES,
      leaderboard: DEFAULT_LEADERBOARD,
      users: {},
      progress: {}
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.customGames)) parsed.customGames = SEED_CUSTOM_GAMES;
    if (!Array.isArray(parsed.leaderboard)) parsed.leaderboard = DEFAULT_LEADERBOARD;
    if (!parsed.users || typeof parsed.users !== 'object') parsed.users = {};
    if (!parsed.progress || typeof parsed.progress !== 'object') parsed.progress = {};
    // Backfill any newly added default leaderboard game seeds or seeded custom games if absent
    let backfilled = false;
    for (const seedGame of SEED_CUSTOM_GAMES) {
      if (!parsed.customGames.some((g) => g.id === seedGame.id)) {
        parsed.customGames.push(seedGame);
        backfilled = true;
      }
    }
    for (const seed of DEFAULT_LEADERBOARD) {
      if (!parsed.leaderboard.some((r) => r.gameId === seed.gameId)) {
        parsed.leaderboard.push(seed);
        backfilled = true;
      }
    }
    if (backfilled) {
      parsed.leaderboard.sort((a, b) => b.score - a.score);
      fs.writeFileSync(STORE_PATH, JSON.stringify(parsed, null, 2), 'utf8');
    }
    return parsed;
  } catch {
    const fallback = {
      customGames: SEED_CUSTOM_GAMES,
      leaderboard: DEFAULT_LEADERBOARD,
      users: {},
      progress: {}
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

let state = ensureStore();

function save() {
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function computeLevel(xp) {
  return Math.floor(Math.max(0, xp || 0) / 250) + 1;
}

function recomputeBadges(user, userProgress) {
  const badges = new Set(user.badges || ['🎮 Tân binh']);
  const gamesMap = userProgress?.games || {};
  const playedIds = Object.keys(gamesMap);

  if ((user.totalPlays || 0) >= 3) badges.add('🔥 Chiến binh năng nổ');
  if ((user.totalWins || 0) >= 1) badges.add('🏆 Chiến thắng đầu tiên');
  if ((gamesMap.caro?.wins || 0) >= 1) badges.add('⭕ Kỳ thủ Caro');
  if ((gamesMap.snake?.bestScore || 0) >= 50) badges.add('🐍 Thợ săn Rắn Neon');
  if ((gamesMap.quiz?.bestScore || 0) >= 1000) badges.add('🧠 Bộ não siêu tốc');
  if ((gamesMap.racing3d?.bestScore || 0) >= 150) badges.add('🏎️ Tay đua Neon 3D');
  if ((gamesMap.stack3d?.bestScore || 0) >= 100) badges.add('🧱 Kiến trúc sư 3D');
  if ((gamesMap.shooter3d?.bestScore || 0) >= 150) badges.add('🚀 Chiến binh Vũ trụ');
  if ((gamesMap.pong3d?.bestScore || 0) >= 120) badges.add('🏓 Cao thủ Bóng Bàn 3D');
  if ((gamesMap.memory3d?.bestScore || 0) >= 300) badges.add('🧊 Siêu Trí Nhớ 3D');
  if ((gamesMap.tetris3d?.bestScore || 0) >= 300) badges.add('🧩 Bậc Thầy Xếp Gạch 3D');
  if ((gamesMap.penalty3d?.bestScore || 0) >= 200) badges.add('⚽ Vua Phá Lưới 3D');
  if ((gamesMap.bowling3d?.bestScore || 0) >= 300) badges.add('🎳 Vua Strike 3D');
  if ((gamesMap.whack3d?.bestScore || 0) >= 240) badges.add('🤖 Thợ Săn Robot 3D');
  if ((gamesMap.basketball3d?.bestScore || 0) >= 250) badges.add('🏀 Vua Bóng Rổ 3D');
  if ((gamesMap.fruitslice3d?.bestScore || 0) >= 250) badges.add('⚔️ Kiếm Sĩ 3D');
  if ((gamesMap.flappy3d?.bestScore || 0) >= 200) badges.add('🦅 Phi Công Cừ Khôi 3D');
  if ((gamesMap.crossy3d?.bestScore || 0) >= 200) badges.add('🐸 Bậc Thầy Vượt Đường 3D');
  if ((gamesMap.mine3d?.bestScore || 0) >= 200) badges.add('💣 Chuyên Gia Gỡ Mìn 3D');
  if ((gamesMap.target3d?.bestScore || 0) >= 300) badges.add('🎯 Xạ Thủ Siêu Hạng 3D');
  if ((gamesMap.game2048?.bestScore || 0) >= 500) badges.add('🔢 Bậc Thầy 2048 3D');
  if ((gamesMap.simon3d?.bestScore || 0) >= 200) badges.add('⚡ Siêu Nhớ Chuỗi 3D');
  if ((gamesMap.golf3d?.bestScore || 0) >= 300) badges.add('⛳ Tay Golf Siêu Hạng 3D');
  if ((gamesMap.piano3d?.bestScore || 0) >= 250) badges.add('🎹 Nhạc Công Neon 3D');
  if ((gamesMap.brick3d?.bestScore || 0) >= 300) badges.add('🧱 Phá Gạch Thần Tốc 3D');
  if ((gamesMap.slide3d?.bestScore || 0) >= 250) badges.add('🧩 Cao Thủ Trượt Số 3D');
  if ((gamesMap.doodle3d?.bestScore || 0) >= 250) badges.add('🦘 Vua Nhảy Cao 3D');
  if ((gamesMap.match3d?.bestScore || 0) >= 300) badges.add('💎 Bậc Thầy Kim Cương 3D');
  if ((gamesMap.tank3d?.bestScore || 0) >= 250) badges.add('🛡️ Chỉ Huy Xe Tăng 3D');
  if ((gamesMap.mazeball3d?.bestScore || 0) >= 300) badges.add('🌀 Bậc Thầy Bi Lăn 3D');
  if ((gamesMap.pool3d?.bestScore || 0) >= 300) badges.add('🎱 Cơ Thủ Neon 3D');
  if ((gamesMap.runner3d?.bestScore || 0) >= 250) badges.add('🏃 Thần Tốc Runner 3D');
  if ((gamesMap.archery3d?.bestScore || 0) >= 350) badges.add('🏹 Thần Tiễn Bắn Cung 3D');
  if ((gamesMap.sort3d?.bestScore || 0) >= 250) badges.add('🧪 Bậc Thầy Phân Loại 3D');
  if ((gamesMap.defense3d?.bestScore || 0) >= 300) badges.add('✈️ Lá Chắn Bầu Trời 3D');
  if ((gamesMap.reversi3d?.bestScore || 0) >= 300) badges.add('⚫ Kỳ Thủ Cờ Lật 3D');
  if ((gamesMap.hockey3d?.bestScore || 0) >= 240) badges.add('🏒 Vua Khúc Côn Cầu 3D');
  if ((gamesMap.connect4_3d?.bestScore || 0) >= 280) badges.add('🔴 Bậc Thầy Nối 4 3D');
  if ((gamesMap.pinball3d?.bestScore || 0) >= 300) badges.add('🕹️ Cao Thủ Pinball 3D');
  if ((gamesMap.lights3d?.bestScore || 0) >= 260) badges.add('💡 Bậc Thầy Ma Trận 3D');
  if ((gamesMap.blockfit3d?.bestScore || 0) >= 300) badges.add('🔷 Kiến Tạo Khối 3D');
  if ((gamesMap.curling3d?.bestScore || 0) >= 300) badges.add('🥌 Cao Thủ Đẩy Đá 3D');
  if ((gamesMap.heli3d?.bestScore || 0) >= 260) badges.add('🚁 Phi Công Hầm Neon 3D');
  if ((gamesMap.checkers3d?.bestScore || 0) >= 280) badges.add('♟️ Kiện Tướng Cờ Đam 3D');
  if ((gamesMap.tower3d?.bestScore || 0) >= 260) badges.add('🗼 Trí Tuệ Tháp Hà Nội 3D');
  if ((gamesMap.meteor3d?.bestScore || 0) >= 260) badges.add('☄️ Kẻ Sống Sót Thiên Thạch 3D');
  if ((gamesMap.knife3d?.bestScore || 0) >= 280) badges.add('🗡️ Thần Phi Dao 3D');
  if ((gamesMap.pipes3d?.bestScore || 0) >= 260) badges.add('🔧 Kỹ Sư Mạch Neon 3D');
  if ((gamesMap.dart3d?.bestScore || 0) >= 350) badges.add('🎯 Cao Thủ Phi Tiêu 3D');
  if ((gamesMap.sudoku3d?.bestScore || 0) >= 260) badges.add('🔢 Bậc Thầy Sudoku 3D');
  if ((gamesMap.flood3d?.bestScore || 0) >= 260) badges.add('🌈 Bậc Thầy Lấp Màu 3D');
  if ((gamesMap.orbit3d?.bestScore || 0) >= 280) badges.add('🪐 Vệ Tinh Quỹ Đạo 3D');
  if (playedIds.some((id) => gamesMap[id]?.completed)) badges.add('🗺️ Phá đảo Map');
  if (state.customGames.some((g) => g.authorId === user.id)) badges.add('🛠️ Nhà sáng tạo Game');

  user.badges = [...badges];
}

function ensureUserProgress(userId) {
  if (!state.progress[userId]) {
    state.progress[userId] = { games: {}, history: [] };
  }
  if (!state.progress[userId].games) state.progress[userId].games = {};
  if (!Array.isArray(state.progress[userId].history)) state.progress[userId].history = [];
  return state.progress[userId];
}

// ==================== USERS & AUTH ====================

export function upsertGoogleUser({ googleId, email, name, picture, provider = 'google', avatar = '🎮' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const stableKey = googleId
    ? `google_${googleId}`
    : `acct_${crypto.createHash('sha256').update(cleanEmail).digest('hex').slice(0, 16)}`;

  let existing = state.users[stableKey];
  if (!existing && cleanEmail) {
    existing = Object.values(state.users).find((u) => u.email === cleanEmail);
  }

  const now = new Date().toISOString();
  if (existing) {
    existing.email = cleanEmail || existing.email;
    if (picture) existing.picture = picture;
    if (googleId) existing.googleId = googleId;
    if (provider === 'google') existing.provider = 'google';
    existing.lastLoginAt = now;
    const prog = ensureUserProgress(existing.id);
    recomputeBadges(existing, prog);
    save();
    return existing;
  }

  const user = {
    id: stableKey,
    provider,
    googleId: googleId || null,
    email: cleanEmail,
    name: String(name || cleanEmail.split('@')[0] || 'Google Gamer').trim().slice(0, 28),
    picture: picture || '',
    avatar: avatar || '🎮',
    xp: 50,
    level: 1,
    totalPlays: 0,
    totalWins: 0,
    badges: ['🎮 Tân binh', '☁️ Đồng bộ Google'],
    createdAt: now,
    lastLoginAt: now
  };
  state.users[user.id] = user;
  ensureUserProgress(user.id);
  save();
  return user;
}

export function getUserById(userId) {
  return state.users[userId] || null;
}

export function updateUserProfile(userId, { name, avatar }) {
  const user = state.users[userId];
  if (!user) return null;
  if (name && String(name).trim()) {
    user.name = String(name).trim().slice(0, 28);
  }
  if (avatar && String(avatar).trim()) {
    user.avatar = String(avatar).trim().slice(0, 8);
  }
  save();
  return user;
}

// ==================== CLOUD PROGRESS SAVE ====================

export function getUserProgress(userId) {
  return ensureUserProgress(userId);
}

export function saveGameProgress(userId, gameId, payload = {}) {
  const user = state.users[userId];
  if (!user || !gameId) return null;

  const prog = ensureUserProgress(userId);
  const now = new Date().toISOString();
  const prev = prog.games[gameId] || {
    gameId,
    gameTitle: payload.gameTitle || gameId,
    gameIcon: payload.gameIcon || '🎮',
    bestScore: 0,
    playCount: 0,
    wins: 0,
    completed: false,
    checkpoint: null,
    checkpointLabel: '',
    updatedAt: now
  };

  const incomingScore = Number(payload.score || 0);
  const bestScore = Math.max(prev.bestScore || 0, Number(payload.bestScore || 0), incomingScore);

  const nextEntry = {
    ...prev,
    gameId,
    gameTitle: String(payload.gameTitle || prev.gameTitle || gameId).slice(0, 60),
    gameIcon: String(payload.gameIcon || prev.gameIcon || '🎮').slice(0, 8),
    bestScore,
    playCount: prev.playCount + (payload.incrementPlay ? 1 : 0),
    wins: prev.wins + (payload.won ? 1 : 0),
    completed: Boolean(prev.completed || payload.completed),
    checkpoint: payload.checkpoint !== undefined ? payload.checkpoint : prev.checkpoint,
    checkpointLabel:
      payload.checkpoint === null
        ? ''
        : payload.checkpointLabel !== undefined
        ? String(payload.checkpointLabel).slice(0, 80)
        : prev.checkpointLabel,
    updatedAt: now
  };

  prog.games[gameId] = nextEntry;

  if (payload.incrementPlay) user.totalPlays = (user.totalPlays || 0) + 1;
  if (payload.won) user.totalWins = (user.totalWins || 0) + 1;

  const xpGain = Math.max(0, Math.min(500, Math.round(Number(payload.addXp || 0))));
  if (xpGain > 0) {
    user.xp = (user.xp || 0) + xpGain;
    user.level = computeLevel(user.xp);
  }

  if (payload.recordHistory) {
    prog.history.unshift({
      id: 'hist-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      gameId,
      gameTitle: nextEntry.gameTitle,
      gameIcon: nextEntry.gameIcon,
      score: Math.max(0, Math.round(incomingScore)),
      result: String(payload.result || (payload.won ? 'Chiến thắng' : 'Hoàn thành')).slice(0, 40),
      playedAt: now
    });
    if (prog.history.length > 30) prog.history = prog.history.slice(0, 30);
  }

  recomputeBadges(user, prog);
  save();
  return { user, entry: nextEntry, progress: prog };
}

export function clearGameCheckpoint(userId, gameId) {
  const user = state.users[userId];
  if (!user) return null;
  const prog = ensureUserProgress(userId);
  if (prog.games[gameId]) {
    prog.games[gameId].checkpoint = null;
    prog.games[gameId].checkpointLabel = '';
    prog.games[gameId].updatedAt = new Date().toISOString();
    save();
  }
  return prog;
}

export function mergeGuestProgress(userId, guestProgress) {
  const user = state.users[userId];
  if (!user || !guestProgress || typeof guestProgress !== 'object') return null;

  const prog = ensureUserProgress(userId);
  const incomingGames = guestProgress.games || {};
  for (const [gameId, g] of Object.entries(incomingGames)) {
    if (!g || typeof g !== 'object') continue;
    const prev = prog.games[gameId];
    if (!prev) {
      prog.games[gameId] = {
        gameId,
        gameTitle: g.gameTitle || gameId,
        gameIcon: g.gameIcon || '🎮',
        bestScore: Number(g.bestScore || 0),
        playCount: Number(g.playCount || 0),
        wins: Number(g.wins || 0),
        completed: Boolean(g.completed),
        checkpoint: g.checkpoint ?? null,
        checkpointLabel: g.checkpointLabel || '',
        updatedAt: g.updatedAt || new Date().toISOString()
      };
    } else {
      prev.bestScore = Math.max(prev.bestScore || 0, Number(g.bestScore || 0));
      prev.playCount = Math.max(prev.playCount || 0, Number(g.playCount || 0));
      prev.wins = Math.max(prev.wins || 0, Number(g.wins || 0));
      prev.completed = Boolean(prev.completed || g.completed);
      if (!prev.checkpoint && g.checkpoint) {
        prev.checkpoint = g.checkpoint;
        prev.checkpointLabel = g.checkpointLabel || '';
      }
    }
  }

  const incomingHistory = Array.isArray(guestProgress.history) ? guestProgress.history : [];
  if (incomingHistory.length > 0) {
    const existingIds = new Set(prog.history.map((h) => h.id));
    for (const h of incomingHistory) {
      if (h?.id && !existingIds.has(h.id)) prog.history.push(h);
    }
    prog.history.sort((a, b) => String(b.playedAt || '').localeCompare(String(a.playedAt || '')));
    prog.history = prog.history.slice(0, 30);
  }

  // Keep accurate aggregate counters after merging guest progress
  const totalGamePlays = Object.values(prog.games).reduce(
    (sum, g) => sum + Number(g.playCount || 0),
    0
  );
  const totalGameWins = Object.values(prog.games).reduce(
    (sum, g) => sum + Number(g.wins || 0),
    0
  );
  user.totalPlays = Math.max(user.totalPlays || 0, totalGamePlays, prog.history.length);
  user.totalWins = Math.max(user.totalWins || 0, totalGameWins);

  recomputeBadges(user, prog);
  save();
  return { user, progress: prog };
}

// ==================== CUSTOM GAMES & LEADERBOARD ====================

export function getCustomGames() {
  return state.customGames;
}

export function getCustomGameById(id) {
  return state.customGames.find((g) => g.id === id) || null;
}

export function createCustomGame(payload) {
  const id = 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  const game = {
    id,
    title: String(payload.title || 'Game Tự Tạo').trim().slice(0, 60),
    description: String(payload.description || 'Trò chơi tự tạo trên PlayForge Studio').trim().slice(0, 220),
    category: payload.category || 'arcade',
    type: payload.type === 'map' ? 'map' : payload.type === 'url' ? 'url' : 'code',
    author: String(payload.author || 'Người chơi').trim().slice(0, 32),
    authorId: String(payload.authorId || 'anon'),
    icon: payload.icon || '🎮',
    accent: payload.accent || '#00F0FF',
    code: payload.type === 'code' ? String(payload.code || '') : undefined,
    url: payload.type === 'url' ? String(payload.url || '').trim() : undefined,
    mapData: payload.type === 'map' ? payload.mapData : undefined,
    plays: 0,
    likes: 0,
    createdAt: new Date().toISOString()
  };
  state.customGames.unshift(game);
  if (state.users[game.authorId]) {
    state.users[game.authorId].xp = (state.users[game.authorId].xp || 0) + 80;
    state.users[game.authorId].level = computeLevel(state.users[game.authorId].xp);
    recomputeBadges(state.users[game.authorId], ensureUserProgress(game.authorId));
  }
  save();
  return game;
}

export function updateCustomGame(id, payload) {
  const idx = state.customGames.findIndex((g) => g.id === id);
  if (idx === -1) return null;
  const prev = state.customGames[idx];
  const updated = {
    ...prev,
    title: payload.title !== undefined ? String(payload.title).trim().slice(0, 60) : prev.title,
    description: payload.description !== undefined ? String(payload.description).trim().slice(0, 220) : prev.description,
    category: payload.category || prev.category,
    icon: payload.icon || prev.icon,
    accent: payload.accent || prev.accent,
    code: payload.code !== undefined ? String(payload.code) : prev.code,
    url: payload.url !== undefined ? String(payload.url).trim() : prev.url,
    mapData: payload.mapData !== undefined ? payload.mapData : prev.mapData,
    updatedAt: new Date().toISOString()
  };
  state.customGames[idx] = updated;
  save();
  return updated;
}

export function deleteCustomGame(id) {
  const before = state.customGames.length;
  state.customGames = state.customGames.filter((g) => g.id !== id);
  if (state.customGames.length !== before) {
    save();
    return true;
  }
  return false;
}

export function incrementGamePlay(id) {
  const game = state.customGames.find((g) => g.id === id);
  if (!game) return null;
  game.plays = (game.plays || 0) + 1;
  save();
  return game;
}

export function incrementGameLike(id) {
  const game = state.customGames.find((g) => g.id === id);
  if (!game) return null;
  game.likes = (game.likes || 0) + 1;
  save();
  return game;
}

export function getLeaderboard(gameId) {
  let rows = state.leaderboard;
  if (gameId && gameId !== 'all') {
    rows = rows.filter((r) => r.gameId === gameId);
  }
  return [...rows].sort((a, b) => b.score - a.score).slice(0, 50);
}

export function submitScore({ gameId, gameName, playerName, avatar, score }) {
  const numericScore = Math.max(0, Math.round(Number(score) || 0));
  if (!gameId || numericScore <= 0) return null;

  const entry = {
    id: 'lb-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    gameId: String(gameId),
    gameName: String(gameName || gameId),
    playerName: String(playerName || 'Người chơi').slice(0, 32),
    avatar: String(avatar || '🎮'),
    score: numericScore,
    date: new Date().toISOString()
  };

  state.leaderboard.push(entry);
  state.leaderboard.sort((a, b) => b.score - a.score);
  if (state.leaderboard.length > 250) {
    state.leaderboard = state.leaderboard.slice(0, 250);
  }
  save();
  return entry;
}
