import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Play,
  Server,
  Smartphone,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { CustomGame, PlayerProfile, ServerHealth } from '../types';
import { AVATAR_OPTIONS, getServerUrl, setServerUrl } from '../lib/config';
import { fetchHealth } from '../lib/api';

interface ProfileScreenProps {
  profile: PlayerProfile;
  connected: boolean;
  health: ServerHealth | null;
  customGames: CustomGame[];
  onUpdateProfile: (next: PlayerProfile) => void;
  onServerUrlChanged: (url: string) => void;
  onPlayGame: (game: CustomGame) => void;
  onEditGame: (game: CustomGame) => void;
  onDeleteGame: (id: string) => void;
  onNotify: (msg: string) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  connected,
  health,
  customGames,
  onUpdateProfile,
  onServerUrlChanged,
  onPlayGame,
  onEditGame,
  onDeleteGame,
  onNotify,
}) => {
  const [nameInput, setNameInput] = useState(profile.name);
  const [avatarInput, setAvatarInput] = useState(profile.avatar);
  const [serverInput, setServerInput] = useState(getServerUrl());
  const [testing, setTesting] = useState(false);

  const myGames = customGames.filter((g) => g.authorId === profile.id);

  const saveProfileForm = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (!clean) return;
    onUpdateProfile({ ...profile, name: clean.slice(0, 24), avatar: avatarInput });
    onNotify('Đã lưu hồ sơ người chơi!');
  };

  const applyServer = async (targetUrl?: string) => {
    const raw = targetUrl !== undefined ? targetUrl : serverInput;
    setTesting(true);
    try {
      const saved = setServerUrl(raw);
      setServerInput(saved);
      await fetchHealth(saved);
      onServerUrlChanged(saved);
      onNotify(`Kết nối thành công tới ${saved}`);
    } catch {
      const saved = setServerUrl(raw);
      setServerInput(saved);
      onServerUrlChanged(saved);
      onNotify('Đã lưu địa chỉ server, nhưng hiện chưa ping được.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="px-4 pt-3 pb-24 max-w-2xl mx-auto space-y-5">
      <h1 className="text-xl font-black text-white">Hồ Sơ & Cài Đặt Android</h1>

      {/* Profile Editor */}
      <form onSubmit={saveProfileForm} className="glass-panel rounded-3xl p-4 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500/30 to-violet-600/30 border border-cyan-400/40 flex items-center justify-center text-3xl">
            {avatarInput}
          </div>
          <div className="flex-1">
            <label className="text-[11px] font-bold text-slate-400">Tên hiển thị Online</label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              maxLength={24}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm font-bold text-white outline-none focus:border-cyan-500"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400">Chọn Avatar</div>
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
          <CheckCircle2 className="w-4 h-4" /> Lưu thay đổi hồ sơ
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
              connected
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {connected ? 'Đã kết nối' : 'Mất kết nối'}
          </span>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Khi cài file APK lên điện thoại Android thật, nhập địa chỉ IP LAN máy tính (cùng Wi-Fi) hoặc link Server Cloud để chơi Online Realtime.
        </p>

        <div className="flex gap-2">
          <input
            type="text"
            value={serverInput}
            onChange={(e) => setServerInput(e.target.value)}
            placeholder="http://192.168.1.10:4000"
            className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-cyan-300 outline-none focus:border-cyan-500"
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
            <b>Xuất file APK Android:</b> Dự án đã tích hợp sẵn Capacitor Android tại thư mục <code className="text-cyan-300">app/android</code>. Chỉ cần mở bằng Android Studio và chọn <b>Build → Build APK(s)</b>.
          </div>
        </div>
      </div>
    </div>
  );
};
