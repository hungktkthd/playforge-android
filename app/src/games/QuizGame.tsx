import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RotateCcw, Trophy, XCircle } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { PlayerProfile, RoomFull } from '../types';
import { triggerHaptic } from '../lib/config';

interface QuizGameProps {
  profile: PlayerProfile;
  socket: Socket;
  room?: RoomFull | null;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { completed?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onRematch?: () => void;
}

const SOLO_QUESTIONS = [
  {
    id: 'sq1',
    category: 'Game',
    question: 'Trong cờ Caro chuẩn, bạn cần nối thẳng bao nhiêu quân để chiến thắng?',
    options: ['3 quân', '4 quân', '5 quân', '6 quân'],
    answer: 2,
  },
  {
    id: 'sq2',
    category: 'Công nghệ',
    question: 'Đuôi tệp cài đặt chuẩn của ứng dụng Android là gì?',
    options: ['.IPA', '.APK', '.MSI', '.DEB'],
    answer: 1,
  },
  {
    id: 'sq3',
    category: 'Web & Game',
    question: 'Giao thức nào giúp đồng bộ dữ liệu hai chiều thời gian thực trong game Online?',
    options: ['WebSocket', 'FTP', 'POP3', 'DNS'],
    answer: 0,
  },
  {
    id: 'sq4',
    category: 'Khoa học',
    question: 'Hành tinh nào lớn nhất trong Hệ Mặt Trời?',
    options: ['Sao Hỏa', 'Sao Kim', 'Sao Mộc', 'Sao Thổ'],
    answer: 2,
  },
  {
    id: 'sq5',
    category: 'Địa lý',
    question: 'Nóc nhà Đông Dương — đỉnh núi cao nhất Việt Nam là đỉnh nào?',
    options: ['Fansipan', 'Langbiang', 'Bà Đen', 'Bạch Mã'],
    answer: 0,
  },
  {
    id: 'sq6',
    category: 'Game',
    question: 'Thẻ HTML5 nào dùng để vẽ đồ họa 2D/3D trực tiếp cho mini-game?',
    options: ['<table>', '<canvas>', '<aside>', '<nav>'],
    answer: 1,
  },
];

export const QuizGame: React.FC<QuizGameProps> = ({
  profile,
  socket,
  room,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onRematch,
}) => {
  const isOnline = Boolean(room && room.gameState?.type === 'quiz');
  const gs = isOnline ? room!.gameState : null;

  // Online local UI state
  const [selectedOnline, setSelectedOnline] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());

  const hasSaved = Boolean(
    !isOnline &&
      savedCheckpoint &&
      typeof savedCheckpoint.idx === 'number' &&
      savedCheckpoint.idx > 0 &&
      savedCheckpoint.idx < SOLO_QUESTIONS.length
  );

  // Solo mode state
  const [soloIdx, setSoloIdx] = useState<number>(() => (hasSaved ? savedCheckpoint.idx : 0));
  const [soloScore, setSoloScore] = useState<number>(() =>
    hasSaved ? Number(savedCheckpoint.score || 0) : 0
  );
  const [soloPick, setSoloPick] = useState<number | null>(null);
  const [soloDone, setSoloDone] = useState(false);
  const [soloTimeLeft, setSoloTimeLeft] = useState(12);

  useEffect(() => {
    setSelectedOnline(null);
  }, [gs?.currentIndex]);

  useEffect(() => {
    if (!isOnline) return;
    const t = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(t);
  }, [isOnline]);

  // Solo countdown timer
  useEffect(() => {
    if (isOnline || soloDone || soloPick !== null) return;
    if (soloTimeLeft <= 0) {
      setSoloPick(-1);
      setTimeout(() => advanceSolo(), 1200);
      return;
    }
    const id = setTimeout(() => setSoloTimeLeft((t) => Math.max(0, +(t - 0.1).toFixed(1))), 100);
    return () => clearTimeout(id);
  }, [isOnline, soloDone, soloPick, soloTimeLeft]);

  const advanceSolo = () => {
    if (soloIdx + 1 >= SOLO_QUESTIONS.length) {
      setSoloDone(true);
      onSaveCheckpoint?.(null, '', { completed: true, score: soloScore });
      if (soloScore > 0) onSubmitScore?.(soloScore);
    } else {
      const nextIdx = soloIdx + 1;
      setSoloIdx(nextIdx);
      setSoloPick(null);
      setSoloTimeLeft(12);
      onSaveCheckpoint?.(
        { idx: nextIdx, score: soloScore },
        `Đang ở Câu ${nextIdx + 1}/${SOLO_QUESTIONS.length} • ${soloScore} đ`
      );
    }
  };

