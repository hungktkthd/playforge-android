export type TabKey = 'hub' | 'rooms' | 'studio' | 'leaderboard' | 'profile';

export interface PlayerProfile {
  id: string;
  name: string;
  avatar: string;
  email?: string;
  picture?: string;
  provider?: 'guest' | 'google' | 'google-quick';
  xp?: number;
  level?: number;
  totalPlays?: number;
  totalWins?: number;
  badges?: string[];
}

export interface AuthConfig {
  configured: boolean;
  clientId: string;
  redirectUri: string;
  publicBase: string;
}

export interface GameProgressEntry {
  gameId: string;
  gameTitle: string;
  gameIcon: string;
  bestScore: number;
  playCount: number;
  wins: number;
  completed: boolean;
  checkpoint: any;
  checkpointLabel: string;
  updatedAt: string;
}

export interface PlayHistoryItem {
  id: string;
  gameId: string;
  gameTitle: string;
  gameIcon: string;
  score: number;
  result: string;
  playedAt: string;
}

export interface UserProgressStore {
  games: Record<string, GameProgressEntry>;
  history: PlayHistoryItem[];
}

export interface SaveProgressPayload {
  gameTitle?: string;
  gameIcon?: string;
  score?: number;
  bestScore?: number;
  incrementPlay?: boolean;
  won?: boolean;
  completed?: boolean;
  checkpoint?: any;
  checkpointLabel?: string;
  addXp?: number;
  recordHistory?: boolean;
  result?: string;
}

export interface BuiltinGame {
  id:
    | 'caro'
    | 'quiz'
    | 'snake'
    | 'racing3d'
    | 'stack3d'
    | 'shooter3d'
    | 'pong3d'
    | 'memory3d'
    | 'tetris3d'
    | 'penalty3d'
    | 'bowling3d'
    | 'whack3d'
    | 'basketball3d'
    | 'fruitslice3d'
    | 'flappy3d'
    | 'crossy3d'
    | 'mine3d'
    | 'target3d'
    | 'game2048'
    | 'simon3d'
    | 'golf3d'
    | 'piano3d'
    | 'brick3d'
    | 'slide3d'
    | 'doodle3d'
    | 'match3d'
    | 'tank3d'
    | 'mazeball3d'
    | 'pool3d'
    | 'runner3d'
    | 'archery3d'
    | 'sort3d'
    | 'defense3d'
    | 'reversi3d'
    | 'hockey3d'
    | 'connect4_3d'
    | 'pinball3d'
    | 'lights3d'
    | 'blockfit3d'
    | 'curling3d'
    | 'heli3d'
    | 'checkers3d'
    | 'tower3d'
    | 'meteor3d'
    | 'knife3d'
    | 'pipes3d'
    | 'dart3d'
    | 'sudoku3d'
    | 'flood3d'
    | 'orbit3d';
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  gradient: string;
  accent: string;
  minPlayers: number;
  maxPlayers: number;
  tags: string[];
  category?: 'action' | 'brain' | 'sports';
}

export interface MapData {
  cols: number;
  rows: number;
  theme: 'cyber' | 'lava' | 'forest';
  mode: 'topdown';
  grid: number[][];
}

export interface CustomGame {
  id: string;
  title: string;
  description: string;
  category: string;
  type: 'code' | 'map' | 'url';
  author: string;
  authorId: string;
  icon: string;
  accent: string;
  code?: string;
  url?: string;
  mapData?: MapData;
  plays: number;
  likes: number;
  createdAt: string;
}

export interface RoomSummary {
  code: string;
  name: string;
  gameId: string;
  gameTitle: string;
  gameIcon: string;
  isPublic: boolean;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  playerCount: number;
  hostName: string;
}

export interface RoomPlayer {
  id: string;
  name: string;
  avatar: string;
  ready: boolean;
}

export interface ChatMessage {
  id: string;
  system?: boolean;
  senderId?: string;
  senderName?: string;
  avatar?: string;
  text: string;
  time: number;
}

export interface RoomFull {
  code: string;
  name: string;
  gameId: string;
  gameTitle: string;
  gameIcon: string;
  isPublic: boolean;
  status: 'waiting' | 'playing' | 'finished';
  maxPlayers: number;
  hostId: string;
  players: RoomPlayer[];
  messages: ChatMessage[];
  gameState: any;
}

export interface LeaderboardEntry {
  id: string;
  gameId: string;
  gameName: string;
  playerName: string;
  avatar: string;
  score: number;
  date: string;
}

export interface ServerHealth {
  ok: boolean;
  name: string;
  port: number;
  googleAuthConfigured?: boolean;
  publicUrl?: string | null;
  lanUrls: string[];
  onlineUsers: number;
  roomCount: number;
}
