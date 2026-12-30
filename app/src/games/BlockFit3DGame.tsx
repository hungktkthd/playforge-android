import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface BlockFit3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 8;
const CELL_GAP = 0.86;

interface PieceDef {
  cells: [number, number][]; // [dr, dc]
  color: string;
}

const PIECE_POOL: PieceDef[] = [
  { cells: [[0, 0]], color: '#facc15' },
  { cells: [[0, 0], [0, 1]], color: '#00f0ff' },
  { cells: [[0, 0], [1, 0]], color: '#00f0ff' },
  { cells: [[0, 0], [0, 1], [0, 2]], color: '#22c55e' },
  { cells: [[0, 0], [1, 0], [2, 0]], color: '#22c55e' },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], color: '#a855f7' },
  { cells: [[0, 0], [1, 0], [1, 1]], color: '#fb923c' },
  { cells: [[0, 1], [1, 0], [1, 1]], color: '#fb923c' },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], color: '#f43f5e' },
  { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], color: '#f43f5e' },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 1]], color: '#38bdf8' },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]], color: '#e879f9' },
];

type Board = (string | null)[][];

function emptyBoard(): Board {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

function rollTray(): (PieceDef | null)[] {
  return [0, 1, 2].map(() => {
    const p = PIECE_POOL[Math.floor(Math.random() * PIECE_POOL.length)];
    return { cells: p.cells.map(([r, c]) => [r, c]), color: p.color };
  });
}

function canPlace(b: Board, piece: PieceDef, r: number, c: number): boolean {
  for (const [dr, dc] of piece.cells) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) return false;
    if (b[nr][nc] !== null) return false;
  }
  return true;
}

function findFullLines(b: Board): { rows: number[]; cols: number[] } {
  const rows: number[] = [];
  const cols: number[] = [];
  for (let r = 0; r < SIZE; r++) {
    if (b[r].every((v) => v !== null)) rows.push(r);
  }
  for (let c = 0; c < SIZE; c++) {
    let full = true;
    for (let r = 0; r < SIZE; r++) {
      if (b[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) cols.push(c);
  }
  return { rows, cols };
}

function hasAnyMove(b: Board, tray: (PieceDef | null)[]): boolean {
  for (const piece of tray) {
    if (!piece) continue;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (canPlace(b, piece, r, c)) return true;
      }
    }
  }
  return false;
}

function findBestPlacement(
  b: Board,
  tray: (PieceDef | null)[]
): { pieceIdx: number; r: number; c: number; cells: [number, number][] } | null {
  let best: { pieceIdx: number; r: number; c: number; cells: [number, number][]; val: number } | null = null;
  tray.forEach((piece, idx) => {
    if (!piece) return;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!canPlace(b, piece, r, c)) continue;
        const nb = cloneBoard(b);
        piece.cells.forEach(([dr, dc]) => {
          nb[r + dr][c + dc] = piece.color;
        });
        const { rows, cols } = findFullLines(nb);
        const lines = rows.length + cols.length;
        const val = lines * 120 + piece.cells.length * 4 - Math.abs(r - 3) - Math.abs(c - 3);
        if (!best || val > best.val) {
          best = {
            pieceIdx: idx,
            r,
            c,
            cells: piece.cells.map(([dr, dc]) => [r + dr, c + dc]),
            val,
          };
        }
      }
    }
  });
  return best;
}

function isValidBoard(raw: any): raw is Board {
  return (
    Array.isArray(raw) &&
    raw.length === SIZE &&
    raw.every((row) => Array.isArray(row) && row.length === SIZE)
  );
}

function makeStarterBoard(): Board {
  const b = emptyBoard();
  // Seed a lively demo pattern so the 3D board pops immediately behind pre-start overlay
  b[3][2] = '#00f0ff'; b[3][3] = '#00f0ff'; b[4][3] = '#a855f7';
  b[5][4] = '#facc15'; b[5][5] = '#22c55e'; b[2][5] = '#f43f5e';
  return b;
}

const PieceMiniGrid: React.FC<{ piece: PieceDef }> = ({ piece }) => {
  const maxR = Math.max(...piece.cells.map(([r]) => r));
  const maxC = Math.max(...piece.cells.map(([, c]) => c));
  const set = new Set(piece.cells.map(([r, c]) => `${r}:${c}`));
  return (
    <div
      className="grid gap-[2px]"
      style={{ gridTemplateColumns: `repeat(${maxC + 1}, 10px)` }}
    >
      {Array.from({ length: maxR + 1 }, (_, r) =>
        Array.from({ length: maxC + 1 }, (_, c) => (
          <div
            key={`${r}-${c}`}
            className="w-[10px] h-[10px] rounded-[2px]"
            style={{
              backgroundColor: set.has(`${r}:${c}`) ? piece.color : 'transparent',
              boxShadow: set.has(`${r}:${c}`) ? `0 0 6px ${piece.color}88` : 'none',
            }}
          />
        ))
      )}
    </div>
  );
};

