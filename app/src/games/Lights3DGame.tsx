import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Lights3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

function sizeForLevel(level: number): number {
  if (level <= 1) return 3;
  if (level <= 3) return 4;
  return 5;
}

function makeEmpty(size: number): boolean[][] {
  return Array.from({ length: size }, () => Array(size).fill(false));
}

function applyToggle(grid: boolean[][], r: number, c: number): boolean[][] {
  const size = grid.length;
  const next = grid.map((row) => [...row]);
  const deltas: [number, number][] = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const [dr, dc] of deltas) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
      next[nr][nc] = !next[nr][nc];
    }
  }
  return next;
}

function generateLevel(level: number): {
  size: number;
  grid: boolean[][];
  solution: Set<string>;
} {
  const size = sizeForLevel(level);
  let grid = makeEmpty(size);
  const solution = new Set<string>();
  const targetFlips = Math.min(size * size - 1, 2 + level);

  let tries = 0;
  while (solution.size < targetFlips && tries < 200) {
    tries++;
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    const key = `${r}:${c}`;
    if (solution.has(key)) continue;
    solution.add(key);
    grid = applyToggle(grid, r, c);
  }
  // Ensure at least one light is ON
  if (!grid.some((row) => row.some(Boolean))) {
    const r = Math.floor(size / 2);
    const c = Math.floor(size / 2);
    solution.add(`${r}:${c}`);
    grid = applyToggle(grid, r, c);
  }
  return { size, grid, solution };
}

function countOn(grid: boolean[][]): number {
  let n = 0;
  for (const row of grid) for (const v of row) if (v) n++;
  return n;
}

