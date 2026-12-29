import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Sudoku3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 6;
const GAP = 0.94;

// Valid 6x6 Sudoku (2 rows x 3 cols sub-boxes)
const BASE_GRID: number[][] = [
  [1, 2, 3, 4, 5, 6],
  [4, 5, 6, 1, 2, 3],
  [2, 3, 1, 5, 6, 4],
  [5, 6, 4, 2, 3, 1],
  [3, 1, 2, 6, 4, 5],
  [6, 4, 5, 3, 1, 2],
];

function shuffle<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function generateSudoku(level: number): {
  solution: number[][];
  puzzle: number[][];
  fixed: boolean[][];
} {
  const digits = shuffle([1, 2, 3, 4, 5, 6]);
  let g = BASE_GRID.map((row) => row.map((v) => digits[v - 1]));

  // Shuffle rows inside each 2-row band
  const bands = shuffle([0, 1, 2]);
  const nextRows: number[][] = [];
  for (const b of bands) {
    const sub = shuffle([b * 2, b * 2 + 1]);
    nextRows.push(g[sub[0]], g[sub[1]]);
  }
  g = nextRows;

  // Shuffle cols inside each 3-col stack
  const stacks = shuffle([0, 1]);
  const colOrder: number[] = [];
  for (const s of stacks) {
    colOrder.push(...shuffle([s * 3, s * 3 + 1, s * 3 + 2]));
  }
  const solution = g.map((row) => colOrder.map((c) => row[c]));
  const puzzle = solution.map((row) => [...row]);
  const fixed: boolean[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(true));

  const blanks = Math.min(20, 9 + level * 2);
  const coords = shuffle(
    Array.from({ length: SIZE * SIZE }, (_, idx) => [Math.floor(idx / SIZE), idx % SIZE] as [number, number])
  );
  for (let i = 0; i < blanks; i++) {
    const [r, c] = coords[i];
    puzzle[r][c] = 0;
    fixed[r][c] = false;
  }
  return { solution, puzzle, fixed };
}

function hasConflict(grid: number[][], r: number, c: number): boolean {
  const val = grid[r][c];
  if (val === 0) return false;
  for (let i = 0; i < SIZE; i++) {
    if (i !== c && grid[r][i] === val) return true;
    if (i !== r && grid[i][c] === val) return true;
  }
  const br = Math.floor(r / 2) * 2;
  const bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 2; rr++) {
    for (let cc = bc; cc < bc + 3; cc++) {
      if ((rr !== r || cc !== c) && grid[rr][cc] === val) return true;
    }
  }
  return false;
}

