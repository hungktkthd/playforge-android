import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface HexColor3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const PALETTE = [
  { hex: '#00f0ff', name: 'Xanh ngọc' },
  { hex: '#a855f7', name: 'Tím' },
  { hex: '#f43f5e', name: 'Đỏ hồng' },
  { hex: '#facc15', name: 'Vàng' },
  { hex: '#22c55e', name: 'Xanh lá' },
];

type Grid = number[][];

function sizeForLevel(level: number): number {
  return level <= 2 ? 6 : 8;
}

function movesForLevel(level: number): number {
  return level <= 2 ? 13 : 17;
}

function makeBoard(size: number): Grid {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => Math.floor(Math.random() * PALETTE.length))
  );
}

function cloneGrid(g: Grid): Grid {
  return g.map((row) => [...row]);
}

function getTerritory(g: Grid): Set<string> {
  const size = g.length;
  const target = g[0][0];
  const seen = new Set<string>(['0:0']);
  const q: [number, number][] = [[0, 0]];
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (q.length > 0) {
    const [r, c] = q.shift()!;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      const k = `${nr}:${nc}`;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size || seen.has(k)) continue;
      if (g[nr][nc] !== target) continue;
      seen.add(k);
      q.push([nr, nc]);
    }
  }
  return seen;
}

function applyFlood(g: Grid, newColor: number): { next: Grid; count: number; allSame: boolean } {
  const cur = g[0][0];
  const next = cloneGrid(g);
  if (newColor === cur) {
    const t = getTerritory(next);
    return { next, count: t.size, allSame: t.size === g.length * g.length };
  }
  const territory = getTerritory(next);
  for (const key of territory) {
    const [r, c] = key.split(':').map(Number);
    next[r][c] = newColor;
  }
  const expanded = getTerritory(next);
  return {
    next,
    count: expanded.size,
    allSame: expanded.size === g.length * g.length,
  };
}

function findBestColor(g: Grid): { color: number; gain: number } {
  const curCount = getTerritory(g).size;
  let bestColor = (g[0][0] + 1) % PALETTE.length;
  let bestGain = -1;
  for (let c = 0; c < PALETTE.length; c++) {
    if (c === g[0][0]) continue;
    const res = applyFlood(g, c);
    const gain = res.count - curCount;
    if (gain > bestGain) {
      bestGain = gain;
      bestColor = c;
    }
  }
  return { color: bestColor, gain: Math.max(0, bestGain) };
}

