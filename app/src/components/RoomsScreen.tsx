import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  DoorOpen,
  Loader2,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  Send,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { ChatMessage, CustomGame, PlayerProfile, RoomFull, RoomSummary } from '../types';
import { BUILTIN_GAMES } from '../lib/api';

const CaroGame = lazy(() => import('../games/CaroGame').then((m) => ({ default: m.CaroGame })));
const QuizGame = lazy(() => import('../games/QuizGame').then((m) => ({ default: m.QuizGame })));
const SnakeGame = lazy(() => import('../games/SnakeGame').then((m) => ({ default: m.SnakeGame })));
const Racing3DGame = lazy(() => import('../games/Racing3DGame').then((m) => ({ default: m.Racing3DGame })));
const Stack3DGame = lazy(() => import('../games/Stack3DGame').then((m) => ({ default: m.Stack3DGame })));
const SpaceShooter3DGame = lazy(() => import('../games/SpaceShooter3DGame').then((m) => ({ default: m.SpaceShooter3DGame })));
const Pong3DGame = lazy(() => import('../games/Pong3DGame').then((m) => ({ default: m.Pong3DGame })));
const Memory3DGame = lazy(() => import('../games/Memory3DGame').then((m) => ({ default: m.Memory3DGame })));
const Tetris3DGame = lazy(() => import('../games/Tetris3DGame').then((m) => ({ default: m.Tetris3DGame })));
const Penalty3DGame = lazy(() => import('../games/Penalty3DGame').then((m) => ({ default: m.Penalty3DGame })));
const Bowling3DGame = lazy(() => import('../games/Bowling3DGame').then((m) => ({ default: m.Bowling3DGame })));
const Whack3DGame = lazy(() => import('../games/Whack3DGame').then((m) => ({ default: m.Whack3DGame })));
const Basketball3DGame = lazy(() => import('../games/Basketball3DGame').then((m) => ({ default: m.Basketball3DGame })));
const FruitSlice3DGame = lazy(() => import('../games/FruitSlice3DGame').then((m) => ({ default: m.FruitSlice3DGame })));
const Flappy3DGame = lazy(() => import('../games/Flappy3DGame').then((m) => ({ default: m.Flappy3DGame })));
const Crossy3DGame = lazy(() => import('../games/Crossy3DGame').then((m) => ({ default: m.Crossy3DGame })));
const Mine3DGame = lazy(() => import('../games/Mine3DGame').then((m) => ({ default: m.Mine3DGame })));
const Target3DGame = lazy(() => import('../games/Target3DGame').then((m) => ({ default: m.Target3DGame })));
const Game2048_3D = lazy(() => import('../games/Game2048_3D').then((m) => ({ default: m.Game2048_3D })));
const Simon3DGame = lazy(() => import('../games/Simon3DGame').then((m) => ({ default: m.Simon3DGame })));
const Golf3DGame = lazy(() => import('../games/Golf3DGame').then((m) => ({ default: m.Golf3DGame })));
const Piano3DGame = lazy(() => import('../games/Piano3DGame').then((m) => ({ default: m.Piano3DGame })));
const Brick3DGame = lazy(() => import('../games/Brick3DGame').then((m) => ({ default: m.Brick3DGame })));
const SlidePuzzle3DGame = lazy(() => import('../games/SlidePuzzle3DGame').then((m) => ({ default: m.SlidePuzzle3DGame })));
const Doodle3DGame = lazy(() => import('../games/Doodle3DGame').then((m) => ({ default: m.Doodle3DGame })));
const Match3DGame = lazy(() => import('../games/Match3DGame').then((m) => ({ default: m.Match3DGame })));
const Tank3DGame = lazy(() => import('../games/Tank3DGame').then((m) => ({ default: m.Tank3DGame })));
const MazeBall3DGame = lazy(() => import('../games/MazeBall3DGame').then((m) => ({ default: m.MazeBall3DGame })));
const Pool3DGame = lazy(() => import('../games/Pool3DGame').then((m) => ({ default: m.Pool3DGame })));
const Runner3DGame = lazy(() => import('../games/Runner3DGame').then((m) => ({ default: m.Runner3DGame })));
const Archery3DGame = lazy(() => import('../games/Archery3DGame').then((m) => ({ default: m.Archery3DGame })));
const SortTube3DGame = lazy(() => import('../games/SortTube3DGame').then((m) => ({ default: m.SortTube3DGame })));
const Defense3DGame = lazy(() => import('../games/Defense3DGame').then((m) => ({ default: m.Defense3DGame })));
const Reversi3DGame = lazy(() => import('../games/Reversi3DGame').then((m) => ({ default: m.Reversi3DGame })));
const Hockey3DGame = lazy(() => import('../games/Hockey3DGame').then((m) => ({ default: m.Hockey3DGame })));
const Connect4_3DGame = lazy(() => import('../games/Connect4_3DGame').then((m) => ({ default: m.Connect4_3DGame })));
const Pinball3DGame = lazy(() => import('../games/Pinball3DGame').then((m) => ({ default: m.Pinball3DGame })));
const Lights3DGame = lazy(() => import('../games/Lights3DGame').then((m) => ({ default: m.Lights3DGame })));
const BlockFit3DGame = lazy(() => import('../games/BlockFit3DGame').then((m) => ({ default: m.BlockFit3DGame })));
const Curling3DGame = lazy(() => import('../games/Curling3DGame').then((m) => ({ default: m.Curling3DGame })));
const Heli3DGame = lazy(() => import('../games/Heli3DGame').then((m) => ({ default: m.Heli3DGame })));
const Checkers3DGame = lazy(() => import('../games/Checkers3DGame').then((m) => ({ default: m.Checkers3DGame })));
const Tower3DGame = lazy(() => import('../games/Tower3DGame').then((m) => ({ default: m.Tower3DGame })));
const Meteor3DGame = lazy(() => import('../games/Meteor3DGame').then((m) => ({ default: m.Meteor3DGame })));
const Knife3DGame = lazy(() => import('../games/Knife3DGame').then((m) => ({ default: m.Knife3DGame })));
const Pipes3DGame = lazy(() => import('../games/Pipes3DGame').then((m) => ({ default: m.Pipes3DGame })));
const Dart3DGame = lazy(() => import('../games/Dart3DGame').then((m) => ({ default: m.Dart3DGame })));
const Sudoku3DGame = lazy(() => import('../games/Sudoku3DGame').then((m) => ({ default: m.Sudoku3DGame })));
const HexColor3DGame = lazy(() => import('../games/HexColor3DGame').then((m) => ({ default: m.HexColor3DGame })));
const Orbit3DGame = lazy(() => import('../games/Orbit3DGame').then((m) => ({ default: m.Orbit3DGame })));
const CustomGameRunner = lazy(() => import('../games/CustomGameRunner').then((m) => ({ default: m.CustomGameRunner })));

