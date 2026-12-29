import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronDown, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, RotateCw, Trophy, Zap } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface Tetris3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const COLS = 10;
const ROWS = 18;
const SHAPES: { cells: [number, number][]; color: string }[] = [
  { cells: [[0, 1], [1, 1], [2, 1], [3, 1]], color: '#00F0FF' }, // I
  { cells: [[0, 0], [1, 0], [0, 1], [1, 1]], color: '#FACC15' }, // O
  { cells: [[1, 0], [0, 1], [1, 1], [2, 1]], color: '#A855F7' }, // T
  { cells: [[1, 0], [2, 0], [0, 1], [1, 1]], color: '#22C55E' }, // S
  { cells: [[0, 0], [1, 0], [1, 1], [2, 1]], color: '#F43F5E' }, // Z
  { cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: '#3B82F6' }, // J
  { cells: [[2, 0], [0, 1], [1, 1], [2, 1]], color: '#FB923C' }, // L
];

function emptyBoard(): (string | null)[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
}

function randomPiece() {
  const s = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  return {
    cells: s.cells.map(([x, y]) => [x, y] as [number, number]),
    color: s.color,
    x: 3,
    y: 0,
  };
}

function collides(board: (string | null)[][], cells: [number, number][], ox: number, oy: number): boolean {
  for (const [cx, cy] of cells) {
    const nx = ox + cx;
    const ny = oy + cy;
    if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
    if (ny >= 0 && board[ny][nx] !== null) return true;
  }
  return false;
}

