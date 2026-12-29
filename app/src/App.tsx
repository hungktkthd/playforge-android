import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Hammer,
  Heart,
  Loader2,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor } from '@capacitor/core';
import type {
  AuthConfig,
  BuiltinGame,
  ChatMessage,
  CustomGame,
  GameProgressEntry,
  PlayerProfile,
  RoomFull,
  RoomSummary,
  SaveProgressPayload,
  ServerHealth,
  TabKey,
  UserProgressStore,
} from './types';
import {
  applyProgressUpdateLocally,
  discoverPublicServerUrl,
  getAuthToken,
  getServerUrl,
  initNativeShell,
  isManualServerUrl,
  loadLocalProgress,
  loadProfile,
  pingServerUrl,
  saveLocalProgress,
  saveProfile,
  setAuthToken,
  triggerHaptic,
} from './lib/config';
import {
  BUILTIN_GAMES,
  clearCloudCheckpoint,
  editCustomGame,
  fetchAuthConfig,
  fetchCurrentAccount,
  fetchCustomGames,
  fetchHealth,
  likeCustomGame,
  mergeLocalProgressToCloud,
  postScore,
  publishCustomGame,
  quickGoogleSignIn,
  recordGamePlay,
  removeCustomGame,
  saveCloudProgress,
  updateCloudProfile,
} from './lib/api';
import { getSocket, reconnectSocket } from './lib/socket';
import { sfx } from './lib/sfx';
import { HubScreen } from './components/HubScreen';
import {
  loadDailyProgress,
  saveDailyProgress,
  type DailyProgress,
} from './components/DailyMissionsCard';

