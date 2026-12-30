import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  Edit3,
  History,
  Info,
  LogOut,
  Music,
  Palette,
  Play,
  Server,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AuthConfig,
  CustomGame,
  GameProgressEntry,
  PlayerProfile,
  ServerHealth,
  UserProgressStore,
} from '../types';
import { AVATAR_OPTIONS, getServerUrl, setServerUrl } from '../lib/config';
import {
  GRAPHICS_OPTIONS,
  THEME_OPTIONS,
  getGraphicsQuality,
  getTheme,
  setGraphicsQuality,
  setTheme,
  type AppTheme,
  type GraphicsQuality,
} from '../lib/theme';
import { fetchHealth } from '../lib/api';

interface ProfileScreenProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  authConfig: AuthConfig | null;
  progress: UserProgressStore;
  connected: boolean;
  health: ServerHealth | null;
  bgmEnabled: boolean;
  onToggleBgm: () => void;
  customGames: CustomGame[];
  onStartGoogleOAuth: () => void;
  onQuickGoogleSignIn: (email: string, name?: string) => Promise<void>;
  onSignOut: () => void;
  onUpdateProfile: (next: PlayerProfile) => void;
  onServerUrlChanged: (url: string) => void;
  onResumeSavedGame: (entry: GameProgressEntry) => void;
  onClearCheckpoint: (gameId: string) => void;
  onImportBackup?: (data: { profile?: Partial<PlayerProfile>; progress?: UserProgressStore }) => void;
  onPlayGame: (game: CustomGame) => void;
  onEditGame: (game: CustomGame) => void;
  onDeleteGame: (id: string) => void;
  onNotify: (msg: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  isSignedIn,
  authConfig,
  progress,
  connected,
  health,
  bgmEnabled,
  onToggleBgm,
  customGames,
  onStartGoogleOAuth,
  onQuickGoogleSignIn,
  onSignOut,
  onUpdateProfile,
  onServerUrlChanged,
  onResumeSavedGame,
  onClearCheckpoint,
  onImportBackup,
  onPlayGame,
  onEditGame,
  onDeleteGame,
  onNotify,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [avatarInput, setAvatarInput] = useState(profile.avatar);
  const [serverInput, setServerInput] = useState(getServerUrl());
  const [testing, setTesting] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [activeTheme, setActiveTheme] = useState<AppTheme>(() => getTheme());
  const [activeGfx, setActiveGfx] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    const measure = async () => {
      const start = performance.now();
      try {
        await fetchHealth(getServerUrl());
        if (alive) setPingMs(Math.round(performance.now() - start));
      } catch {
        if (alive) setPingMs(null);
      }
    };
    measure();
    return () => {
      alive = false;
    };
  }, [connected]);

  // Quick Gmail sync form (shown when GOOGLE_CLIENT_ID is not yet configured on server)
  const [showQuickForm, setShowQuickForm] = useState(false);
  const [showOAuthGuide, setShowOAuthGuide] = useState(false);
  const [showAllBadges, setShowAllBadges] = useState(true);
  const [savedFilter, setSavedFilter] = useState<'all' | 'active'>('all');
  const [gmailInput, setGmailInput] = useState('');
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    setNameInput(profile.name);
    setAvatarInput(profile.avatar);
  }, [profile.name, profile.avatar]);

  const myGames = customGames.filter((g) => g.authorId === profile.id);
  const savedGames = Object.values(progress.games || {}).sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
  );
  const activeSavedGames = savedGames.filter((g) => Boolean(g.checkpoint));
  const displayedSavedGames = savedFilter === 'active' ? activeSavedGames : savedGames;
  const computedTotalPlays = Math.max(
    profile.totalPlays || 0,
    progress.history?.length || 0,
    savedGames.reduce((sum, g) => sum + Math.max(1, g.playCount || 0), 0)
  );
  const computedTotalWins = Math.max(
    profile.totalWins || 0,
    savedGames.reduce((sum, g) => sum + (g.wins || 0), 0)
  );
  const xp = profile.xp || 0;
  const level = profile.level || Math.floor(xp / 250) + 1;
  const xpInLevel = xp % 250;
  const xpPct = Math.min(100, Math.round((xpInLevel / 250) * 100));

  const gm = progress.games || {};
  const badgeSet = new Set(profile.badges || []);
  const allBadgesCatalog = [
    { label: '🎮 Tân binh', hint: 'Mở PlayForge 3D', unlocked: true },
    { label: '🔥 Chiến binh năng nổ', hint: 'Chơi từ 3 lượt', unlocked: badgeSet.has('🔥 Chiến binh năng nổ') || computedTotalPlays >= 3 },
    { label: '🏆 Chiến thắng đầu tiên', hint: 'Thắng 1 trận bất kỳ', unlocked: badgeSet.has('🏆 Chiến thắng đầu tiên') || computedTotalWins >= 1 },
    { label: '⭕ Kỳ thủ Caro', hint: 'Thắng Cờ Caro 3D', unlocked: badgeSet.has('⭕ Kỳ thủ Caro') || (gm.caro?.wins || 0) >= 1 },
    { label: '🐍 Thợ săn Rắn Neon', hint: 'Rắn 3D ≥ 50 đ', unlocked: badgeSet.has('🐍 Thợ săn Rắn Neon') || (gm.snake?.bestScore || 0) >= 50 },
    { label: '🧠 Bộ não siêu tốc', hint: 'Đố vui 3D ≥ 1000 đ', unlocked: badgeSet.has('🧠 Bộ não siêu tốc') || (gm.quiz?.bestScore || 0) >= 1000 },
    { label: '🏎️ Tay đua Neon 3D', hint: 'Đua xe 3D ≥ 150 đ', unlocked: badgeSet.has('🏎️ Tay đua Neon 3D') || (gm.racing3d?.bestScore || 0) >= 150 },
    { label: '🧱 Kiến trúc sư 3D', hint: 'Xếp tháp 3D ≥ 100 đ', unlocked: badgeSet.has('🧱 Kiến trúc sư 3D') || (gm.stack3d?.bestScore || 0) >= 100 },
    { label: '🚀 Chiến binh Vũ trụ', hint: 'Bắn thiên thạch ≥ 150 đ', unlocked: badgeSet.has('🚀 Chiến binh Vũ trụ') || (gm.shooter3d?.bestScore || 0) >= 150 },
    { label: '🏓 Cao thủ Bóng Bàn 3D', hint: 'Bóng bàn 3D ≥ 120 đ', unlocked: badgeSet.has('🏓 Cao thủ Bóng Bàn 3D') || (gm.pong3d?.bestScore || 0) >= 120 },
    { label: '🧊 Siêu Trí Nhớ 3D', hint: 'Lật thẻ 3D ≥ 300 đ', unlocked: badgeSet.has('🧊 Siêu Trí Nhớ 3D') || (gm.memory3d?.bestScore || 0) >= 300 },
    { label: '🧩 Bậc Thầy Xếp Gạch 3D', hint: 'Xếp gạch 3D ≥ 300 đ', unlocked: badgeSet.has('🧩 Bậc Thầy Xếp Gạch 3D') || (gm.tetris3d?.bestScore || 0) >= 300 },
    { label: '⚽ Vua Phá Lưới 3D', hint: 'Sút phạt 3D ≥ 200 đ', unlocked: badgeSet.has('⚽ Vua Phá Lưới 3D') || (gm.penalty3d?.bestScore || 0) >= 200 },
    { label: '🎳 Vua Strike 3D', hint: 'Bowling 3D ≥ 300 đ', unlocked: badgeSet.has('🎳 Vua Strike 3D') || (gm.bowling3d?.bestScore || 0) >= 300 },
    { label: '🤖 Thợ Săn Robot 3D', hint: 'Đập robot 3D ≥ 240 đ', unlocked: badgeSet.has('🤖 Thợ Săn Robot 3D') || (gm.whack3d?.bestScore || 0) >= 240 },
    { label: '🏀 Vua Bóng Rổ 3D', hint: 'Bóng rổ 3D ≥ 250 đ', unlocked: badgeSet.has('🏀 Vua Bóng Rổ 3D') || (gm.basketball3d?.bestScore || 0) >= 250 },
    { label: '⚔️ Kiếm Sĩ 3D', hint: 'Chém quả 3D ≥ 250 đ', unlocked: badgeSet.has('⚔️ Kiếm Sĩ 3D') || (gm.fruitslice3d?.bestScore || 0) >= 250 },
    { label: '🦅 Phi Công Cừ Khôi 3D', hint: 'Bay cổng 3D ≥ 200 đ', unlocked: badgeSet.has('🦅 Phi Công Cừ Khôi 3D') || (gm.flappy3d?.bestScore || 0) >= 200 },
    { label: '🐸 Bậc Thầy Vượt Đường 3D', hint: 'Vượt đường 3D ≥ 200 đ', unlocked: badgeSet.has('🐸 Bậc Thầy Vượt Đường 3D') || (gm.crossy3d?.bestScore || 0) >= 200 },
    { label: '💣 Chuyên Gia Gỡ Mìn 3D', hint: 'Dò mìn 3D ≥ 200 đ', unlocked: badgeSet.has('💣 Chuyên Gia Gỡ Mìn 3D') || (gm.mine3d?.bestScore || 0) >= 200 },
    { label: '🎯 Xạ Thủ Siêu Hạng 3D', hint: 'Bắn bia 3D ≥ 300 đ', unlocked: badgeSet.has('🎯 Xạ Thủ Siêu Hạng 3D') || (gm.target3d?.bestScore || 0) >= 300 },
    { label: '🔢 Bậc Thầy 2048 3D', hint: '2048 3D ≥ 500 đ', unlocked: badgeSet.has('🔢 Bậc Thầy 2048 3D') || (gm.game2048?.bestScore || 0) >= 500 },
    { label: '⚡ Siêu Nhớ Chuỗi 3D', hint: 'Chuỗi ánh sáng ≥ 200 đ', unlocked: badgeSet.has('⚡ Siêu Nhớ Chuỗi 3D') || (gm.simon3d?.bestScore || 0) >= 200 },
    { label: '⛳ Tay Golf Siêu Hạng 3D', hint: 'Mini Golf 3D ≥ 300 đ', unlocked: badgeSet.has('⛳ Tay Golf Siêu Hạng 3D') || (gm.golf3d?.bestScore || 0) >= 300 },
    { label: '🎹 Nhạc Công Neon 3D', hint: 'Đàn Phím 3D ≥ 250 đ', unlocked: badgeSet.has('🎹 Nhạc Công Neon 3D') || (gm.piano3d?.bestScore || 0) >= 250 },
    { label: '🧱 Phá Gạch Thần Tốc 3D', hint: 'Đập Gạch 3D ≥ 300 đ', unlocked: badgeSet.has('🧱 Phá Gạch Thần Tốc 3D') || (gm.brick3d?.bestScore || 0) >= 300 },
    { label: '🧩 Cao Thủ Trượt Số 3D', hint: 'Trượt Số 3D ≥ 250 đ', unlocked: badgeSet.has('🧩 Cao Thủ Trượt Số 3D') || (gm.slide3d?.bestScore || 0) >= 250 },
    { label: '🦘 Vua Nhảy Cao 3D', hint: 'Nhảy Đệm 3D ≥ 250 đ', unlocked: badgeSet.has('🦘 Vua Nhảy Cao 3D') || (gm.doodle3d?.bestScore || 0) >= 250 },
    { label: '💎 Bậc Thầy Kim Cương 3D', hint: 'Kim Cương 3D ≥ 300 đ', unlocked: badgeSet.has('💎 Bậc Thầy Kim Cương 3D') || (gm.match3d?.bestScore || 0) >= 300 },
    { label: '🛡️ Chỉ Huy Xe Tăng 3D', hint: 'Xe Tăng 3D ≥ 250 đ', unlocked: badgeSet.has('🛡️ Chỉ Huy Xe Tăng 3D') || (gm.tank3d?.bestScore || 0) >= 250 },
    { label: '🌀 Bậc Thầy Bi Lăn 3D', hint: 'Bi Lăn 3D ≥ 300 đ', unlocked: badgeSet.has('🌀 Bậc Thầy Bi Lăn 3D') || (gm.mazeball3d?.bestScore || 0) >= 300 },
    { label: '🎱 Cơ Thủ Neon 3D', hint: 'Bi-a 3D ≥ 300 đ', unlocked: badgeSet.has('🎱 Cơ Thủ Neon 3D') || (gm.pool3d?.bestScore || 0) >= 300 },
    { label: '🏃 Thần Tốc Runner 3D', hint: 'Runner 3D ≥ 250 đ', unlocked: badgeSet.has('🏃 Thần Tốc Runner 3D') || (gm.runner3d?.bestScore || 0) >= 250 },
    { label: '🏹 Thần Tiễn Bắn Cung 3D', hint: 'Bắn Cung 3D ≥ 350 đ', unlocked: badgeSet.has('🏹 Thần Tiễn Bắn Cung 3D') || (gm.archery3d?.bestScore || 0) >= 350 },
    { label: '🧪 Bậc Thầy Phân Loại 3D', hint: 'Phân Loại 3D ≥ 250 đ', unlocked: badgeSet.has('🧪 Bậc Thầy Phân Loại 3D') || (gm.sort3d?.bestScore || 0) >= 250 },
    { label: '✈️ Lá Chắn Bầu Trời 3D', hint: 'Phòng Không 3D ≥ 300 đ', unlocked: badgeSet.has('✈️ Lá Chắn Bầu Trời 3D') || (gm.defense3d?.bestScore || 0) >= 300 },
    { label: '⚫ Kỳ Thủ Cờ Lật 3D', hint: 'Cờ Lật 3D ≥ 300 đ', unlocked: badgeSet.has('⚫ Kỳ Thủ Cờ Lật 3D') || (gm.reversi3d?.bestScore || 0) >= 300 },
    { label: '🏒 Vua Khúc Côn Cầu 3D', hint: 'Khúc Côn Cầu 3D ≥ 240 đ', unlocked: badgeSet.has('🏒 Vua Khúc Côn Cầu 3D') || (gm.hockey3d?.bestScore || 0) >= 240 },
    { label: '🔴 Bậc Thầy Nối 4 3D', hint: 'Cờ Nối 4 3D ≥ 280 đ', unlocked: badgeSet.has('🔴 Bậc Thầy Nối 4 3D') || (gm.connect4_3d?.bestScore || 0) >= 280 },
    { label: '🕹️ Cao Thủ Pinball 3D', hint: 'Pinball 3D ≥ 300 đ', unlocked: badgeSet.has('🕹️ Cao Thủ Pinball 3D') || (gm.pinball3d?.bestScore || 0) >= 300 },
    { label: '💡 Bậc Thầy Ma Trận 3D', hint: 'Tắt Đèn 3D ≥ 260 đ', unlocked: badgeSet.has('💡 Bậc Thầy Ma Trận 3D') || (gm.lights3d?.bestScore || 0) >= 260 },
    { label: '🔷 Kiến Tạo Khối 3D', hint: 'Xếp Khối 3D ≥ 300 đ', unlocked: badgeSet.has('🔷 Kiến Tạo Khối 3D') || (gm.blockfit3d?.bestScore || 0) >= 300 },
    { label: '🥌 Cao Thủ Đẩy Đá 3D', hint: 'Đẩy Đá Băng 3D ≥ 300 đ', unlocked: badgeSet.has('🥌 Cao Thủ Đẩy Đá 3D') || (gm.curling3d?.bestScore || 0) >= 300 },
    { label: '🚁 Phi Công Hầm Neon 3D', hint: 'Trực Thăng 3D ≥ 260 đ', unlocked: badgeSet.has('🚁 Phi Công Hầm Neon 3D') || (gm.heli3d?.bestScore || 0) >= 260 },
    { label: '♟️ Kiện Tướng Cờ Đam 3D', hint: 'Cờ Đam 3D ≥ 280 đ', unlocked: badgeSet.has('♟️ Kiện Tướng Cờ Đam 3D') || (gm.checkers3d?.bestScore || 0) >= 280 },
    { label: '🗼 Trí Tuệ Tháp Hà Nội 3D', hint: 'Tháp Hà Nội 3D ≥ 260 đ', unlocked: badgeSet.has('🗼 Trí Tuệ Tháp Hà Nội 3D') || (gm.tower3d?.bestScore || 0) >= 260 },
    { label: '☄️ Kẻ Sống Sót Thiên Thạch 3D', hint: 'Mưa Thiên Thạch 3D ≥ 260 đ', unlocked: badgeSet.has('☄️ Kẻ Sống Sót Thiên Thạch 3D') || (gm.meteor3d?.bestScore || 0) >= 260 },
    { label: '🗡️ Thần Phi Dao 3D', hint: 'Phi Dao 3D ≥ 280 đ', unlocked: badgeSet.has('🗡️ Thần Phi Dao 3D') || (gm.knife3d?.bestScore || 0) >= 280 },
    { label: '🔧 Kỹ Sư Mạch Neon 3D', hint: 'Xoay Ống 3D ≥ 260 đ', unlocked: badgeSet.has('🔧 Kỹ Sư Mạch Neon 3D') || (gm.pipes3d?.bestScore || 0) >= 260 },
    { label: '🎯 Cao Thủ Phi Tiêu 3D', hint: 'Phi Tiêu 3D ≥ 350 đ', unlocked: badgeSet.has('🎯 Cao Thủ Phi Tiêu 3D') || (gm.dart3d?.bestScore || 0) >= 350 },
    { label: '🔢 Bậc Thầy Sudoku 3D', hint: 'Sudoku 6×6 3D ≥ 260 đ', unlocked: badgeSet.has('🔢 Bậc Thầy Sudoku 3D') || (gm.sudoku3d?.bestScore || 0) >= 260 },
    { label: '🌈 Bậc Thầy Lấp Màu 3D', hint: 'Lấp Màu 3D ≥ 260 đ', unlocked: badgeSet.has('🌈 Bậc Thầy Lấp Màu 3D') || (gm.flood3d?.bestScore || 0) >= 260 },
    { label: '🪐 Vệ Tinh Quỹ Đạo 3D', hint: 'Quỹ Đạo 3D ≥ 280 đ', unlocked: badgeSet.has('🪐 Vệ Tinh Quỹ Đạo 3D') || (gm.orbit3d?.bestScore || 0) >= 280 },
    { label: '🛠️ Nhà sáng tạo Game', hint: 'Đăng 1 game tự tạo', unlocked: badgeSet.has('🛠️ Nhà sáng tạo Game') || myGames.length > 0 },
  ];
  const unlockedBadgesCount = allBadgesCatalog.filter((b) => b.unlocked).length;

  const saveProfileForm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) return;
    onUpdateProfile({ ...profile, name: clean.slice(0, 28), avatar: avatarInput });
    onNotify('Đã lưu hồ sơ người chơi!');
  };

  const handleGoogleButtonClick = () => {
    if (authConfig?.configured) {
      onStartGoogleOAuth();
    } else {
      setShowQuickForm(true);
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = gmailInput.trim();
    if (!email) {
      onNotify('Vui lòng nhập địa chỉ Gmail của bạn.');
      return;
    }
    setSigningIn(true);
    try {
      await onQuickGoogleSignIn(email, profile.name);
      setGmailInput('');
      setShowQuickForm(false);
    } finally {
      setSigningIn(false);
    }
  };

  const applyServer = async (targetUrl?: string) => {
    const raw = targetUrl !== undefined ? targetUrl : serverInput;
    setTesting(true);
    try {
      const saved = setServerUrl(raw);
      setServerInput(saved);
      const t0 = performance.now();
      await fetchHealth(saved);
      const ms = Math.round(performance.now() - t0);
      setPingMs(ms);
      onServerUrlChanged(saved);
      onNotify(`Kết nối thành công tới ${saved} (${ms} ms)`);
    } catch {
      const saved = setServerUrl(raw);
      setServerInput(saved);
      setPingMs(null);
      onServerUrlChanged(saved);
      onNotify('Đã lưu địa chỉ server, nhưng hiện chưa ping được.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="px-4 pt-3 pb-32 max-w-2xl mx-auto space-y-5">
      <h1 className="text-xl font-black text-white">Tài Khoản Google & Lưu Tiến Trình</h1>

      {/* Google Sign-In / Signed-In Cloud Account Card */}
      <div className="glass-panel rounded-3xl p-4 border-cyan-500/35 space-y-4">
        {isSignedIn ? (
          <>
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {profile.picture ? (
                    <img
                      src={profile.picture}
                      alt={profile.name}
                      className="w-12 h-12 rounded-2xl border-2 border-cyan-400/60 object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/30 to-violet-600/30 border border-cyan-400/50 flex items-center justify-center text-2xl shrink-0">
                      {profile.avatar}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h2 className="text-sm font-black text-white truncate">{profile.name}</h2>
                      <span className="px-2 py-0.5 rounded-full bg-violet-500/25 border border-violet-400/40 text-[10px] font-black text-violet-200 shrink-0">
                        Lv.{level}
                      </span>
                    </div>
                    <div className="text-xs text-cyan-300 truncate">{profile.email}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-2.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] font-bold flex items-center gap-1 shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" /> Đăng xuất
                </button>
              </div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 px-2.5 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                <Cloud className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {profile.provider === 'google'
                    ? 'Đã xác thực Google OAuth • Tự động lưu tiến trình'
                    : 'Đồng bộ tài khoản Gmail • Tự động lưu tiến trình'}
                </span>
              </div>
            </div>

            {/* Level & XP Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-bold">
                <span className="text-slate-300">Kinh nghiệm (XP)</span>
                <span className="text-cyan-300">
                  {xpInLevel} / 250 XP (Tổng {xp} XP)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-lg font-black text-white">{savedGames.length}</div>
                <div className="text-[10px] text-slate-400 font-bold">Game đã lưu</div>
              </div>
              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-lg font-black text-cyan-400">{computedTotalPlays}</div>
                <div className="text-[10px] text-slate-400 font-bold">Lượt chơi</div>
              </div>
              <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-2.5">
                <div className="text-lg font-black text-amber-400">{computedTotalWins}</div>
                <div className="text-[10px] text-slate-400 font-bold">Chiến thắng</div>
              </div>
            </div>

            {/* Badges */}
            {profile.badges && profile.badges.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-amber-400" /> Danh hiệu đã mở khóa
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {profile.badges.map((b) => (
                    <span
                      key={b}
                      className="px-2.5 py-1 rounded-full bg-slate-900 border border-amber-400/30 text-[11px] font-bold text-amber-200"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                <Cloud className="w-6 h-6 text-cyan-400" />
              </div>
              <div>
                <h2 className="text-sm font-black text-white">Đăng nhập bằng Google để lưu quá trình chơi</h2>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Tự động đồng bộ bàn cờ Caro đang đánh, tiến trình Quiz, vị trí Map, điểm kỷ lục, XP & danh hiệu giữa điện thoại Android và máy tính!
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleGoogleButtonClick}
              className="touch-btn w-full py-3 px-4 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-black text-sm flex items-center justify-center gap-2.5 shadow-lg active:scale-[0.98]"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
                <path fill="#FBBC05" d="M5.3 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.3C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l4-3.1z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l4 3.1c.9-2.9 3.6-5 6.7-5z" />
              </svg>
              Tiếp tục với Google
            </button>

            {/* Quick Gmail Sync when Google OAuth Client ID is not yet set on server */}
            {showQuickForm && !authConfig?.configured && (
              <div className="rounded-2xl bg-slate-950/90 border border-cyan-500/30 p-3.5 space-y-3">
                <div className="text-xs text-cyan-200 font-bold">
                  Server chưa gắn Google OAuth Client ID — Bạn có thể đồng bộ ngay bằng Gmail hoặc xem hướng dẫn gắn Google OAuth thật bên dưới:
                </div>
                <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    required
                    value={gmailInput}
                    onChange={(e) => setGmailInput(e.target.value)}
                    placeholder="Nhập Gmail của bạn (vd: ten@gmail.com)"
                    className="min-w-0 flex-1 px-3 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    disabled={signingIn}
                    className="px-4 py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs shrink-0"
                  >
                    {signingIn ? '...' : 'Đồng bộ ngay'}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setShowOAuthGuide((v) => !v)}
                  className="text-[11px] font-bold text-violet-300 flex items-center gap-1 hover:underline"
                >
                  <Info className="w-3.5 h-3.5" />
                  {showOAuthGuide ? 'Ẩn hướng dẫn Google OAuth thật' : 'Hướng dẫn bật Google OAuth 2.0 chính thức (2 phút)'}
                </button>

                {showOAuthGuide && (
                  <div className="text-[11px] text-slate-300 bg-slate-900/90 rounded-xl p-3 space-y-1.5 leading-relaxed border border-slate-800">
                    <div>1. Mở Google Cloud Console → <b>APIs & Services → Credentials → Create OAuth Client ID (Web)</b>.</div>
                    <div>
                      2. Thêm Authorized Redirect URI:{' '}
                      <code className="text-cyan-300 break-all">
                        {authConfig?.redirectUri || `${getServerUrl()}/api/auth/google/callback`}
                      </code>
                    </div>
                    <div>
                      3. Dán <code className="text-cyan-300">GOOGLE_CLIENT_ID</code> và{' '}
                      <code className="text-cyan-300">GOOGLE_CLIENT_SECRET</code> vào file{' '}
                      <code className="text-emerald-300">server/.env</code> rồi khởi động lại server!
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Achievements / Badges Gallery */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <button
          type="button"
          onClick={() => setShowAllBadges((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-400" /> Bộ Sưu Tập Danh Hiệu ({unlockedBadgesCount}/{allBadgesCatalog.length})
          </h2>
          {showAllBadges ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showAllBadges && (
          <div className="grid grid-cols-2 gap-2">
            {allBadgesCatalog.map((b) => (
              <div
                key={b.label}
                className={`rounded-2xl p-2.5 border ${
                  b.unlocked
                    ? 'bg-amber-500/10 border-amber-400/45'
                    : 'bg-slate-950/60 border-slate-800/80 opacity-65'
                }`}
              >
                <div className="text-[11px] font-black text-white leading-tight">
                  {b.label}
                </div>
                <div className={`text-[10px] mt-0.5 leading-tight ${b.unlocked ? 'text-emerald-300 font-bold' : 'text-slate-400'}`}>
                  {b.unlocked ? '✅ Đã mở khóa' : `🔒 ${b.hint}`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Saved Progress & Resume Checkpoints */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <History className="w-4 h-4 text-emerald-400" /> Quá Trình Chơi Đã Lưu ({savedGames.length})
          </h2>
          <span className="text-[10px] font-bold text-slate-400">
            {isSignedIn ? '☁️ Đã đồng bộ Cloud' : '📱 Lưu trên máy'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              try {
                const payload = {
                  version: 1,
                  exportedAt: new Date().toISOString(),
                  profile,
                  progress,
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                const day = new Date().toISOString().slice(0, 10);
                a.href = url;
                a.download = `playforge-backup-${day}.json`;
                a.click();
                URL.revokeObjectURL(url);
                onNotify('💾 Đã xuất file sao lưu JSON thành công!');
              } catch {
                onNotify('Không thể xuất file sao lưu.');
              }
            }}
            className="touch-btn py-2 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 text-[11px] font-bold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Xuất sao lưu
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="touch-btn py-2 rounded-xl bg-slate-900 border border-violet-500/35 text-violet-200 text-[11px] font-bold flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Nhập sao lưu
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                try {
                  const parsed = JSON.parse(String(reader.result || '{}'));
                  if (!parsed?.progress?.games || typeof parsed.progress.games !== 'object') {
                    onNotify('File sao lưu không hợp lệ.');
                    return;
                  }
                  onImportBackup?.({ profile: parsed.profile, progress: parsed.progress });
                } catch {
                  onNotify('Không đọc được file sao lưu JSON.');
                }
              };
              reader.readAsText(file);
              e.target.value = '';
            }}
          />
        </div>

        {savedGames.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSavedFilter('all')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                savedFilter === 'all'
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              Tất cả ({savedGames.length})
            </button>
            <button
              type="button"
              onClick={() => setSavedFilter('active')}
              className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                savedFilter === 'active'
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              Đang chơi dở ({activeSavedGames.length})
            </button>
          </div>
        )}

        {displayedSavedGames.length === 0 ? (
          <p className="text-xs text-slate-400">
            {savedFilter === 'active'
              ? 'Hiện chưa có ván nào tạm dừng dở. Khi chơi game 3D, bấm Tạm dừng để lưu vị trí tại đây!'
              : 'Chưa có tiến trình nào được lưu. Khi bạn đánh Cờ Caro, chơi Rắn, trả lời Đố Vui hoặc đi Map tự tạo, tiến trình sẽ tự động lưu lại tại đây!'}
          </p>
        ) : (
          <div className="space-y-2">
            {displayedSavedGames.map((entry) => (
              <div
                key={entry.gameId}
                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-900/90 border border-slate-800"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="text-2xl shrink-0">{entry.gameIcon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-white truncate flex items-center gap-1.5">
                      <span className="truncate">{entry.gameTitle}</span>
                      {entry.completed && (
                        <span className="text-[10px] text-emerald-400 font-bold shrink-0">✅ Đã thắng</span>
                      )}
                    </div>
                    <div className="text-[11px] text-cyan-300 truncate">
                      {entry.checkpoint
                        ? `💾 ${entry.checkpointLabel || 'Có ván chơi dở'}`
                        : `🏆 Kỷ lục: ${entry.bestScore} đ • ${entry.playCount || 1} lượt`}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResumeSavedGame(entry)}
                    className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-black flex items-center gap-1"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    {entry.checkpoint ? 'Tiếp tục' : 'Chơi'}
                  </button>
                  {entry.checkpoint && (
                    <button
                      type="button"
                      onClick={() => onClearCheckpoint(entry.gameId)}
                      title="Xóa bản lưu dở"
                      className="p-1.5 rounded-xl bg-rose-500/15 text-rose-300"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent History */}
        {progress.history && progress.history.length > 0 && (
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="text-[11px] font-bold text-slate-400">Lịch sử chơi gần đây</div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {progress.history.slice(0, 10).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-xl bg-slate-950/70"
                >
                  <span className="truncate text-slate-200 font-semibold">
                    {h.gameIcon} {h.gameTitle} • <span className="text-slate-400">{h.result}</span>
                  </span>
                  <span className="font-black text-cyan-400 shrink-0 ml-2">{h.score} đ</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Theme Skins & 3D Graphics Quality */}
      <div className="glass-panel rounded-3xl p-4 space-y-4">
        <div className="space-y-2.5">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-cyan-400" /> Giao Diện, Âm Thanh & Đồ Họa 3D
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {THEME_OPTIONS.map((t) => {
              const selected = activeTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTheme(t.id);
                    setActiveTheme(t.id);
                    onNotify(`🎨 Đã đổi giao diện sang ${t.name}!`);
                  }}
                  className={`touch-btn p-2 rounded-2xl border text-left transition ${
                    selected
                      ? 'bg-slate-800/90 border-cyan-400 ring-1 ring-cyan-400/40'
                      : 'bg-slate-950/70 border-slate-800'
                  }`}
                >
                  <div className="flex gap-1 mb-1.5">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="w-3.5 h-3.5 rounded-full border border-white/25"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <div className="text-[10px] sm:text-[11px] font-black text-white leading-tight">{t.name}</div>
                  <div className="text-[9px] text-slate-400 leading-tight mt-0.5 line-clamp-2">{t.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Chất lượng kết xuất 3D WebGL
          </div>
          <div className="grid grid-cols-3 gap-2">
            {GRAPHICS_OPTIONS.map((opt) => {
              const selected = activeGfx === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setGraphicsQuality(opt.id);
                    setActiveGfx(opt.id);
                    onNotify(`⚡ Đã đặt đồ họa 3D: ${opt.name} (${opt.ratioLabel})`);
                  }}
                  className={`touch-btn p-2 rounded-xl border text-center transition ${
                    selected
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-slate-950/70 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="text-[11px] font-black">{opt.name}</div>
                  <div className="text-[10px] font-bold text-amber-300">{opt.ratioLabel}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
          <div className="flex items-center gap-2">
            <Music className={`w-4 h-4 ${bgmEnabled ? 'text-violet-300' : 'text-slate-400'}`} />
            <div>
              <div className="text-[11px] font-bold text-white">Nhạc nền Synthwave 3D</div>
              <div className="text-[10px] text-slate-400">Âm thanh nhẹ nhàng không tốn dung lượng 4G</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleBgm}
            className={`touch-btn px-3 py-1.5 rounded-xl text-[11px] font-black border shrink-0 ${
              bgmEnabled
                ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            {bgmEnabled ? '🎵 Đang bật' : 'Tắt'}
          </button>
        </div>
      </div>

      {/* Profile Editor */}
      <form onSubmit={saveProfileForm} className="glass-panel rounded-3xl p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/30 to-violet-600/30 border border-cyan-400/40 flex items-center justify-center text-2xl">
            {avatarInput}
          </div>
          <div className="flex-1">
            <label className="text-[11px] font-bold text-slate-400">Tên hiển thị trong phòng</label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={28}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400">Chọn Biểu tượng Avatar</div>
          <div className="grid grid-cols-6 gap-2">
            {AVATAR_OPTIONS.map((emo) => (
              <button
                key={emo}
                type="button"
                onClick={() => setAvatarInput(emo)}
                className={`h-10 rounded-xl text-xl flex items-center justify-center border transition ${
                  avatarInput === emo
                    ? 'bg-cyan-500/25 border-cyan-400 scale-105'
                    : 'bg-slate-900 border-slate-800'
                }`}
              >
                {emo}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
        >
          <CheckCircle2 className="w-4 h-4" /> Lưu hồ sơ hiển thị
        </button>
      </form>

      {/* My Created Games */}
      <div className="glass-panel rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-white">Game Tự Tạo Của Bạn ({myGames.length})</h2>
        </div>

        {myGames.length === 0 ? (
          <p className="text-xs text-slate-400">
            Bạn chưa đăng game nào. Mở tab <b className="text-cyan-300">Tạo Game</b> để vẽ Map hoặc viết HTML5/nhúng link ngay!
          </p>
        ) : (
          <div className="space-y-2">
            {myGames.map((g) => (
              <div
                key={g.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl">{g.icon}</span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">{g.title}</div>
                    <div className="text-[10px] text-slate-400">
                      ▶ {g.plays || 0} lượt chơi • ♥ {g.likes || 0}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayGame(g)}
                    className="p-2 rounded-lg bg-cyan-500/20 text-cyan-300"
                    title="Chơi"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditGame(g)}
                    className="p-2 rounded-lg bg-violet-500/20 text-violet-300"
                    title="Sửa trong Studio"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteGame(g.id)}
                    className="p-2 rounded-lg bg-rose-500/20 text-rose-300"
                    title="Xóa"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Android Online Server Config */}
      <div className="glass-panel rounded-3xl p-4 space-y-3 border-cyan-500/25">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Server className="w-4 h-4 text-cyan-400" /> Máy Chủ Online (Android / LAN)
          </h2>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
              connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {connected ? (pingMs !== null ? `Online • ${pingMs}ms` : 'Đã kết nối') : 'Mất kết nối'}
          </span>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Khi cài file APK lên điện thoại Android thật, nhập địa chỉ IP LAN máy tính (cùng Wi-Fi) hoặc link Server Cloud để đồng bộ Google & chơi Online Realtime.
        </p>

        <div className="flex gap-2">
          <input
            type="text"
            value={serverInput}
            onChange={(e) => setServerInput(e.target.value)}
            placeholder="http://192.168.1.10:4000"
            className="min-w-0 flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-300 outline-none focus:border-cyan-500"
          />
          <button
            type="button"
            disabled={testing}
            onClick={() => applyServer()}
            className="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-black shrink-0"
          >
            {testing ? '...' : 'Kết nối'}
          </button>
        </div>

        {health?.publicUrl && (
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/35 p-3 space-y-2">
            <div className="text-[11px] font-black text-emerald-300">
              🌐 Link chơi 4G / 5G / Wi-Fi bất kỳ đâu (HTTPS):
            </div>
            <div className="flex flex-col gap-2">
              <code
                title={health.publicUrl}
                className="w-full overflow-x-auto whitespace-nowrap no-scrollbar select-all block text-[10px] sm:text-[11px] font-mono text-white bg-slate-950/80 px-2.5 py-2 rounded-lg"
              >
                {health.publicUrl}
              </code>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(health.publicUrl!).catch(() => {});
                    onNotify('Đã sao chép link 4G/Wi-Fi!');
                  }}
                  className="py-2 rounded-lg bg-slate-800 text-[11px] font-bold text-cyan-300"
                >
                  Sao chép Link
                </button>
                <button
                  type="button"
                  onClick={() => applyServer(health.publicUrl!)}
                  className="py-2 rounded-lg bg-emerald-500 text-slate-950 text-[11px] font-black"
                >
                  Kết nối 4G/Wi-Fi
                </button>
              </div>
            </div>
          </div>
        )}

        {health?.lanUrls && health.lanUrls.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-slate-400">Địa chỉ LAN phát hiện từ Server:</div>
            <div className="flex flex-wrap gap-1.5">
              {health.lanUrls.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => applyServer(url)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-cyan-500/30 text-[11px] font-mono text-cyan-300"
                >
                  {url}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl bg-slate-950/75 border border-slate-800 p-3 flex items-start gap-2.5">
          <Smartphone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-[11px] text-slate-300 leading-relaxed">
            <b>Google Sign-In trên APK Android:</b> Đã cấu hình Deep Link{' '}
            <code className="text-cyan-300">com.playforge.arcade://auth/callback</code> và mở Chrome Custom Tab tự động quay lại app sau khi đăng nhập.
          </div>
        </div>

        <a
          href="https://github.com/hungktkthd/playforge-android/releases/download/latest/PlayForge-Android.apk"
          target="_blank"
          rel="noopener noreferrer"
          className="touch-btn btn-3d w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg"
        >
          <Download className="w-4 h-4" /> 📲 Tải file APK Android mới nhất
        </a>
      </div>
    </div>
  );
};
