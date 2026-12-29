import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Undo2,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Game2048_3DProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 4;
const CELL_GAP = 1.38;

const TILE_PALETTE: Record<number, { bg: string; fg: string; color: number }> = {
  0: { bg: '#0f172a', fg: '#fff', color: 0x0f172a },
  2: { bg: '#0ea5e9', fg: '#f8fafc', color: 0x0ea5e9 },
  4: { bg: '#06b6d4', fg: '#f8fafc', color: 0x06b6d4 },
  8: { bg: '#10b981', fg: '#f8fafc', color: 0x10b981 },
  16: { bg: '#22c55e', fg: '#052e16', color: 0x22c55e },
  32: { bg: '#eab308', fg: '#0f172a', color: 0xeab308 },
  64: { bg: '#f97316', fg: '#f8fafc', color: 0xf97316 },
  128: { bg: '#f43f5e', fg: '#f8fafc', color: 0xf43f5e },
  256: { bg: '#ec4899', fg: '#f8fafc', color: 0xec4899 },
  512: { bg: '#a855f7', fg: '#f8fafc', color: 0xa855f7 },
  1024: { bg: '#6366f1', fg: '#f8fafc', color: 0x6366f1 },
  2048: { bg: '#facc15', fg: '#0f172a', color: 0xfacc15 },
};

function makeEmptyGrid(): number[][] {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneGrid(g: number[][]): number[][] {
  return g.map((r) => [...r]);
}

function spawnTile(g: number[][]): boolean {
  const empty: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (g[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return false;
  const [rr, cc] = empty[Math.floor(Math.random() * empty.length)];
  g[rr][cc] = Math.random() < 0.9 ? 2 : 4;
  return true;
}

function slideLineLeft(line: number[]): { next: number[]; gained: number } {
  const nonZero = line.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(nonZero[i]);
    }
  }
  while (out.length < SIZE) out.push(0);
  return { next: out, gained };
}

function moveGrid(
  grid: number[][],
  dir: 'L' | 'R' | 'U' | 'D'
): { next: number[][]; moved: boolean; gained: number } {
  const next = cloneGrid(grid);
  let moved = false;
  let gained = 0;

  if (dir === 'L' || dir === 'R') {
    for (let r = 0; r < SIZE; r++) {
      const src = dir === 'L' ? [...next[r]] : [...next[r]].reverse();
      const res = slideLineLeft(src);
      const out = dir === 'L' ? res.next : res.next.reverse();
      for (let c = 0; c < SIZE; c++) {
        if (next[r][c] !== out[c]) moved = true;
        next[r][c] = out[c];
      }
      gained += res.gained;
    }
  } else {
    for (let c = 0; c < SIZE; c++) {
      const col = Array.from({ length: SIZE }, (_, r) => next[r][c]);
      const src = dir === 'U' ? col : col.reverse();
      const res = slideLineLeft(src);
      const out = dir === 'U' ? res.next : res.next.reverse();
      for (let r = 0; r < SIZE; r++) {
        if (next[r][c] !== out[r]) moved = true;
        next[r][c] = out[r];
      }
      gained += res.gained;
    }
  }
  return { next, moved, gained };
}

function hasAnyMove(grid: number[][]): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === 0) return true;
      if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
      if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}