interface RoomsScreenProps {
  profile: PlayerProfile;
  socket: Socket;
  connected: boolean;
  publicRooms: RoomSummary[];
  lobbyMessages: ChatMessage[];
  activeRoom: RoomFull | null;
  customGames: CustomGame[];
  onCreateRoom: (opts: {
    gameId: string;
    gameTitle: string;
    gameIcon: string;
    roomName: string;
    isPublic: boolean;
  }) => void;
  onQuickMatch: (game: { id: string; title: string; icon: string }) => void;
  onSendLobbyChat: (text: string) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onSubmitScore: (gameId: string, gameName: string, score: number) => void;
  onNotify: (msg: string) => void;
}

const QUICK_MATCH_GAMES = [
  { id: 'caro', label: 'Cờ Caro 3D', title: 'Cờ Caro 3D', icon: '⭕' },
  { id: 'snake', label: 'Rắn Neon 3D', title: 'Đấu Trường Rắn 3D', icon: '🐍' },
  { id: 'quiz', label: 'Đố Vui 3D', title: 'Đố Vui Tốc Độ 3D', icon: '🧠' },
  { id: 'bowling3d', label: 'Bowling 3D', title: 'Bowling Neon 3D', icon: '🎳' },
  { id: 'whack3d', label: 'Đập Robot 3D', title: 'Đập Robot Neon 3D', icon: '🤖' },
  { id: 'racing3d', label: 'Đua Xe 3D', title: 'Đua Xe Neon 3D', icon: '🏎️' },
  { id: 'basketball3d', label: 'Bóng Rổ 3D', title: 'Bóng Rổ Neon 3D', icon: '🏀' },
  { id: 'fruitslice3d', label: 'Chém Quả 3D', title: 'Chém Hoa Quả 3D', icon: '⚔️' },
];

const REACTION_EMOJIS = ['🔥', '👏', '😂', '😮', '⚡', 'GG!'];

