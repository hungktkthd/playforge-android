import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { PlayerProfile, RoomFull } from '../types';
import { triggerHaptic } from '../lib/config';

interface SnakeGameProps {
  profile: PlayerProfile;
  socket: Socket;
  room?: RoomFull | null;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onRematch?: () => void;
}

type Dir = 'U' | 'D' | 'L' | 'R';
const GRID = 20;

export const SnakeGame: React.FC<SnakeGameProps> = ({
  profile,
  socket,
  room,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onRematch,
}) => {
  const isOnline = Boolean(room && room.gameState?.type === 'snake');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Online live state updated by high-frequency snake:tick
  const [onlineGs, setOnlineGs] = useState<any>(isOnline ? room!.gameState : null);

  const hasSaved = Boolean(
    !isOnline && savedCheckpoint && Array.isArray(savedCheckpoint.body) && savedCheckpoint.body.length >= 3
  );

  // Solo state
  const [soloScore, setSoloScore] = useState<number>(() =>
    hasSaved ? Number(savedCheckpoint.score || 0) : 0
  );
  const [soloOver, setSoloOver] = useState(false);
  const [paused, setPaused] = useState(hasSaved);
  const pausedRef = useRef(hasSaved);
  const soloRef = useRef({
    body: (hasSaved
      ? savedCheckpoint.body.map((b: any) => ({ x: Number(b.x), y: Number(b.y) }))
      : [
          { x: 10, y: 10 },
          { x: 9, y: 10 },
          { x: 8, y: 10 },
        ]) as { x: number; y: number }[],
    dir: (hasSaved ? savedCheckpoint.dir : 'R') as Dir,
    nextDir: (hasSaved ? savedCheckpoint.dir : 'R') as Dir,
    food: hasSaved && savedCheckpoint.food ? savedCheckpoint.food : { x: 15, y: 10, golden: false },
    score: hasSaved ? Number(savedCheckpoint.score || 0) : 0,
    over: false,
  });

  const togglePauseAndSave = () => {
    if (isOnline || soloOver) return;
    const nextPaused = !pausedRef.current;
    pausedRef.current = nextPaused;
    setPaused(nextPaused);
    if (nextPaused) {
      const st = soloRef.current;
      onSaveCheckpoint?.(
        { body: st.body, dir: st.dir, food: st.food, score: st.score },
        `Rắn dài ${st.body.length} • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  useEffect(() => {
    if (isOnline && room?.gameState) {
      setOnlineGs(room.gameState);
    }
  }, [isOnline, room?.gameState]);

  useEffect(() => {
    if (!isOnline) return;
    const onTick = (gs: any) => setOnlineGs(gs);
    socket.on('snake:tick', onTick);
    return () => {
      socket.off('snake:tick', onTick);
    };
  }, [isOnline, socket]);

  const sendDirection = (dir: Dir) => {
    triggerHaptic('light');
    if (isOnline) {
      socket.emit('snake:dir', { dir });
      return;
    }
    const opposite: Record<Dir, Dir> = { U: 'D', D: 'U', L: 'R', R: 'L' };
    if (opposite[soloRef.current.dir] !== dir) {
      soloRef.current.nextDir = dir;
    }
  };

  // Keyboard support
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        sendDirection('U');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        sendDirection('D');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        sendDirection('L');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        sendDirection('R');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOnline]);

  const resetSolo = () => {
    soloRef.current = {
      body: [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 },
      ],
      dir: 'R',
      nextDir: 'R',
      food: { x: 15, y: 10, golden: false },
      score: 0,
      over: false,
    };
    pausedRef.current = false;
    setPaused(false);
    setSoloScore(0);
    setSoloOver(false);
    onSaveCheckpoint?.(null, '');
  };

  // Solo game tick
  useEffect(() => {
    if (isOnline) return;
    const spawnFood = (body: { x: number; y: number }[]) => {
      const occ = new Set(body.map((b) => `${b.x},${b.y}`));
      for (let i = 0; i < 60; i++) {
        const x = Math.floor(Math.random() * GRID);
        const y = Math.floor(Math.random() * GRID);
        if (!occ.has(`${x},${y}`)) return { x, y, golden: Math.random() < 0.2 };
      }
      return { x: 5, y: 5, golden: false };
    };

    const timer = setInterval(() => {
      const st = soloRef.current;
      if (st.over || pausedRef.current) return;
      st.dir = st.nextDir;
      const head = st.body[0];
      let nx = head.x + (st.dir === 'R' ? 1 : st.dir === 'L' ? -1 : 0);
      let ny = head.y + (st.dir === 'D' ? 1 : st.dir === 'U' ? -1 : 0);
      if (nx < 0) nx = GRID - 1;
      if (nx >= GRID) nx = 0;
      if (ny < 0) ny = GRID - 1;
      if (ny >= GRID) ny = 0;

      if (st.body.some((seg) => seg.x === nx && seg.y === ny)) {
        st.over = true;
        setSoloOver(true);
        triggerHaptic('medium');
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
        return;
      }

      st.body.unshift({ x: nx, y: ny });
      if (nx === st.food.x && ny === st.food.y) {
        st.score += st.food.golden ? 30 : 10;
        setSoloScore(st.score);
        st.food = spawnFood(st.body);
        onSaveCheckpoint?.(
          { body: st.body, dir: st.dir, food: st.food, score: st.score },
          `Rắn dài ${st.body.length} • ${st.score} đ`,
          { score: st.score }
        );
      } else {
        st.body.pop();
      }
      drawCanvas();
    }, 135);

    const drawCanvas = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const size = canvas.width;
      const cell = size / GRID;

      ctx.fillStyle = '#080C18';
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * cell);
        ctx.lineTo(size, i * cell);
        ctx.stroke();
      }

      const st = soloRef.current;
      // Food
      ctx.fillStyle = st.food.golden ? '#FACC15' : '#F43F5E';
      ctx.shadowColor = st.food.golden ? '#FACC15' : '#F43F5E';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(
        st.food.x * cell + cell / 2,
        st.food.y * cell + cell / 2,
        cell * 0.36,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.shadowBlur = 0;

      // Snake
      st.body.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#00F0FF' : '#22C55E';
        ctx.globalAlpha = idx === 0 ? 1 : Math.max(0.4, 1 - idx * 0.025);
        ctx.beginPath();
        ctx.roundRect(seg.x * cell + 1.5, seg.y * cell + 1.5, cell - 3, cell - 3, 5);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    };

    drawCanvas();
    return () => clearInterval(timer);
  }, [isOnline]);

  // Draw Online Arena
  useEffect(() => {
    if (!isOnline || !onlineGs) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grid = onlineGs.grid || GRID;
    const size = canvas.width;
    const cell = size / grid;

    ctx.fillStyle = '#080C18';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(0,240,255,0.06)';
    for (let i = 0; i <= grid; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }

    for (const f of onlineGs.foods || []) {
      ctx.fillStyle = f.golden ? '#FACC15' : '#FB7185';
      ctx.shadowColor = f.golden ? '#FACC15' : '#FB7185';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(f.x * cell + cell / 2, f.y * cell + cell / 2, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;

    for (const s of Object.values<any>(onlineGs.snakes || {})) {
      ctx.globalAlpha = s.alive ? 1 : 0.28;
      s.body.forEach((seg: any, idx: number) => {
        ctx.fillStyle = idx === 0 ? '#FFFFFF' : s.color;
        ctx.beginPath();
        ctx.roundRect(seg.x * cell + 1.5, seg.y * cell + 1.5, cell - 3, cell - 3, 4);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
  }, [isOnline, onlineGs]);

  const snakesList = isOnline && onlineGs ? Object.values<any>(onlineGs.snakes || {}) : [];

  return (
    <div className="flex flex-col h-full w-full items-center justify-between px-3 py-2 gap-2">
      {/* Scoreboard Bar */}
      <div className="w-full max-w-[400px] glass-panel rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        {isOnline ? (
          <>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {snakesList.map((s) => (
                <div
                  key={s.id}
                  className="shrink-0 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900/90 border text-xs"
                  style={{ borderColor: s.alive ? s.color : '#334155', opacity: s.alive ? 1 : 0.5 }}
                >
                  <span>{s.avatar}</span>
                  <span className="font-bold max-w-[65px] truncate">{s.name}</span>
                  <span className="font-black" style={{ color: s.color }}>
                    {s.score}
                  </span>
                </div>
              ))}
            </div>
            <div className="shrink-0 text-xs font-black text-amber-400 px-2">
              ⏱ {onlineGs?.timeLeft ?? 60}s
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm font-bold">
              <span>{profile.avatar}</span>
              <span className="truncate max-w-[110px]">{profile.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="text-sm font-black text-emerald-400">ĐIỂM: {soloScore}</div>
              {!soloOver && (
                <button
                  type="button"
                  onClick={togglePauseAndSave}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-cyan-300 flex items-center gap-1"
                >
                  {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  {paused ? 'Tiếp tục' : 'Lưu'}
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Arena Canvas */}
      <div
        className="relative w-full max-w-[380px] aspect-square rounded-2xl overflow-hidden border border-emerald-500/40 shadow-[0_0_28px_rgba(34,197,94,0.12)]"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) {
            if (Math.abs(dx) > Math.abs(dy)) sendDirection(dx > 0 ? 'R' : 'L');
            else sendDirection(dy > 0 ? 'D' : 'U');
          }
          touchStartRef.current = null;
        }}
      >
        <canvas ref={canvasRef} width={400} height={400} className="w-full h-full block" />

        {!isOnline && paused && !soloOver && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <div className="text-lg font-black text-cyan-300">☁️ ĐÃ LƯU QUÁ TRÌNH CHƠI</div>
            <div className="text-xs text-slate-300">Điểm hiện tại: {soloScore} • Nhấn Tiếp tục để chơi tiếp</div>
            <button
              type="button"
              onClick={togglePauseAndSave}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> Tiếp tục chơi
            </button>
          </div>
        )}

        {!isOnline && soloOver && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <Trophy className="w-10 h-10 text-amber-400" />
            <div className="text-xl font-black">GAME OVER!</div>
            <div className="text-sm text-emerald-300 font-bold">Tổng điểm: {soloScore}</div>
            <button
              type="button"
              onClick={resetSolo}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại
            </button>
          </div>
        )}

        {isOnline && room!.status === 'finished' && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <Trophy className="w-10 h-10 text-amber-400" />
            <div className="text-xl font-black">KẾT THÚC ĐẤU TRƯỜNG</div>
            {onlineGs?.winner && (
              <div className="text-sm font-bold text-cyan-300">
                🏆 {onlineGs.winner.avatar} {onlineGs.winner.name} thắng với {onlineGs.winner.score} điểm!
              </div>
            )}
            {room!.hostId === socket.id && (
              <button
                type="button"
                onClick={onRematch}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Trận mới
              </button>
            )}
          </div>
        )}
      </div>

      {/* Android On-Screen D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-44">
        <div />
        <button
          type="button"
          onPointerDown={() => sendDirection('U')}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowUp className="w-5 h-5 text-cyan-300" />
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => sendDirection('L')}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => sendDirection('D')}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowDown className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => sendDirection('R')}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowRight className="w-5 h-5 text-cyan-300" />
        </button>
      </div>
    </div>
  );
};