export const Tetris3DGame: React.FC<Tetris3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasSaved = Boolean(
    !inRoom && savedCheckpoint && Array.isArray(savedCheckpoint.board) && savedCheckpoint.board.length === ROWS
  );

  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score || 0) : 0));
  const [lines, setLines] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.lines || 0) : 0));
  const [level, setLevel] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.level || 1) : 1));
  const [started, setStarted] = useState<boolean>(Boolean(inRoom || hasSaved));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);

  const stateRef = useRef({
    board: (hasSaved
      ? savedCheckpoint.board.map((r: (string | null)[]) => [...r])
      : emptyBoard()) as (string | null)[][],
    piece: randomPiece(),
    score: hasSaved ? Number(savedCheckpoint.score || 0) : 0,
    lines: hasSaved ? Number(savedCheckpoint.lines || 0) : 0,
    level: hasSaved ? Number(savedCheckpoint.level || 1) : 1,
    started: Boolean(inRoom || hasSaved),
    paused: hasSaved,
    over: false,
  });

  const actionRef = useRef({
    move: (_dx: number) => {},
    rotate: () => {},
    softDrop: () => {},
    hardDrop: () => {},
    reset: () => {},
  });

  const startGame = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (!st.started || st.over || inRoom) return;
    sfx.click();
    const next = !st.paused;
    st.paused = next;
    setPaused(next);
    if (next) {
      onSaveCheckpoint?.(
        { board: st.board, score: st.score, lines: st.lines, level: st.level },
        `Cấp ${st.level} • ${st.lines} dòng • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!stateRef.current.started || stateRef.current.paused || stateRef.current.over) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') actionRef.current.move(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') actionRef.current.move(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') actionRef.current.rotate();
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') actionRef.current.softDrop();
      else if (e.code === 'Space') {
        e.preventDefault();
        actionRef.current.hardDrop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    } catch {
      return;
    }

    const w = container.clientWidth || 380;
    const h = container.clientHeight || 500;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x070a16, 1);
    renderer.domElement.style.backgroundColor = '#070A16';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 80);
    camera.position.set(0, 0.5, 25.5);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const key = new THREE.DirectionalLight(0x00f0ff, 1.25);
    key.position.set(8, 12, 16);
    scene.add(key);

    // Well border frame
    const frameGeo = new THREE.BoxGeometry(COLS + 0.35, ROWS + 0.35, 1.0);
    const frameEdges = new THREE.EdgesGeometry(frameGeo);
    const frameMat = new THREE.LineBasicMaterial({ color: 0x00f0ff });
    const frame = new THREE.LineSegments(frameEdges, frameMat);
    scene.add(frame);

    const backGeo = new THREE.PlaneGeometry(COLS, ROWS);
    const backMat = new THREE.MeshBasicMaterial({ color: 0x0b1224, transparent: true, opacity: 0.9 });
    const back = new THREE.Mesh(backGeo, backMat);
    back.position.z = -0.52;
    scene.add(back);

    // Zero-GC reusable block pool
    const blockGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      wireframe: true,
      transparent: true,
      opacity: 0.4,
    });
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const getMat = (hex: string) => {
      if (!matCache.has(hex)) {
        matCache.set(
          hex,
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: 0.38,
            metalness: 0.3,
            roughness: 0.25,
          })
        );
      }
      return matCache.get(hex)!;
    };

    const POOL_SIZE = ROWS * COLS + 8;
    const pool: THREE.Mesh[] = Array.from({ length: POOL_SIZE }, () => {
      const m = new THREE.Mesh(blockGeo, getMat('#00F0FF'));
      m.visible = false;
      scene.add(m);
      return m;
    });
    const ghostPool: THREE.Mesh[] = Array.from({ length: 4 }, () => {
      const m = new THREE.Mesh(blockGeo, ghostMat);
      m.visible = false;
      scene.add(m);
      return m;
    });

    const lockAndAdvance = () => {
      const st = stateRef.current;
      for (const [cx, cy] of st.piece.cells) {
        const nx = st.piece.x + cx;
        const ny = st.piece.y + cy;
        if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS) {
          st.board[ny][nx] = st.piece.color;
        }
      }

      // Clear filled lines
      let cleared = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (st.board[r].every((cell) => cell !== null)) {
          st.board.splice(r, 1);
          st.board.unshift(Array(COLS).fill(null));
          cleared++;
          r++;
        }
      }

      if (cleared > 0) {
        const table = [0, 100, 300, 500, 800];
        st.score += table[cleared] || cleared * 250;
        st.lines += cleared;
        st.level = Math.floor(st.lines / 5) + 1;
        setScore(st.score);
        setLines(st.lines);
        setLevel(st.level);
        sfx.score();
        triggerHaptic('medium');
        onLiveScore?.(st.score);
      } else {
        st.score += 10;
        setScore(st.score);
        onLiveScore?.(st.score);
        sfx.move();
      }

      st.piece = randomPiece();
      if (collides(st.board, st.piece.cells, st.piece.x, st.piece.y)) {
        st.over = true;
        setGameOver(true);
        sfx.lose();
        triggerHaptic('medium');
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
      } else {
        onSaveCheckpoint?.(
          { board: st.board, score: st.score, lines: st.lines, level: st.level },
          `Cấp ${st.level} • ${st.lines} dòng • ${st.score} đ`,
          { score: st.score }
        );
      }
    };

    const softDrop = () => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      if (!collides(st.board, st.piece.cells, st.piece.x, st.piece.y + 1)) {
        st.piece.y += 1;
      } else {
        lockAndAdvance();
      }
    };

    actionRef.current = {
      move: (dx: number) => {
        const st = stateRef.current;
        if (!st.started || st.paused || st.over) return;
        if (!collides(st.board, st.piece.cells, st.piece.x + dx, st.piece.y)) {
          st.piece.x += dx;
          sfx.click();
          triggerHaptic('light');
        }
      },
      rotate: () => {
        const st = stateRef.current;
        if (!st.started || st.paused || st.over) return;
        const rotated = st.piece.cells.map(([cx, cy]) => [2 - cy, cx] as [number, number]);
        if (!collides(st.board, rotated, st.piece.x, st.piece.y)) {
          st.piece.cells = rotated;
          sfx.click();
        } else if (!collides(st.board, rotated, st.piece.x - 1, st.piece.y)) {
          st.piece.x -= 1;
          st.piece.cells = rotated;
          sfx.click();
        } else if (!collides(st.board, rotated, st.piece.x + 1, st.piece.y)) {
          st.piece.x += 1;
          st.piece.cells = rotated;
          sfx.click();
        }
      },
      softDrop,
      hardDrop: () => {
        const st = stateRef.current;
        if (!st.started || st.paused || st.over) return;
        while (!collides(st.board, st.piece.cells, st.piece.x, st.piece.y + 1)) {
          st.piece.y += 1;
        }
        lockAndAdvance();
      },
      reset: () => {
        sfx.click();
        stateRef.current = {
          board: emptyBoard(),
          piece: randomPiece(),
          score: 0,
          lines: 0,
          level: 1,
          started: true,
          paused: false,
          over: false,
        };
        setScore(0);
        setLines(0);
        setLevel(1);
        setStarted(true);
        setPaused(false);
        setGameOver(false);
        onSaveCheckpoint?.(null, '');
      },
    };

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let lastFall = performance.now();
    const toWorldX = (c: number) => c - COLS / 2 + 0.5;
    const toWorldY = (r: number) => ROWS / 2 - r - 0.5;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const st = stateRef.current;
      const now = performance.now();
      const fallMs = Math.max(140, 620 - (st.level - 1) * 55);
      if (st.started && !st.paused && !st.over && now - lastFall >= fallMs) {
        lastFall = now;
        softDrop();
      }

      // Reset pool
      for (let i = 0; i < POOL_SIZE; i++) pool[i].visible = false;
      for (let i = 0; i < 4; i++) ghostPool[i].visible = false;

      let idx = 0;
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const color = st.board[r][c];
          if (!color || idx >= POOL_SIZE) continue;
          const m = pool[idx++];
          m.material = getMat(color);
          m.position.set(toWorldX(c), toWorldY(r), 0);
          m.visible = true;
        }
      }

      // Ghost drop preview
      let ghostY = st.piece.y;
      while (!collides(st.board, st.piece.cells, st.piece.x, ghostY + 1)) {
        ghostY++;
      }
      st.piece.cells.forEach(([cx, cy], i) => {
        const ny = ghostY + cy;
        if (ny >= 0 && ny < ROWS) {
          ghostPool[i].position.set(toWorldX(st.piece.x + cx), toWorldY(ny), 0);
          ghostPool[i].visible = true;
        }
      });

      // Active piece
      const pMat = getMat(st.piece.color);
      for (const [cx, cy] of st.piece.cells) {
        const ny = st.piece.y + cy;
        if (ny >= 0 && ny < ROWS && idx < POOL_SIZE) {
          const m = pool[idx++];
          m.material = pMat;
          m.position.set(toWorldX(st.piece.x + cx), toWorldY(ny), 0);
          m.visible = true;
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      frameGeo.dispose();
      frameEdges.dispose();
      frameMat.dispose();
      backGeo.dispose();
      backMat.dispose();
      blockGeo.dispose();
      ghostMat.dispose();
      matCache.forEach((m) => m.dispose());
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#070A16] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-fuchsia-300">
          🧩 {score} đ • {lines} dòng
        </div>
        <div className="flex items-center gap-1.5">
          <span className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-cyan-300">
            Cấp {level}
          </span>
          {!inRoom && started && !gameOver && (
            <button
              type="button"
              onClick={togglePause}
              className="pointer-events-auto glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white flex items-center gap-1"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              {paused ? 'Tiếp' : 'Tạm dừng'}
            </button>
          )}
        </div>
      </div>

      <div ref={mountRef} className="flex-1 w-full bg-[#070A16] touch-none" />

      {/* Android Controls */}
      <div className="grid grid-cols-5 gap-1.5 p-2.5 bg-slate-950/90 border-t border-fuchsia-500/25">
        <button
          type="button"
          onPointerDown={() => actionRef.current.move(-1)}
          className="btn-3d touch-btn py-3 rounded-xl bg-slate-800 border border-slate-700 text-cyan-300 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => actionRef.current.move(1)}
          className="btn-3d touch-btn py-3 rounded-xl bg-slate-800 border border-slate-700 text-cyan-300 flex items-center justify-center"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => actionRef.current.rotate()}
          className="btn-3d touch-btn py-3 rounded-xl bg-violet-500/25 border border-violet-400/50 text-violet-200 text-[10px] font-black flex flex-col items-center justify-center"
        >
          <RotateCw className="w-4 h-4" /> Xoay
        </button>
        <button
          type="button"
          onPointerDown={() => actionRef.current.softDrop()}
          className="btn-3d touch-btn py-3 rounded-xl bg-slate-800 border border-slate-700 text-cyan-300 flex items-center justify-center"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          onPointerDown={() => actionRef.current.hardDrop()}
          className="btn-3d touch-btn py-3 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 text-slate-950 text-[10px] font-black flex flex-col items-center justify-center"
        >
          <Zap className="w-4 h-4 fill-current" /> Thả
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🧩</div>
          <h2 className="text-xl font-black text-white glow-text-3d">XẾP GẠCH 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Xếp đầy hàng ngang để xóa & ghi điểm lớn! Có bóng mờ hướng dẫn điểm rơi & tự lưu bàn cờ.
          </p>
          <button
            type="button"
            onClick={startGame}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-fuchsia-300">☁️ ĐÃ LƯU BÀN GẠCH 3D</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Cấp {level} • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Chơi tiếp
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">KẾT THÚC!</div>
          <div className="text-base font-black text-cyan-300">
            {score} đ • {lines} dòng • Cấp {level}
          </div>
          <button
            type="button"
            onClick={() => actionRef.current.reset()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-cyan-500 text-white font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