function makeDigitTexture(val: number, style: 'fixed' | 'user' | 'error' | 'empty'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const bg =
    style === 'fixed'
      ? '#0f274a'
      : style === 'error'
      ? '#4c0519'
      : style === 'user'
      ? '#064e3b'
      : '#111827';
  const stroke =
    style === 'fixed'
      ? '#38bdf8'
      : style === 'error'
      ? '#fb7185'
      : style === 'user'
      ? '#34d399'
      : '#334155';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 120);
  if (val > 0) {
    ctx.fillStyle =
      style === 'fixed' ? '#e0f2fe' : style === 'error' ? '#fda4af' : '#6ee7b7';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(val), 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const Sudoku3DGame: React.FC<Sudoku3DGameProps> = ({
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
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [hintDigit, setHintDigit] = useState<number | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Chạm ô trống rồi điền số 1–6!');

  const phaseRef = useRef<'ready' | 'playing' | 'clear'>(inRoom ? 'playing' : 'ready');
  const levelRef = useRef(initLevel);
  const scoreRef = useRef(initScore);
  const movesRef = useRef(0);
  const clearingRef = useRef(false);
  const selectedRef = useRef<[number, number] | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  const dataRef = useRef(generateSudoku(initLevel));
  const historyRef = useRef<{ r: number; c: number; prev: number; prevMoves: number }[]>([]);

  useEffect(
    () => () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    },
    []
  );

  const loadLevel = (lvl: number, keepScore: boolean) => {
    if (clearTimerRef.current) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    dataRef.current = generateSudoku(lvl);
    levelRef.current = lvl;
    movesRef.current = 0;
    clearingRef.current = false;
    selectedRef.current = null;
    historyRef.current = [];
    if (!keepScore) scoreRef.current = 0;

    setLevel(lvl);
    setScore(scoreRef.current);
    setMoves(0);
    setSelected(null);
    setHintDigit(null);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg(`Màn ${lvl} — Điền đủ số 1–6 không trùng!`);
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

  const applyDigit = (digit: number) => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const sel = selectedRef.current;
    if (!sel) {
      setStatusMsg('⚠️ Hãy chạm 1 ô trống trên bàn 3D trước!');
      return;
    }
    const [r, c] = sel;
    const d = dataRef.current;
    if (d.fixed[r][c]) {
      setStatusMsg('⚠️ Ô này là số cố định!');
      return;
    }
    if (d.puzzle[r][c] === digit) return;

    sfx.click();
    triggerHaptic('light');
    historyRef.current.push({ r, c, prev: d.puzzle[r][c], prevMoves: movesRef.current });
    if (historyRef.current.length > 40) historyRef.current.shift();

    d.puzzle[r][c] = digit;
    movesRef.current += 1;
    setMoves(movesRef.current);
    setHintDigit(null);
    setCanUndo(true);

    const isErr = hasConflict(d.puzzle, r, c);
    if (isErr) {
      sfx.lose();
      setStatusMsg(`⚠️ Số ${digit} bị trùng hàng/cột/khối!`);
      return;
    }

    // Check solved
    let allFilled = true;
    let anyErr = false;
    for (let rr = 0; rr < SIZE; rr++) {
      for (let cc = 0; cc < SIZE; cc++) {
        if (d.puzzle[rr][cc] === 0) allFilled = false;
        if (hasConflict(d.puzzle, rr, cc)) anyErr = true;
      }
    }
    if (allFilled && !anyErr) {
      clearingRef.current = true;
      const gained = 220 + levelRef.current * 60;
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
      setStatusMsg(`🎉 HOÀN TẤT SUDOKU MÀN ${levelRef.current}! +${gained}đ`);

      clearTimerRef.current = window.setTimeout(() => {
        loadLevel(levelRef.current + 1, true);
      }, 950);
    } else {
      setStatusMsg(`Đã điền ${digit} vào (${r + 1},${c + 1})`);
    }
  };

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const d = dataRef.current;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!d.fixed[r][c] && d.puzzle[r][c] !== d.solution[r][c]) {
          sfx.click();
          selectedRef.current = [r, c];
          setSelected([r, c]);
          setHintDigit(d.solution[r][c]);
          setStatusMsg(`💡 Gợi ý: Ô (${r + 1},${c + 1}) điền số ${d.solution[r][c]}`);
          return;
        }
      }
    }
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    dataRef.current.puzzle[prev.r][prev.c] = prev.prev;
    movesRef.current = prev.prevMoves;
    setMoves(prev.prevMoves);
    setHintDigit(null);
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác 1 ô');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '6') applyDigit(Number(e.key));
      else if (e.key === 'Backspace' || e.key === 'Delete') applyDigit(0);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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
      const dist = aspect < 0.85 ? Math.min(15.5, 9.2 / aspect) : 9.8;
      camera.position.set(0, dist * 0.84, dist * 0.5);
      camera.lookAt(0, 0, 0.1);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#f8fafc', 0.88));
    const dir = new THREE.DirectionalLight('#f8fafc', 0.9);
    dir.position.set(3, 10, 5);
    scene.add(dir);

    // Pre-build textures
    const texCache: Record<string, THREE.CanvasTexture> = {};
    const getTex = (val: number, style: 'fixed' | 'user' | 'error' | 'empty') => {
      const k = `${val}:${style}`;
      if (!texCache[k]) texCache[k] = makeDigitTexture(val, style);
      return texCache[k];
    };

    const baseW = SIZE * GAP + 0.5;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(baseW, 0.36, baseW),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#0c4a6e', emissiveIntensity: 0.42 })
    );
    base.position.y = -0.22;
    scene.add(base);

    // 2x3 sub-box neon divider lines
    const divMat = new THREE.MeshBasicMaterial({ color: '#00f0ff' });
    const vDiv = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, baseW - 0.2), divMat);
    vDiv.position.set(0, 0.08, 0);
    const hDiv1 = new THREE.Mesh(new THREE.BoxGeometry(baseW - 0.2, 0.44, 0.06), divMat);
    hDiv1.position.set(0, 0.08, -GAP);
    const hDiv2 = new THREE.Mesh(new THREE.BoxGeometry(baseW - 0.2, 0.44, 0.06), divMat);
    hDiv2.position.set(0, 0.08, GAP);
    scene.add(vDiv, hDiv1, hDiv2);

    const tileGeo = new THREE.BoxGeometry(GAP * 0.86, 0.34, GAP * 0.86);
    const capGeo = new THREE.PlaneGeometry(GAP * 0.84, GAP * 0.84);
    const hitMeshes: THREE.Mesh[] = [];
    const capMats: THREE.MeshBasicMaterial[][] = [];
    const tileMeshes: THREE.Mesh[][] = [];

    const coordX = (c: number) => (c - (SIZE - 1) / 2) * GAP;
    const coordZ = (r: number) => (r - (SIZE - 1) / 2) * GAP;

    for (let r = 0; r < SIZE; r++) {
      capMats[r] = [];
      tileMeshes[r] = [];
      for (let c = 0; c < SIZE; c++) {
        const m = new THREE.Mesh(
          tileGeo,
          new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.3, roughness: 0.4 })
        );
        m.position.set(coordX(c), 0.04, coordZ(r));
        m.userData = { r, c };
        scene.add(m);
        tileMeshes[r][c] = m;
        hitMeshes.push(m);

        const cm = new THREE.MeshBasicMaterial({ map: getTex(0, 'empty') });
        const cap = new THREE.Mesh(capGeo, cm);
        cap.rotation.x = -Math.PI / 2;
        cap.position.set(coordX(c), 0.22, coordZ(r));
        cap.userData = { r, c };
        scene.add(cap);
        capMats[r][c] = cm;
      }
    }

    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(GAP * 0.43, GAP * 0.52, 4),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.rotation.z = Math.PI / 4;
    selRing.visible = false;
    scene.add(selRing);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const { r, c } = hits[0].object.userData;
        if (typeof r === 'number' && typeof c === 'number') {
          sfx.click();
          selectedRef.current = [r, c];
          setSelected([r, c]);
          setHintDigit(null);
          setStatusMsg(
            dataRef.current.fixed[r][c]
              ? `Ô (${r + 1},${c + 1}) cố định`
              : `Đã chọn ô (${r + 1},${c + 1}) — chọn số 1–6!`
          );
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const d = dataRef.current;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const v = d.puzzle[r][c];
          const style: 'fixed' | 'user' | 'error' | 'empty' =
            v === 0
              ? 'empty'
              : d.fixed[r][c]
              ? 'fixed'
              : hasConflict(d.puzzle, r, c)
              ? 'error'
              : 'user';
          const targetTex = getTex(v, style);
          if (capMats[r][c].map !== targetTex) {
            capMats[r][c].map = targetTex;
            capMats[r][c].needsUpdate = true;
          }
        }
      }
      if (selectedRef.current) {
        const [sr, sc] = selectedRef.current;
        selRing.visible = true;
        selRing.position.set(coordX(sc), 0.25, coordZ(sr));
      } else {
        selRing.visible = false;
      }
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      Object.values(texCache).forEach((t) => t.dispose());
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
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🔢</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Sudoku Mini 6×6 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Điền số 1–6 không trùng hàng, cột & khối 2×3! Hỗ trợ Gợi ý & Hoàn tác thông minh!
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

      {/* Digit Pad + Utilities */}
      <div className={`px-2.5 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5 space-y-1.5' : 'py-2 space-y-2'}`}>
        <div className="grid grid-cols-7 gap-1.5">
          {[1, 2, 3, 4, 5, 6].map((num) => (
            <button
              key={num}
              type="button"
              disabled={phase !== 'playing' || !selected}
              onClick={() => applyDigit(num)}
              className={`touch-btn py-2 rounded-xl text-xs font-black border transition ${
                hintDigit === num
                  ? 'bg-amber-400 border-amber-200 text-slate-950 scale-105'
                  : 'bg-slate-900 border-cyan-500/40 disabled:opacity-40 text-cyan-100 hover:bg-cyan-500/20'
              }`}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={phase !== 'playing' || !selected}
            aria-label="Xóa ô"
            onClick={() => applyDigit(0)}
            className="touch-btn py-2 rounded-xl bg-rose-500/15 border border-rose-400/35 disabled:opacity-40 text-rose-200 text-xs font-black"
          >
            ✕
          </button>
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
            <RotateCcw className="w-3.5 h-3.5" /> Bàn mới ({moves})
          </button>
        </div>
      </div>
    </div>
  );
};