  const pickSoloOption = (idx: number) => {
    if (soloPick !== null) return;
    triggerHaptic('light');
    setSoloPick(idx);
    const q = SOLO_QUESTIONS[soloIdx];
    let nextScore = soloScore;
    if (idx === q.answer) {
      const gained = Math.round(500 + (soloTimeLeft / 12) * 500);
      nextScore = soloScore + gained;
      setSoloScore(nextScore);
      triggerHaptic('medium');
    }
    setTimeout(() => {
      if (soloIdx + 1 >= SOLO_QUESTIONS.length) {
        setSoloDone(true);
        onSaveCheckpoint?.(null, '', { completed: true, score: nextScore });
        if (nextScore > 0) onSubmitScore?.(nextScore);
      } else {
        const nextIdx = soloIdx + 1;
        setSoloIdx(nextIdx);
        setSoloPick(null);
        setSoloTimeLeft(12);
        onSaveCheckpoint?.(
          { idx: nextIdx, score: nextScore },
          `Đang ở Câu ${nextIdx + 1}/${SOLO_QUESTIONS.length} • ${nextScore} đ`
        );
      }
    }, 1100);
  };

  const resetSolo = () => {
    setSoloIdx(0);
    setSoloScore(0);
    setSoloPick(null);
    setSoloDone(false);
    setSoloTimeLeft(12);
    onSaveCheckpoint?.(null, '');
  };

