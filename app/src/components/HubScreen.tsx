import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Box,
  Cloud,
  Code2,
  Dices,
  Flame,
  Globe,
  Heart,
  HelpCircle,
  History,
  Map,
  Music,
  Play,
  PlusCircle,
  Search,
  Sparkles,
  Star,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  BuiltinGame,
  CustomGame,
  GameProgressEntry,
  PlayerProfile,
  UserProgressStore,
} from '../types';
import { BUILTIN_GAMES } from '../lib/api';
import { DailyMissionsCard, type DailyProgress } from './DailyMissionsCard';
import { QuickGuideModal } from './QuickGuideModal';

const Hero3DCanvas = lazy(() =>
  import('./Hero3DCanvas').then((m) => ({ default: m.Hero3DCanvas }))
);

interface HubScreenProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  progress: UserProgressStore;
  daily: DailyProgress;
  favorites: string[];
  onlineUsers: number;
  roomCount: number;
  connected: boolean;
  showOffline?: boolean;
  showHero3D: boolean;
  sfxMuted: boolean;
  bgmEnabled: boolean;
  onToggleSfx: () => void;
  onToggleBgm: () => void;
  onToggleFavorite: (gameId: string) => void;
  onClaimMission: (missionId: string, xpReward: number, title: string) => void;
  onDailyCheckIn: (streakDays: number, xpReward: number) => void;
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
  { key: 'code', label: 'HTML5 / 3D' },
  { key: 'map', label: 'Map 3D' },
  { key: 'url', label: 'Link Web' },
  { key: 'arcade', label: 'Arcade' },
];

