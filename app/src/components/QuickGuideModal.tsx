import React from 'react';
import { Cloud, Code2, Gamepad2, Globe, Smartphone, X } from 'lucide-react';
import { BUILTIN_GAMES } from '../lib/api';

interface QuickGuideModalProps {
  onClose: () => void;
}

export const QuickGuideModal: React.FC<QuickGuideModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/82 backdrop-blur-sm flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[84dvh] flex flex-col bg-[#11172A] border border-cyan-500/40 rounded-3xl p-4 sm:p-5 gap-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-white">Hướng Dẫn Nhanh PlayForge 3D</h2>
            <p className="text-[11px] text-cyan-300 font-bold">Tóm tắt tính năng & mẹo chơi mượt</p>
          </div>
          <button
            type="button"
            aria-label="Đóng hướng dẫn"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-800 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs text-slate-200 leading-relaxed overflow-y-auto pr-0.5 flex-1 min-h-0">
          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
            <div className="font-black text-cyan-300 flex items-center gap-1.5">
              <Gamepad2 className="w-4 h-4" /> {BUILTIN_GAMES.length} Game 3D WebGL + Kho Tự Tạo
            </div>
            <p className="text-slate-300">
              Chơi đơn có <b>Tạm dừng tự lưu</b>, hoặc bấm <b>Đấu Online</b> để mở phòng đua điểm 60 giây trực tiếp cùng bạn bè!
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
            <div className="font-black text-emerald-300 flex items-center gap-1.5">
              <Globe className="w-4 h-4" /> Chơi 4G / 5G / Wi-Fi & Ghép Nhanh
            </div>
            <p className="text-slate-300">
              Vào tab <b>Phòng Online</b> → bấm <b>Ghép Trận Nhanh</b>, gửi <b>biểu cảm trực tiếp (Emoji Reactions)</b> hoặc chia sẻ mã 4 ký tự / link mời <code>?joinRoom=CODE</code>.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
            <div className="font-black text-amber-300 flex items-center gap-1.5">
              <Cloud className="w-4 h-4" /> Lưu Tiến Trình & Sao Lưu JSON
            </div>
            <p className="text-slate-300">
              Đăng nhập Google / Gmail trong tab <b>Hồ Sơ</b> để đồng bộ tự động, hoặc dùng <b>Xuất / Nhập sao lưu JSON</b> khi chơi ngoại tuyến.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
            <div className="font-black text-violet-300 flex items-center gap-1.5">
              <Code2 className="w-4 h-4" /> PlayForge Game Studio SDK
            </div>
            <p className="text-[11px] font-mono text-slate-300">
              window.PlayForge.saveProgress(data, label)
              <br />
              window.PlayForge.loadProgress()
              <br />
              window.PlayForge.reportLiveScore(score)
              <br />
              window.PlayForge.submitScore(score)
              <br />
              window.PlayForge.getGameInfo()
            </p>
          </div>

          <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3 space-y-1">
            <div className="font-black text-sky-300 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4" /> Tối ưu Pin & Đồ Họa Android
            </div>
            <p className="text-slate-300">
              Trong tab <b>Hồ Sơ</b>, bạn có thể đổi 3 Theme màu sắc, chỉnh độ nét 3D (<b>1.0x Tiết kiệm pin</b> / <b>1.5x</b> / <b>2.0x</b>), bật/tắt <b>Nhạc nền & SFX độc lập</b>, và bấm <b>Tải file APK Android mới nhất</b>. Trên máy tính, nhấn phím <b>Esc</b> để đóng nhanh game đang chơi.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="btn-3d w-full py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm"
        >
          Đã hiểu, chơi ngay!
        </button>
      </div>
    </div>
  );
};