  if (isOnline) {
    const ranked = room!.players
      .map((p) => ({ ...p, score: gs.scores?.[p.id] || 0 }))
      .sort((a, b) => b.score - a.score);

    if (gs.phase === 'finished') {
      return (
        <div className="flex flex-col items-center justify-center h-full px-4 py-6 gap-5">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
            <Trophy className="w-9 h-9 text-amber-400" />
          </div>
          <div className="text-center">
            <h2 className="text-2xl font-black text-white">KẾT QUẢ QUIZ ARENA</h2>
            {gs.winner && (
              <p className="text-cyan-300 font-bold mt-1">
                Quán quân: {gs.winner.avatar} {gs.winner.name} ({gs.winner.score} điểm)
              </p>
            )}
          </div>
          <div className="w-full max-w-md space-y-2">
            {ranked.map((p, i) => (
              <div
                key={p.id}
                className="glass-panel rounded-xl px-4 py-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="text-sm font-black text-amber-400 w-5">#{i + 1}</span>
                  <span className="text-xl">{p.avatar}</span>
                  <span className="font-bold text-sm">{p.name}</span>
                </div>
                <span className="font-black text-cyan-400">{p.score} đ</span>
              </div>
            ))}
          </div>
          {room!.hostId === socket.id && (
            <button
              type="button"
              onClick={onRematch}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-violet-500 to-cyan-500 font-extrabold text-white flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Chơi ván mới
            </button>
          )}
        </div>
      );
    }

    const q = gs.question;
    const totalMs = gs.phase === 'reveal' ? 3500 : 14000;
    const leftMs = Math.max(0, (gs.endsAt || now) - now);
    const pct = Math.min(100, (leftMs / totalMs) * 100);
    const hasAnswered = (gs.answeredIds || []).includes(socket.id);

    return (
      <div className="flex flex-col h-full w-full max-w-md mx-auto px-3 pt-3 pb-5 justify-between gap-3">
        {/* Progress & Live Scoreboard */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="px-2.5 py-1 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30">
              Câu {(gs.currentIndex || 0) + 1}/{gs.totalQuestions} • {q?.category}
            </span>
            <span className="flex items-center gap-1 text-cyan-300">
              <Clock className="w-3.5 h-3.5" /> {(leftMs / 1000).toFixed(1)}s
            </span>
          </div>
          <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-violet-500 transition-all duration-100"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
            {ranked.map((p) => (
              <div
                key={p.id}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-900/90 border border-slate-800 text-xs flex items-center gap-1.5"
              >
                <span>{p.avatar}</span>
                <span className="font-semibold max-w-[70px] truncate">{p.name}</span>
                <span className="font-black text-cyan-400">{p.score}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Question Card */}
        <div className="glass-panel rounded-2xl p-5 text-center border-violet-500/30">
          <h3 className="text-base sm:text-lg font-extrabold leading-snug text-white">
            {q?.question}
          </h3>
          <p className="text-xs text-slate-400 mt-2">
            {gs.phase === 'reveal'
              ? 'Đáp án chính xác đã lộ diện!'
              : hasAnswered
              ? `Đã khóa đáp án! (${gs.answeredIds?.length || 0}/${room!.players.length} đã trả lời)`
              : 'Chọn càng nhanh điểm càng cao (tối đa 1000 điểm)!'}
          </p>
        </div>

        {/* Options */}
        <div className="grid grid-cols-1 gap-2.5">
          {(q?.options || []).map((opt: string, idx: number) => {
            const isPicked = selectedOnline === idx;
            const isCorrect = gs.phase === 'reveal' && q.correctAnswer === idx;
            const isWrong = gs.phase === 'reveal' && isPicked && q.correctAnswer !== idx;
            return (
              <button
                key={idx}
                type="button"
                disabled={hasAnswered || gs.phase === 'reveal'}
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedOnline(idx);
                  socket.emit('quiz:answer', { optionIndex: idx });
                }}
                className={`touch-btn w-full text-left px-4 py-3.5 rounded-2xl border font-bold text-sm flex items-center justify-between transition ${
                  isCorrect
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : isWrong
                    ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                    : isPicked
                    ? 'bg-cyan-500/25 border-cyan-400 text-white'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-100 active:scale-[0.98]'
                }`}
              >
                <span>
                  <span className="text-cyan-400 mr-2 font-black">{String.fromCharCode(65 + idx)}.</span>
                  {opt}
                </span>
                {isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                {isWrong && <XCircle className="w-5 h-5 text-rose-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // SOLO MODE
  if (soloDone) {
    return (
      <div className="flex flex-col items-center justify-center h-full px-4 gap-4 text-center">
        <div className="w-16 h-16 rounded-2xl bg-violet-500/20 border border-violet-400/50 flex items-center justify-center">
          <Trophy className="w-9 h-9 text-amber-400" />
        </div>
        <h2 className="text-2xl font-black">HOÀN THÀNH QUIZ!</h2>
        <p className="text-slate-300 text-sm">
          {profile.avatar} {profile.name} đạt tổng điểm:
        </p>
        <div className="text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-violet-400">
          {soloScore} ĐIỂM
        </div>
        <p className="text-xs text-emerald-400">Điểm của bạn đã được lưu lên bảng xếp hạng Online!</p>
        <button
          type="button"
          onClick={resetSolo}
          className="mt-2 px-6 py-3 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 font-extrabold text-white flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> Chơi lại ngay
        </button>
      </div>
    );
  }

  const sq = SOLO_QUESTIONS[soloIdx];
  return (
    <div className="flex flex-col h-full w-full max-w-md mx-auto px-3 py-3 justify-between gap-3">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="px-2.5 py-1 rounded-full bg-violet-500/20 text-violet-300">
            Câu {soloIdx + 1}/{SOLO_QUESTIONS.length} • {sq.category}
          </span>
          <span className="text-amber-400 font-black">ĐIỂM: {soloScore}</span>
          <span className="text-cyan-300 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> {soloTimeLeft.toFixed(1)}s
          </span>
        </div>
        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-violet-500"
            style={{ width: `${(soloTimeLeft / 12) * 100}%` }}
          />
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-5 text-center border-violet-500/30">
        <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug">{sq.question}</h3>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {sq.options.map((opt, idx) => {
          const revealed = soloPick !== null;
          const isCorrect = revealed && idx === sq.answer;
          const isWrong = revealed && soloPick === idx && idx !== sq.answer;
          return (
            <button
              key={idx}
              type="button"
              disabled={revealed}
              onClick={() => pickSoloOption(idx)}
              className={`touch-btn w-full text-left px-4 py-3.5 rounded-2xl border font-bold text-sm flex items-center justify-between transition ${
                isCorrect
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : isWrong
                  ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                  : 'bg-slate-900/80 border-slate-700/80 text-slate-100 active:scale-[0.98]'
              }`}
            >
              <span>
                <span className="text-cyan-400 mr-2 font-black">{String.fromCharCode(65 + idx)}.</span>
                {opt}
              </span>
              {isCorrect && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {isWrong && <XCircle className="w-5 h-5 text-rose-400" />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