function makeTileTexture(val: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const pal = TILE_PALETTE[val] || { bg: '#f472b6', fg: '#fff', color: 0xf472b6 };
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, 192, 192);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 180, 180);
  if (val > 0) {
    ctx.fillStyle = pal.fg;
    ctx.font = `900 ${val >= 1024 ? 54 : val >= 128 ? 64 : 78}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(val), 96, 100);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Game2048_3D: React.FC<Game2048_3DProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const validSaved = Boolean(
    !inRoom &&
      savedCheckpoint &&
      Array.isArray(savedCheckpoint.grid) &&
      savedCheckpoint.grid.length === SIZE &&
      Number(savedCheckpoint.score || 0) > 0
  );

  const initialGrid = () => {
    if (validSaved) return cloneGrid(savedCheckpoint.grid);
    const g = makeEmptyGrid();
    spawnTile(g);
    spawnTile(g);
    return g;
  };

  const [score, setScore] = useState<number>(() => (validSaved ? Number(savedCheckpoint.score) : 0));
  const [canUndo, setCanUndo] = useState(false);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(validSaved);
  const [gameOver, setGameOver] = useState(false);

  const stateRef = useRef({
    grid: initialGrid(),
    score: validSaved ? Number(savedCheckpoint.score) : 0,
    prevGrid: null as number[][] | null,
    prevScore: 0,
    started: Boolean(inRoom),
    paused: validSaved,
    over: false,
  });

  const moveRef = useRef<(dir: 'L' | 'R' | 'U' | 'D') => void>(() => {});
  const undoRef = useRef<() => void>(() => {});
  const resetRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const startOrResume = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
    renderOnceRef.current();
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
        { grid: cloneGrid(st.grid), score: st.score },
        `2048 • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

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
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a18, 0.024);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 80);
    const boardSpan = SIZE * CELL_GAP + 0.65;
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (44 * Math.PI) / 360;
      const distW = (boardSpan * 0.58) / (Math.tan(halfVFov) * aspect);
      const distH = (boardSpan * 0.6) / Math.tan(halfVFov);
      const dist = Math.max(8.2, Math.min(20.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.84, dist * 0.54);
      camera.lookAt(0, 0, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 1.0));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 14, 7);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 12, 22);
    cyanLight.position.set(-4, 5, 4);
    scene.add(cyanLight);

    // Tray base
    const baseGeo = new THREE.BoxGeometry(boardSpan, 0.35, boardSpan);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0b1224,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.2,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, -0.25, 0);
    scene.add(base);

    const texCache = new Map<number, THREE.CanvasTexture>();
    const getTex = (val: number) => {
      if (!texCache.has(val)) texCache.set(val, makeTileTexture(val));
      return texCache.get(val)!;
    };

    const slotGeo = new THREE.BoxGeometry(1.18, 0.14, 1.18);
    const slotMat = new THREE.MeshStandardMaterial({ color: 0x162033, roughness: 0.7 });
    const tileGeo = new THREE.BoxGeometry(1.16, 1, 1.16);
    const sideMats: THREE.MeshStandardMaterial[] = [];
    const topMats: THREE.MeshStandardMaterial[] = [];
    const tileMeshes: THREE.Mesh[][] = [];

    const offset = ((SIZE - 1) * CELL_GAP) / 2;
    for (let r = 0; r < SIZE; r++) {
      const rowArr: THREE.Mesh[] = [];
      for (let c = 0; c < SIZE; c++) {
        const x = c * CELL_GAP - offset;
        const z = r * CELL_GAP - offset;
        const slot = new THREE.Mesh(slotGeo, slotMat);
        slot.position.set(x, -0.05, z);
        scene.add(slot);

        const sMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35, metalness: 0.25 });
        const tMat = new THREE.MeshStandardMaterial({ map: getTex(2), roughness: 0.28, metalness: 0.15 });
        sideMats.push(sMat);
        topMats.push(tMat);

        const m = new THREE.Mesh(tileGeo, [sMat, sMat, tMat, sMat, sMat, sMat]);
        m.position.set(x, 0.15, z);
        m.visible = false;
        scene.add(m);
        rowArr.push(m);
      }
      tileMeshes.push(rowArr);
    }

    const syncBoard = () => {
      const g = stateRef.current.grid;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const val = g[r][c];
          const mesh = tileMeshes[r][c];
          if (val <= 0) {
            mesh.visible = false;
          } else {
            mesh.visible = true;
            const pal = TILE_PALETTE[val] || { bg: '#f472b6', fg: '#fff', color: 0xf472b6 };
            const hTile = 0.28 + Math.min(11, Math.log2(val)) * 0.065;
            mesh.scale.y = hTile;
            mesh.position.y = hTile / 2;
            const mats = mesh.material as THREE.MeshStandardMaterial[];
            mats[0].color.setHex(pal.color);
            mats[2].map = getTex(val);
            mats[2].needsUpdate = true;
          }
        }
      }
    };
    syncBoard();

    const doMove = (dir: 'L' | 'R' | 'U' | 'D') => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      const res = moveGrid(st.grid, dir);
      if (!res.moved) return;

      st.prevGrid = cloneGrid(st.grid);
      st.prevScore = st.score;
      st.grid = res.next;
      spawnTile(st.grid);
      st.score += res.gained;
      setScore(st.score);
      setCanUndo(true);
      onLiveScore?.(st.score);
      syncBoard();

      if (res.gained > 0) sfx.score();
      else sfx.move();
      triggerHaptic('light');

      if (!hasAnyMove(st.grid)) {
        st.over = true;
        setGameOver(true);
        sfx.lose();
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
      } else {
        onSaveCheckpoint?.(
          { grid: cloneGrid(st.grid), score: st.score },
          `2048 • ${st.score} đ`,
          { score: st.score }
        );
      }
    };

    moveRef.current = doMove;
    undoRef.current = () => {
      const st = stateRef.current;
      if (!st.prevGrid || st.over) return;
      sfx.click();
      st.grid = cloneGrid(st.prevGrid);
      st.score = st.prevScore;
      st.prevGrid = null;
      setScore(st.score);
      setCanUndo(false);
      syncBoard();
    };
    resetRef.current = () => {
      sfx.click();
      const g = makeEmptyGrid();
      spawnTile(g);
      spawnTile(g);
      stateRef.current = {
        grid: g,
        score: 0,
        prevGrid: null,
        prevScore: 0,
        started: true,
        paused: false,
        over: false,
      };
      setScore(0);
      setCanUndo(false);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      syncBoard();
      onSaveCheckpoint?.(null, '');
    };
    renderOnceRef.current = () => {
      renderer?.render(scene, camera);
    };

    let sx: number | null = null;
    let sy: number | null = null;
    const onPointerDown = (e: PointerEvent) => {
      sx = e.clientX;
      sy = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (sx === null || sy === null) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      sx = null;
      sy = null;
      if (Math.hypot(dx, dy) < 22) return;
      if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? 'R' : 'L');
      else doMove(dy > 0 ? 'D' : 'U');
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') doMove('L');
      else if (e.key === 'ArrowRight' || e.key === 'd') doMove('R');
      else if (e.key === 'ArrowUp' || e.key === 'w') doMove('U');
      else if (e.key === 'ArrowDown' || e.key === 's') doMove('D');
    };
    window.addEventListener('keydown', onKeyDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      fitCamera();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      texCache.forEach((t) => t.dispose());
      sideMats.forEach((m) => m.dispose());
      topMats.forEach((m) => m.dispose());
      baseGeo.dispose();
      baseMat.dispose();
      slotGeo.dispose();
      slotMat.dispose();
      tileGeo.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#070A18] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🔢 {score} đ
        </div>
        <div className="flex items-center gap-1.5">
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

      <div ref={mountRef} className="flex-1 min-h-0 w-full bg-[#070A18] touch-none" style={{ backgroundColor: '#070A18' }} />

      {/* 5-Button Controls */}
      <div className="relative z-10 grid grid-cols-5 gap-1.5 p-2.5 bg-slate-950/92 border-t border-cyan-500/25">
        <button
          type="button"
          aria-label="Sang trái"
          onClick={() => moveRef.current('L')}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white flex items-center justify-center"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Lên"
          onClick={() => moveRef.current('U')}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 flex items-center justify-center"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Xuống"
          onClick={() => moveRef.current('D')}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 flex items-center justify-center"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Sang phải"
          onClick={() => moveRef.current('R')}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white flex items-center justify-center"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Đi lại 1 bước"
          title="Hoàn tác 1 bước"
          disabled={!canUndo}
          onClick={() => undoRef.current()}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-violet-500/20 border border-violet-400/40 text-violet-200 disabled:opacity-35 flex items-center justify-center"
        >
          <Undo2 className="w-4 h-4" />
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🔢</div>
          <h2 className="text-xl font-black text-white glow-text-3d">2048 NEON 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Vuốt hoặc bấm mũi tên để ghép các khối số 3D giống nhau nhân đôi giá trị! Cố gắng đạt mốc 2048!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/88 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU BÀN 2048</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục ghép
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/86 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HẾT NƯỚC ĐI!</div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
