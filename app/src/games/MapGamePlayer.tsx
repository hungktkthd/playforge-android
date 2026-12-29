import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Trophy } from 'lucide-react';
import type { MapData } from '../types';
import { triggerHaptic } from '../lib/config';

/**
 * Tile Legend:
 * 0 = Floor
 * 1 = Wall
 * 2 = Player Spawn
 * 3 = Exit Portal
 * 4 = Gold Coin
 * 5 = Lava / Hazard
 * 6 = Patrol Bot (moves horizontally)
 */
interface MapGamePlayerProps {
  title: string;
  mapData: MapData;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { completed?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
}

const THEMES = {
  cyber: { bg: '#080D1B', floor: '#0F172A', wall: '#38BDF8', wallFill: '#1E293B', lava: '#F43F5E', portal: '#A855F7' },
  lava: { bg: '#140908', floor: '#1F110F', wall: '#F59E0B', wallFill: '#3B1D14', lava: '#EF4444', portal: '#22C55E' },
  forest: { bg: '#06140E', floor: '#0D2118', wall: '#22C55E', wallFill: '#143326', lava: '#FB7185', portal: '#38BDF8' },
};

export const MapGamePlayer: React.FC<MapGamePlayerProps> = ({
  title,
  mapData,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [coinsLeft, setCoinsLeft] = useState(0);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'dead'>('playing');

  const stateRef = useRef({
    px: 1,
    py: 1,
    coins: new Set<string>(),
    bots: [] as { x: number; y: number; dx: number }[],
    score: 0,
    startTime: Date.now(),
    status: 'playing' as 'playing' | 'won' | 'dead',
  });

  const initGame = (useSaved = false) => {
    let sx = 1;
    let sy = 1;
    const coins = new Set<string>();
    const bots: { x: number; y: number; dx: number }[] = [];

    for (let r = 0; r < mapData.rows; r++) {
      for (let c = 0; c < mapData.cols; c++) {
        const tile = mapData.grid[r]?.[c] ?? 0;
        if (tile === 2) {
          sx = c;
          sy = r;
        } else if (tile === 4) {
          coins.add(`${c},${r}`);
        } else if (tile === 6) {
          bots.push({ x: c, y: r, dx: 1 });
        }
      }
    }

    const canRestore = Boolean(
      useSaved &&
        savedCheckpoint &&
        typeof savedCheckpoint.px === 'number' &&
        typeof savedCheckpoint.py === 'number' &&
        Array.isArray(savedCheckpoint.coins)
    );

    const restoredCoins = canRestore ? new Set<string>(savedCheckpoint.coins) : coins;
    const restoredScore = canRestore ? Number(savedCheckpoint.score || 0) : 0;

    stateRef.current = {
      px: canRestore ? savedCheckpoint.px : sx,
      py: canRestore ? savedCheckpoint.py : sy,
      coins: restoredCoins,
      bots,
      score: restoredScore,
      startTime: Date.now(),
      status: 'playing',
    };
    setCoinsLeft(restoredCoins.size);
    setScore(restoredScore);
    setStatus('playing');
    if (!useSaved) {
      onSaveCheckpoint?.(null, '');
    }
  };

  useEffect(() => {
    initGame(true);
  }, [mapData]);

  const movePlayer = (dx: number, dy: number) => {
    const st = stateRef.current;
    if (st.status !== 'playing') return;
    const nx = st.px + dx;
    const ny = st.py + dy;
    if (nx < 0 || nx >= mapData.cols || ny < 0 || ny >= mapData.rows) return;
    const tile = mapData.grid[ny]?.[nx] ?? 0;
    if (tile === 1) return;

    triggerHaptic('light');
    st.px = nx;
    st.py = ny;

    if (tile === 5 || st.bots.some((b) => b.x === nx && b.y === ny)) {
      st.status = 'dead';
      setStatus('dead');
      triggerHaptic('medium');
      return;
    }

    const coinKey = `${nx},${ny}`;
    if (st.coins.has(coinKey)) {
      st.coins.delete(coinKey);
      st.score += 100;
      setCoinsLeft(st.coins.size);
      setScore(st.score);
      onLiveScore?.(st.score);
      onSaveCheckpoint?.(
        { px: st.px, py: st.py, coins: [...st.coins], score: st.score },
        `Còn ${st.coins.size} xu vàng • ${st.score} đ`,
        { score: st.score }
      );
    }

    if (tile === 3 && st.coins.size === 0) {
      const elapsedSec = Math.max(1, Math.floor((Date.now() - st.startTime) / 1000));
      const bonus = Math.max(100, 600 - elapsedSec * 12);
      st.score += bonus;
      st.status = 'won';
      setScore(st.score);
      setStatus('won');
      triggerHaptic('medium');
      onLiveScore?.(st.score);
      onSaveCheckpoint?.(null, '', { completed: true, score: st.score });
      onSubmitScore?.(st.score);
    }
  };

  // Keyboard movement
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        movePlayer(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        movePlayer(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        movePlayer(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        movePlayer(1, 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mapData]);

  // Bot movement & render loop
  useEffect(() => {
    const botTimer = setInterval(() => {
      const st = stateRef.current;
      if (st.status !== 'playing') return;
      for (const b of st.bots) {
        const nx = b.x + b.dx;
        const tile = mapData.grid[b.y]?.[nx] ?? 1;
        if (nx < 0 || nx >= mapData.cols || tile === 1 || tile === 5) {
          b.dx *= -1;
        } else {
          b.x = nx;
        }
        if (b.x === st.px && b.y === st.py) {
          st.status = 'dead';
          setStatus('dead');
          triggerHaptic('medium');
        }
      }
    }, 420);

    let raf = 0;
    const render = () => {
      raf = requestAnimationFrame(render);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const theme = THEMES[mapData.theme || 'cyber'] || THEMES.cyber;
      const cw = canvas.width / mapData.cols;
      const ch = canvas.height / mapData.rows;
      const st = stateRef.current;

      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let r = 0; r < mapData.rows; r++) {
        for (let c = 0; c < mapData.cols; c++) {
          const tile = mapData.grid[r]?.[c] ?? 0;
          const x = c * cw;
          const y = r * ch;

          ctx.fillStyle = theme.floor;
          ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);

          if (tile === 1) {
            ctx.fillStyle = theme.wallFill;
            ctx.strokeStyle = theme.wall;
            ctx.lineWidth = 1.5;
            ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
            ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
          } else if (tile === 5) {
            ctx.fillStyle = theme.lava;
            ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
          } else if (tile === 3) {
            const unlocked = st.coins.size === 0;
            ctx.fillStyle = unlocked ? theme.portal : '#475569';
            ctx.beginPath();
            ctx.arc(x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.36, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          if (st.coins.has(`${c},${r}`)) {
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Patrol bots
      for (const b of st.bots) {
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.roundRect(b.x * cw + 4, b.y * ch + 4, cw - 8, ch - 8, 6);
        ctx.fill();
      }

      // Player
      ctx.fillStyle = '#00F0FF';
      ctx.shadowColor = '#00F0FF';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(st.px * cw + cw / 2, st.py * ch + ch / 2, Math.min(cw, ch) * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    };
    render();

    return () => {
      clearInterval(botTimer);
      cancelAnimationFrame(raf);
    };
  }, [mapData]);

  return (
    <div className="flex flex-col h-full w-full items-center justify-between px-3 py-2 gap-3">
      <div className="w-full max-w-[480px] glass-panel rounded-2xl px-3.5 py-2.5 flex items-center justify-between text-xs font-bold">
        <span className="truncate max-w-[160px] text-white">{title}</span>
        <span className="text-amber-400">🪙 Còn: {coinsLeft}</span>
        <span className="text-cyan-400 font-black">ĐIỂM: {score}</span>
      </div>

      <div className="relative w-full max-w-[480px] aspect-[15/11] rounded-2xl overflow-hidden border border-cyan-500/40 bg-slate-950">
        <canvas ref={canvasRef} width={450} height={330} className="w-full h-full block" />

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-sm flex flex-col items-center justify-center text-center p-4 gap-2.5">
            <Trophy className={`w-10 h-10 ${status === 'won' ? 'text-amber-400' : 'text-rose-400'}`} />
            <div className="text-xl font-black text-white">
              {status === 'won' ? 'QUA MÀN XUẤT SẮC!' : 'BẠN ĐÃ CHẠM BẪY!'}
            </div>
            <div className="text-sm font-bold text-cyan-300">Điểm: {score}</div>
            <button
              type="button"
              onClick={() => initGame(false)}
              className="mt-1 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 font-extrabold text-white flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại
            </button>
          </div>
        )}
      </div>

      <div className="text-[11px] text-slate-400 text-center">
        Thu thập hết xu vàng 🪙 để mở cổng dịch chuyển đích 🟣 và tránh bẫy đỏ!
      </div>

      {/* Android On-Screen D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-44">
        <div />
        <button
          type="button"
          onPointerDown={() => movePlayer(0, -1)}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowUp className="w-5 h-5 text-cyan-300" />
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => movePlayer(-1, 0)}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => movePlayer(0, 1)}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowDown className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => movePlayer(1, 0)}
          className="touch-btn h-12 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-700 flex items-center justify-center"
        >
          <ArrowRight className="w-5 h-5 text-cyan-300" />
        </button>
      </div>
    </div>
  );
};
