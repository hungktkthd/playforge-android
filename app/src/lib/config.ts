import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { PlayerProfile } from '../types';

const PROFILE_KEY = 'playforge_profile_v1';
const SERVER_URL_KEY = 'playforge_server_url_v1';

export const AVATAR_OPTIONS = [
  '🎮', '🚀', '🐉', '🦊', '⚡', '👑', '🤖', '🔥', '👾', '🐱', '🦅', '💎'
];

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getDefaultServerUrl(): string {
  if (Capacitor.isNativePlatform()) {
    // 10.0.2.2 reaches host machine localhost from Android Emulator;
    // real Android devices can configure LAN IP in Profile -> Cài đặt Server.
    return 'http://10.0.2.2:4000';
  }
  if (typeof window !== 'undefined') {
    const { hostname, port, protocol } = window.location;
    // In Vite dev server (5173), connect directly to port 4000 on same host (works over LAN too!)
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
    // ignore storage errors
  }
  return getDefaultServerUrl();
}

export function setServerUrl(url: string): string {
  const clean = url.trim().replace(/\/+$/, '');
  try {
    if (!clean) {
      localStorage.removeItem(SERVER_URL_KEY);
      return getDefaultServerUrl();
    }
    localStorage.setItem(SERVER_URL_KEY, clean);
  } catch {
    // ignore
  }
  return clean || getDefaultServerUrl();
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
    // ignore on unsupported WebView
  }
}