export const BlockFit3DGame: React.FC<BlockFit3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasValidSave =
    !inRoom && isValidBoard(savedCheckpoint?.board) && Array.isArray(savedCheckpoint?.tray);
  const initBoard = hasValidSave ? cloneBoard(savedCheckpoint.board) : makeStarterBoard();
  const initTray: (PieceDef | null)[] = hasValidSave ? savedCheckpoint.tray : rollTray();
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>(inRoom ? 'playing' : 'ready');
  const [board, setBoard] = useState<Board>(initBoard);
  const [tray, setTray] = useState<(PieceDef | null)[]>(initTray);
  const [selectedIdx, setSelectedIdx] = useState<number>(
    Math.max(0, initTray.findIndex((p) => p !== null))
  );
  const [score, setScore] = useState(initScore);
  const [linesTotal, setLinesTotal] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [banner, setBanner] = useState<string>('Chọn khối rồi chạm bảng 8×8!');

  const phaseRef = useRef<'ready' | 'playing' | 'over'>(inRoom ? 'playing' : 'ready');
  const boardRef = useRef<Board>(initBoard);
  const trayRef = useRef<(PieceDef | null)[]>(initTray);
  const selRef = useRef<number>(Math.max(0, initTray.findIndex((p) => p !== null)));
  const scoreRef = useRef(initScore);
  const hintCellsRef = useRef<[number, number][]>([]);
  const flashCellsRef = useRef<Set<string>>(new Set());
  const flashTimerRef = useRef(0);
  const historyRef = useRef<{ board: Board; tray: (PieceDef | null)[]; score: number }[]>([]);

  const tryPlaceAtRef = useRef<(r: number, c: number) => void>(() => {});

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    historyRef.current = [];
    hintCellsRef.current = [];
    flashCellsRef.current = new Set();
    if (resume && hasValidSave) {
      boardRef.current = cloneBoard(initBoard);
      trayRef.current = initTray.map((p) => (p ? { ...p } : null));
      scoreRef.current = initScore;
    } else {
      boardRef.current = emptyBoard();
      trayRef.current = rollTray();
      scoreRef.current = 0;
      onSaveCheckpoint?.(null, '');
    }
    const firstIdx = Math.max(0, trayRef.current.findIndex((p) => p !== null));
    selRef.current = firstIdx;
    setBoard(cloneBoard(boardRef.current));
    setTray([...trayRef.current]);
    setSelectedIdx(firstIdx);
    setScore(scoreRef.current);
    setLinesTotal(0);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setBanner(resume ? '☁️ Tiếp tục bàn cờ đã lưu!' : '🔷 Chọn khối ở khay rồi chạm ô 3D!');
  };

  const tryPlaceAt = (r: number, c: number) => {
    if (phaseRef.current !== 'playing') return;
    const idx = selRef.current;
    const piece = trayRef.current[idx];
    if (!piece) return;
    if (!canPlace(boardRef.current, piece, r, c)) {
      sfx.lose();
      setBanner('⚠️ Không đủ chỗ tại ô đó!');
      return;
    }

    historyRef.current.push({
      board: cloneBoard(boardRef.current),
      tray: trayRef.current.map((p) => (p ? { ...p } : null)),
      score: scoreRef.current,
    });
    if (historyRef.current.length > 20) historyRef.current.shift();

    const nb = cloneBoard(boardRef.current);
    piece.cells.forEach(([dr, dc]) => {
      nb[r + dr][c + dc] = piece.color;
    });

    const { rows, cols } = findFullLines(nb);
    const lines = rows.length + cols.length;
    const clearedSet = new Set<string>();
    if (lines > 0) {
      rows.forEach((rr) => {
        for (let cc = 0; cc < SIZE; cc++) {
          nb[rr][cc] = null;
          clearedSet.add(`${rr}:${cc}`);
        }
      });
      cols.forEach((cc) => {
        for (let rr = 0; rr < SIZE; rr++) {
          nb[rr][cc] = null;
          clearedSet.add(`${rr}:${cc}`);
        }
      });
      flashCellsRef.current = clearedSet;
      flashTimerRef.current = 0.4;
      setLinesTotal((n) => n + lines);
    }

    const combo = lines >= 2 ? lines * 40 : 0;
    const gained = piece.cells.length * 10 + lines * 100 + combo;
    scoreRef.current += gained;

    const nextTray = [...trayRef.current];
    nextTray[idx] = null;
    const finalTray = nextTray.every((p) => p === null) ? rollTray() : nextTray;

    boardRef.current = nb;
    trayRef.current = finalTray;
    hintCellsRef.current = [];
    const nextSel = finalTray.findIndex((p) => p !== null);
    selRef.current = nextSel >= 0 ? nextSel : 0;

    setBoard(nb);
    setTray(finalTray);
    setSelectedIdx(selRef.current);
    setScore(scoreRef.current);
    setCanUndo(true);
    onLiveScore?.(scoreRef.current);
    if (lines > 0) {
      sfx.score();
      triggerHaptic('medium');
      setBanner(lines >= 2 ? `🔥 XÓA ${lines} HÀNG! +${gained}đ` : `✨ XÓA HÀNG! +${gained}đ`);
    } else {
      sfx.click();
      triggerHaptic('light');
      setBanner(`+${gained}đ`);
    }

    if (!hasAnyMove(nb, finalTray)) {
      if (inRoom) {
        // Auto-clear middle 2 rows so 60s race keeps flowing
        for (let rr = 3; rr <= 4; rr++) {
          for (let cc = 0; cc < SIZE; cc++) nb[rr][cc] = null;
        }
        boardRef.current = cloneBoard(nb);
        setBoard(cloneBoard(nb));
        setBanner('🔄 Hết nước! Tự mở 2 hàng để đua tiếp!');
      } else {
        phaseRef.current = 'over';
        setPhase('over');
        setBanner('🏁 Hết chỗ đặt khối!');
        onSaveCheckpoint?.(null, '');
        onSubmitScore?.(scoreRef.current);
        return;
      }
    } else if (!inRoom) {
      onSaveCheckpoint?.(
        { board: nb, tray: finalTray, score: scoreRef.current },
        `${scoreRef.current} đ`,
        { score: scoreRef.current }
      );
    }
  };
  tryPlaceAtRef.current = tryPlaceAt;

  const handleHint = () => {
    if (phaseRef.current !== 'playing') return;
    const best = findBestPlacement(boardRef.current, trayRef.current);
    if (!best) return;
    sfx.click();
    selRef.current = best.pieceIdx;
    hintCellsRef.current = best.cells;
    setSelectedIdx(best.pieceIdx);
    setBanner(`💡 Gợi ý: Chạm Hàng ${best.r + 1}, Cột ${best.c + 1}`);
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing') return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    boardRef.current = prev.board;
    trayRef.current = prev.tray;
    scoreRef.current = prev.score;
    hintCellsRef.current = [];
    const nextSel = Math.max(0, prev.tray.findIndex((p) => p !== null));
    selRef.current = nextSel;
    setBoard(prev.board);
    setTray(prev.tray);
    setScore(prev.score);
    setSelectedIdx(nextSel);
    setCanUndo(historyRef.current.length > 0);
    setBanner('↩️ Đã hoàn tác lượt đặt');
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
      const dist = aspect < 0.85 ? Math.min(18.0, 11.4 / aspect) : 11.6;
      camera.position.set(0, dist * 0.78, dist * 0.62);
      camera.lookAt(0, 0, 0.15);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.65));
    const key = new THREE.DirectionalLight('#f8fafc', 1.25);
    key.position.set(5, 11, 8);
    scene.add(key);
    const lC = new THREE.PointLight('#00f0ff', 1.8, 18);
    lC.position.set(-4, 5, 4);
    const lV = new THREE.PointLight('#a855f7', 1.6, 18);
    lV.position.set(4, 5, -4);
    scene.add(lC, lV);

    const boardW = SIZE * CELL_GAP + 0.55;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(boardW, 0.44, boardW),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0c4a6e',
        emissiveIntensity: 0.4,
        metalness: 0.55,
        roughness: 0.25,
      })
    );
    base.position.y = -0.26;
    scene.add(base);

    const slotGeo = new THREE.BoxGeometry(CELL_GAP * 0.86, 0.08, CELL_GAP * 0.86);
    const cubeGeo = new THREE.BoxGeometry(CELL_GAP * 0.84, 0.48, CELL_GAP * 0.84);
    const slotMeshes: THREE.Mesh[] = [];
    const blockMeshes: THREE.Mesh[][] = [];
    const blockMats: THREE.MeshStandardMaterial[][] = [];
    const hintMeshes: THREE.Mesh[][] = [];

    const slotMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#0f172a',
      emissiveIntensity: 0.45,
      metalness: 0.4,
      roughness: 0.35,
    });
    const hintMat = new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.65,
    });

    for (let r = 0; r < SIZE; r++) {
      blockMeshes[r] = [];
      blockMats[r] = [];
      hintMeshes[r] = [];
      for (let c = 0; c < SIZE; c++) {
        const x = (c - (SIZE - 1) / 2) * CELL_GAP;
        const z = (r - (SIZE - 1) / 2) * CELL_GAP;

        const slot = new THREE.Mesh(slotGeo, slotMat);
        slot.position.set(x, 0.0, z);
        slot.userData = { r, c };
        scene.add(slot);
        slotMeshes.push(slot);

        const initVal = boardRef.current[r][c];
        const mat = new THREE.MeshStandardMaterial({
          color: initVal || '#00f0ff',
          emissive: initVal || '#00f0ff',
          emissiveIntensity: 0.72,
          metalness: 0.3,
          roughness: 0.2,
        });
        const cube = new THREE.Mesh(cubeGeo, mat);
        cube.position.set(x, 0.28, z);
        cube.visible = Boolean(initVal);
        cube.userData = { r, c };
        scene.add(cube);
        blockMeshes[r][c] = cube;
        blockMats[r][c] = mat;

        const hm = new THREE.Mesh(slotGeo, hintMat);
        hm.position.set(x, 0.08, z);
        hm.visible = false;
        scene.add(hm);
        hintMeshes[r][c] = hm;
      }
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const targets = [...slotMeshes, ...blockMeshes.flat().filter((m) => m.visible)];
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length > 0) {
        const { r, c } = hits[0].object.userData;
        if (typeof r === 'number' && typeof c === 'number') {
          tryPlaceAtRef.current(r, c);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    let clock = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      clock += dt;

      if (flashTimerRef.current > 0) {
        flashTimerRef.current -= dt;
        if (flashTimerRef.current <= 0) flashCellsRef.current = new Set();
      }

      const b = boardRef.current;
      const hintSet = new Set(hintCellsRef.current.map(([r, c]) => `${r}:${c}`));

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const val = b[r][c];
          const cube = blockMeshes[r][c];
          const mat = blockMats[r][c];
          const key = `${r}:${c}`;
          if (flashCellsRef.current.has(key)) {
            cube.visible = true;
            mat.color.set('#ffffff');
            mat.emissive.set('#fde047');
            mat.emissiveIntensity = 1.6;
            cube.scale.setScalar(1.08);
          } else if (val) {
            cube.visible = true;
            mat.color.set(val);
            mat.emissive.set(val);
            mat.emissiveIntensity = 0.72;
            cube.scale.setScalar(1);
          } else {
            cube.visible = false;
          }

          const hm = hintMeshes[r][c];
          hm.visible = hintSet.has(key);
          if (hm.visible) {
            hm.position.y = 0.08 + Math.sin(clock * 8) * 0.05;
          }
        }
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

  const hasSaved = !inRoom && hasValidSave && initScore > 0;

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-purple-300 font-black shrink-0">
            Hàng {linesTotal}
          </span>
          <span className="text-[11px] font-bold text-slate-300 truncate">{banner}</span>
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
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🔷</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Xếp Khối Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chọn 1 trong 3 khối ở khay rồi chạm ô 3D trên bàn 8×8. Lấp đầy hàng ngang hoặc dọc để nổ combo điểm khủng!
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
                  Tiếp tục ({initScore} đ)
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-xl font-black text-white">HẾT NƯỚC ĐI</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <div className="text-xs text-slate-300">Đã phá {linesTotal} hàng</div>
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

      {/* 3-Piece Tray + Utility Buttons */}
      <div className={`px-2.5 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5 space-y-1.5' : 'py-2 space-y-2'}`}>
        <div className="grid grid-cols-3 gap-2">
          {tray.map((p, idx) => (
            <button
              key={idx}
              type="button"
              disabled={!p || phase !== 'playing'}
              aria-label={`Chọn khối ${idx + 1}`}
              onClick={() => {
                if (!p) return;
                sfx.click();
                selRef.current = idx;
                hintCellsRef.current = [];
                setSelectedIdx(idx);
              }}
              className={`touch-btn h-14 rounded-xl border flex items-center justify-center transition ${
                !p
                  ? 'bg-slate-900/40 border-slate-800/60 opacity-30'
                  : selectedIdx === idx
                  ? 'bg-cyan-500/20 border-cyan-400 ring-2 ring-cyan-400/50'
                  : 'bg-slate-900 border-slate-700 hover:border-slate-500'
              }`}
            >
              {p ? <PieceMiniGrid piece={p} /> : <span className="text-[10px] text-slate-600">Đã đặt</span>}
            </button>
          ))}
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
            onClick={() => startFresh(false)}
            className="touch-btn px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Bàn mới
          </button>
        </div>
      </div>
    </div>
  );
};