// Code-split secondary screens and heavy Three.js 3D engines for ultra-fast 4G loads!
const RoomsScreen = lazy(() =>
  import('./components/RoomsScreen').then((m) => ({ default: m.RoomsScreen }))
);
const StudioScreen = lazy(() =>
  import('./components/StudioScreen').then((m) => ({ default: m.StudioScreen }))
);
const LeaderboardScreen = lazy(() =>
  import('./components/LeaderboardScreen').then((m) => ({ default: m.LeaderboardScreen }))
);
const ProfileScreen = lazy(() =>
  import('./components/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);

const CaroGame = lazy(() =>
  import('./games/CaroGame').then((m) => ({ default: m.CaroGame }))
);
const QuizGame = lazy(() =>
  import('./games/QuizGame').then((m) => ({ default: m.QuizGame }))
);
const SnakeGame = lazy(() =>
  import('./games/SnakeGame').then((m) => ({ default: m.SnakeGame }))
);
const Racing3DGame = lazy(() =>
  import('./games/Racing3DGame').then((m) => ({ default: m.Racing3DGame }))
);
const Stack3DGame = lazy(() =>
  import('./games/Stack3DGame').then((m) => ({ default: m.Stack3DGame }))
);
const SpaceShooter3DGame = lazy(() =>
  import('./games/SpaceShooter3DGame').then((m) => ({ default: m.SpaceShooter3DGame }))
);
const Pong3DGame = lazy(() =>
  import('./games/Pong3DGame').then((m) => ({ default: m.Pong3DGame }))
);
const Memory3DGame = lazy(() =>
  import('./games/Memory3DGame').then((m) => ({ default: m.Memory3DGame }))
);
const Tetris3DGame = lazy(() =>
  import('./games/Tetris3DGame').then((m) => ({ default: m.Tetris3DGame }))
);
const Penalty3DGame = lazy(() =>
  import('./games/Penalty3DGame').then((m) => ({ default: m.Penalty3DGame }))
);
const Bowling3DGame = lazy(() =>
  import('./games/Bowling3DGame').then((m) => ({ default: m.Bowling3DGame }))
);
const Whack3DGame = lazy(() =>
  import('./games/Whack3DGame').then((m) => ({ default: m.Whack3DGame }))
);
const Basketball3DGame = lazy(() =>
  import('./games/Basketball3DGame').then((m) => ({ default: m.Basketball3DGame }))
);
const FruitSlice3DGame = lazy(() =>
  import('./games/FruitSlice3DGame').then((m) => ({ default: m.FruitSlice3DGame }))
);
const Flappy3DGame = lazy(() =>
  import('./games/Flappy3DGame').then((m) => ({ default: m.Flappy3DGame }))
);
const Crossy3DGame = lazy(() =>
  import('./games/Crossy3DGame').then((m) => ({ default: m.Crossy3DGame }))
);
const Mine3DGame = lazy(() =>
  import('./games/Mine3DGame').then((m) => ({ default: m.Mine3DGame }))
);
const Target3DGame = lazy(() =>
  import('./games/Target3DGame').then((m) => ({ default: m.Target3DGame }))
);
const Game2048_3D = lazy(() =>
  import('./games/Game2048_3D').then((m) => ({ default: m.Game2048_3D }))
);
const Simon3DGame = lazy(() =>
  import('./games/Simon3DGame').then((m) => ({ default: m.Simon3DGame }))
);
const Golf3DGame = lazy(() =>
  import('./games/Golf3DGame').then((m) => ({ default: m.Golf3DGame }))
);
const Piano3DGame = lazy(() =>
  import('./games/Piano3DGame').then((m) => ({ default: m.Piano3DGame }))
);
const Brick3DGame = lazy(() =>
  import('./games/Brick3DGame').then((m) => ({ default: m.Brick3DGame }))
);
const SlidePuzzle3DGame = lazy(() =>
  import('./games/SlidePuzzle3DGame').then((m) => ({ default: m.SlidePuzzle3DGame }))
);
const Doodle3DGame = lazy(() =>
  import('./games/Doodle3DGame').then((m) => ({ default: m.Doodle3DGame }))
);
const Match3DGame = lazy(() =>
  import('./games/Match3DGame').then((m) => ({ default: m.Match3DGame }))
);
const Tank3DGame = lazy(() =>
  import('./games/Tank3DGame').then((m) => ({ default: m.Tank3DGame }))
);
const MazeBall3DGame = lazy(() =>
  import('./games/MazeBall3DGame').then((m) => ({ default: m.MazeBall3DGame }))
);
const Pool3DGame = lazy(() =>
  import('./games/Pool3DGame').then((m) => ({ default: m.Pool3DGame }))
);
const Runner3DGame = lazy(() =>
  import('./games/Runner3DGame').then((m) => ({ default: m.Runner3DGame }))
);
const Archery3DGame = lazy(() =>
  import('./games/Archery3DGame').then((m) => ({ default: m.Archery3DGame }))
);
const SortTube3DGame = lazy(() =>
  import('./games/SortTube3DGame').then((m) => ({ default: m.SortTube3DGame }))
);
const Defense3DGame = lazy(() =>
  import('./games/Defense3DGame').then((m) => ({ default: m.Defense3DGame }))
);
const Reversi3DGame = lazy(() =>
  import('./games/Reversi3DGame').then((m) => ({ default: m.Reversi3DGame }))
);
const Hockey3DGame = lazy(() =>
  import('./games/Hockey3DGame').then((m) => ({ default: m.Hockey3DGame }))
);
const Connect4_3DGame = lazy(() =>
  import('./games/Connect4_3DGame').then((m) => ({ default: m.Connect4_3DGame }))
);
const Pinball3DGame = lazy(() =>
  import('./games/Pinball3DGame').then((m) => ({ default: m.Pinball3DGame }))
);
const Lights3DGame = lazy(() =>
  import('./games/Lights3DGame').then((m) => ({ default: m.Lights3DGame }))
);
const BlockFit3DGame = lazy(() =>
  import('./games/BlockFit3DGame').then((m) => ({ default: m.BlockFit3DGame }))
);
const Curling3DGame = lazy(() =>
  import('./games/Curling3DGame').then((m) => ({ default: m.Curling3DGame }))
);
const Heli3DGame = lazy(() =>
  import('./games/Heli3DGame').then((m) => ({ default: m.Heli3DGame }))
);
const Checkers3DGame = lazy(() =>
  import('./games/Checkers3DGame').then((m) => ({ default: m.Checkers3DGame }))
);
const Tower3DGame = lazy(() =>
  import('./games/Tower3DGame').then((m) => ({ default: m.Tower3DGame }))
);
const Meteor3DGame = lazy(() =>
  import('./games/Meteor3DGame').then((m) => ({ default: m.Meteor3DGame }))
);
const Knife3DGame = lazy(() =>
  import('./games/Knife3DGame').then((m) => ({ default: m.Knife3DGame }))
);
const Pipes3DGame = lazy(() =>
  import('./games/Pipes3DGame').then((m) => ({ default: m.Pipes3DGame }))
);
const Dart3DGame = lazy(() =>
  import('./games/Dart3DGame').then((m) => ({ default: m.Dart3DGame }))
);
const Sudoku3DGame = lazy(() =>
  import('./games/Sudoku3DGame').then((m) => ({ default: m.Sudoku3DGame }))
);
const HexColor3DGame = lazy(() =>
  import('./games/HexColor3DGame').then((m) => ({ default: m.HexColor3DGame }))
);
const Orbit3DGame = lazy(() =>
  import('./games/Orbit3DGame').then((m) => ({ default: m.Orbit3DGame }))
);
const CustomGameRunner = lazy(() =>
  import('./games/CustomGameRunner').then((m) => ({ default: m.CustomGameRunner }))
);

const FAV_KEY = 'playforge_favorites_v1';

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const LoadingFallback: React.FC = () => (
  <div className="flex flex-col items-center justify-center h-64 gap-3 text-cyan-300">
    <Loader2 className="w-7 h-7 animate-spin" />
    <span className="text-xs font-bold">Đang tải không gian 3D...</span>
  </div>
);

type ActivePlaySession =
  | { kind: 'builtin'; game: BuiltinGame }
  | { kind: 'custom'; game: CustomGame }
  | null;

const FULLSCREEN_3D_IDS = new Set([
  'racing3d',
  'stack3d',
  'shooter3d',
  'pong3d',
  'memory3d',
  'tetris3d',
  'penalty3d',
  'bowling3d',
  'whack3d',
  'basketball3d',
  'fruitslice3d',
  'flappy3d',
  'crossy3d',
  'mine3d',
  'target3d',
  'game2048',
  'simon3d',
  'golf3d',
  'piano3d',
  'brick3d',
  'slide3d',
  'doodle3d',
  'match3d',
  'tank3d',
  'mazeball3d',
  'pool3d',
  'runner3d',
  'archery3d',
  'sort3d',
  'defense3d',
  'reversi3d',
  'hockey3d',
  'connect4_3d',
  'pinball3d',
  'lights3d',
  'blockfit3d',
  'curling3d',
  'heli3d',
  'checkers3d',
  'tower3d',
  'meteor3d',
  'knife3d',
  'pipes3d',
  'dart3d',
  'sudoku3d',
  'flood3d',
  'orbit3d',
]);

export default function App() {
  const [tab, setTab] = useState<TabKey>('hub');
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [isSignedIn, setIsSignedIn] = useState<boolean>(() => Boolean(getAuthToken()));
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [progress, setProgress] = useState<UserProgressStore>(() => loadLocalProgress());
  const [daily, setDaily] = useState<DailyProgress>(() => loadDailyProgress());
  const [favorites, setFavorites] = useState<string[]>(() => loadFavorites());
  const [socket, setSocket] = useState(() => getSocket());
  const [connected, setConnected] = useState(false);
  const [showOfflineBanner, setShowOfflineBanner] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState(1);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [lobbyMessages, setLobbyMessages] = useState<ChatMessage[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomFull | null>(null);
  const [customGames, setCustomGames] = useState<CustomGame[]>([]);
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [activePlay, setActivePlay] = useState<ActivePlaySession>(null);
  const [editingGame, setEditingGame] = useState<CustomGame | null>(null);
  const [lbRefresh, setLbRefresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => sfx.isMuted());
  const [bgmEnabled, setBgmEnabled] = useState<boolean>(() => sfx.isBgmEnabled());
  const pendingJoinCodeRef = React.useRef<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const handleToggleSfx = useCallback(() => {
    const nextMuted = sfx.toggleMute();
    setSfxMuted(nextMuted);
    notify(nextMuted ? '🔇 Đã tắt hiệu ứng âm thanh (SFX)' : '🔊 Đã bật hiệu ứng âm thanh (SFX)');
  }, [notify]);

  const handleToggleBgm = useCallback(() => {
    const nextOn = sfx.toggleBgm();
    setBgmEnabled(nextOn);
    notify(nextOn ? '🎵 Đã bật nhạc nền Synthwave 3D' : '🎵 Đã tắt nhạc nền');
  }, [notify]);

  const handleToggleFavorite = useCallback(
    (gameId: string) => {
      sfx.click();
      triggerHaptic('light');
      setFavorites((prev) => {
        const exists = prev.includes(gameId);
        const next = exists ? prev.filter((id) => id !== gameId) : [...prev, gameId];
        try {
          localStorage.setItem(FAV_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        notify(exists ? 'Đã bỏ khỏi yêu thích' : '⭐ Đã thêm vào game yêu thích!');
        return next;
      });
    },
    [notify]
  );

  const bumpDaily = useCallback((gameId: string, score = 0) => {
    setDaily((prev) => {
      const unique = prev.uniqueGamesToday.includes(gameId)
        ? prev.uniqueGamesToday
        : [...prev.uniqueGamesToday, gameId];
      const next: DailyProgress = {
        ...prev,
        playsToday: prev.playsToday + 1,
        maxScoreToday: Math.max(prev.maxScoreToday, score),
        uniqueGamesToday: unique,
      };
      saveDailyProgress(next);
      return next;
    });
  }, []);

  const handleClaimMission = useCallback(
    (missionId: string, xpReward: number, title: string) => {
      sfx.win();
      triggerHaptic('medium');
      setDaily((prev) => {
        if (prev.claimedIds.includes(missionId)) return prev;
        const next = { ...prev, claimedIds: [...prev.claimedIds, missionId] };
        saveDailyProgress(next);
        return next;
      });
      setProfile((prev) => {
        const nextXp = (prev.xp || 0) + xpReward;
        const updated: PlayerProfile = {
          ...prev,
          xp: nextXp,
          level: Math.floor(nextXp / 250) + 1,
        };
        saveProfile(updated);
        return updated;
      });
      if (getAuthToken()) {
        saveCloudProgress('daily-mission', {
          gameTitle: 'Nhiệm vụ hàng ngày',
          gameIcon: '🎯',
          addXp: xpReward,
        })
          .then((res) => {
            setProfile(res.user);
            saveProfile(res.user);
          })
          .catch(() => {});
      }
      notify(`🎁 Hoàn thành "${title}"! Nhận +${xpReward} XP!`);
    },
    [notify]
  );

  const handleDailyCheckIn = useCallback(
    (streakDays: number, xpReward: number) => {
      sfx.win();
      triggerHaptic('medium');
      setDaily((prev) => {
        if (prev.checkedInToday) return prev;
        const next: DailyProgress = { ...prev, checkedInToday: true };
        saveDailyProgress(next);
        return next;
      });
      setProfile((prev) => {
        const nextXp = (prev.xp || 0) + xpReward;
        const updated: PlayerProfile = {
          ...prev,
          xp: nextXp,
          level: Math.floor(nextXp / 250) + 1,
        };
        saveProfile(updated);
        return updated;
      });
      if (getAuthToken()) {
        saveCloudProgress('daily-checkin', {
          gameTitle: 'Điểm danh hàng ngày',
          gameIcon: '🔥',
          addXp: xpReward,
        })
          .then((res) => {
            setProfile(res.user);
            saveProfile(res.user);
          })
          .catch(() => {});
      }
      notify(`🔥 Điểm danh Ngày ${streakDays}! Nhận +${xpReward} XP!`);
    },
    [notify]
  );

  useEffect(() => {
    if (connected) {
      setShowOfflineBanner(false);
      return;
    }
    const id = setTimeout(() => setShowOfflineBanner(true), 2500);
    return () => clearTimeout(id);
  }, [connected]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Prevent background scrollbar from stealing width during fullscreen 3D games
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const prev = document.body.style.overflow;
    if (activePlay) document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [activePlay]);

  // Desktop convenience: Escape closes the active solo game modal cleanly
  useEffect(() => {
    if (!activePlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        sfx.click();
        setActivePlay(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePlay]);

  const completeAuthWithToken = useCallback(
    async (token: string, shouldMergeGuest = true) => {
      setAuthToken(token);
      try {
        const localGuest = loadLocalProgress();
        if (
          shouldMergeGuest &&
          (Object.keys(localGuest.games || {}).length > 0 || localGuest.history.length > 0)
        ) {
          const merged = await mergeLocalProgressToCloud(localGuest);
          setProfile(merged.user);
          saveProfile(merged.user);
          setProgress(merged.progress);
          saveLocalProgress(merged.progress);
        } else {
          const data = await fetchCurrentAccount();
          setProfile(data.user);
          saveProfile(data.user);
          setProgress(data.progress);
          saveLocalProgress(data.progress);
        }
        setIsSignedIn(true);
        notify('☁️ Đăng nhập Google thành công! Đã đồng bộ quá trình chơi.');
      } catch {
        setAuthToken(null);
        setIsSignedIn(false);
        notify('Phiên đăng nhập Google đã hết hạn, vui lòng thử lại.');
      }
    },
    [notify]
  );

  const loadInitialData = useCallback(async () => {
    try {
      const [games, h, cfg] = await Promise.all([
        fetchCustomGames(),
        fetchHealth(),
        fetchAuthConfig().catch(() => null),
      ]);
      setCustomGames(games);
      setHealth(h);
      if (cfg) setAuthConfig(cfg);

      const token = getAuthToken();
      if (token) {
        try {
          const me = await fetchCurrentAccount();
          setProfile(me.user);
          saveProfile(me.user);
          setProgress(me.progress);
          saveLocalProgress(me.progress);
          setIsSignedIn(true);
        } catch {
          setAuthToken(null);
          setIsSignedIn(false);
        }
      }
    } catch {
      // keep local state
    }
  }, []);

  useEffect(() => {
    initNativeShell();
    const runStartup = async () => {
      if (Capacitor.isNativePlatform()) {
        const current = getServerUrl();
        const manual = isManualServerUrl();
        const currentOk = await pingServerUrl(current, 3000);
        if (!currentOk && !manual) {
          const found = await discoverPublicServerUrl();
          if (found) {
            setSocket(reconnectSocket());
            notify('🌐 Đã tự động kết nối Server 4G / Wi-Fi!');
          }
        }
      }
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('authToken');
        const authError = params.get('authError');
        const joinRoom = params.get('joinRoom');
        if (joinRoom) {
          pendingJoinCodeRef.current = joinRoom.trim().toUpperCase();
          setTab('rooms');
          window.history.replaceState({}, document.title, window.location.pathname);
        }
        if (token) {
          window.history.replaceState({}, document.title, window.location.pathname);
          completeAuthWithToken(token, true);
        } else if (authError) {
          window.history.replaceState({}, document.title, window.location.pathname);
          notify(`Đăng nhập Google bị hủy hoặc lỗi (${authError}).`);
        }
      }
      loadInitialData();
    };
    runStartup();
  }, [completeAuthWithToken, loadInitialData, notify]);

  useEffect(() => {
    const onOnline = async () => {
      if (Capacitor.isNativePlatform() && !isManualServerUrl()) {
        const ok = await pingServerUrl(getServerUrl(), 3000);
        if (!ok) {
          const found = await discoverPublicServerUrl();
          if (found) setSocket(reconnectSocket());
        }
      }
      if (!socket.connected) socket.connect();
      loadInitialData();
      if (getAuthToken()) {
        const local = loadLocalProgress();
        mergeLocalProgressToCloud(local)
          .then((res) => {
            setProfile(res.user);
            saveProfile(res.user);
            setProgress(res.progress);
            saveLocalProgress(res.progress);
          })
          .catch(() => {});
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [socket, loadInitialData]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const urlListener = CapApp.addListener('appUrlOpen', ({ url }) => {
      if (!url || !url.startsWith('com.playforge.arcade://auth')) return;
      try {
        const parsed = new URL(url);
        const token = parsed.searchParams.get('authToken') || parsed.searchParams.get('token');
        const err = parsed.searchParams.get('authError');
        Browser.close().catch(() => {});
        if (token) completeAuthWithToken(token, true);
        else if (err) notify(`Đăng nhập Google không thành công (${err}).`);
      } catch {
        // ignore
      }
    });

    const backListener = CapApp.addListener('backButton', () => {
      if (activePlay) setActivePlay(null);
      else if (activeRoom) {
        socket.emit('room:leave');
        setActiveRoom(null);
      } else if (tab !== 'hub') setTab('hub');
      else CapApp.exitApp();
    });

    return () => {
      urlListener.then((h) => h.remove());
      backListener.then((h) => h.remove());
    };
  }, [activePlay, activeRoom, tab, socket, completeAuthWithToken, notify]);

  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      socket.emit('lobby:get');
      loadInitialData();
      if (pendingJoinCodeRef.current) {
        const code = pendingJoinCodeRef.current;
        pendingJoinCodeRef.current = null;
        socket.emit(
          'room:join',
          { code, playerName: profile.name, avatar: profile.avatar },
          (res: { ok: boolean; room?: RoomFull; error?: string }) => {
            if (res?.ok && res.room) {
              setActiveRoom(res.room);
              setTab('rooms');
              notify(`Đã tự động vào phòng ${res.room.code}!`);
            } else {
              notify(res?.error || `Không thể vào phòng ${code}.`);
            }
          }
        );
      }
    };
    const onDisconnect = () => setConnected(false);
    const onLobby = (data: { onlineUsers: number; rooms: RoomSummary[] }) => {
      setOnlineUsers(data.onlineUsers || 1);
      setPublicRooms(data.rooms || []);
    };
    const onLobbyHistory = (msgs: ChatMessage[]) => {
      if (Array.isArray(msgs)) setLobbyMessages(msgs);
    };
    const onLobbyChatMsg = (msg: ChatMessage) => {
      if (!msg?.id) return;
      setLobbyMessages((prev) => [...prev.slice(-39), msg]);
    };
    const onRoomUpdate = (room: RoomFull) => setActiveRoom(room);
    const onCatalog = () => {
      fetchCustomGames()
        .then(setCustomGames)
        .catch(() => {});
    };
    const onLeaderboard = () => setLbRefresh((n) => n + 1);

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:update', onLobby);
    socket.on('lobby:chat_history', onLobbyHistory);
    socket.on('lobby:chat_msg', onLobbyChatMsg);
    socket.on('room:update', onRoomUpdate);
    socket.on('catalog:updated', onCatalog);
    socket.on('leaderboard:updated', onLeaderboard);

    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:update', onLobby);
      socket.off('lobby:chat_history', onLobbyHistory);
      socket.off('lobby:chat_msg', onLobbyChatMsg);
      socket.off('room:update', onRoomUpdate);
      socket.off('catalog:updated', onCatalog);
      socket.off('leaderboard:updated', onLeaderboard);
    };
  }, [socket, loadInitialData]);

  const recordProgress = useCallback(async (gameId: string, payload: SaveProgressPayload) => {
    setProgress((prev) => applyProgressUpdateLocally(prev, gameId, payload));
    if (getAuthToken()) {
      try {
        const res = await saveCloudProgress(gameId, payload);
        setProfile(res.user);
        saveProfile(res.user);
        setProgress(res.progress);
        saveLocalProgress(res.progress);
      } catch {
        // local save already succeeded
      }
    }
  }, []);

  const handleClearCheckpoint = useCallback(
    async (gameId: string) => {
      setProgress((prev) => {
        const nextGames = { ...prev.games };
        if (nextGames[gameId]) {
          nextGames[gameId] = { ...nextGames[gameId], checkpoint: null, checkpointLabel: '' };
        }
        const next = { ...prev, games: nextGames };
        saveLocalProgress(next);
        return next;
      });
      if (getAuthToken()) {
        try {
          const res = await clearCloudCheckpoint(gameId);
          setProgress(res.progress);
          saveLocalProgress(res.progress);
        } catch {
          // ignore
        }
      }
      notify('Đã xóa bản lưu chơi dở.');
    },
    [notify]
  );

  const handleImportBackup = useCallback(
    async (data: { profile?: Partial<PlayerProfile>; progress?: UserProgressStore }) => {
      if (data.progress?.games) {
        const current = loadLocalProgress();
        const mergedGames = { ...current.games };
        for (const [gid, entry] of Object.entries(data.progress.games)) {
          const prev = mergedGames[gid];
          if (!prev) {
            mergedGames[gid] = entry;
          } else {
            mergedGames[gid] = {
              ...prev,
              ...entry,
              bestScore: Math.max(prev.bestScore || 0, entry.bestScore || 0),
              playCount: Math.max(prev.playCount || 0, entry.playCount || 0),
              wins: Math.max(prev.wins || 0, entry.wins || 0),
              completed: Boolean(prev.completed || entry.completed),
            };
          }
        }
        const mergedHistory = [...(data.progress.history || []), ...(current.history || [])].slice(0, 40);
        const nextStore: UserProgressStore = { games: mergedGames, history: mergedHistory };
        setProgress(nextStore);
        saveLocalProgress(nextStore);
        if (getAuthToken()) {
          mergeLocalProgressToCloud(nextStore)
            .then((res) => {
              setProfile(res.user);
              saveProfile(res.user);
              setProgress(res.progress);
              saveLocalProgress(res.progress);
            })
            .catch(() => {});
        }
      }
      if (data.profile) {
        setProfile((prev) => {
          const nextXp = Math.max(prev.xp || 0, data.profile?.xp || 0);
          const updated: PlayerProfile = {
            ...prev,
            xp: nextXp,
            level: Math.floor(nextXp / 250) + 1,
          };
          saveProfile(updated);
          return updated;
        });
      }
      notify('📂 Đã khôi phục dữ liệu từ file sao lưu!');
    },
    [notify]
  );

  const handleStartGoogleOAuth = async () => {
    const serverBase = getServerUrl();
    const returnUrl = Capacitor.isNativePlatform()
      ? 'com.playforge.arcade://auth/callback'
      : `${window.location.origin}${window.location.pathname}`;
    const oauthUrl = `${serverBase}/api/auth/google/start?returnUrl=${encodeURIComponent(returnUrl)}`;

    if (Capacitor.isNativePlatform()) {
      await Browser.open({ url: oauthUrl, presentationStyle: 'popover' });
    } else {
      window.location.href = oauthUrl;
    }
  };

  const handleQuickGoogleSignIn = async (email: string, name?: string) => {
    try {
      const res = await quickGoogleSignIn({ email, name, avatar: profile.avatar });
      setAuthToken(res.token);
      const localGuest = loadLocalProgress();
      let finalUser = res.user;
      let finalProg = res.progress;
      if (Object.keys(localGuest.games || {}).length > 0 || localGuest.history.length > 0) {
        const merged = await mergeLocalProgressToCloud(localGuest);
        finalUser = merged.user;
        finalProg = merged.progress;
      }
      setProfile(finalUser);
      saveProfile(finalUser);
      setProgress(finalProg);
      saveLocalProgress(finalProg);
      setIsSignedIn(true);
      notify(`☁️ Đã đăng nhập & đồng bộ với ${finalUser.email}!`);
    } catch (err: any) {
      notify(err?.message || 'Không thể đăng nhập lúc này.');
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setIsSignedIn(false);
    const localSaved = loadLocalProgress();
    const guestProfile: PlayerProfile = {
      id: 'player-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: `Gamer${Math.floor(100 + Math.random() * 900)}`,
      avatar: profile.avatar || '🎮',
      provider: 'guest',
      xp: 0,
      level: 1,
      totalPlays: 0,
      totalWins: 0,
      badges: ['🎮 Tân binh'],
    };
    setProfile(guestProfile);
    saveProfile(guestProfile);
    setProgress(localSaved);
    notify('Đã đăng xuất tài khoản Google (bản lưu máy vẫn được giữ nguyên).');
  };

  const handleUpdateProfile = async (next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
    if (getAuthToken()) {
      try {
        const res = await updateCloudProfile({ name: next.name, avatar: next.avatar });
        setProfile(res.user);
        saveProfile(res.user);
      } catch {
        // ignore
      }
    }
  };

  const handleServerUrlChanged = () => {
    const fresh = reconnectSocket();
    setSocket(fresh);
    setActiveRoom(null);
    loadInitialData();
  };

  const handleSubmitScore = useCallback(
    async (gameId: string, gameName: string, score: number, gameIcon = '🎮') => {
      if (score <= 0) return;
      bumpDaily(gameId, score);
      recordProgress(gameId, {
        gameTitle: gameName,
        gameIcon,
        score,
        incrementPlay: true,
        addXp: Math.min(120, Math.max(20, Math.round(score / 15))),
        recordHistory: true,
        result: `Đạt ${score} điểm`,
      });
      try {
        await postScore({
          gameId,
          gameName,
          playerName: profile.name,
          avatar: profile.avatar,
          score,
        });
        setLbRefresh((n) => n + 1);
        notify(`🏆 Đã lưu kỷ lục ${score} điểm (${gameName})!`);
      } catch {
        // local saved
      }
    },
    [profile.name, profile.avatar, notify, recordProgress, bumpDaily]
  );

  const handleCreateRoom = (opts: {
    gameId: string;
    gameTitle: string;
    gameIcon: string;
    roomName?: string;
    isPublic?: boolean;
  }) => {
    triggerHaptic('light');
    sfx.click();
    socket.emit(
      'room:create',
      {
        gameId: opts.gameId,
        gameTitle: opts.gameTitle,
        gameIcon: opts.gameIcon,
        roomName: opts.roomName || `Phòng ${opts.gameTitle}`,
        isPublic: opts.isPublic !== false,
        playerName: profile.name,
        avatar: profile.avatar,
      },
      (res: { ok: boolean; room?: RoomFull; error?: string }) => {
        if (res?.ok && res.room) {
          setActiveRoom(res.room);
          setActivePlay(null);
          setTab('rooms');
          notify(`Đã tạo phòng ${res.room.code}!`);
        } else {
          notify(res?.error || 'Không thể tạo phòng. Kiểm tra kết nối Server.');
        }
      }
    );
  };

  const handleJoinRoom = (code: string) => {
    triggerHaptic('light');
    sfx.click();
    socket.emit(
      'room:join',
      { code, playerName: profile.name, avatar: profile.avatar },
      (res: { ok: boolean; room?: RoomFull; error?: string }) => {
        if (res?.ok && res.room) {
          setActiveRoom(res.room);
          setActivePlay(null);
          setTab('rooms');
          notify(`Đã vào phòng ${res.room.code}!`);
        } else {
          notify(res?.error || 'Không thể vào phòng.');
        }
      }
    );
  };

  const handleLeaveRoom = () => {
    socket.emit('room:leave');
    setActiveRoom(null);
    setActivePlay(null);
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  };

  const handleSendLobbyChat = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    socket.emit('lobby:chat', {
      text: clean,
      senderName: profile.name,
      avatar: profile.avatar,
    });
  };

  const handleQuickMatch = (game: { id: string; title: string; icon: string }) => {
    triggerHaptic('light');
    sfx.click();
    socket.emit(
      'room:quick_match',
      {
        gameId: game.id,
        gameTitle: game.title,
        gameIcon: game.icon,
        playerName: profile.name,
        avatar: profile.avatar,
      },
      (res: { ok: boolean; matched?: boolean; room?: RoomFull; error?: string }) => {
        if (res?.ok && res.room) {
          setActiveRoom(res.room);
          setActivePlay(null);
          setTab('rooms');
          notify(
            res.matched
              ? `⚡ Đã ghép vào phòng ${res.room.code} (${game.title})!`
              : `⚡ Đã mở phòng ghép nhanh ${res.room.code} (${game.title})!`
          );
        } else {
          notify(res?.error || 'Không thể ghép trận lúc này.');
        }
      }
    );
  };

  const handleOpenBuiltinSolo = (game: BuiltinGame) => {
    triggerHaptic('light');
    sfx.click();
    bumpDaily(game.id, 0);
    setActivePlay({ kind: 'builtin', game });
  };

  const handlePlayCustomGame = (game: CustomGame) => {
    triggerHaptic('light');
    sfx.click();
    bumpDaily(game.id, 0);
    recordGamePlay(game.id);
    setCustomGames((prev) =>
      prev.map((g) => (g.id === game.id ? { ...g, plays: (g.plays || 0) + 1 } : g))
    );
    setActivePlay({ kind: 'custom', game });
  };

  const handleResumeSavedGame = (entry: GameProgressEntry) => {
    sfx.click();
    const builtin = BUILTIN_GAMES.find((b) => b.id === entry.gameId);
    if (builtin) {
      handleOpenBuiltinSolo(builtin);
      return;
    }
    const custom = customGames.find((c) => c.id === entry.gameId);
    if (custom) {
      handlePlayCustomGame(custom);
      return;
    }
    notify('Không tìm thấy game này trong kho hiện tại.');
  };

  const handleLikeGame = async (id: string) => {
    triggerHaptic('light');
    sfx.click();
    try {
      const updated = await likeCustomGame(id);
      setCustomGames((prev) => prev.map((g) => (g.id === id ? updated : g)));
    } catch {
      notify('Không thể thả tim lúc này.');
    }
  };

  const handlePublishGame = async (payload: Partial<CustomGame>, editId?: string) => {
    try {
      if (editId) {
        const updated = await editCustomGame(editId, payload);
        setCustomGames((prev) => prev.map((g) => (g.id === editId ? updated : g)));
        notify(`✅ Đã cập nhật "${updated.title}"!`);
      } else {
        const created = await publishCustomGame(payload);
        setCustomGames((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
        notify(`🚀 Đã đăng "${created.title}" lên Kho Game Online!`);
        if (getAuthToken()) {
          fetchCurrentAccount()
            .then((me) => {
              setProfile(me.user);
              saveProfile(me.user);
            })
            .catch(() => {});
        }
      }
      setTab('hub');
    } catch (err: any) {
      notify(err?.message || 'Lỗi khi đăng game.');
    }
  };

  const handleDeleteGame = async (id: string) => {
    try {
      await removeCustomGame(id);
      setCustomGames((prev) => prev.filter((g) => g.id !== id));
      notify('Đã xóa trò chơi khỏi kho.');
    } catch {
      notify('Không thể xóa trò chơi.');
    }
  };

  const NAV_ITEMS: { key: TabKey; label: string; icon: React.ComponentType<any> }[] = [
    { key: 'hub', label: 'Kho 3D', icon: Gamepad2 },
    { key: 'rooms', label: 'Phòng Online', icon: Users },
    { key: 'studio', label: 'Tạo Game', icon: Hammer },
    { key: 'leaderboard', label: 'Xếp Hạng', icon: Trophy },
    { key: 'profile', label: 'Hồ Sơ', icon: User },
  ];

  return (
    <div className="min-h-screen w-full text-slate-100 flex flex-col">
      {showOfflineBanner && !connected && (
        <div className="bg-amber-500/15 border-b border-amber-400/35 px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-amber-200 safe-top">
          <span className="truncate font-semibold">
            Chế độ Ngoại tuyến — {BUILTIN_GAMES.length} game 3D chơi đơn vẫn chạy mượt
          </span>
          <button
            type="button"
            onClick={() => {
              if (!socket.connected) socket.connect();
              loadInitialData();
            }}
            className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-[10px]"
          >
            Kết nối lại
          </button>
        </div>
      )}

      {/* Desktop Top Navigation Bar (keeps scrolled cards unobstructed on >= 768px) */}
      {!activePlay && activeRoom?.status !== 'playing' && activeRoom?.status !== 'finished' && (
        <header className="hidden md:block sticky top-0 z-40 bg-[#0B0F1E]/95 backdrop-blur-xl border-b border-slate-800/90">
          <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                sfx.click();
                setTab('hub');
                if (typeof window !== 'undefined') window.scrollTo(0, 0);
              }}
              className="flex items-center gap-2 shrink-0 text-left"
            >
              <span className="text-xl">🎮</span>
              <span className="text-sm font-black tracking-tight bg-gradient-to-r from-cyan-300 to-violet-400 bg-clip-text text-transparent">
                PlayForge 3D
              </span>
            </button>

            <nav className="flex items-center gap-1" aria-label="Điều hướng chính">
              {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
                const active = tab === key;
                const showDot = key === 'rooms' && Boolean(activeRoom);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      sfx.click();
                      setTab(key);
                      if (typeof window !== 'undefined') window.scrollTo(0, 0);
                    }}
                    className={`relative px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60 ${
                      active
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/40'
                        : 'text-slate-300 border border-transparent hover:bg-slate-800/70 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                    {showDot && (
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1.5 ${
                  connected
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                  }`}
                />
                {connected ? `Online • ${onlineUsers}` : 'Đang đồng bộ...'}
              </span>
              <button
                type="button"
                aria-label="Âm thanh 3D"
                onClick={handleToggleSfx}
                className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-cyan-300 hover:border-cyan-400/50"
              >
                {sfxMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      <main
        aria-hidden={Boolean(activePlay)}
        className={`flex-1 overflow-y-auto ${showOfflineBanner && !connected ? 'pt-2' : 'safe-top md:pt-2'}`}
      >
        {tab === 'hub' && (
          <HubScreen
            profile={profile}
            isSignedIn={isSignedIn}
            progress={progress}
            daily={daily}
            favorites={favorites}
            onlineUsers={onlineUsers}
            roomCount={publicRooms.length}
            connected={connected}
            showOffline={showOfflineBanner}
            showHero3D={!activePlay && !activeRoom}
            sfxMuted={sfxMuted}
            bgmEnabled={bgmEnabled}
            onToggleSfx={handleToggleSfx}
            onToggleBgm={handleToggleBgm}
            onToggleFavorite={handleToggleFavorite}
            onClaimMission={handleClaimMission}
            onDailyCheckIn={handleDailyCheckIn}
            customGames={customGames}
            onPlayBuiltinSolo={handleOpenBuiltinSolo}
            onCreateOnlineRoom={(g) =>
              handleCreateRoom({ gameId: g.id, gameTitle: g.title, gameIcon: g.icon })
            }
            onPlayCustomGame={handlePlayCustomGame}
            onResumeSavedGame={handleResumeSavedGame}
            onLikeCustomGame={handleLikeGame}
            onOpenStudio={() => setTab('studio')}
            onOpenRooms={() => setTab('rooms')}
            onOpenProfileAuth={() => setTab('profile')}
          />
        )}

        <Suspense fallback={<LoadingFallback />}>
          {tab === 'rooms' && (
            <RoomsScreen
              profile={profile}
              socket={socket}
              connected={connected}
              publicRooms={publicRooms}
              lobbyMessages={lobbyMessages}
              activeRoom={activeRoom}
              customGames={customGames}
              onCreateRoom={handleCreateRoom}
              onQuickMatch={handleQuickMatch}
              onSendLobbyChat={handleSendLobbyChat}
              onJoinRoom={handleJoinRoom}
              onLeaveRoom={handleLeaveRoom}
              onSubmitScore={(gid, gname, sc) => handleSubmitScore(gid, gname, sc)}
              onNotify={notify}
            />
          )}

          {tab === 'studio' && (
            <StudioScreen
              profile={profile}
              socket={socket}
              editingGame={editingGame}
              onClearEditing={() => setEditingGame(null)}
              onPublish={handlePublishGame}
              onNotify={notify}
            />
          )}

          {tab === 'leaderboard' && (
            <LeaderboardScreen
              customGames={customGames}
              refreshToken={lbRefresh}
              onNotify={notify}
              onPlayGameById={(gameId) => {
                const builtin = BUILTIN_GAMES.find((b) => b.id === gameId);
                if (builtin) {
                  handleOpenBuiltinSolo(builtin);
                  return;
                }
                const custom = customGames.find((c) => c.id === gameId);
                if (custom) {
                  handlePlayCustomGame(custom);
                  return;
                }
                notify('Không tìm thấy game này trong kho hiện tại.');
              }}
            />
          )}

          {tab === 'profile' && (
            <ProfileScreen
              profile={profile}
              isSignedIn={isSignedIn}
              authConfig={authConfig}
              progress={progress}
              connected={connected}
              health={health}
              bgmEnabled={bgmEnabled}
              onToggleBgm={handleToggleBgm}
              customGames={customGames}
              onStartGoogleOAuth={handleStartGoogleOAuth}
              onQuickGoogleSignIn={handleQuickGoogleSignIn}
              onSignOut={handleSignOut}
              onUpdateProfile={handleUpdateProfile}
              onServerUrlChanged={handleServerUrlChanged}
              onResumeSavedGame={handleResumeSavedGame}
              onClearCheckpoint={handleClearCheckpoint}
              onImportBackup={handleImportBackup}
              onPlayGame={handlePlayCustomGame}
              onEditGame={(g) => {
                setEditingGame(g);
                setTab('studio');
              }}
              onDeleteGame={handleDeleteGame}
              onNotify={notify}
            />
          )}
        </Suspense>
      </main>

      {/* Fullscreen Solo 3D Game Player Modal */}
      {activePlay && (
        <div className="fixed inset-0 h-[100dvh] z-50 bg-[#070A14] flex flex-col overflow-hidden">
          <div className="safe-top px-2.5 py-2 bg-slate-950/95 border-b border-slate-800 flex items-center justify-between gap-1.5">
            <button
              type="button"
              aria-label="Quay lại"
              onClick={() => {
                sfx.click();
                setActivePlay(null);
              }}
              className="touch-btn shrink-0 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Quay lại</span>
            </button>
            <div className="min-w-0 flex-1 text-center px-1">
              <div className="text-xs sm:text-sm font-black text-white truncate">
                {activePlay.game.icon} {activePlay.game.title}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleSfx}
                className="p-2 rounded-xl bg-slate-900 border border-slate-700 text-cyan-300"
                title="Âm thanh 3D"
              >
                {sfxMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
              </button>
              {activePlay.kind === 'custom' && (
                <button
                  type="button"
                  onClick={() => handleLikeGame(activePlay.game.id)}
                  className="p-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400"
                  title="Thích game"
                >
                  <Heart className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const g = activePlay.game;
                  handleCreateRoom({ gameId: g.id, gameTitle: g.title, gameIcon: g.icon });
                }}
                className="px-2.5 py-1.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-black flex items-center gap-1"
              >
                <Users className="w-3.5 h-3.5" /> Đấu
              </button>
            </div>
          </div>

          <div
            className={`flex-1 min-h-0 relative ${
              activePlay.kind === 'builtin' && FULLSCREEN_3D_IDS.has(activePlay.game.id)
                ? 'overflow-hidden'
                : 'overflow-y-auto'
            }`}
          >
            <Suspense fallback={<LoadingFallback />}>
              {activePlay.kind === 'builtin' && activePlay.game.id === 'caro' && (
                <CaroGame
                  profile={profile}
                  socket={socket}
                  savedCheckpoint={progress.games?.caro?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('caro', {
                      gameTitle: 'Cờ Caro 3D',
                      gameIcon: '⭕',
                      checkpoint: cp,
                      checkpointLabel: label,
                      won: meta?.won,
                      score: meta?.score,
                      addXp: meta?.won ? 60 : 0,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('caro', 'Cờ Caro 3D', sc, '⭕')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'quiz' && (
                <QuizGame
                  profile={profile}
                  socket={socket}
                  savedCheckpoint={progress.games?.quiz?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('quiz', {
                      gameTitle: 'Đố Vui Tốc Độ 3D',
                      gameIcon: '🧠',
                      checkpoint: cp,
                      checkpointLabel: label,
                      completed: meta?.completed,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('quiz', 'Đố Vui Tốc Độ 3D', sc, '🧠')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'snake' && (
                <SnakeGame
                  profile={profile}
                  socket={socket}
                  savedCheckpoint={progress.games?.snake?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('snake', {
                      gameTitle: 'Đấu Trường Rắn 3D',
                      gameIcon: '🐍',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('snake', 'Đấu Trường Rắn 3D', sc, '🐍')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'racing3d' && (
                <Racing3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.racing3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('racing3d', {
                      gameTitle: 'Đua Xe Neon 3D',
                      gameIcon: '🏎️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('racing3d', 'Đua Xe Neon 3D', sc, '🏎️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'stack3d' && (
                <Stack3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.stack3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('stack3d', {
                      gameTitle: 'Xếp Tháp 3D',
                      gameIcon: '🧱',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('stack3d', 'Xếp Tháp 3D', sc, '🧱')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'shooter3d' && (
                <SpaceShooter3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.shooter3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('shooter3d', {
                      gameTitle: 'Bắn Thiên Thạch 3D',
                      gameIcon: '🚀',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('shooter3d', 'Bắn Thiên Thạch 3D', sc, '🚀')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'pong3d' && (
                <Pong3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.pong3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('pong3d', {
                      gameTitle: 'Bóng Bàn Neon 3D',
                      gameIcon: '🏓',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('pong3d', 'Bóng Bàn Neon 3D', sc, '🏓')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'memory3d' && (
                <Memory3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.memory3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('memory3d', {
                      gameTitle: 'Lật Thẻ Trí Nhớ 3D',
                      gameIcon: '🧊',
                      checkpoint: cp,
                      checkpointLabel: label,
                      completed: meta?.completed,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('memory3d', 'Lật Thẻ Trí Nhớ 3D', sc, '🧊')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'tetris3d' && (
                <Tetris3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.tetris3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('tetris3d', {
                      gameTitle: 'Xếp Gạch 3D',
                      gameIcon: '🧩',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('tetris3d', 'Xếp Gạch 3D', sc, '🧩')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'penalty3d' && (
                <Penalty3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.penalty3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('penalty3d', {
                      gameTitle: 'Sút Phạt 3D',
                      gameIcon: '⚽',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('penalty3d', 'Sút Phạt 3D', sc, '⚽')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'bowling3d' && (
                <Bowling3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.bowling3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('bowling3d', {
                      gameTitle: 'Bowling Neon 3D',
                      gameIcon: '🎳',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('bowling3d', 'Bowling Neon 3D', sc, '🎳')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'whack3d' && (
                <Whack3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.whack3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('whack3d', {
                      gameTitle: 'Đập Robot Neon 3D',
                      gameIcon: '🤖',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('whack3d', 'Đập Robot Neon 3D', sc, '🤖')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'basketball3d' && (
                <Basketball3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.basketball3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('basketball3d', {
                      gameTitle: 'Bóng Rổ Neon 3D',
                      gameIcon: '🏀',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('basketball3d', 'Bóng Rổ Neon 3D', sc, '🏀')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'fruitslice3d' && (
                <FruitSlice3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.fruitslice3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('fruitslice3d', {
                      gameTitle: 'Chém Hoa Quả 3D',
                      gameIcon: '⚔️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('fruitslice3d', 'Chém Hoa Quả 3D', sc, '⚔️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'flappy3d' && (
                <Flappy3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.flappy3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('flappy3d', {
                      gameTitle: 'Bay Vượt Cổng 3D',
                      gameIcon: '🦅',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('flappy3d', 'Bay Vượt Cổng 3D', sc, '🦅')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'crossy3d' && (
                <Crossy3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.crossy3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('crossy3d', {
                      gameTitle: 'Vượt Đường 3D',
                      gameIcon: '🐸',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('crossy3d', 'Vượt Đường 3D', sc, '🐸')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'mine3d' && (
                <Mine3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.mine3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('mine3d', {
                      gameTitle: 'Dò Mìn 3D Neon',
                      gameIcon: '💣',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('mine3d', 'Dò Mìn 3D Neon', sc, '💣')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'target3d' && (
                <Target3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.target3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('target3d', {
                      gameTitle: 'Bắn Bia Phản Xạ 3D',
                      gameIcon: '🎯',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('target3d', 'Bắn Bia Phản Xạ 3D', sc, '🎯')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'game2048' && (
                <Game2048_3D
                  profile={profile}
                  savedCheckpoint={progress.games?.game2048?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('game2048', {
                      gameTitle: '2048 Neon 3D',
                      gameIcon: '🔢',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('game2048', '2048 Neon 3D', sc, '🔢')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'simon3d' && (
                <Simon3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.simon3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('simon3d', {
                      gameTitle: 'Nhớ Chuỗi Ánh Sáng 3D',
                      gameIcon: '⚡',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('simon3d', 'Nhớ Chuỗi Ánh Sáng 3D', sc, '⚡')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'golf3d' && (
                <Golf3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.golf3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('golf3d', {
                      gameTitle: 'Mini Golf Neon 3D',
                      gameIcon: '⛳',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('golf3d', 'Mini Golf Neon 3D', sc, '⛳')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'piano3d' && (
                <Piano3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.piano3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('piano3d', {
                      gameTitle: 'Đàn Phím Neon 3D',
                      gameIcon: '🎹',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('piano3d', 'Đàn Phím Neon 3D', sc, '🎹')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'brick3d' && (
                <Brick3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.brick3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('brick3d', {
                      gameTitle: 'Đập Gạch Neon 3D',
                      gameIcon: '🧱',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('brick3d', 'Đập Gạch Neon 3D', sc, '🧱')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'slide3d' && (
                <SlidePuzzle3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.slide3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('slide3d', {
                      gameTitle: 'Trượt Số Neon 3D',
                      gameIcon: '🧩',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('slide3d', 'Trượt Số Neon 3D', sc, '🧩')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'doodle3d' && (
                <Doodle3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.doodle3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('doodle3d', {
                      gameTitle: 'Nhảy Đệm Neon 3D',
                      gameIcon: '🦘',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('doodle3d', 'Nhảy Đệm Neon 3D', sc, '🦘')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'match3d' && (
                <Match3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.match3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('match3d', {
                      gameTitle: 'Xếp Kim Cương 3D',
                      gameIcon: '💎',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('match3d', 'Xếp Kim Cương 3D', sc, '💎')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'tank3d' && (
                <Tank3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.tank3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('tank3d', {
                      gameTitle: 'Đấu Trường Xe Tăng 3D',
                      gameIcon: '🛡️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('tank3d', 'Đấu Trường Xe Tăng 3D', sc, '🛡️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'mazeball3d' && (
                <MazeBall3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.mazeball3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('mazeball3d', {
                      gameTitle: 'Mê Cung Bi Lăn 3D',
                      gameIcon: '🌀',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('mazeball3d', 'Mê Cung Bi Lăn 3D', sc, '🌀')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'pool3d' && (
                <Pool3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.pool3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('pool3d', {
                      gameTitle: 'Bi-a Neon 3D',
                      gameIcon: '🎱',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('pool3d', 'Bi-a Neon 3D', sc, '🎱')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'runner3d' && (
                <Runner3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.runner3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('runner3d', {
                      gameTitle: 'Chạy Vượt Chướng Ngại 3D',
                      gameIcon: '🏃',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('runner3d', 'Chạy Vượt Chướng Ngại 3D', sc, '🏃')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'archery3d' && (
                <Archery3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.archery3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('archery3d', {
                      gameTitle: 'Bắn Cung Gió 3D',
                      gameIcon: '🏹',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('archery3d', 'Bắn Cung Gió 3D', sc, '🏹')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'sort3d' && (
                <SortTube3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.sort3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('sort3d', {
                      gameTitle: 'Phân Loại Nước Neon 3D',
                      gameIcon: '🧪',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('sort3d', 'Phân Loại Nước Neon 3D', sc, '🧪')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'defense3d' && (
                <Defense3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.defense3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('defense3d', {
                      gameTitle: 'Phòng Không Laser 3D',
                      gameIcon: '✈️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('defense3d', 'Phòng Không Laser 3D', sc, '✈️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'reversi3d' && (
                <Reversi3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.reversi3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('reversi3d', {
                      gameTitle: 'Cờ Lật Neon 3D',
                      gameIcon: '⚫',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('reversi3d', 'Cờ Lật Neon 3D', sc, '⚫')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'hockey3d' && (
                <Hockey3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.hockey3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('hockey3d', {
                      gameTitle: 'Khúc Côn Cầu Neon 3D',
                      gameIcon: '🏒',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('hockey3d', 'Khúc Côn Cầu Neon 3D', sc, '🏒')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'connect4_3d' && (
                <Connect4_3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.connect4_3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('connect4_3d', {
                      gameTitle: 'Cờ Nối 4 Neon 3D',
                      gameIcon: '🔴',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('connect4_3d', 'Cờ Nối 4 Neon 3D', sc, '🔴')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'pinball3d' && (
                <Pinball3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.pinball3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('pinball3d', {
                      gameTitle: 'Pinball Neon 3D',
                      gameIcon: '🕹️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('pinball3d', 'Pinball Neon 3D', sc, '🕹️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'lights3d' && (
                <Lights3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.lights3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('lights3d', {
                      gameTitle: 'Tắt Đèn Ma Trận 3D',
                      gameIcon: '💡',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('lights3d', 'Tắt Đèn Ma Trận 3D', sc, '💡')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'blockfit3d' && (
                <BlockFit3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.blockfit3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('blockfit3d', {
                      gameTitle: 'Xếp Khối Neon 3D',
                      gameIcon: '🔷',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('blockfit3d', 'Xếp Khối Neon 3D', sc, '🔷')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'curling3d' && (
                <Curling3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.curling3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('curling3d', {
                      gameTitle: 'Đẩy Đá Băng 3D',
                      gameIcon: '🥌',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('curling3d', 'Đẩy Đá Băng 3D', sc, '🥌')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'heli3d' && (
                <Heli3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.heli3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('heli3d', {
                      gameTitle: 'Trực Thăng Hầm Neon 3D',
                      gameIcon: '🚁',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('heli3d', 'Trực Thăng Hầm Neon 3D', sc, '🚁')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'checkers3d' && (
                <Checkers3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.checkers3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('checkers3d', {
                      gameTitle: 'Cờ Đam Neon 3D',
                      gameIcon: '♟️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('checkers3d', 'Cờ Đam Neon 3D', sc, '♟️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'tower3d' && (
                <Tower3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.tower3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('tower3d', {
                      gameTitle: 'Tháp Hà Nội Neon 3D',
                      gameIcon: '🗼',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('tower3d', 'Tháp Hà Nội Neon 3D', sc, '🗼')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'meteor3d' && (
                <Meteor3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.meteor3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('meteor3d', {
                      gameTitle: 'Né Mưa Thiên Thạch 3D',
                      gameIcon: '☄️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('meteor3d', 'Né Mưa Thiên Thạch 3D', sc, '☄️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'knife3d' && (
                <Knife3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.knife3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('knife3d', {
                      gameTitle: 'Phi Dao Neon 3D',
                      gameIcon: '🗡️',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('knife3d', 'Phi Dao Neon 3D', sc, '🗡️')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'pipes3d' && (
                <Pipes3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.pipes3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('pipes3d', {
                      gameTitle: 'Xoay Ống Năng Lượng 3D',
                      gameIcon: '🔧',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('pipes3d', 'Xoay Ống Năng Lượng 3D', sc, '🔧')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'dart3d' && (
                <Dart3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.dart3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('dart3d', {
                      gameTitle: 'Phi Tiêu 501 Neon 3D',
                      gameIcon: '🎯',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('dart3d', 'Phi Tiêu 501 Neon 3D', sc, '🎯')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'sudoku3d' && (
                <Sudoku3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.sudoku3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('sudoku3d', {
                      gameTitle: 'Sudoku Mini 6×6 3D',
                      gameIcon: '🔢',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('sudoku3d', 'Sudoku Mini 6×6 3D', sc, '🔢')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'flood3d' && (
                <HexColor3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.flood3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('flood3d', {
                      gameTitle: 'Lấp Màu Lũy Tiến 3D',
                      gameIcon: '🌈',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('flood3d', 'Lấp Màu Lũy Tiến 3D', sc, '🌈')}
                />
              )}
              {activePlay.kind === 'builtin' && activePlay.game.id === 'orbit3d' && (
                <Orbit3DGame
                  profile={profile}
                  savedCheckpoint={progress.games?.orbit3d?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress('orbit3d', {
                      gameTitle: 'Vòng Quỹ Đạo Neon 3D',
                      gameIcon: '🪐',
                      checkpoint: cp,
                      checkpointLabel: label,
                      score: meta?.score,
                    })
                  }
                  onSubmitScore={(sc) => handleSubmitScore('orbit3d', 'Vòng Quỹ Đạo Neon 3D', sc, '🪐')}
                />
              )}
              {activePlay.kind === 'custom' && (
                <CustomGameRunner
                  game={activePlay.game}
                  profile={profile}
                  socket={socket}
                  savedCheckpoint={progress.games?.[activePlay.game.id]?.checkpoint}
                  onSaveCheckpoint={(cp, label, meta) =>
                    recordProgress(activePlay.game.id, {
                      gameTitle: activePlay.game.title,
                      gameIcon: activePlay.game.icon,
                      checkpoint: cp,
                      checkpointLabel: label,
                      completed: meta?.completed,
                      score: meta?.score,
                      addXp: meta?.completed ? 75 : 0,
                    })
                  }
                  onSubmitScore={(sc) =>
                    handleSubmitScore(
                      activePlay.game.id,
                      activePlay.game.title,
                      sc,
                      activePlay.game.icon
                    )
                  }
                />
              )}
            </Suspense>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[70] pointer-events-none px-4 py-2 rounded-2xl bg-slate-900/95 border border-cyan-400/50 text-xs font-bold text-cyan-200 shadow-2xl max-w-[90vw] text-center whitespace-nowrap overflow-hidden text-ellipsis ${
            activeRoom?.status === 'waiting' ? 'top-3' : 'bottom-24'
          }`}
        >
          {toast}
        </div>
      )}

      {!activePlay && activeRoom?.status !== 'playing' && activeRoom?.status !== 'finished' && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 pointer-events-auto safe-bottom bg-[#0B0F1E]/95 backdrop-blur-xl border-t border-slate-800/90">
          <div className="max-w-xl mx-auto grid grid-cols-5 px-1 pt-1.5 pb-1">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = tab === key;
              const showDot = key === 'rooms' && Boolean(activeRoom);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    sfx.click();
                    setTab(key);
                    if (typeof window !== 'undefined') window.scrollTo(0, 0);
                  }}
                  className={`touch-btn pointer-events-auto relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${
                    active ? 'text-cyan-400' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div
                    className={`p-1.5 rounded-xl transition ${
                      active ? 'bg-cyan-500/15 shadow-[0_0_16px_rgba(0,240,255,0.2)]' : ''
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold mt-0.5">{label}</span>
                  {showDot && (
                    <span className="absolute top-1.5 right-4 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
