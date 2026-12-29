import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flag, Flame, Pause, Pickaxe, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Mine3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 8;
const MINES = 10;
const SAFE_TOTAL = SIZE * SIZE - MINES;
const CELL_GAP = 1.06;

const NUM_COLORS: Record<number, string> = {
  1: '#38bdf8',
  2: '#4ade80',
  3: '#f43f5e',
  4: '#c084fc',
  5: '#fb923c',
  6: '#2dd4bf',
  7: '#facc15',
  8: '#e2e8f0',
};

function makeLabelTexture(text: string, color: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 128);
  if (text) {
    ctx.fillStyle = color;
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 68);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface CellState {
  r: number;
  c: number;
  mine: boolean;
  adj: number;
  revealed: boolean;
  flagged: boolean;
  mesh: THREE.Mesh;
  topMat: THREE.MeshStandardMaterial;
}

export const Mine3DGame: React.FC<Mine3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState(0);
  const [flagsLeft, setFlagsLeft] = useState(MINES);
  const [safeLeft, setSafeLeft] = useState(SAFE_TOTAL);
  const [flagMode, setFlagMode] = useState(false);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState(false);
  const [gameOver, setGameOver] = useState<'win' | 'lose' | null>(null);

  const flagModeRef = useRef(false);
  const stateRef = useRef({
    score: 0,
    started: Boolean(inRoom),
    paused: false,
    over: false,
    firstClick: true,
    safeRevealed: 0,
    flagsUsed: 0,
  });

  const resetFnRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  useEffect(() => {
    flagModeRef.current = flagMode;
  }, [flagMode]);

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
    if (next && st.score > 0) {
      onSaveCheckpoint?.(
        { score: st.score, safeRevealed: st.safeRevealed },
        `Dò mìn • Đã mở ${st.safeRevealed}/${SAFE_TOTAL} • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  void savedCheckpoint;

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
    const boardSpan = SIZE * CELL_GAP + 0.8;
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (44 * Math.PI) / 360;
      const hTan = Math.tan(halfVFov) * aspect;
      const vTan = Math.tan(halfVFov);
      const distForWidth = (boardSpan * 0.58) / hTan;
      const distForHeight = (boardSpan * 0.6) / vTan;
      const dist = Math.max(11.0, Math.min(29.0, Math.max(distForWidth, distForHeight)));
      camera.position.set(0, dist * 0.86, dist * 0.52);
      camera.lookAt(0, 0, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 1.0));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 15, 7);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 10, 24);
    cyanLight.position.set(-5, 6, 4);
    scene.add(cyanLight);

    // Base frame
    const baseGeo = new THREE.BoxGeometry(boardSpan, 0.35, boardSpan);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0b1224,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.18,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, -0.35, 0);
    scene.add(base);

    // Cached textures
    const hiddenTex = makeLabelTexture('', '#fff', '#1e293b');
    const flagTex = makeLabelTexture('🚩', '#facc15', '#312e81');
    const mineTex = makeLabelTexture('💣', '#fff', '#7f1d1d');
    const safeZeroTex = makeLabelTexture('', '#fff', '#0f172a');
    const numTextures: Record<number, THREE.CanvasTexture> = {};
    for (let n = 1; n <= 8; n++) {
      numTextures[n] = makeLabelTexture(String(n), NUM_COLORS[n], '#0f172a');
    }

    const cubeGeo = new THREE.BoxGeometry(0.92, 0.42, 0.92);
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x162238,
      emissive: 0x0284c7,
      emissiveIntensity: 0.12,
      roughness: 0.4,
    });

    const cells: CellState[][] = [];
    const pickMeshes: THREE.Mesh[] = [];
    const offset = ((SIZE - 1) * CELL_GAP) / 2;

    for (let r = 0; r < SIZE; r++) {
      const rowArr: CellState[] = [];
      for (let c = 0; c < SIZE; c++) {
        const topMat = new THREE.MeshStandardMaterial({
          map: hiddenTex,
          roughness: 0.35,
          metalness: 0.15,
        });
        const mesh = new THREE.Mesh(cubeGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
        mesh.position.set(c * CELL_GAP - offset, 0, r * CELL_GAP - offset);
        mesh.userData = { r, c };
        scene.add(mesh);
        pickMeshes.push(mesh);
        rowArr.push({
          r,
          c,
          mine: false,
          adj: 0,
          revealed: false,
          flagged: false,
          mesh,
          topMat,
        });
      }
      cells.push(rowArr);
    }

    const placeMines = (safeR: number, safeC: number) => {
      let placed = 0;
      while (placed < MINES) {
        const rr = Math.floor(Math.random() * SIZE);
        const cc = Math.floor(Math.random() * SIZE);
        if (cells[rr][cc].mine) continue;
        if (Math.abs(rr - safeR) <= 1 && Math.abs(cc - safeC) <= 1) continue;
        cells[rr][cc].mine = true;
        placed++;
      }
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (cells[r][c].mine) continue;
          let count = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && cells[nr][nc].mine) {
                count++;
              }
            }
          }
          cells[r][c].adj = count;
        }
      }
    };

    const revealCell = (startR: number, startC: number) => {
      const st = stateRef.current;
      const start = cells[startR][startC];
      if (start.revealed || start.flagged || st.over) return;

      if (st.firstClick) {
        st.firstClick = false;
        placeMines(startR, startC);
      }

      if (start.mine) {
        st.over = true;
        setGameOver('lose');
        sfx.explode();
        triggerHaptic('medium');
        for (let r = 0; r < SIZE; r++) {
          for (let c = 0; c < SIZE; c++) {
            const cell = cells[r][c];
            if (cell.mine) {
              cell.topMat.map = mineTex;
              cell.topMat.needsUpdate = true;
              cell.mesh.position.y = -0.14;
            }
          }
        }
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
        return;
      }

      // BFS flood fill
      const queue: [number, number][] = [[startR, startC]];
      let newlyOpened = 0;
      while (queue.length > 0) {
        const [r, c] = queue.shift()!;
        const cell = cells[r][c];
        if (cell.revealed || cell.flagged || cell.mine) continue;
        cell.revealed = true;
        cell.mesh.position.y = -0.15;
        cell.topMat.map = cell.adj > 0 ? numTextures[cell.adj] : safeZeroTex;
        cell.topMat.needsUpdate = true;
        newlyOpened++;
        if (cell.adj === 0) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = r + dr;
              const nc = c + dc;
              if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && !cells[nr][nc].revealed) {
                queue.push([nr, nc]);
              }
            }
          }
        }
      }

      if (newlyOpened > 0) {
        st.safeRevealed += newlyOpened;
        st.score += newlyOpened * 15;
        setSafeLeft(SAFE_TOTAL - st.safeRevealed);
        setScore(st.score);
        onLiveScore?.(st.score);
        sfx.click();
        triggerHaptic('light');

        if (st.safeRevealed >= SAFE_TOTAL) {
          st.over = true;
          st.score += 250;
          setScore(st.score);
          onLiveScore?.(st.score);
          setGameOver('win');
          sfx.win();
          triggerHaptic('medium');
          onSaveCheckpoint?.(null, '', { score: st.score });
          onSubmitScore?.(st.score);
        } else {
          onSaveCheckpoint?.(
            { score: st.score, safeRevealed: st.safeRevealed },
            `Dò mìn • Đã mở ${st.safeRevealed}/${SAFE_TOTAL} • ${st.score} đ`,
            { score: st.score }
          );
        }
      }
    };

    const toggleFlag = (r: number, c: number) => {
      const st = stateRef.current;
      const cell = cells[r][c];
      if (cell.revealed || st.over) return;
      cell.flagged = !cell.flagged;
      st.flagsUsed += cell.flagged ? 1 : -1;
      cell.topMat.map = cell.flagged ? flagTex : hiddenTex;
      cell.topMat.needsUpdate = true;
      setFlagsLeft(MINES - st.flagsUsed);
      sfx.move();
      triggerHaptic('light');
    };

    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        started: true,
        paused: false,
        over: false,
        firstClick: true,
        safeRevealed: 0,
        flagsUsed: 0,
      };
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const cell = cells[r][c];
          cell.mine = false;
          cell.adj = 0;
          cell.revealed = false;
          cell.flagged = false;
          cell.mesh.position.y = 0;
          cell.topMat.map = hiddenTex;
          cell.topMat.needsUpdate = true;
        }
      }
      setScore(0);
      setFlagsLeft(MINES);
      setSafeLeft(SAFE_TOTAL);
      setStarted(true);
      setPaused(false);
      setGameOver(null);
      onSaveCheckpoint?.(null, '');
    };

    renderOnceRef.current = () => {
      renderer?.render(scene, camera);
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickMeshes);
      if (hits.length === 0) return;
      const { r, c } = hits[0].object.userData as { r: number; c: number };
      if (flagModeRef.current || e.button === 2) toggleFlag(r, c);
      else revealCell(r, c);
    };
    const onContext = (e: MouseEvent) => e.preventDefault();
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('contextmenu', onContext);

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
      renderer?.domElement.removeEventListener('contextmenu', onContext);
      cells.flat().forEach((cell) => cell.topMat.dispose());
      hiddenTex.dispose();
      flagTex.dispose();
      mineTex.dispose();
      safeZeroTex.dispose();
      Object.values(numTextures).forEach((t) => t.dispose());
      cubeGeo.dispose();
      sideMat.dispose();
      baseGeo.dispose();
      baseMat.dispose();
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
          💣 {score} đ
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
            🚩 {flagsLeft} • Ô: {safeLeft}
          </div>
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

      {/* Tool Bar */}
      <div className="relative z-10 grid grid-cols-3 gap-2 p-2.5 bg-slate-950/92 border-t border-cyan-500/25">
        <button
          type="button"
          onClick={() => setFlagMode(false)}
          className={`btn-3d touch-btn py-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 ${
            !flagMode
              ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
              : 'bg-slate-900 border-slate-800 text-slate-400'
          }`}
        >
          <Pickaxe className="w-4 h-4" /> Mở ô
        </button>
        <button
          type="button"
          onClick={() => setFlagMode(true)}
          className={`btn-3d touch-btn py-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 ${
            flagMode
              ? 'bg-amber-500/25 border-amber-400 text-amber-200'
              : 'bg-slate-900 border-slate-800 text-slate-400'
          }`}
        >
          <Flag className="w-4 h-4" /> Cắm cờ
        </button>
        <button
          type="button"
          onClick={() => resetFnRef.current()}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white text-xs font-black flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" /> Bàn mới
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">💣</div>
          <h2 className="text-xl font-black text-white glow-text-3d">DÒ MÌN 3D NEON</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Mở hết 54 ô an toàn trên bàn cờ 8×8 3D và tránh 10 quả mìn! Lần chạm đầu tiên luôn an toàn 100%!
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
          <div className="text-xl font-black text-cyan-300">☁️ TẠM DỪNG</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ • còn {safeLeft} ô an toàn
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục dò
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/86 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className={`w-12 h-12 ${gameOver === 'win' ? 'text-amber-400' : 'text-rose-400'}`} />
          <div className="text-2xl font-black text-white">
            {gameOver === 'win' ? 'PHÁ ĐẢO THÀNH CÔNG!' : 'TRÚNG MÌN RỒI!'}
          </div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
