import React, { useEffect, useState } from 'react';
import { Play, RefreshCw, Search, Share2, Trophy, X } from 'lucide-react';
import type { CustomGame, LeaderboardEntry } from '../types';
import { BUILTIN_GAMES, fetchLeaderboard } from '../lib/api';

interface LeaderboardScreenProps {
  customGames: CustomGame[];
  refreshToken: number;
  onNotify?: (msg: string) => void;
  onPlayGameById?: (gameId: string) => void;
}

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({
  customGames,
  refreshToken,
  onNotify,
  onPlayGameById,
}) => {
  const [selectedGame, setSelectedGame] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async (gameId = selectedGame) => {
    setLoading(true);
    try {
      const rows = await fetchLeaderboard(gameId);
      setEntries(rows);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(selectedGame);
  }, [selectedGame, refreshToken]);

  const filterOptions = [
    { id: 'all', label: '🏆 Tất cả game' },
    ...BUILTIN_GAMES.map((g) => ({ id: g.id, label: `${g.icon} ${g.title}` })),
    ...customGames.map((g) => ({ id: g.id, label: `${g.icon} ${g.title}` })),
  ];

  const q = searchQuery.trim().toLowerCase();
  const visibleEntries = q
    ? entries.filter(
        (e) =>
          e.playerName.toLowerCase().includes(q) ||
          e.gameName.toLowerCase().includes(q)
      )
    : entries;

  const top3 = visibleEntries.slice(0, 3);
  const rest = visibleEntries.slice(3);

  return (
    <div className="px-4 pt-3 pb-32 max-w-4xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-xl font-black text-white flex items-center gap-2 whitespace-nowrap">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" /> Bảng Xếp Hạng
          </h1>
          <p className="text-xs text-slate-400">Thành tích cao nhất toàn hệ thống PlayForge</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {selectedGame !== 'all' && onPlayGameById && (
            <button
              type="button"
              onClick={() => onPlayGameById(selectedGame)}
              className="touch-btn px-3 py-2 rounded-xl bg-cyan-500 text-slate-950 text-xs font-black flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Chơi ngay
            </button>
          )}
          {top3[0] && (
            <button
              type="button"
              onClick={() => {
                const top = top3[0];
                const url = typeof window !== 'undefined' ? window.location.origin : '';
                const msg = `🔥 Thách đấu PlayForge 3D! Kỷ lục ${top.gameName}: ${top.score} đ (${top.playerName}). Vào phá kỷ lục ngay: ${url}`;
                navigator.clipboard?.writeText(msg).catch(() => {});
                onNotify?.(`🔥 Đã copy lời thách đấu (${top.score} đ)!`);
              }}
              className="touch-btn px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-black flex items-center gap-1"
            >
              <Share2 className="w-3.5 h-3.5" /> Thách đấu
            </button>
          )}
          <button
            type="button"
            aria-label="Làm mới bảng xếp hạng"
            onClick={() => load(selectedGame)}
            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-cyan-300"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Search Player / Game */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm tên người chơi hoặc trò chơi..."
          className="w-full pl-10 pr-10 py-2 rounded-2xl bg-slate-900/90 border border-slate-800 focus:border-amber-400/60 outline-none text-xs text-white placeholder:text-slate-500"
        />
        {searchQuery.trim() && (
          <button
            type="button"
            aria-label="Xóa tìm kiếm bảng xếp hạng"
            onClick={() => setSearchQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg bg-slate-800 text-slate-300"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {filterOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setSelectedGame(opt.id)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold border transition focus:outline-none ${
              selectedGame === opt.id
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Top 3 Podium */}
      {top3.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 items-end pt-2">
          {[top3[1], top3[0], top3[2]].map((item, slot) => {
            if (!item) return <div key={slot} />;
            const rank = slot === 1 ? 1 : slot === 0 ? 2 : 3;
            const ring =
              rank === 1
                ? 'border-amber-400/70 bg-gradient-to-b from-amber-500/20 to-slate-900/90 py-5'
                : rank === 2
                ? 'border-slate-400/50 bg-slate-900/85 py-3.5'
                : 'border-orange-500/50 bg-slate-900/85 py-3';
            return (
              <div
                key={item.id}
                className={`rounded-2xl border px-2 text-center flex flex-col items-center gap-1 ${ring}`}
              >
                <span className="text-[11px] font-black text-amber-300">
                  {rank === 1 ? '👑 #1' : `#${rank}`}
                </span>
                <span className="text-2xl">{item.avatar}</span>
                <div className="text-xs font-extrabold text-white truncate w-full">
                  {item.playerName}
                </div>
                <div className="text-[10px] text-slate-400 truncate w-full">{item.gameName}</div>
                <div className="text-sm font-black text-cyan-400 mt-0.5">{item.score} đ</div>
                {onPlayGameById && (
                  <button
                    type="button"
                    onClick={() => onPlayGameById(item.gameId)}
                    className="touch-btn mt-1 px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[10px] font-black flex items-center gap-1"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" /> Thử phá
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Remaining List */}
      <div className="space-y-2">
        {loading && entries.length === 0 && (
          <div className="space-y-2" aria-label="Đang tải bảng xếp hạng">
            {[0, 1, 2, 3].map((k) => (
              <div
                key={k}
                className="glass-panel rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3 animate-pulse"
              >
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-6 h-4 rounded bg-slate-800" />
                  <div className="w-8 h-8 rounded-full bg-slate-800" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-3 w-28 rounded bg-slate-800" />
                    <div className="h-2.5 w-20 rounded bg-slate-800/70" />
                  </div>
                </div>
                <div className="h-4 w-12 rounded bg-slate-800" />
              </div>
            ))}
          </div>
        )}
        {visibleEntries.length === 0 && !loading && (
          <div className="glass-panel rounded-2xl p-8 text-center text-xs text-slate-400 space-y-3">
            <p>
              {q
                ? `Không tìm thấy kỷ lục nào khớp "${searchQuery.trim()}".`
                : 'Chưa có kỷ lục nào cho trò chơi này. Hãy chơi để ghi danh đầu tiên!'}
            </p>
            {q && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="touch-btn px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-black"
              >
                Đặt lại tìm kiếm
              </button>
            )}
          </div>
        )}
        {rest.map((item, idx) => (
          <div
            key={item.id}
            className="glass-panel rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-black text-slate-400 w-6">#{idx + 4}</span>
              <span className="text-xl">{item.avatar}</span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">{item.playerName}</div>
                <div className="text-[10px] text-slate-400 truncate">{item.gameName}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="text-sm font-black text-cyan-400">{item.score} đ</div>
              {onPlayGameById && (
                <button
                  type="button"
                  aria-label={`Chơi ${item.gameName}`}
                  title={`Chơi ${item.gameName}`}
                  onClick={() => onPlayGameById(item.gameId)}
                  className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 hover:bg-cyan-500/25"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
