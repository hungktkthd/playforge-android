import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SEED_CUSTOM_GAMES } from './seedGames.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

const DEFAULT_LEADERBOARD = [
  { id: 'lb-1', gameId: 'snake', gameName: 'Đấu Trường Rắn Neon', playerName: 'Hoàng Pro', avatar: '🐉', score: 420, date: '2026-12-26T10:00:00.000Z' },
  { id: 'lb-2', gameId: 'snake', gameName: 'Đấu Trường Rắn Neon', playerName: 'Linh Gamer', avatar: '🦊', score: 350, date: '2026-12-27T11:30:00.000Z' },
  { id: 'lb-3', gameId: 'quiz', gameName: 'Đố Vui Tốc Độ', playerName: 'Minh Trí', avatar: '🧠', score: 4850, date: '2026-12-27T14:00:00.000Z' },
  { id: 'lb-4', gameId: 'caro', gameName: 'Cờ Caro Online', playerName: 'Kỳ Thủ 99', avatar: '👑', score: 1200, date: '2026-12-27T18:20:00.000Z' },
  { id: 'lb-5', gameId: 'custom-cyber-flap', gameName: 'Cyber Flap Neon', playerName: 'SkyPilot', avatar: '🚀', score: 190, date: '2026-12-28T07:15:00.000Z' },
  { id: 'lb-6', gameId: 'custom-neon-breaker', gameName: 'Neon Brick Breaker', playerName: 'NeonKing', avatar: '⚡', score: 640, date: '2026-12-28T09:40:00.000Z' },
  { id: 'lb-7', gameId: 'custom-lava-escape', gameName: 'Đảo Dung Nham (Map Tự Tạo)', playerName: 'SpeedRunner', avatar: '🔥', score: 920, date: '2026-12-28T12:00:00.000Z' },
  { id: 'lb-8', gameId: 'custom-reflex-duel', gameName: 'Tap Blitz 20 Giây', playerName: 'FlashVN', avatar: '⚡', score: 1450, date: '2026-12-28T15:00:00.000Z' }
];

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = {
      customGames: SEED_CUSTOM_GAMES,
      leaderboard: DEFAULT_LEADERBOARD
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.customGames)) parsed.customGames = SEED_CUSTOM_GAMES;
    if (!Array.isArray(parsed.leaderboard)) parsed.leaderboard = DEFAULT_LEADERBOARD;
    return parsed;
  } catch {
    const fallback = {
      customGames: SEED_CUSTOM_GAMES,
      leaderboard: DEFAULT_LEADERBOARD
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

let state = ensureStore();

function save() {
  fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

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
  // Keep top 250 entries overall
  state.leaderboard.sort((a, b) => b.score - a.score);
  if (state.leaderboard.length > 250) {
    state.leaderboard = state.leaderboard.slice(0, 250);
  }
  save();
  return entry;
}