export const Lights3DGame: React.FC<Lights3DGameProps> = ({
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

  const [phase, setPhase] = useState<'ready' | 'playing' | 'clear'>(inRoom ? 'playing' : 'ready');
  const [level, setLevel] = useState(initLevel);
  const [score, setScore] = useState(initScore);
  const [moves, setMoves] = useState(0);
  const [lightsOn, setLightsOn] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Tắt hết đèn phát sáng để qua màn!');

  const phaseRef = useRef<'ready' | 'playing' | 'clear'>(inRoom ? 'playing' : 'ready');
  const levelRef = useRef(initLevel);
  const scoreRef = useRef(initScore);
  const movesRef = useRef(0);
  const clearingRef = useRef(false);
  const hintCellRef = useRef<string | null>(null);
  const clearTimerRef = useRef<number | null>(null);

  const puzzleRef = useRef<{
    size: number;
    grid: boolean[][];
    solution: Set<string>;
    initialGrid: boolean[][];
    initialSolution: Set<string>;
  }>((() => {
    const gen = generateLevel(initLevel);
    return {
      size: gen.size,
      grid: gen.grid,
      solution: gen.solution,
      initialGrid: gen.grid.map((r) => [...r]),
      initialSolution: new Set(gen.solution),
    };
  })());

  const historyRef = useRef<{ grid: boolean[][]; solution: Set<string>; moves: number }[]>([]);
  const rebuildGrid3DRef = useRef<() => void>(() => {});
  const toggleCellRef = useRef<(r: number, c: number) => void>(() => {});

  useEffect(() => {
    setLightsOn(countOn(puzzleRef.current.grid));
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  const loadLevel = (lvl: number, keepScore: boolean) => {
    if (clearTimerRef.current) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    const gen = generateLevel(lvl);
    puzzleRef.current = {
      size: gen.size,
      grid: gen.grid,
      solution: gen.solution,
      initialGrid: gen.grid.map((r) => [...r]),
      initialSolution: new Set(gen.solution),
    };
    historyRef.current = [];
    hintCellRef.current = null;
    clearingRef.current = false;
    levelRef.current = lvl;
    movesRef.current = 0;
    if (!keepScore) scoreRef.current = 0;

    setLevel(lvl);
    setScore(scoreRef.current);
    setMoves(0);
    setLightsOn(countOn(gen.grid));
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg(`Màn ${lvl} (${gen.size}×${gen.size}) — Tắt hết đèn!`);
    rebuildGrid3DRef.current();
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (resume) {
      loadLevel(initLevel, true);
      setStatusMsg(`☁️ Tiếp tục Màn ${initLevel}`);
    } else {
      onSaveCheckpoint?.(null, '');
      loadLevel(1, false);
    }
  };

  const handleToggleCell = (r: number, c: number) => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const p = puzzleRef.current;
    if (r < 0 || r >= p.size || c < 0 || c >= p.size) return;

    sfx.click();
    triggerHaptic('light');

    historyRef.current.push({
      grid: p.grid.map((row) => [...row]),
      solution: new Set(p.solution),
      moves: movesRef.current,
    });
    if (historyRef.current.length > 40) historyRef.current.shift();

    p.grid = applyToggle(p.grid, r, c);
    const key = `${r}:${c}`;
    if (p.solution.has(key)) p.solution.delete(key);
    else p.solution.add(key);

    movesRef.current += 1;
    hintCellRef.current = null;

    const rem = countOn(p.grid);
    setMoves(movesRef.current);
    setLightsOn(rem);
    setCanUndo(true);

    if (rem === 0) {
      clearingRef.current = true;
      const eff = Math.max(0, 60 - movesRef.current * 4);
      const gained = 150 + levelRef.current * 40 + eff;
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
      setStatusMsg(`🎉 Hoàn tất Màn ${levelRef.current}! +${gained}đ`);

      clearTimerRef.current = window.setTimeout(() => {
        loadLevel(levelRef.current + 1, true);
      }, 950);
    } else {
      setStatusMsg(`Còn ${rem} đèn sáng • ${movesRef.current} lượt`);
    }
  };
  toggleCellRef.current = handleToggleCell;

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const first = puzzleRef.current.solution.values().next().value as string | undefined;
    if (!first) return;
    sfx.click();
    hintCellRef.current = first;
    const [rr, cc] = first.split(':').map(Number);
    setStatusMsg(`💡 Gợi ý: Chạm Hàng ${rr + 1}, Cột ${cc + 1}`);
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    puzzleRef.current.grid = prev.grid;
    puzzleRef.current.solution = prev.solution;
    movesRef.current = prev.moves;
    hintCellRef.current = null;
    setMoves(prev.moves);
    setLightsOn(countOn(prev.grid));
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác nước đi');
  };

  const handleResetLevel = () => {
    if (clearingRef.current) return;
    sfx.click();
    const p = puzzleRef.current;
    p.grid = p.initialGrid.map((row) => [...row]);
    p.solution = new Set(p.initialSolution);
    historyRef.current = [];
    movesRef.current = 0;
    hintCellRef.current = null;
    setMoves(0);
    setLightsOn(countOn(p.grid));
    setCanUndo(false);
    setStatusMsg('🔄 Đã đặt lại màn chơi!');
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b18');
    scene.fog = new THREE.Fog('#070b18', 24, 56);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor('#070b18', 1);
    renderer.setPixelRatio(get3DPixelRatio());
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
      const dist = aspect < 0.85 ? Math.min(14.0, 8.2 / aspect) : 9.4;
      camera.position.set(0, dist * 0.72, dist * 0.68);
      camera.lookAt(0, 0, 0.15);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    // Lighting
    scene.add(new THREE.AmbientLight('#cbd5e1', 0.62));
    const key = new THREE.DirectionalLight('#f8fafc', 1.25);
    key.position.set(4, 10, 7);
    scene.add(key);
    const lCyan = new THREE.PointLight('#00f0ff', 1.7, 16);
    lCyan.position.set(-4, 4, 3);
    const lViolet = new THREE.PointLight('#a855f7', 1.6, 16);
    lViolet.position.set(4, 4, -3);
    scene.add(lCyan, lViolet);

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const hintRing = new THREE.Mesh(
      new THREE.RingGeometry(0.46, 0.58, 28),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    hintRing.rotation.x = -Math.PI / 2;
    hintRing.visible = false;
    scene.add(hintRing);

    let cells: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; r: number; c: number; x: number; z: number }[] = [];
    let pedestal: THREE.Mesh | null = null;

    const rebuildGrid3D = () => {
      if (pedestal) {
        scene.remove(pedestal);
        pedestal = null;
      }
      boardGroup.clear();
      cells = [];
      const size = puzzleRef.current.size;
      const gap = size <= 3 ? 1.48 : size === 4 ? 1.22 : 1.02;
      const tileW = gap * 0.84;

      const baseW = size * gap + 0.55;
      pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(baseW, 0.42, baseW),
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          emissive: '#0c4a6e',
          emissiveIntensity: 0.35,
          metalness: 0.55,
          roughness: 0.3,
        })
      );
      pedestal.position.y = -0.26;
      scene.add(pedestal);

      const geo = new THREE.BoxGeometry(tileW, 0.56, tileW);
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = (c - (size - 1) / 2) * gap;
          const z = (r - (size - 1) / 2) * gap;
          const isOn = Boolean(puzzleRef.current.grid[r]?.[c]);
          const mat = new THREE.MeshStandardMaterial({
            color: isOn ? '#22d3ee' : '#1e1b4b',
            emissive: isOn ? '#00f0ff' : '#312e81',
            emissiveIntensity: isOn ? 1.05 : 0.25,
            metalness: 0.35,
            roughness: 0.2,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(x, isOn ? 0.34 : 0.04, z);
          mesh.userData = { r, c };
          boardGroup.add(mesh);
          cells.push({ mesh, mat, r, c, x, z });
        }
      }
      hintRing.scale.setScalar(size <= 3 ? 1.25 : size === 4 ? 1.05 : 0.9);
    };
    rebuildGrid3DRef.current = rebuildGrid3D;
    rebuildGrid3D();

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
        if (typeof r === 'number' && typeof c === 'number') {
          toggleCellRef.current(r, c);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    let clock = 0;
    const onColor = new THREE.Color('#22d3ee');
    const onEmissive = new THREE.Color('#00f0ff');
    const offColor = new THREE.Color('#1e1b4b');
    const offEmissive = new THREE.Color('#312e81');

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      clock += dt;

      const g = puzzleRef.current.grid;
      const lerp = Math.min(1, dt * 12);
      let hintTarget: { x: number; z: number } | null = null;

      for (const cell of cells) {
        const isOn = Boolean(g[cell.r]?.[cell.c]);
        const targetY = isOn ? 0.34 : 0.04;
        cell.mesh.position.y += (targetY - cell.mesh.position.y) * lerp;
        cell.mat.color.lerp(isOn ? onColor : offColor, lerp);
        cell.mat.emissive.lerp(isOn ? onEmissive : offEmissive, lerp);
        cell.mat.emissiveIntensity += ((isOn ? 0.95 : 0.22) - cell.mat.emissiveIntensity) * lerp;
        if (hintCellRef.current === `${cell.r}:${cell.c}`) {
          hintTarget = { x: cell.x, z: cell.z };
        }
      }

      if (hintTarget) {
        hintRing.visible = true;
        hintRing.position.set(hintTarget.x, 0.72 + Math.sin(clock * 8) * 0.08, hintTarget.z);
        hintRing.rotation.z = clock * 2;
      } else {
        hintRing.visible = false;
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
            💡 {lightsOn}
          </span>
          <span className="text-[11px] font-bold text-slate-300 truncate">{statusMsg}</span>
        </div>
        <span className="font-black text-cyan-300 flex items-center gap-1 shrink-0">
          <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
        </span>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[210px]' : 'min-h-[290px]'}`}>
        <div ref={mountRef} className="w-full h-full bg-[#070b18]" />

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">💡</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Tắt Đèn Ma Trận 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chạm 1 khối tinh thể để đảo sáng khối đó & 4 ô kề. Tắt toàn bộ đèn để qua màn — 100% có lời giải & Gợi ý chuẩn xác!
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
            <div className="text-4xl">🎉</div>
            <div className="text-lg font-black text-emerald-300 drop-shadow">{statusMsg}</div>
          </div>
        )}
      </div>

      {/* Action Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 flex items-center justify-center gap-2 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'playing'}
          onClick={handleHint}
          className="touch-btn px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 disabled:opacity-40 text-amber-200 text-xs font-black flex items-center gap-1"
        >
          <Lightbulb className="w-3.5 h-3.5" /> Gợi ý
        </button>
        <button
          type="button"
          disabled={phase !== 'playing' || !canUndo}
          onClick={handleUndo}
          className="touch-btn px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 disabled:opacity-40 text-slate-200 text-xs font-black flex items-center gap-1"
        >
          <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
        </button>
        <button
          type="button"
          onClick={handleResetLevel}
          className="touch-btn px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Đặt lại ({moves})
        </button>
      </div>
    </div>
  );
};