export const HubScreen: React.FC<HubScreenProps> = ({
  profile,
  isSignedIn,
  progress,
  daily,
  favorites,
  onlineUsers,
  roomCount,
  connected,
  showOffline,
  showHero3D,
  sfxMuted,
  bgmEnabled,
  onToggleSfx,
  onToggleBgm,
  onToggleFavorite,
  onClaimMission,
  onDailyCheckIn,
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
  const [builtinCat, setBuiltinCat] = useState<'all' | 'fav' | 'action' | 'brain' | 'sports'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'unplayed' | 'highscore'>('default');
  const [showGuide, setShowGuide] = useState(false);

  const filteredBuiltin = useMemo(() => {
    const q = query.trim().toLowerCase();
    const catMatched = BUILTIN_GAMES.filter((g) => {
      if (builtinCat === 'fav' && !favorites.includes(g.id)) return false;
      if (builtinCat !== 'all' && builtinCat !== 'fav' && g.category !== builtinCat) return false;
      return true;
    });
    let result = catMatched;
    if (q) {
      const titleHits = catMatched.filter(
        (g) => g.title.toLowerCase().includes(q) || g.subtitle.toLowerCase().includes(q)
      );
      result =
        titleHits.length > 0
          ? titleHits
          : catMatched.filter((g) => g.description.toLowerCase().includes(q));
    }
    if (sortBy === 'unplayed') {
      return [...result].sort((a, b) => {
        const pa = progress.games?.[a.id]?.playCount ? 1 : 0;
        const pb = progress.games?.[b.id]?.playCount ? 1 : 0;
        return pa - pb;
      });
    }
    if (sortBy === 'highscore') {
      return [...result].sort((a, b) => {
        const sa = progress.games?.[a.id]?.bestScore || 0;
        const sb = progress.games?.[b.id]?.bestScore || 0;
        return sb - sa;
      });
    }
    return result;
  }, [builtinCat, favorites, query, sortBy, progress.games]);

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
    <div className="px-4 pt-3 pb-32 space-y-6 max-w-5xl mx-auto">
      {/* Top Account & Sound Strip */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenProfileAuth}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
          {profile.picture ? (
            <img
              src={profile.picture}
              alt={profile.name}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-cyan-400/50 object-cover shrink-0"
            />
          ) : (
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-slate-900 border border-cyan-500/40 flex items-center justify-center text-base sm:text-lg shrink-0">
              {profile.avatar}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-xs font-black text-white flex items-center gap-1 min-w-0">
              <span className="truncate">{profile.name}</span>
              <span className="px-1.5 py-0.5 rounded bg-violet-500/25 text-violet-200 text-[9px] sm:text-[10px] font-black shrink-0 whitespace-nowrap">
                Lv.{profile.level || 1}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 truncate flex items-center gap-1">
              {isSignedIn ? (
                <>
                  <Cloud className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="text-emerald-300 truncate">{profile.email || 'Cloud'}</span>
                  <span className="text-cyan-300 shrink-0">• {(profile.xp || 0) % 250}/250 XP</span>
                </>
              ) : (
                <span className="truncate">Khách • {(profile.xp || 0) % 250}/250 XP</span>
              )}
            </div>
            <div className="w-24 sm:w-28 h-1 mt-0.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all"
                style={{ width: `${Math.min(100, Math.round((((profile.xp || 0) % 250) / 250) * 100))}%` }}
              />
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            aria-label="Hướng dẫn nhanh"
            title="Hướng dẫn nhanh"
            className="touch-btn p-1.5 sm:p-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-amber-300"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleBgm}
            aria-label={bgmEnabled ? 'Tắt nhạc nền' : 'Bật nhạc nền'}
            title={bgmEnabled ? 'Tắt nhạc nền Synthwave' : 'Bật nhạc nền Synthwave'}
            className={`touch-btn p-1.5 sm:p-2 rounded-xl border ${
              bgmEnabled
                ? 'bg-violet-500/25 border-violet-400/70 text-violet-200'
                : 'bg-slate-900/90 border-slate-700/80 text-slate-400'
            }`}
          >
            <Music className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSfx}
            aria-label={sfxMuted ? 'Bật hiệu ứng âm thanh (SFX)' : 'Tắt hiệu ứng âm thanh (SFX)'}
            title={sfxMuted ? 'Bật hiệu ứng âm thanh (SFX)' : 'Tắt hiệu ứng âm thanh (SFX)'}
            className="touch-btn p-1.5 sm:p-2 rounded-xl bg-slate-900/90 border border-slate-700/80 text-cyan-300"
          >
            {sfxMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {!isSignedIn ? (
            <button
              type="button"
              onClick={onOpenProfileAuth}
              className="touch-btn btn-3d shrink-0 px-2 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-white text-slate-900 font-extrabold text-[10px] sm:text-[11px] flex items-center gap-1"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
                <path fill="#FBBC05" d="M5.3 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.3C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l4-3.1z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z" />
              </svg>
              Google
            </button>
          ) : (
            <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-black text-emerald-300 flex items-center gap-1">
              <Cloud className="w-3.5 h-3.5" /> Cloud
            </div>
          )}
        </div>
      </div>

      {/* Live 3D WebGL Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-[#0F1634] via-[#1C1245] to-[#0B1228] border border-cyan-500/40 card-3d min-h-[218px] flex flex-col justify-between">
        {showHero3D && (
          <div className="absolute inset-0 z-0 opacity-90">
            <Suspense fallback={null}>
              <Hero3DCanvas />
            </Suspense>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#060812]/95 via-[#090B14]/80 to-[#090B14]/35 z-[1] pointer-events-none" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-1.5 mb-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 border border-cyan-500/30 text-[10px] font-bold backdrop-blur-md">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                connected
                  ? 'bg-emerald-400 animate-pulse'
                  : showOffline
                  ? 'bg-rose-400'
                  : 'bg-amber-400 animate-pulse'
              }`}
            />
            <span className={connected ? 'text-emerald-300' : showOffline ? 'text-rose-300' : 'text-amber-300'}>
              {connected
                ? `${onlineUsers} Online • ${roomCount} Phòng`
                : showOffline
                ? 'Ngoại tuyến'
                : 'Đang đồng bộ...'}
            </span>
          </div>
          <span className="text-[10px] font-black text-cyan-200 px-2.5 py-1 rounded-full bg-cyan-500/20 border border-cyan-400/40 flex items-center gap-1 backdrop-blur-md">
            <Box className="w-3 h-3" /> 3D • 4G / WI-FI
          </span>
        </div>

        <div className="relative z-10 max-w-[92%]">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight glow-text-3d">
            PlayForge <span className="text-cyan-300">3D Hub</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-200/90 mt-1.5 leading-relaxed">
            {BUILTIN_GAMES.length} game 3D WebGL chơi mượt trên 4G & Wi-Fi, tự tạo map/game 3D và lưu tiến trình Cloud.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-2.5 mt-4">
          <button
            type="button"
            onClick={onOpenRooms}
            className="touch-btn btn-3d py-2.5 px-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
          >
            <Users className="w-4 h-4 shrink-0" /> Phòng Online
          </button>
          <button
            type="button"
            onClick={onOpenStudio}
            className="touch-btn btn-3d py-2.5 px-2.5 rounded-2xl bg-slate-900/90 border border-violet-400/60 text-violet-100 font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <PlusCircle className="w-4 h-4 text-violet-300 shrink-0" /> Tạo Game 3D
          </button>
        </div>
      </div>

      {/* Daily Missions Card */}
      <DailyMissionsCard
        daily={daily}
        onClaimMission={onClaimMission}
        onDailyCheckIn={onDailyCheckIn}
      />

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
                className="touch-btn card-3d shrink-0 w-52 glass-panel rounded-2xl p-3 border-emerald-500/35 text-left space-y-2"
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

      {/* Daily Featured Spotlight Game */}
      {(() => {
        const d = new Date();
        const dayIndex = d.getFullYear() * 372 + d.getMonth() * 31 + d.getDate();
        const spotlight = BUILTIN_GAMES[dayIndex % BUILTIN_GAMES.length];
        if (!spotlight) return null;
        return (
          <section
            className={`glass-panel rounded-2xl p-3 bg-gradient-to-r ${spotlight.gradient} border border-amber-400/35 flex items-center justify-between gap-2.5`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className="w-10 h-10 rounded-xl bg-slate-950/75 border flex items-center justify-center text-xl shrink-0"
                style={{ borderColor: `${spotlight.accent}77` }}
              >
                {spotlight.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 truncate">
                  🌟 Tiêu Điểm Hôm Nay
                </div>
                <div className="text-xs sm:text-sm font-black text-white truncate">
                  {spotlight.title}
                </div>
                <div className="text-[10px] text-slate-300 truncate">
                  {spotlight.subtitle}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onPlayBuiltinSolo(spotlight)}
              className="touch-btn btn-3d shrink-0 whitespace-nowrap px-3 py-2 rounded-xl bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Chơi ngay
            </button>
          </section>
        );
      })()}

      {/* Universal Search Bar (Built-in 3D + Custom Games) */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Tìm nhanh trong ${BUILTIN_GAMES.length} game 3D & ${
            customGames.length === 0 && !connected && !showOffline ? '...' : customGames.length
          } game tự tạo...`}
          className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 focus:border-cyan-500/60 outline-none text-sm text-white placeholder:text-slate-500"
        />
        {query.trim() && (
          <button
            type="button"
            aria-label="Xóa tìm kiếm"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Built-in 3D Games */}
      <section className="space-y-3">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black flex items-center gap-1.5 text-white min-w-0 truncate">
              <Flame className="w-5 h-5 text-amber-400 shrink-0" />
              <span className="truncate">Game 3D ({filteredBuiltin.length})</span>
            </h2>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setSortBy((s) =>
                    s === 'default' ? 'unplayed' : s === 'unplayed' ? 'highscore' : 'default'
                  )
                }
                className="touch-btn px-2 py-1 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-[10px] font-black whitespace-nowrap"
              >
                {sortBy === 'default'
                  ? '↕ Mặc định'
                  : sortBy === 'unplayed'
                  ? '🆕 Chưa chơi'
                  : '🏆 Kỷ lục'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const pool = BUILTIN_GAMES;
                  const pick = pool[Math.floor(Math.random() * pool.length)];
                  if (pick) onPlayBuiltinSolo(pick);
                }}
                className="touch-btn px-2.5 py-1 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 text-[11px] font-black flex items-center gap-1"
              >
                <Dices className="w-3.5 h-3.5" /> Ngẫu nhiên
              </button>
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { key: 'all', label: `Tất cả ${BUILTIN_GAMES.length} Game 3D` },
              { key: 'fav', label: `⭐ Yêu thích (${favorites.length})` },
              { key: 'action', label: 'Đua & Hành động' },
              { key: 'brain', label: 'Trí tuệ' },
              { key: 'sports', label: 'Thể thao' },
            ].map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setBuiltinCat(c.key as 'all' | 'fav' | 'action' | 'brain' | 'sports')}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                  builtinCat === c.key
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900/75 border-slate-800 text-slate-400'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {filteredBuiltin.length === 0 ? (
          <div className="glass-panel rounded-2xl p-6 text-center text-xs text-slate-400 space-y-3">
            <p>
              {query.trim()
                ? `Không tìm thấy game 3D nào khớp "${query.trim()}".`
                : 'Chưa có game yêu thích nào. Nhấn biểu tượng ⭐ trên thẻ game để lưu vào danh sách!'}
            </p>
            {(query.trim() || builtinCat !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setBuiltinCat('all');
                  setSortBy('default');
                }}
                className="touch-btn px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-xs font-black"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {filteredBuiltin.map((game) => {
              const saved = progress.games?.[game.id];
              const isFav = favorites.includes(game.id);
              return (
                <div
                  key={game.id}
                  className={`card-3d rounded-2xl p-4 bg-gradient-to-br ${game.gradient} border border-slate-600/50 flex flex-col justify-between gap-3`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl bg-slate-950/75 border flex items-center justify-center text-2xl shrink-0"
                      style={{ borderColor: `${game.accent}66` }}
                    >
                      {game.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-nowrap items-start justify-between gap-1.5">
                        <h3 className="font-black text-white text-base leading-snug min-w-0 flex-1">{game.title}</h3>
                        <button
                          type="button"
                          title={isFav ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'}
                          onClick={() => onToggleFavorite(game.id)}
                          className="p-1 rounded-lg bg-slate-950/60 border border-slate-700/70 shrink-0"
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                            }`}
                          />
                        </button>
                      </div>
                      {saved?.checkpoint ? (
                        <span className="inline-block mt-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 border border-emerald-400/40">
                          💾 Đang lưu
                        </span>
                      ) : saved?.bestScore ? (
                        <span className="inline-block mt-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                          🏆 {saved.bestScore} đ
                        </span>
                      ) : null}
                      <p className="text-[11px] font-bold text-cyan-300 mt-0.5">{game.subtitle}</p>
                      <p className="text-xs text-slate-200/90 mt-1 line-clamp-2">{game.description}</p>
                    </div>
                  </div>

                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap gap-1.5">
                    {game.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-950/65 text-slate-200 border border-slate-700/70"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onPlayBuiltinSolo(game)}
                      className="touch-btn btn-3d py-2.5 px-3 rounded-xl bg-slate-900/90 border border-slate-600/80 text-xs font-extrabold text-white flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {saved?.checkpoint ? 'Chơi tiếp 3D' : 'Chơi 3D ngay'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onCreateOnlineRoom({ id: game.id, title: game.title, icon: game.icon })
                      }
                      className="touch-btn btn-3d py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5"
                    >
                      <Users className="w-3.5 h-3.5" /> Đấu Online
                    </button>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Community & Self-Created Custom Games */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-black flex items-center gap-2 text-white">
            <Sparkles className="w-5 h-5 text-cyan-400" /> Kho Game Tự Tạo ({customGames.length === 0 && !connected && !showOffline ? '⏳' : customGames.length})
          </h2>
          <button
            type="button"
            onClick={onOpenStudio}
            className="text-xs font-extrabold text-cyan-400 hover:underline"
          >
            + Đăng game mới
          </button>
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
          customGames.length === 0 && !connected && !showOffline && !query.trim() ? (
            <div className="glass-panel rounded-2xl p-6 text-center space-y-1.5">
              <p className="text-xs font-bold text-cyan-300 animate-pulse">
                ⏳ Đang đồng bộ kho game tự tạo từ máy chủ...
              </p>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl p-6 text-center space-y-2">
              <p className="text-sm text-slate-400">Chưa có game nào khớp tìm kiếm.</p>
              <button
                type="button"
                onClick={onOpenStudio}
                className="btn-3d px-4 py-2 rounded-xl bg-violet-600 text-xs font-extrabold text-white"
              >
                Mở Game Studio tạo ngay
              </button>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {filteredCustom.map((game) => {
              const saved = progress.games?.[game.id];
              return (
                <div
                  key={game.id}
                  className="glass-panel card-3d rounded-2xl p-3.5 flex flex-col justify-between gap-3"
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
                              <Map className="w-3 h-3 text-amber-400" /> Map 3D
                            </>
                          ) : game.type === 'url' ? (
                            <>
                              <Globe className="w-3 h-3 text-emerald-400" /> Web Game
                            </>
                          ) : (
                            <>
                              <Code2 className="w-3 h-3 text-cyan-400" /> HTML5 / 3D
                            </>
                          )}
                        </span>
                        {saved?.checkpoint && (
                          <span className="text-[10px] font-bold text-emerald-300">💾 Có bản lưu</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-extrabold text-sm text-white line-clamp-2 leading-snug">{game.title}</h3>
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
                      className="touch-btn btn-3d flex-1 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white text-xs font-black flex items-center justify-center gap-1"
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
                      className="touch-btn px-2.5 py-2 rounded-xl bg-slate-800/90 border border-slate-700 text-cyan-300 text-xs font-bold flex items-center gap-1"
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

      {showGuide && <QuickGuideModal onClose={() => setShowGuide(false)} />}
    </div>
  );
};
