import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Gamepad2,
  Hammer,
  Heart,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import type {
  BuiltinGame,
  CustomGame,
  PlayerProfile,
  RoomFull,
  RoomSummary,
  ServerHealth,
  TabKey,
} from './types';
import {
  initNativeShell,
  loadProfile,
  saveProfile,
  triggerHaptic,
} from './lib/config';
import {
  editCustomGame,
  fetchCustomGames,
  fetchHealth,
  likeCustomGame,
  postScore,
  publishCustomGame,
  recordGamePlay,
  removeCustomGame,
} from './lib/api';
import { getSocket, reconnectSocket } from './lib/socket';
import { HubScreen } from './components/HubScreen';
import { RoomsScreen } from './components/RoomsScreen';
import { StudioScreen } from './components/StudioScreen';
import { LeaderboardScreen } from './components/LeaderboardScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { CaroGame } from './games/CaroGame';
import { QuizGame } from './games/QuizGame';
import { SnakeGame } from './games/SnakeGame';
import { CustomGameRunner } from './games/CustomGameRunner';

type ActivePlaySession =
  | { kind: 'builtin'; game: BuiltinGame }
  | { kind: 'custom'; game: CustomGame }
  | null;

export default function App() {
  const [tab, setTab] = useState<TabKey>('hub');
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [socket, setSocket] = useState(() => getSocket());
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState(1);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomFull | null>(null);
  const [customGames, setCustomGames] = useState<CustomGame[]>([]);
  const [health, setHealth] = useState<ServerHealth | null>(null);
  const [activePlay, setActivePlay] = useState<ActivePlaySession>(null);
  const [editingGame, setEditingGame] = useState<CustomGame | null>(null);
  const [lbRefresh, setLbRefresh] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const loadInitialData = useCallback(async () => {
    try {
      const [games, h] = await Promise.all([fetchCustomGames(), fetchHealth()]);
      setCustomGames(games);
      setHealth(h);
    } catch {
      // keep existing state when offline
    }
  }, []);

  useEffect(() => {
    initNativeShell();
    loadInitialData();
  }, [loadInitialData]);

  // Android hardware back button handling
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const listener = CapApp.addListener('backButton', () => {
      if (activePlay) {
        setActivePlay(null);
      } else if (activeRoom) {
        socket.emit('room:leave');
        setActiveRoom(null);
      } else if (tab !== 'hub') {
        setTab('hub');
      } else {
        CapApp.exitApp();
      }
    });
    return () => {
      listener.then((h) => h.remove());
    };
  }, [activePlay, activeRoom, tab, socket]);

  // Socket event bindings
  useEffect(() => {
    const onConnect = () => {
      setConnected(true);
      socket.emit('lobby:get');
      loadInitialData();
    };
    const onDisconnect = () => {
      setConnected(false);
    };
    const onLobby = (data: { onlineUsers: number; rooms: RoomSummary[] }) => {
      setOnlineUsers(data.onlineUsers || 1);
      setPublicRooms(data.rooms || []);
    };
    const onRoomUpdate = (room: RoomFull) => {
      setActiveRoom(room);
    };
    const onCatalog = () => {
      fetchCustomGames()
        .then(setCustomGames)
        .catch(() => {});
    };
    const onLeaderboard = () => {
      setLbRefresh((n) => n + 1);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('lobby:update', onLobby);
    socket.on('room:update', onRoomUpdate);
    socket.on('catalog:updated', onCatalog);
    socket.on('leaderboard:updated', onLeaderboard);

    if (socket.connected) onConnect();

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('lobby:update', onLobby);
      socket.off('room:update', onRoomUpdate);
      socket.off('catalog:updated', onCatalog);
      socket.off('leaderboard:updated', onLeaderboard);
    };
  }, [socket, loadInitialData]);

  const handleUpdateProfile = (next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
  };

  const handleServerUrlChanged = () => {
    const fresh = reconnectSocket();
    setSocket(fresh);
    setActiveRoom(null);
    loadInitialData();
  };

  const handleSubmitScore = useCallback(
    async (gameId: string, gameName: string, score: number) => {
      if (score <= 0) return;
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
        // ignore offline submit errors
      }
    },
    [profile.name, profile.avatar, notify]
  );

  const handleCreateRoom = (opts: {
    gameId: string;
    gameTitle: string;
    gameIcon: string;
    roomName?: string;
    isPublic?: boolean;
  }) => {
    triggerHaptic('light');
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
  };

  const handlePlayCustomGame = (game: CustomGame) => {
    triggerHaptic('light');
    recordGamePlay(game.id);
    setCustomGames((prev) =>
      prev.map((g) => (g.id === game.id ? { ...g, plays: (g.plays || 0) + 1 } : g))
    );
    setActivePlay({ kind: 'custom', game });
  };

  const handleLikeGame = async (id: string) => {
    triggerHaptic('light');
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
    { key: 'hub', label: 'Kho Game', icon: Gamepad2 },
    { key: 'rooms', label: 'Phòng Online', icon: Users },
    { key: 'studio', label: 'Tạo Game', icon: Hammer },
    { key: 'leaderboard', label: 'Xếp Hạng', icon: Trophy },
    { key: 'profile', label: 'Hồ Sơ', icon: User },
  ];

  return (
    <div className="min-h-screen w-full bg-[#090B14] text-slate-100 flex flex-col">
      {/* Main Scrollable Area */}
      <main className="flex-1 safe-top overflow-y-auto">
        {tab === 'hub' && (
          <HubScreen
            onlineUsers={onlineUsers}
            roomCount={publicRooms.length}
            connected={connected}
            customGames={customGames}
            onPlayBuiltinSolo={(game) => {
              triggerHaptic('light');
              setActivePlay({ kind: 'builtin', game });
            }}
            onCreateOnlineRoom={(g) =>
              handleCreateRoom({ gameId: g.id, gameTitle: g.title, gameIcon: g.icon })
            }
            onPlayCustomGame={handlePlayCustomGame}
            onLikeCustomGame={handleLikeGame}
            onOpenStudio={() => setTab('studio')}
            onOpenRooms={() => setTab('rooms')}
          />
        )}

        {tab === 'rooms' && (
          <RoomsScreen
            profile={profile}
            socket={socket}
            connected={connected}
            publicRooms={publicRooms}
            activeRoom={activeRoom}
            customGames={customGames}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onLeaveRoom={handleLeaveRoom}
            onSubmitScore={handleSubmitScore}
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
          <LeaderboardScreen customGames={customGames} refreshToken={lbRefresh} />
        )}

        {tab === 'profile' && (
          <ProfileScreen
            profile={profile}
            connected={connected}
            health={health}
            customGames={customGames}
            onUpdateProfile={handleUpdateProfile}
            onServerUrlChanged={handleServerUrlChanged}
            onPlayGame={handlePlayCustomGame}
            onEditGame={(g) => {
              setEditingGame(g);
              setTab('studio');
            }}
            onDeleteGame={handleDeleteGame}
            onNotify={notify}
          />
        )}
      </main>

      {/* Fullscreen Solo Game Player Modal */}
      {activePlay && (
        <div className="fixed inset-0 z-40 bg-[#090B14] flex flex-col">
          <div className="safe-top px-3 py-2.5 bg-slate-950/95 border-b border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActivePlay(null)}
              className="touch-btn px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại
            </button>
            <div className="min-w-0 flex-1 text-center">
              <div className="text-xs sm:text-sm font-black text-white truncate">
                {activePlay.game.icon} {activePlay.game.title}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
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
                <Users className="w-3.5 h-3.5" /> Đấu Online
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {activePlay.kind === 'builtin' && activePlay.game.id === 'caro' && (
              <CaroGame
                profile={profile}
                socket={socket}
                onSubmitScore={(sc) => handleSubmitScore('caro', 'Cờ Caro Online', sc)}
              />
            )}
            {activePlay.kind === 'builtin' && activePlay.game.id === 'quiz' && (
              <QuizGame
                profile={profile}
                socket={socket}
                onSubmitScore={(sc) => handleSubmitScore('quiz', 'Đố Vui Tốc Độ', sc)}
              />
            )}
            {activePlay.kind === 'builtin' && activePlay.game.id === 'snake' && (
              <SnakeGame
                profile={profile}
                socket={socket}
                onSubmitScore={(sc) => handleSubmitScore('snake', 'Đấu Trường Rắn Neon', sc)}
              />
            )}
            {activePlay.kind === 'custom' && (
              <CustomGameRunner
                game={activePlay.game}
                profile={profile}
                socket={socket}
                onSubmitScore={(sc) =>
                  handleSubmitScore(activePlay.game.id, activePlay.game.title, sc)
                }
              />
            )}
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-slate-900/95 border border-cyan-400/50 text-xs font-bold text-cyan-200 shadow-2xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}

      {/* Native-Style Android Bottom Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#0B0F1E]/95 backdrop-blur-xl border-t border-slate-800/90 safe-bottom">
        <div className="max-w-2xl mx-auto grid grid-cols-5 px-1 pt-1.5">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            const showDot = key === 'rooms' && Boolean(activeRoom);
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  setTab(key);
                }}
                className={`touch-btn relative flex flex-col items-center justify-center py-1.5 rounded-2xl transition ${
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
    </div>
  );
}