export const HexColor3DGame: React.FC<HexColor3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initLevel =
    !inRoom && typeof savedCheckpoint?.level === 'number' ? Math.max(1, savedCheckpoint.level) : 1;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'clear' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [level, setLevel] = useState(initLevel);
  const [score, setScore] = useState(initScore);
  const [movesLeft, setMovesLeft] = useState(movesForLevel(initLevel));
  const [currentColor, setCurrentColor] = useState<number>(0);
  const [hintColor, setHintColor] = useState<number | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Lan rộng 1 màu từ góc trái trên!');

  const phaseRef = useRef<'ready' | 'playing' | 'clear' | 'over'>(inRoom ? 'playing' : 'ready');
  const levelRef = useRef(initLevel);
  const scoreRef = useRef(initScore);
  const gridRef = useRef<Grid>(makeBoard(sizeForLevel(initLevel)));
  const movesLeftRef = useRef(movesForLevel(initLevel));
  const clearingRef = useRef(false);
  const historyRef = useRef<{ grid: Grid; movesLeft: number }[]>([]);
  const clearTimerRef = useRef<number | null>(null);

  const rebuild3DRef = useRef<() => void>(() => {});
  const pickColorRef = useRef<(colorIdx: number) => void>(() => {});

  useEffect(() => {
    setCurrentColor(gridRef.current[0][0]);
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  const loadLevel = (lvl: number, keepScore: boolean) => {
    if (clearTimerRef.current) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    const sz = sizeForLevel(lvl);
    const mv = movesForLevel(lvl);
    levelRef.current = lvl;
    gridRef.current = makeBoard(sz);
    movesLeftRef.current = mv;
    clearingRef.current = false;
    historyRef.current = [];
    if (!keepScore) scoreRef.current = 0;

    setLevel(lvl);
    setScore(scoreRef.current);
    setMovesLeft(mv);
    setCurrentColor(gridRef.current[0][0]);
    setHintColor(null);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg(`Màn ${lvl} (${sz}×${sz}) — Còn ${mv} lượt`);
    rebuild3DRef.current();
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (resume) loadLevel(initLevel, true);
    else {
      onSaveCheckpoint?.(null, '');
      loadLevel(1, false);
    }
  };

  const pickColor = (colorIdx: number) => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    if (colorIdx === gridRef.current[0][0]) return;
    sfx.click();
    triggerHaptic('light');

    historyRef.current.push({
      grid: cloneGrid(gridRef.current),
      movesLeft: movesLeftRef.current,
    });
    if (historyRef.current.length > 25) historyRef.current.shift();

    const { next, count, allSame } = applyFlood(gridRef.current, colorIdx);
    gridRef.current = next;
    movesLeftRef.current -= 1;

    setCurrentColor(colorIdx);
    setMovesLeft(movesLeftRef.current);
    setHintColor(null);
    setCanUndo(true);

    if (allSame) {
      clearingRef.current = true;
      const gained = 200 + levelRef.current * 50 + movesLeftRef.current * 25;
      scoreRef.current += gained;
      setScore(scoreRef.current);
      onLiveScore?.(scoreRef.current);
      if (!inRoom) {
        onSaveCheckpoint?.(
          { level: levelRef.current + 1, score: scoreRef.current },
          `Màn ${levelRef.current + 1} • ${scoreRef.current} đ`,
          { score: scoreRef.current }
        );
        onSubmitScore?.(scoreRef.current);
      }
      sfx.score();
      triggerHaptic('medium');
      phaseRef.current = 'clear';
      setPhase('clear');
      setStatusMsg(`🌈 LẤP ĐẦY MÀN ${levelRef.current}! +${gained}đ`);

      clearTimerRef.current = window.setTimeout(() => {
        loadLevel(levelRef.current + 1, true);
      }, 950);
    } else if (movesLeftRef.current <= 0) {
      sfx.lose();
      triggerHaptic('medium');
      if (inRoom) {
        setStatusMsg('🔄 Hết lượt! Đổi bàn đua tiếp...');
        clearTimerRef.current = window.setTimeout(() => loadLevel(levelRef.current, true), 950);
      } else {
        phaseRef.current = 'over';
        setPhase('over');
        setStatusMsg('Hết lượt! Kết thúc.');
        onSaveCheckpoint?.(null, '');
        onSubmitScore?.(scoreRef.current);
      }
    } else {
      const total = gridRef.current.length * gridRef.current.length;
      setStatusMsg(`Đã chiếm ${count}/${total} ô • Còn ${movesLeftRef.current} lượt`);
    }
  };
  pickColorRef.current = pickColor;

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const { color, gain } = findBestColor(gridRef.current);
    sfx.click();
    setHintColor(color);
    setStatusMsg(`💡 Gợi ý: Màu ${PALETTE[color].name} (+${gain} ô)`);
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    gridRef.current = prev.grid;
    movesLeftRef.current = prev.movesLeft;
    setCurrentColor(prev.grid[0][0]);
    setMovesLeft(prev.movesLeft);
    setHintColor(null);
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác 1 lượt');
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b18');
    scene.fog = new THREE.Fog('#070b18', 24, 56);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setClearColor('#070b18', 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'manipulation';
    mount.appendChild(renderer.domElement);

    const fitCamera = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      const aspect = w / h;
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      const dist = aspect < 0.85 ? Math.min(16.0, 9.8 / aspect) : 10.6;
      camera.position.set(0, dist * 0.82, dist * 0.56);
      camera.lookAt(0, 0, 0.1);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#f8fafc', 0.72));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.05);
    dir.position.set(4, 11, 7);
    scene.add(dir);

    const group = new THREE.Group();
    scene.add(group);

    let cells: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; r: number; c: number }[] = [];
    let pedestal: THREE.Mesh | null = null;

    const rebuild3D = () => {
      if (pedestal) scene.remove(pedestal);
      group.clear();
      cells = [];

      const g = gridRef.current;
      const size = g.length;
      const gap = size <= 6 ? 0.96 : 0.74;
      const tileW = gap * 0.88;
      const boardW = size * gap + 0.48;

      pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(boardW, 0.36, boardW),
        new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#0c4a6e', emissiveIntensity: 0.38 })
      );
      pedestal.position.y = -0.22;
      scene.add(pedestal);

      const terr = getTerritory(g);
      const geo = new THREE.BoxGeometry(tileW, 0.42, tileW);
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const hex = PALETTE[g[r][c]].hex;
          const isTerr = terr.has(`${r}:${c}`);
          const mat = new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: isTerr ? 0.85 : 0.5,
            metalness: 0.25,
            roughness: 0.22,
          });
          const m = new THREE.Mesh(geo, mat);
          m.position.set((c - (size - 1) / 2) * gap, isTerr ? 0.26 : 0.08, (r - (size - 1) / 2) * gap);
          m.userData = { r, c };
          group.add(m);
          cells.push({ mesh: m, mat, r, c });
        }
      }
    };
    rebuild3DRef.current = rebuild3D;
    rebuild3D();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(cells.map((x) => x.mesh), false);
      if (hits.length > 0) {
        const { r, c } = hits[0].object.userData;
        const ci = gridRef.current[r]?.[c];
        if (typeof ci === 'number') pickColorRef.current(ci);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    const colors = PALETTE.map((p) => new THREE.Color(p.hex));
    let rafId = 0;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const g = gridRef.current;
      const terr = getTerritory(g);
      for (const cell of cells) {
        const ci = g[cell.r]?.[cell.c] ?? 0;
        const isTerr = terr.has(`${cell.r}:${cell.c}`);
        const targetY = isTerr ? 0.26 : 0.08;
        cell.mesh.position.y += (targetY - cell.mesh.position.y) * 0.22;
        cell.mat.color.lerp(colors[ci], 0.25);
        cell.mat.emissive.lerp(colors[ci], 0.25);
        cell.mat.emissiveIntensity += ((isTerr ? 0.85 : 0.48) - cell.mat.emissiveIntensity) * 0.2;
      }
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      disposeRendererSafely(renderer);
    };
  }, []);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && (initScore > 0 || initLevel > 1));

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-black shrink-0">
            Màn {level}
          </span>
          <span className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 font-black shrink-0">
            🎯 {movesLeft}
          </span>
          <span className="text-[11px] font-bold text-slate-300 truncate">{statusMsg}</span>
        </div>
        <span className="font-black text-cyan-300 flex items-center gap-1 shrink-0">
          <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
        </span>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[200px]' : 'min-h-[280px]'}`}>
        <div ref={mountRef} className="w-full h-full bg-[#070b18]" />

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🌈</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Lấp Màu Lũy Tiến 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chọn màu để lan rộng vùng nổi 3D từ góc trái trên! Biến cả bảng thành 1 màu duy nhất trong số lượt giới hạn!
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => startFresh(false)}
                className="touch-btn btn-3d px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Bắt đầu chơi
              </button>
              {hasSaved && (
                <button
                  type="button"
                  onClick={() => startFresh(true)}
                  className="touch-btn btn-3d px-4 py-2.5 rounded-2xl bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 font-black text-xs"
                >
                  Tiếp tục Màn {initLevel}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'clear' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center gap-2">
            <div className="text-4xl">🌈</div>
            <div className="text-lg font-black text-emerald-300 drop-shadow">{statusMsg}</div>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-xl font-black text-white">HẾT LƯỢT — KẾT THÚC</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="touch-btn btn-3d mt-1 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại
            </button>
          </div>
        )}
      </div>

      {/* 5 Color Picker Buttons + Utilities */}
      <div className={`px-2.5 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5 space-y-1.5' : 'py-2 space-y-2'}`}>
        <div className="grid grid-cols-5 gap-2">
          {PALETTE.map((p, idx) => {
            const isCur = currentColor === idx;
            const isHint = hintColor === idx;
            return (
              <button
                key={p.hex}
                type="button"
                aria-label={`Chọn màu ${p.name}`}
                disabled={phase !== 'playing' || isCur}
                onClick={() => pickColor(idx)}
                className={`touch-btn h-10 rounded-xl transition ${
                  isHint
                    ? 'ring-3 ring-white scale-105'
                    : isCur
                    ? 'opacity-35 scale-90'
                    : 'hover:scale-105'
                }`}
                style={{ backgroundColor: p.hex, boxShadow: `0 0 14px ${p.hex}66` }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={phase !== 'playing'}
            onClick={handleHint}
            className="touch-btn px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 disabled:opacity-40 text-amber-200 text-xs font-black flex items-center gap-1"
          >
            <Lightbulb className="w-3.5 h-3.5" /> Gợi ý
          </button>
          <button
            type="button"
            disabled={phase !== 'playing' || !canUndo}
            onClick={handleUndo}
            className="touch-btn px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 disabled:opacity-40 text-slate-200 text-xs font-black flex items-center gap-1"
          >
            <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
          </button>
          <button
            type="button"
            onClick={() => loadLevel(level, true)}
            className="touch-btn px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Bàn mới
          </button>
        </div>
      </div>
    </div>
  );
};
