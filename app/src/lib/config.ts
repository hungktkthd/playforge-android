import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { PlayerProfile, SaveProgressPayload, UserProgressStore } from '../types';

const PROFILE_KEY = 'playforge_profile_v1';
const SERVER_URL_KEY = 'playforge_server_url_v1';
const SERVER_MANUAL_KEY = 'playforge_server_url_manual_v1';
const AUTH_TOKEN_KEY = 'playforge_auth_token_v1';
const LOCAL_PROGRESS_KEY = 'playforge_local_progress_v1';

export const PUBLIC_DISCOVERY_URL =
  'https://raw.githubusercontent.com/hungktkthd/playforge-android/main/public-server.json';

export const AVATAR_OPTIONS = [
  '🎮', '🚀', '🐉', '🦊', '⚡', '👑', '🤖', '🔥', '👾', '🐱', '🦅', '💎'
];

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getDefaultServerUrl(): string {
  if (Capacitor.isNativePlatform()) {
    return 'http://10.0.2.2:4000';
  }
  if (typeof window !== 'undefined') {
    const { hostname, port, protocol } = window.location;
    if (port === '5173' || port === '4173') {
      return `${protocol}//${hostname}:4000`;
    }
    return window.location.origin;
  }
  return 'http://localhost:4000';
}

export function getServerUrl(): string {
  try {
    const saved = localStorage.getItem(SERVER_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  } catch {
    // ignore
  }
  return getDefaultServerUrl();
}

export function isManualServerUrl(): boolean {
  try {
    return localStorage.getItem(SERVER_MANUAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function setServerUrl(url: string, isManual = true): string {
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (!clean) {
      localStorage.removeItem(SERVER_URL_KEY);
      localStorage.removeItem(SERVER_MANUAL_KEY);
      return getDefaultServerUrl();
    }
    localStorage.setItem(SERVER_URL_KEY, clean);
    localStorage.setItem(SERVER_MANUAL_KEY, isManual ? '1' : '0');
  } catch {
    // ignore
  }
  return clean || getDefaultServerUrl();
}

export async function pingServerUrl(url: string, timeoutMs = 4000): Promise<boolean> {
  const clean = url.trim().replace(/\/+$/, '');
  if (!clean) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${clean}/api/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverPublicServerUrl(): Promise<string | null> {
  try {
    const res = await fetch(`${PUBLIC_DISCOVERY_URL}?t=${Date.now()}`);
    if (!res.ok) return null;
    const data = await res.json();
    const candidate = typeof data?.url === 'string' ? data.url.trim().replace(/\/+$/, '') : '';
    if (!candidate) return null;
    const healthy = await pingServerUrl(candidate, 4500);
    if (healthy) {
      setServerUrl(candidate, false);
      return candidate;
    }
  } catch {
    // ignore network failure
  }
  return null;
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (!token) localStorage.removeItem(AUTH_TOKEN_KEY);
    else localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.name) return parsed;
    }
  } catch {
    // ignore
  }
  const randomTag = Math.floor(100 + Math.random() * 900);
  const profile: PlayerProfile = {
    id: 'player-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    name: `Gamer${randomTag}`,
    avatar: AVATAR_OPTIONS[Math.floor(Math.random() * AVATAR_OPTIONS.length)],
    provider: 'guest',
    xp: 0,
    level: 1,
    totalPlays: 0,
    totalWins: 0,
    badges: ['🎮 Tân binh'],
  };
  saveProfile(profile);
  return profile;
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadLocalProgress(): UserProgressStore {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          games: parsed.games || {},
          history: Array.isArray(parsed.history) ? parsed.history : [],
        };
      }
    }
  } catch {
    // ignore
  }
  return { games: {}, history: [] };
}

export function saveLocalProgress(store: UserProgressStore): void {
  try {
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export function applyProgressUpdateLocally(
  current: UserProgressStore,
  gameId: string,
  payload: SaveProgressPayload
): UserProgressStore {
  const now = new Date().toISOString();
  const prev = current.games[gameId] || {
    gameId,
    gameTitle: payload.gameTitle || gameId,
    gameIcon: payload.gameIcon || '🎮',
    bestScore: 0,
    playCount: 0,
    wins: 0,
    completed: false,
    checkpoint: null,
    checkpointLabel: '',
    updatedAt: now,
  };
  const incomingScore = Number(payload.score || 0);
  const nextEntry = {
    ...prev,
    gameId,
    gameTitle: payload.gameTitle || prev.gameTitle,
    gameIcon: payload.gameIcon || prev.gameIcon,
    bestScore: Math.max(prev.bestScore || 0, Number(payload.bestScore || 0), incomingScore),
    playCount: prev.playCount + (payload.incrementPlay ? 1 : 0),
    wins: prev.wins + (payload.won ? 1 : 0),
    completed: Boolean(prev.completed || payload.completed),
    checkpoint: payload.checkpoint !== undefined ? payload.checkpoint : prev.checkpoint,
    checkpointLabel:
      payload.checkpoint === null
        ? ''
        : payload.checkpointLabel !== undefined
        ? payload.checkpointLabel
        : prev.checkpointLabel,
    updatedAt: now,
  };

  const nextHistory = [...current.history];
  if (payload.recordHistory) {
    nextHistory.unshift({
      id: 'lhist-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      gameId,
      gameTitle: nextEntry.gameTitle,
      gameIcon: nextEntry.gameIcon,
      score: Math.max(0, Math.round(incomingScore)),
      result: payload.result || (payload.won ? 'Chiến thắng' : 'Hoàn thành'),
      playedAt: now,
    });
  }

  const nextStore: UserProgressStore = {
    games: { ...current.games, [gameId]: nextEntry },
    history: nextHistory.slice(0, 30),
  };
  saveLocalProgress(nextStore);
  return nextStore;
}

export async function triggerHaptic(style: 'light' | 'medium' = 'light'): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Haptics.impact({
        style: style === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light,
      });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(style === 'medium' ? 20 : 10);
    }
  } catch {
    // optional
  }
}

export async function initNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#090B14' });
  } catch {
    // ignore
  }
}
