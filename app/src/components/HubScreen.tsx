import React, { useMemo, useState } from 'react';
import {
  Flame,
  Heart,
  Play,
  PlusCircle,
  Search,
  Sparkles,
  Users,
  Code2,
  Map,
  Globe,
} from 'lucide-react';
import type { BuiltinGame, CustomGame } from '../types';
import { BUILTIN_GAMES } from '../lib/api';

interface HubScreenProps {
  onlineUsers: number;
  roomCount: number;
  connected: boolean;
  customGames: CustomGame[];
  onPlayBuiltinSolo: (game: BuiltinGame) => void;
  onCreateOnlineRoom: (game: { id: string; title: string; icon: string }) => void;
  onPlayCustomGame: (game: CustomGame) => void;
  onLikeCustomGame: (id: string) => void;
  onOpenStudio: () => void;
  onOpenRooms: () => void;
}

const FILTER_CHIPS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'code', label: 'HTML5 Code' },
  { key: 'map', label: 'Map Tự Tạo' },
  { key: 'url', label: 'Link Web' },
  { key: 'arcade', label: 'Arcade' },
];

export const HubScreen: React.FC<HubScreenProps> = ({
  onlineUsers,
  roomCount,
  connected,
  customGames,
  onPlayBuiltinSolo,
  onCreateOnlineRoom,
  onPlayCustomGame,
  onLikeCustomGame,
  onOpenStudio,
  onOpenRooms,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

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
          Chơi mọi game Online Multiplayer cùng bạn bè & tự sáng tạo mini-game chia sẻ trực tiếp ngay trên điện thoại Android.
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

      {/* Built-in Realtime Multiplayer Games */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black flex items-center gap-2 text-white">
            <Flame className="w-5 h-5 text-amber-400" /> Game Online Có Sẵn
          </h2>
          <span className="text-[11px] text-slate-400 font-semibold">Realtime Multiplayer</span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {BUILTIN_GAMES.map((game) => (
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
                  </div>
                  <p className="text-[11px] font-bold text-cyan-300 mt-0.5">{game.subtitle}</p>
                  <p className="text-xs text-slate-300 mt-1 line-clamp-2">{game.description}</p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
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
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayBuiltinSolo(game)}
                    className="touch-btn px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-600/80 text-xs font-extrabold text-white flex items-center gap-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" /> Chơi đơn
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateOnlineRoom({ id: game.id, title: game.title, icon: game.icon })
                    }
                    className="touch-btn px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-black flex items-center gap-1 shadow-md shadow-cyan-500/20"
                  >
                    <Users className="w-3.5 h-3.5" /> Đấu Online
                  </button>
                </div>
              </div>
            </div>
          ))}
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
            {filteredCustom.map((game) => (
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
                    <Play className="w-3.5 h-3.5 fill-current" /> Chơi ngay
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
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