interface FloatingReaction {
  id: string;
  senderName: string;
  avatar: string;
  emoji: string;
}

export const RoomsScreen: React.FC<RoomsScreenProps> = ({
  profile,
  socket,
  connected,
  publicRooms,
  lobbyMessages,
  activeRoom,
  customGames,
  onCreateRoom,
  onQuickMatch,
  onSendLobbyChat,
  onJoinRoom,
  onLeaveRoom,
  onSubmitScore,
  onNotify,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [selectedGameId, setSelectedGameId] = useState<string>('caro');
  const [roomName, setRoomName] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [chatText, setChatText] = useState('');
  const [lobbyChatText, setLobbyChatText] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showSwitchGame, setShowSwitchGame] = useState(false);
  const [raceNow, setRaceNow] = useState(Date.now());
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const chatListRef = useRef<HTMLDivElement | null>(null);
  const lobbyChatListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onReaction = (ev: FloatingReaction) => {
      if (!ev?.id || !ev?.emoji) return;
      setReactions((prev) => [...prev.slice(-4), ev]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((item) => item.id !== ev.id));
      }, 2400);
    };
    socket.on('room:reaction', onReaction);
    return () => {
      socket.off('room:reaction', onReaction);
    };
  }, [socket]);

  const sendReaction = (emoji: string) => {
    socket.emit('room:react', { emoji });
  };

  useEffect(() => {
    if (chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [activeRoom?.messages?.length]);

  useEffect(() => {
    if (lobbyChatListRef.current) {
      lobbyChatListRef.current.scrollTop = lobbyChatListRef.current.scrollHeight;
    }
  }, [lobbyMessages.length]);

  useEffect(() => {
    if (activeRoom?.gameState?.type !== 'custom-race') return;
    const id = setInterval(() => setRaceNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [activeRoom?.gameState?.type]);

  const allSelectableGames = [
    ...BUILTIN_GAMES.map((g) => ({ id: g.id, title: g.title, icon: g.icon, badge: 'Online Gốc' })),
    ...customGames.map((g) => ({ id: g.id, title: g.title, icon: g.icon, badge: 'Game Tự Tạo' })),
  ];

  // ACTIVE ROOM VIEW
  if (activeRoom) {
    const isHost = activeRoom.hostId === socket.id;
    const isPlayingOrFinished = activeRoom.status === 'playing' || activeRoom.status === 'finished';

    const copyCode = () => {
      navigator.clipboard?.writeText(activeRoom.code).catch(() => {});
      setCopied(true);
      onNotify(`Đã sao chép mã phòng: ${activeRoom.code}`);
      setTimeout(() => setCopied(false), 1800);
    };

    const copyInviteLink = () => {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const link = `${origin}/?joinRoom=${activeRoom.code}`;
      navigator.clipboard?.writeText(link).catch(() => {});
      setCopiedLink(true);
      onNotify(`Đã sao chép link mời phòng ${activeRoom.code}!`);
      setTimeout(() => setCopiedLink(false), 1800);
    };

    const handleStart = () => {
      socket.emit('room:start', (res: { ok: boolean; error?: string }) => {
        if (!res?.ok && res?.error) onNotify(res.error);
      });
    };

    const handleRematch = () => {
      socket.emit('room:rematch');
    };

    const sendChat = (e: React.FormEvent) => {
      e.preventDefault();
      if (!chatText.trim()) return;
      socket.emit('room:chat', chatText.trim());
      setChatText('');
    };

    // PLAYING OR FINISHED ARENA
    if (isPlayingOrFinished) {
      const customTarget = customGames.find((g) => g.id === activeRoom.gameId);
      const raceState = activeRoom.gameState?.type === 'custom-race' ? activeRoom.gameState : null;
      const raceRanked = raceState
        ? activeRoom.players
            .map((p) => ({ ...p, score: raceState.scores?.[p.id] || 0 }))
            .sort((a, b) => b.score - a.score)
        : [];
      const raceLeftSec = raceState ? Math.max(0, Math.ceil((raceState.endsAt - raceNow) / 1000)) : 0;

      return (
        <div className="flex flex-col h-[100dvh] max-w-4xl mx-auto relative">
          {reactions.length > 0 && (
            <div className="pointer-events-none fixed top-28 right-3 z-50 flex flex-col items-end gap-1.5">
              {reactions.map((r) => (
                <div
                  key={r.id}
                  className="px-3 py-1 rounded-full bg-slate-950/90 border border-cyan-400/50 text-xs font-black text-white shadow-xl flex items-center gap-1.5"
                >
                  <span>{r.avatar}</span>
                  <span className="max-w-[70px] truncate text-cyan-200">{r.senderName}</span>
                  <span className="text-sm">{r.emoji}</span>
                </div>
              ))}
            </div>
          )}
          {/* Top Room Game Bar */}
          <div className="px-3 py-2 bg-slate-950/90 border-b border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl">{activeRoom.gameIcon}</span>
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">{activeRoom.gameTitle}</div>
                  <div className="text-[10px] text-cyan-400 font-bold">
                    Phòng {activeRoom.code} • {activeRoom.players.length} người chơi
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                {isHost && (
                  <button
                    type="button"
                    onClick={handleRematch}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-[11px] font-bold text-slate-200 border border-slate-700"
                  >
                    Về sảnh
                  </button>
                )}
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-bold flex items-center gap-1"
                >
                  <LogOut className="w-3.5 h-3.5" /> Thoát
                </button>
              </div>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {REACTION_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => sendReaction(em)}
                  className="shrink-0 px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700/80 hover:border-cyan-400/60 text-[11px] font-black text-slate-100 active:scale-90 transition"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          {/* Live Game Surface */}
          <div className="flex-1 overflow-y-auto relative">
            <Suspense
              fallback={
                <div className="flex flex-col items-center justify-center h-64 gap-3 text-cyan-300">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <span className="text-xs font-bold">Đang tải đấu trường 3D...</span>
                </div>
              }
            >
            {activeRoom.gameId === 'caro' && (
              <CaroGame
                profile={profile}
                socket={socket}
                room={activeRoom}
                onRematch={handleRematch}
              />
            )}
            {activeRoom.gameId === 'quiz' && (
              <QuizGame
                profile={profile}
                socket={socket}
                room={activeRoom}
                onRematch={handleRematch}
              />
            )}
            {activeRoom.gameId === 'snake' && (
              <SnakeGame
                profile={profile}
                socket={socket}
                room={activeRoom}
                onRematch={handleRematch}
              />
            )}
            {(() => {
              const isBuiltinRace = [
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
              ].includes(activeRoom.gameId);
              if (!raceState || (!customTarget && !isBuiltinRace)) return null;
              return (
                <div className="flex flex-col h-full">
                  <div className="px-3 py-2 bg-slate-900/95 border-b border-cyan-500/30 flex items-center justify-between gap-2">
                    <div className="flex gap-2 overflow-x-auto no-scrollbar">
                      {raceRanked.map((p, idx) => (
                        <div
                          key={p.id}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 text-xs flex items-center gap-1.5"
                        >
                          <span className="text-amber-400 font-black">#{idx + 1}</span>
                          <span>{p.avatar}</span>
                          <span className="font-bold max-w-[65px] truncate">{p.name}</span>
                          <span className="font-black text-cyan-400">{p.score}</span>
                        </div>
                      ))}
                    </div>
                    <div className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-black">
                      ⏱ {raceLeftSec}s
                    </div>
                  </div>

                  <div className="flex-1 relative overflow-hidden">
                    {activeRoom.gameId === 'racing3d' && (
                      <Racing3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('racing3d', 'Đua Xe Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'stack3d' && (
                      <Stack3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('stack3d', 'Xếp Tháp 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'shooter3d' && (
                      <SpaceShooter3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('shooter3d', 'Bắn Thiên Thạch 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'pong3d' && (
                      <Pong3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('pong3d', 'Bóng Bàn Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'memory3d' && (
                      <Memory3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('memory3d', 'Lật Thẻ Trí Nhớ 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'tetris3d' && (
                      <Tetris3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('tetris3d', 'Xếp Gạch 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'penalty3d' && (
                      <Penalty3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('penalty3d', 'Sút Phạt 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'bowling3d' && (
                      <Bowling3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('bowling3d', 'Bowling Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'whack3d' && (
                      <Whack3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('whack3d', 'Đập Robot Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'basketball3d' && (
                      <Basketball3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('basketball3d', 'Bóng Rổ Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'fruitslice3d' && (
                      <FruitSlice3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('fruitslice3d', 'Chém Hoa Quả 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'flappy3d' && (
                      <Flappy3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('flappy3d', 'Bay Vượt Cổng 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'crossy3d' && (
                      <Crossy3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('crossy3d', 'Vượt Đường 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'mine3d' && (
                      <Mine3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('mine3d', 'Dò Mìn 3D Neon', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'target3d' && (
                      <Target3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('target3d', 'Bắn Bia Phản Xạ 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'game2048' && (
                      <Game2048_3D
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('game2048', '2048 Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'simon3d' && (
                      <Simon3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('simon3d', 'Nhớ Chuỗi Ánh Sáng 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'golf3d' && (
                      <Golf3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('golf3d', 'Mini Golf Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'piano3d' && (
                      <Piano3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('piano3d', 'Đàn Phím Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'brick3d' && (
                      <Brick3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('brick3d', 'Đập Gạch Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'slide3d' && (
                      <SlidePuzzle3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('slide3d', 'Trượt Số Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'doodle3d' && (
                      <Doodle3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('doodle3d', 'Nhảy Đệm Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'match3d' && (
                      <Match3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('match3d', 'Xếp Kim Cương 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'tank3d' && (
                      <Tank3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('tank3d', 'Đấu Trường Xe Tăng 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'mazeball3d' && (
                      <MazeBall3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('mazeball3d', 'Mê Cung Bi Lăn 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'pool3d' && (
                      <Pool3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('pool3d', 'Bi-a Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'runner3d' && (
                      <Runner3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('runner3d', 'Chạy Vượt Chướng Ngại 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'archery3d' && (
                      <Archery3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('archery3d', 'Bắn Cung Gió 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'sort3d' && (
                      <SortTube3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('sort3d', 'Phân Loại Nước Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'defense3d' && (
                      <Defense3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('defense3d', 'Phòng Không Laser 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'reversi3d' && (
                      <Reversi3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('reversi3d', 'Cờ Lật Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'hockey3d' && (
                      <Hockey3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('hockey3d', 'Khúc Côn Cầu Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'connect4_3d' && (
                      <Connect4_3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('connect4_3d', 'Cờ Nối 4 Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'pinball3d' && (
                      <Pinball3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('pinball3d', 'Pinball Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'lights3d' && (
                      <Lights3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('lights3d', 'Tắt Đèn Ma Trận 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'blockfit3d' && (
                      <BlockFit3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('blockfit3d', 'Xếp Khối Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'curling3d' && (
                      <Curling3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('curling3d', 'Đẩy Đá Băng 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'heli3d' && (
                      <Heli3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('heli3d', 'Trực Thăng Hầm Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'checkers3d' && (
                      <Checkers3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('checkers3d', 'Cờ Đam Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'tower3d' && (
                      <Tower3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('tower3d', 'Tháp Hà Nội Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'meteor3d' && (
                      <Meteor3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('meteor3d', 'Né Mưa Thiên Thạch 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'knife3d' && (
                      <Knife3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('knife3d', 'Phi Dao Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'pipes3d' && (
                      <Pipes3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('pipes3d', 'Xoay Ống Năng Lượng 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'dart3d' && (
                      <Dart3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('dart3d', 'Phi Tiêu 501 Neon 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'sudoku3d' && (
                      <Sudoku3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('sudoku3d', 'Sudoku Mini 6×6 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'flood3d' && (
                      <HexColor3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('flood3d', 'Lấp Màu Lũy Tiến 3D', sc)}
                      />
                    )}
                    {activeRoom.gameId === 'orbit3d' && (
                      <Orbit3DGame
                        profile={profile}
                        inRoom
                        onLiveScore={(sc) => socket.emit('custom:score', { score: sc })}
                        onSubmitScore={(sc) => onSubmitScore('orbit3d', 'Vòng Quỹ Đạo Neon 3D', sc)}
                      />
                    )}
                    {customTarget && (
                      <CustomGameRunner
                        game={customTarget}
                        profile={profile}
                        socket={socket}
                        inRoom
                        onSubmitScore={(sc) => onSubmitScore(customTarget.id, customTarget.title, sc)}
                      />
                    )}

                    {activeRoom.status === 'finished' && (
                      <div className="absolute inset-0 bg-slate-950/88 backdrop-blur-md flex flex-col items-center justify-center p-5 text-center gap-3 z-20">
                        <Trophy className="w-12 h-12 text-amber-400" />
                        <h3 className="text-xl font-black text-white">HẾT GIỜ ĐUA ĐIỂM 3D!</h3>
                        <div className="w-full max-w-xs space-y-2">
                          {raceRanked.map((p, i) => (
                            <div
                              key={p.id}
                              className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between text-sm"
                            >
                              <span className="font-bold">
                                #{i + 1} {p.avatar} {p.name}
                              </span>
                              <span className="font-black text-cyan-400">{p.score} đ</span>
                            </div>
                          ))}
                        </div>
                        {isHost && (
                          <button
                            type="button"
                            onClick={handleRematch}
                            className="btn-3d mt-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 font-black text-white"
                          >
                            Về sảnh & Đua lại
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
            </Suspense>
          </div>
        </div>
      );
    }

    // WAITING LOBBY VIEW
    return (
      <div className="px-4 pt-3 pb-32 max-w-2xl mx-auto space-y-4 relative">
        {reactions.length > 0 && (
          <div className="pointer-events-none fixed bottom-32 right-3 z-50 flex flex-col items-end gap-1.5">
            {reactions.map((r) => (
              <div
                key={r.id}
                className="px-3 py-1 rounded-full bg-slate-950/90 border border-cyan-400/50 text-xs font-black text-white shadow-xl flex items-center gap-1.5"
              >
                <span>{r.avatar}</span>
                <span className="max-w-[70px] truncate text-cyan-200">{r.senderName}</span>
                <span className="text-sm">{r.emoji}</span>
              </div>
            ))}
          </div>
        )}
        <div className="glass-panel rounded-3xl p-4 border-cyan-500/30 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-2xl shrink-0">
                {activeRoom.gameIcon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-cyan-300 truncate">{activeRoom.gameTitle}</div>
                <h2 className="text-sm sm:text-base font-black text-white truncate">{activeRoom.name}</h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="shrink-0 whitespace-nowrap px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" /> Rời phòng
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/80 rounded-2xl px-4 py-3 border border-slate-800">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                Mã mời bạn bè
              </div>
              <div className="text-2xl font-black tracking-[0.25em] text-cyan-400">
                {activeRoom.code}
              </div>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={copyCode}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center gap-1"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Đã copy' : 'Mã'}
              </button>
              <button
                type="button"
                onClick={copyInviteLink}
                className="px-3 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-xs font-bold text-cyan-200 flex items-center gap-1"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedLink ? 'Đã copy' : 'Link mời'}
              </button>
            </div>
          </div>
        </div>

        {/* Player Roster */}
        <div className="glass-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold text-slate-300">
            <span>
              Người chơi ({activeRoom.players.length}/{activeRoom.maxPlayers})
            </span>
            <span className="text-cyan-400">
              {activeRoom.isPublic ? 'Phòng Công Khai' : 'Phòng Riêng Tư'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeRoom.players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900/90 border border-slate-800"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl">{p.avatar}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate flex items-center gap-1">
                      {p.name}
                      {p.id === activeRoom.hostId && (
                        <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {p.id === socket.id ? 'Bạn' : 'Người chơi'}
                    </div>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                    p.ready || p.id === activeRoom.hostId
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {p.id === activeRoom.hostId ? 'CHỦ PHÒNG' : p.ready ? 'SẴN SÀNG' : 'CHỜ'}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 space-y-2">
            {isHost && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setShowSwitchGame((v) => !v)}
                  className="w-full py-2 rounded-xl bg-slate-900 border border-violet-500/40 text-violet-200 text-xs font-bold"
                >
                  {showSwitchGame ? '▲ Đóng danh sách đổi game' : `🔄 Đổi trò chơi (Hiện tại: ${activeRoom.gameIcon} ${activeRoom.gameTitle})`}
                </button>
                {showSwitchGame && (
                  <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto p-1 rounded-xl bg-slate-950/70 border border-slate-800">
                    {allSelectableGames.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          socket.emit(
                            'room:change_game',
                            { gameId: g.id, gameTitle: g.title, gameIcon: g.icon },
                            (res: { ok: boolean; error?: string }) => {
                              if (res?.ok) {
                                setShowSwitchGame(false);
                                onNotify(`Đã đổi sang ${g.icon} ${g.title}`);
                              } else if (res?.error) {
                                onNotify(res.error);
                              }
                            }
                          );
                        }}
                        className={`px-2.5 py-2 rounded-lg text-[11px] font-bold text-left truncate border ${
                          activeRoom.gameId === g.id
                            ? 'bg-cyan-500/20 border-cyan-400 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        {g.icon} {g.title}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {activeRoom.gameId === 'caro' && activeRoom.players.length < 2 && (
              <div className="text-center text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3 py-2">
                Cần thêm 1 người nữa (1/2) — Gửi link mời hoặc mã phòng cho bạn bè!
              </div>
            )}
            {isHost ? (
              <button
                type="button"
                onClick={handleStart}
                className="touch-btn w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20"
              >
                <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU TRẬN ĐẤU
              </button>
            ) : (
              <button
                type="button"
                onClick={() => socket.emit('room:ready')}
                className="touch-btn w-full py-3 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-black text-sm"
              >
                Đổi trạng thái Sẵn sàng
              </button>
            )}
          </div>
        </div>

        {/* Live Room Chat */}
        <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-300">Trò chuyện trong phòng</div>
            <div className="flex items-center gap-1">
              {REACTION_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => sendReaction(em)}
                  className="px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 hover:border-cyan-400/60 text-[11px] font-black text-white active:scale-90 transition"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
          <div ref={chatListRef} className="h-44 overflow-y-auto space-y-1.5 pr-1">
            {activeRoom.messages.map((m) => (
              <div
                key={m.id}
                className={`text-xs px-2.5 py-1.5 rounded-xl ${
                  m.system
                    ? 'bg-slate-900/50 text-cyan-300/90 italic text-[11px]'
                    : m.senderId === socket.id
                    ? 'bg-cyan-500/15 border border-cyan-500/20 text-slate-100'
                    : 'bg-slate-900/80 text-slate-200'
                }`}
              >
                {!m.system && (
                  <span className="font-extrabold text-cyan-300 mr-1.5">
                    {m.avatar} {m.senderName}:
                  </span>
                )}
                <span>{m.text}</span>
              </div>
            ))}
          </div>
          <form onSubmit={sendChat} className="flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Nhắn tin cho phòng..."
              className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-cyan-500/60"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-black"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ROOMS BROWSER VIEW
  return (
    <div className="px-4 pt-3 pb-32 max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-black text-white">Phòng Chơi Online</h1>
          <p className="text-xs text-slate-400">
            {connected ? 'Tạo phòng mới hoặc nhập mã 4 ký tự để chơi chung' : 'Đang kết nối máy chủ realtime...'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="touch-btn shrink-0 whitespace-nowrap px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-black flex items-center gap-1.5 shadow-lg shadow-cyan-500/20"
        >
          <Plus className="w-4 h-4" /> Tạo phòng
        </button>
      </div>

      {/* Quick Join by Code */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (joinCode.trim()) onJoinRoom(joinCode.trim().toUpperCase());
        }}
        className="glass-panel rounded-2xl p-3 flex gap-2"
      >
        <input
          type="text"
          maxLength={6}
          value={joinCode}
          onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          placeholder="Mã phòng (VD: K7M2)"
          className="min-w-0 flex-1 px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-sm font-black tracking-widest uppercase text-cyan-300 placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-normal outline-none focus:border-cyan-500/60"
        />
        <button
          type="submit"
          className="touch-btn shrink-0 whitespace-nowrap px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs flex items-center gap-1.5"
        >
          <DoorOpen className="w-4 h-4" /> Vào ngay
        </button>
      </form>

      {/* 1-Tap Quick Match */}
      <div className="glass-panel rounded-2xl p-3.5 space-y-2.5 border-amber-400/25">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-black text-amber-300 flex items-center gap-1.5 min-w-0">
            <Zap className="w-4 h-4 shrink-0" />
            <span className="truncate">Ghép Trận Nhanh (1 Chạm)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              const pick = BUILTIN_GAMES[Math.floor(Math.random() * BUILTIN_GAMES.length)];
              if (pick) onQuickMatch({ id: pick.id, title: pick.title, icon: pick.icon });
            }}
            className="touch-btn shrink-0 whitespace-nowrap px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-400/45 text-[10px] font-black text-amber-200"
          >
            🎲 Ghép ngẫu nhiên
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {QUICK_MATCH_GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => onQuickMatch(g)}
              className="touch-btn btn-3d px-2.5 py-2.5 rounded-xl bg-slate-900/90 border border-cyan-500/30 hover:border-amber-400/60 text-left flex items-center gap-2 text-xs font-bold text-white"
            >
              <span className="text-base shrink-0">{g.icon}</span>
              <span className="truncate">{g.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Global Lobby Chat */}
      <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4" /> Chat Sảnh Chung Online
          </div>
          <span className="text-[10px] font-bold text-slate-400">{lobbyMessages.length} tin</span>
        </div>
        <div ref={lobbyChatListRef} className="h-36 overflow-y-auto space-y-1.5 pr-1">
          {lobbyMessages.map((m) => (
            <div
              key={m.id}
              className={`text-xs px-2.5 py-1.5 rounded-xl ${
                m.system
                  ? 'bg-slate-900/60 text-cyan-300/90 italic text-[11px]'
                  : m.senderId === socket.id
                  ? 'bg-cyan-500/15 border border-cyan-500/25 text-slate-100'
                  : 'bg-slate-900/85 text-slate-200'
              }`}
            >
              {!m.system && (
                <span className="font-extrabold text-cyan-300 mr-1.5">
                  {m.avatar} {m.senderName}:
                </span>
              )}
              <span>{m.text}</span>
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!lobbyChatText.trim()) return;
            onSendLobbyChat(lobbyChatText.trim());
            setLobbyChatText('');
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={lobbyChatText}
            onChange={(e) => setLobbyChatText(e.target.value)}
            maxLength={160}
            placeholder="Nhắn tin rủ cả server chơi chung..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white outline-none focus:border-cyan-500/60"
          />
          <button
            type="submit"
            className="touch-btn px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-black shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Public Rooms List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-bold text-slate-300">
          <span className="flex items-center gap-1.5">
            <Users className="w-4 h-4 text-cyan-400" /> Phòng công khai ({publicRooms.length})
          </span>
          <button
            type="button"
            onClick={() => socket.emit('lobby:get')}
            className="text-cyan-400 hover:underline"
          >
            Làm mới
          </button>
        </div>

        {publicRooms.length === 0 ? (
          <div className="glass-panel rounded-3xl p-8 text-center space-y-3">
            <div className="text-4xl">🎮</div>
            <h3 className="text-sm font-extrabold text-white">Chưa có phòng công khai nào</h3>
            <p className="text-xs text-slate-400 max-w-xs mx-auto">
              Hãy tạo phòng đầu tiên và gửi mã 4 ký tự cho bạn bè cùng chiến Caro, Đố Vui, Rắn Neon hoặc Đua Điểm Game Tự Tạo!
            </p>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs"
            >
              + Tạo phòng đầu tiên
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {publicRooms.map((r) => (
              <div
                key={r.code}
                className="glass-panel rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center text-2xl shrink-0">
                    {r.gameIcon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-white truncate">{r.name}</h3>
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                        {r.code}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {r.gameTitle} • Chủ phòng: {r.hostName}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-slate-300">
                    {r.playerCount}/{r.maxPlayers}
                  </span>
                  <button
                    type="button"
                    disabled={r.playerCount >= r.maxPlayers || r.status === 'playing'}
                    onClick={() => onJoinRoom(r.code)}
                    className="touch-btn px-3.5 py-2 rounded-xl bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs"
                  >
                    {r.status === 'playing' ? 'Đang chơi' : 'Tham gia'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Room Modal */}
      {showCreate && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3"
          onClick={() => setShowCreate(false)}
        >
          <div
            className="w-full max-w-md max-h-[86dvh] overflow-y-auto bg-[#11172A] border border-cyan-500/40 rounded-3xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">Tạo Phòng Chơi Online</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Chọn trò chơi</label>
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {allSelectableGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGameId(g.id)}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition ${
                      selectedGameId === g.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-bold truncate">
                      <span className="text-lg">{g.icon}</span> {g.title}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-950 text-cyan-300 shrink-0">
                      {g.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-300">Tên phòng (tuỳ chọn)</label>
              <input
                type="text"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder={`Phòng của ${profile.name}`}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white outline-none focus:border-cyan-500"
              />
            </div>

            <label className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-slate-800 cursor-pointer">
              <span className="text-xs font-bold text-slate-200">Hiển thị trong danh sách phòng công khai</span>
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="accent-cyan-500 w-4 h-4"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                const chosen = allSelectableGames.find((g) => g.id === selectedGameId) || allSelectableGames[0];
                onCreateRoom({
                  gameId: chosen.id,
                  gameTitle: chosen.title,
                  gameIcon: chosen.icon,
                  roomName: roomName.trim() || `Phòng ${chosen.title}`,
                  isPublic,
                });
                setShowCreate(false);
                setRoomName('');
              }}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black text-sm"
            >
              Tạo phòng ngay
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
