import React, { useMemo, useState } from 'react';
import {
  Cloud,
  Code2,
  Flame,
  Globe,
  Heart,
  History,
  Map,
  Play,
  PlusCircle,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  BuiltinGame,
  CustomGame,
  GameProgressEntry,
  PlayerProfile,
  UserProgressStore,
} from '../types';
import { BUILTIN_GAMES } from '../lib/api';

interface HubScreenProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  progress: UserProgressStore;
  onlineUsers: number;
  roomCount: number;
  connected: boolean;
  customGames: CustomGame[];
  onPlayBuiltinSolo: (game: BuiltinGame) => void;
  onCreateOnlineRoom: (game: { id: string; title: string; icon: string }) => void;
  onPlayCustomGame: (game: CustomGame) => void;
  onResumeSavedGame: (entry: GameProgressEntry) => void;
  onLikeCustomGame: (id: string) => void;
  onOpenStudio: () => void;
  onOpenRooms: () => void;
  onOpenProfileAuth: () => void;
}

const FILTER_CHIPS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'code', label: 'HTML5 Code' },
  { key: 'map', label: 'Map Tự Tạo' },
  { key: 'url', label: 'Link Web' },
  { key: 'arcade', label: 'Arcade' },
];

export const HubScreen: React.FC<HubScreenProps> = ({
  profile,
  isSignedIn,
  progress,
  onlineUsers,
  roomCount,
  connected,
  customGames,
  onPlayBuiltinSolo,
  onCreateOnlineRoom,
  onPlayCustomGame,
  onResumeSavedGame,
  onLikeCustomGame,
  onOpenStudio,
  onOpenRooms,
  onOpenProfileAuth,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const continueList = useMemo(() => {
    return Object.values(progress.games || {})
      .filter((g) => Boolean(g.checkpoint) || g.bestScore > 0 || g.playCount > 0)
      .sort((a, b) => {
        if (Boolean(a.checkpoint) !== Boolean(b.checkpoint)) return a.checkpoint ? -1 : 1;
        return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
      })
      .slice(0, 6);
  }, [progress.games]);

  const filteredCustom = useMemo(() => {
    return customGames.filter((g) => {
      const q = query.trim().toLowerCase();
      const matchQuery =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.author.toLowerCase().includes(q);
      if (!matchQuery) return false;
      if (filter === 'all') return true;
      if (filter === 'code' || filter === 'map' || filter === 'url') return g.type === filter;
      return g.category === filter;
    });
  }, [customGames, query, filter]);

  return (
    <div className="px-4 pt-3 pb-24 space-y-6 max-w-2xl mx-auto">
      {/* Top Account & Sync Strip */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onOpenProfileAuth}
          className="flex items-center gap-2.5 min-w-0 text-left"
        >
          {profile.picture ? (
            <img
              src={profile.picture}
              alt={profile.name}
              className="w-9 h-9 rounded-xl border border-cyan-400/50 object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-xl bg-slate-900 border border-cyan-500/40 flex items-center justify-center text-lg shrink-0">
              {profile.avatar}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-black text-white truncate flex items-center gap-1.5">
              {profile.name}
              <span className="px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 text-[10px] font-black">
                Lv.{profile.level || 1}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 truncate flex items-center gap-1">
              {isSignedIn ? (
                <>
                  <Cloud className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">{profile.email || 'Đã đồng bộ Cloud'}</span>
                </>
              ) : (
                <span>Chế độ Khách • Lưu cục bộ</span>
              )}
            </div>
          </div>
        </button>

        {!isSignedIn ? (
          <button
            type="button"
            onClick={onOpenProfileAuth}
            className="touch-btn shrink-0 px-3 py-2 rounded-xl bg-white text-slate-900 font-extrabold text-[11px] flex items-center gap-1.5 shadow-md active:scale-95"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
              <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
              <path fill="#FBBC05" d="M5.3 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.3C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l4-3.1z" />
              <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z" />
            </svg>
            Đăng nhập Google
          </button>
        ) : (
          <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-black text-emerald-300 flex items-center gap-1">
            <Cloud className="w-3.5 h-3.5" /> Đã lưu Cloud
          </div>
        )}
      </div>

      {/* Top Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-[#131C38] via-[#1C1443] to-[#0E182E] border border-cyan-500/30 neon-ring">
        <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-cyan-500/15 blur-2xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-10 w-36 h-36 rounded-full bg-violet-600/20 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between gap-2 mb-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/70 border border-slate-700/70 text-[11px] font-bold">
            <span
              className={`w-2 h-2 rounded-full ${
                connected ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'
              }`}
            />
            <span className={connected ? 'text-emerald-300' : 'text-rose-300'}>
              {connected ? `${onlineUsers} Online • ${roomCount} Phòng mở` : 'Đang kết nối máy chủ...'}
            </span>
          </div>
          <span className="text-[11px] font-extrabold text-cyan-300 px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/30">
            ANDROID HUB
          </span>
        </div>

        <h1 className="relative z-10 text-2xl font-black tracking-tight text-white leading-tight">
          PlayForge <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-violet-400">Arcade</span>
        </h1>
        <p className="relative z-10 text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
          Chơi mọi game Online Multiplayer, tự sáng tạo mini-game & lưu quá trình chơi tự động theo tài khoản Google.
        </p>

        <div className="relative z-10 flex gap-2.5 mt-4">
          <button
            type="button"
            onClick={onOpenRooms}
            className="touch-btn flex-1 py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-cyan-500/25 active:scale-[0.98]"
          >
            <Users className="w-4 h-4" /> Vào phòng Online
          </button>
          <button
            type="button"
            onClick={onOpenStudio}
            className="touch-btn flex-1 py-2.5 px-3.5 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-violet-400/50 text-violet-200 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 active:scale-[0.98]"
          >
            <PlusCircle className="w-4 h-4 text-violet-400" /> Tự tạo Game
          </button>
        </div>
      </div>

      {/* Continue Playing / Saved Progress Strip */}
      {continueList.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black flex items-center gap-1.5 text-emerald-300">
              <History className="w-4 h-4" /> Tiếp Tục Quá Trình Chơi
            </h2>
            <button
              type="button"
              onClick={onOpenProfileAuth}
              className="text-[11px] font-bold text-slate-400 hover:text-cyan-300"
            >
              Xem tất cả →
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {continueList.map((entry) => (
              <button
                key={entry.gameId}
                type="button"
                onClick={() => onResumeSavedGame(entry)}
                className="touch-btn shrink-0 w-52 glass-panel rounded-2xl p-3 border-emerald-500/30 hover:border-emerald-400/60 text-left space-y-2 transition"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xl">{entry.gameIcon}</span>
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                      entry.checkpoint
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        : 'bg-cyan-500/15 text-cyan-300'
                    }`}
                  >
                    {entry.checkpoint ? '⏯ Chơi tiếp' : `🏆 ${entry.bestScore} đ`}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-extrabold text-white truncate">{entry.gameTitle}</div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">
                    {entry.checkpointLabel || `Đã chơi ${entry.playCount || 1} lần`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Built-in Realtime Multiplayer Games */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black flex items-center gap-2 text-white">
            <Flame className="w-5 h-5 text-amber-400" /> Game Online Có Sẵn
          </h2>
          <span className="text-[11px] text-slate-400 font-semibold">Realtime Multiplayer</span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {BUILTIN_GAMES.map((game) => {
            const saved = progress.games?.[game.id];
            return (
              <div
                key={game.id}
                className={`rounded-2xl p-4 bg-gradient-to-br ${game.gradient} border border-slate-700/60 flex flex-col gap-3`}
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-slate-950/70 border border-white/10 flex items-center justify-center text-2xl shrink-0">
                    {game.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-black text-white text-base truncate">{game.title}</h3>
                      {saved?.checkpoint ? (
                        <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                          💾 Đang lưu dở
                        </span>
                      ) : saved?.bestScore ? (
                        <span className="shrink-0 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                          🏆 {saved.bestScore} đ
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] font-bold text-cyan-300 mt-0.5">{game.subtitle}</p>
                    <p className="text-xs text-slate-300 mt-1 line-clamp-2">{game.description}</p>
                  </div>
                </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {game.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-950/60 text-slate-300 border border-slate-700/60"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayBuiltinSolo(game)}
                      className="touch-btn py-2.5 px-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-600/80 text-xs font-extrabold text-white flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {saved?.checkpoint ? 'Chơi tiếp' : 'Chơi đơn'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateOnlineRoom({ id: game.id, title: game.title, icon: game.icon })
                      }
                      className="touch-btn py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-cyan-500/20"
                    >
                      <Users className="w-3.5 h-3.5" /> Đấu Online
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Community & Self-Created Custom Games */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black flex items-center gap-2 text-white">
            <Sparkles className="w-5 h-5 text-cyan-400" /> Kho Game Tự Tạo ({customGames.length})
          </h2>
          <button
            type="button"
            onClick={onOpenStudio}
            className="text-xs font-extrabold text-cyan-400 hover:underline"
          >
            + Đăng game mới
          </button>
        </div>

        {/* Search & Filter */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm game tự tạo, tác giả..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 focus:border-cyan-500/60 outline-none text-sm text-white placeholder:text-slate-500"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {FILTER_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setFilter(chip.key)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                filter === chip.key
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                  : 'bg-slate-900/70 border-slate-800 text-slate-400'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {filteredCustom.length === 0 ? (
          <div className="glass-panel rounded-2xl p-6 text-center space-y-2">
            <p className="text-sm text-slate-400">Chưa có game nào khớp tìm kiếm.</p>
            <button
              type="button"
              onClick={onOpenStudio}
              className="px-4 py-2 rounded-xl bg-violet-600 text-xs font-extrabold text-white"
            >
              Mở Game Studio tạo ngay
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredCustom.map((game) => {
              const saved = progress.games?.[game.id];
              return (
                <div
                  key={game.id}
                  className="glass-panel rounded-2xl p-3.5 flex flex-col justify-between gap-3 hover:border-cyan-500/40 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-2xl border"
                        style={{
                          backgroundColor: `${game.accent || '#00F0FF'}18`,
                          borderColor: `${game.accent || '#00F0FF'}50`,
                        }}
                      >
                        {game.icon}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 text-[10px] font-bold text-slate-300 border border-slate-800">
                          {game.type === 'map' ? (
                            <>
                              <Map className="w-3 h-3 text-amber-400" /> Map Studio
                            </>
                          ) : game.type === 'url' ? (
                            <>
                              <Globe className="w-3 h-3 text-emerald-400" /> Web Game
                            </>
                          ) : (
                            <>
                              <Code2 className="w-3 h-3 text-cyan-400" /> HTML5 Code
                            </>
                          )}
                        </span>
                        {saved?.checkpoint && (
                          <span className="text-[10px] font-bold text-emerald-300">💾 Có bản lưu</span>
                        )}
                        {!saved?.checkpoint && saved?.completed && (
                          <span className="text-[10px] font-bold text-amber-300">✅ Đã phá đảo</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-extrabold text-sm text-white truncate">{game.title}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2 min-h-[30px]">
                        {game.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate max-w-[115px]">bởi {game.author}</span>
                      <div className="flex items-center gap-2.5">
                        <span>▶ {game.plays || 0}</span>
                        <button
                          type="button"
                          onClick={() => onLikeCustomGame(game.id)}
                          className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 font-bold"
                        >
                          <Heart className="w-3.5 h-3.5 fill-rose-500/30" /> {game.likes || 0}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayCustomGame(game)}
                      className="touch-btn flex-1 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-black flex items-center justify-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {saved?.checkpoint ? 'Chơi tiếp' : 'Chơi ngay'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateOnlineRoom({ id: game.id, title: game.title, icon: game.icon })
                      }
                      title="Tạo phòng đua điểm Online 60 giây"
                      className="touch-btn px-2.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-cyan-300 text-xs font-bold flex items-center gap-1"
                    >
                      <Users className="w-3.5 h-3.5" /> Đua
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
