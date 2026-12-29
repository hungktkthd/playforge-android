import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface SlidePuzzle3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

function createSolved(size: number): number[] {
  const total = size * size;
  return Array.from({ length: total }, (_, i) => (i === total - 1 ? 0 : i + 1));
}

function isSolved(tiles: number[]): boolean {
  for (let i = 0; i < tiles.length - 1; i++) {
    if (tiles[i] !== i + 1) return false;
  }
  return tiles[tiles.length - 1] === 0;
}

function createSolvableShuffle(size: number): number[] {
  const tiles = createSolved(size);
  let emptyIdx = tiles.length - 1;
  let lastIdx = -1;
  const steps = size === 3 ? 45 : 90;

  for (let s = 0; s < steps; s++) {
    const er = Math.floor(emptyIdx / size);
    const ec = emptyIdx % size;
    const neighbors: number[] = [];
    if (er > 0) neighbors.push(emptyIdx - size);
    if (er < size - 1) neighbors.push(emptyIdx + size);
    if (ec > 0) neighbors.push(emptyIdx - 1);
    if (ec < size - 1) neighbors.push(emptyIdx + 1);
    const choices = neighbors.filter((idx) => idx !== lastIdx);
    const pick = choices[Math.floor(Math.random() * choices.length)] ?? neighbors[0];
    tiles[emptyIdx] = tiles[pick];
    tiles[pick] = 0;
    lastIdx = emptyIdx;
    emptyIdx = pick;
  }

  if (isSolved(tiles)) {
    // Perform 2 safe swaps from end
    const a = tiles.length - 1;
    const b = a - 1;
    [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
  }
  return tiles;
}

function makeTileTexture(num: number, correct: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  if (correct) {
    grad.addColorStop(0, '#059669');
    grad.addColorStop(1, '#10b981');
  } else {
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#0f172a');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = correct ? '#6ee7b7' : '#38bdf8';
  ctx.lineWidth = 14;
  ctx.strokeRect(12, 12, 232, 232);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 112px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const SlidePuzzle3DGame: React.FC<SlidePuzzle3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  void profile;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const validSaved =
    !inRoom &&
    savedCheckpoint &&
    (savedCheckpoint.size === 3 || savedCheckpoint.size === 4) &&
    Array.isArray(savedCheckpoint.tiles) &&
    savedCheckpoint.tiles.length === savedCheckpoint.size * savedCheckpoint.size;

  const initSize: 3 | 4 = validSaved ? savedCheckpoint.size : 3;
  const initTiles: number[] = validSaved ? [...savedCheckpoint.tiles] : createSolvableShuffle(initSize);
  const initMoves = validSaved && typeof savedCheckpoint.moves === 'number' ? savedCheckpoint.moves : 0;
  const initScore = validSaved && typeof savedCheckpoint.score === 'number' ? savedCheckpoint.score : 0;
  const initSolvedCount =
    validSaved && typeof savedCheckpoint.solvedCount === 'number' ? savedCheckpoint.solvedCount : 0;

  const [size, setSize] = useState<3 | 4>(initSize);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused'>(inRoom ? 'playing' : 'ready');
  const [moves, setMoves] = useState(initMoves);
  const [score, setScore] = useState(initScore);
  const [solvedCount, setSolvedCount] = useState(initSolvedCount);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    size: initSize as 3 | 4,
    tiles: initTiles,
    moves: initMoves,
    score: initScore,
    solvedCount: initSolvedCount,
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused',
    rewardedNums: new Set<number>(),
    roundAdvanceAt: 0,
    startedAt: Date.now(),
    elapsedBeforePause: 0,
  });

  const buildBoardRef = useRef<(sz: 3 | 4, tiles: number[]) => void>(() => {});
  const slideDirRef = useRef<(dir: 'up' | 'down' | 'left' | 'right') => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  // Wall-clock elapsed timer (250ms tick)
  useEffect(() => {
    if (phase !== 'playing') return;
    stateRef.current.startedAt = Date.now() - stateRef.current.elapsedBeforePause * 1000;
    const id = window.setInterval(() => {
      if (stateRef.current.phase !== 'playing') return;
      const secs = Math.floor((Date.now() - stateRef.current.startedAt) / 1000);
      setElapsedSec(secs);
    }, 250);
    return () => window.clearInterval(id);
  }, [phase]);

  const startBoard = (sz: 3 | 4, keepScore = 0, keepSolved = 0, customTiles?: number[], customMoves = 0) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.size = sz;
    st.tiles = customTiles ? [...customTiles] : createSolvableShuffle(sz);
    st.moves = customMoves;
    st.score = keepScore;
    st.solvedCount = keepSolved;
    st.rewardedNums = new Set<number>();
    st.roundAdvanceAt = 0;
    st.elapsedBeforePause = 0;
    st.startedAt = Date.now();
    st.phase = 'playing';

    setSize(sz);
    setMoves(customMoves);
    setScore(keepScore);
    setSolvedCount(keepSolved);
    setElapsedSec(0);
    setPhase('playing');
    setBanner(null);

    buildBoardRef.current(sz, st.tiles);
    renderOnceRef.current();
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready') return;
    if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
      renderOnceRef.current();
    } else {
      st.elapsedBeforePause = Math.floor((Date.now() - st.startedAt) / 1000);
      st.phase = 'paused';
      setPhase('paused');
      onSaveCheckpoint?.(
        {
          size: st.size,
          tiles: [...st.tiles],
          moves: st.moves,
          score: st.score,
          solvedCount: st.solvedCount,
        },
        `${st.size}×${st.size} • ${st.moves} bước • ${st.score} đ`,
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
    const h = container.clientHeight || 480;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a18, 0.024);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 80);
    const boardSpan = 6.2;
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (44 * Math.PI) / 360;
      const distW = (boardSpan * 0.62) / (Math.tan(halfVFov) * aspect);
      const distH = (boardSpan * 0.64) / Math.tan(halfVFov);
      const dist = Math.max(8.2, Math.min(18.5, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.86, dist * 0.52);
      camera.lookAt(0, 0, 0.15);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.95));
    const dir = new THREE.DirectionalLight(0xffffff, 1.1);
    dir.position.set(4, 14, 7);
    scene.add(dir);

    const boardGeo = new THREE.BoxGeometry(boardSpan, 0.34, boardSpan);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0284c7,
      emissiveIntensity: 0.16,
      roughness: 0.5,
      metalness: 0.4,
    });
    const boardBase = new THREE.Mesh(boardGeo, boardMat);
    boardBase.position.y = -0.22;
    scene.add(boardBase);

    const tilesGroup = new THREE.Group();
    scene.add(tilesGroup);

    const tileMeshes = new Map<number, { mesh: THREE.Mesh; matCorrect: THREE.MeshStandardMaterial; matNormal: THREE.MeshStandardMaterial; texC: THREE.CanvasTexture; texN: THREE.CanvasTexture }>();
    const tileTargetPos = new Map<number, THREE.Vector3>();
    const rayMeshes: THREE.Mesh[] = [];
    let currentTileGeo: THREE.BoxGeometry | null = null;

    const getCellPos = (idx: number, sz: number) => {
      const gap = 0.18;
      const inner = boardSpan - 0.5;
      const cell = (inner - gap * (sz - 1)) / sz;
      const r = Math.floor(idx / sz);
      const c = idx % sz;
      const start = -inner / 2 + cell / 2;
      return new THREE.Vector3(start + c * (cell + gap), 0.22, start + r * (cell + gap));
    };

    const clearTilePool = () => {
      while (tilesGroup.children.length > 0) {
        tilesGroup.remove(tilesGroup.children[0]);
      }
      tileMeshes.forEach((entry) => {
        entry.matCorrect.dispose();
        entry.matNormal.dispose();
        entry.texC.dispose();
        entry.texN.dispose();
      });
      tileMeshes.clear();
      tileTargetPos.clear();
      rayMeshes.length = 0;
      if (currentTileGeo) {
        currentTileGeo.dispose();
        currentTileGeo = null;
      }
    };

    const syncTargets = (sz: number, tiles: number[]) => {
      tiles.forEach((num, idx) => {
        if (num === 0) return;
        const entry = tileMeshes.get(num);
        if (!entry) return;
        const pos = getCellPos(idx, sz);
        tileTargetPos.set(num, pos);
        const correct = idx === num - 1;
        entry.mesh.material = correct ? entry.matCorrect : entry.matNormal;
      });
    };

    const buildBoard = (sz: 3 | 4, tiles: number[]) => {
      clearTilePool();
      const gap = 0.18;
      const inner = boardSpan - 0.5;
      const cell = (inner - gap * (sz - 1)) / sz;
      currentTileGeo = new THREE.BoxGeometry(cell, 0.44, cell);

      for (let num = 1; num < sz * sz; num++) {
        const texN = makeTileTexture(num, false);
        const texC = makeTileTexture(num, true);
        const matNormal = new THREE.MeshStandardMaterial({
          map: texN,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.12,
          roughness: 0.3,
        });
        const matCorrect = new THREE.MeshStandardMaterial({
          map: texC,
          emissive: 0x10b981,
          emissiveIntensity: 0.25,
          roughness: 0.25,
        });
        const mesh = new THREE.Mesh(currentTileGeo, matNormal);
        mesh.userData.tileNum = num;
        const idx = tiles.indexOf(num);
        const pos = getCellPos(idx >= 0 ? idx : num - 1, sz);
        mesh.position.copy(pos);
        tilesGroup.add(mesh);
        rayMeshes.push(mesh);
        tileMeshes.set(num, { mesh, matCorrect, matNormal, texC, texN });
        tileTargetPos.set(num, pos.clone());
      }
      syncTargets(sz, tiles);
    };

    buildBoardRef.current = buildBoard;
    buildBoard(initSize, initTiles);

    const trySlideIndex = (tileIdx: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.roundAdvanceAt > 0) return;
      const sz = st.size;
      const emptyIdx = st.tiles.indexOf(0);
      if (tileIdx < 0 || tileIdx >= st.tiles.length || tileIdx === emptyIdx) return;

      const tr = Math.floor(tileIdx / sz);
      const tc = tileIdx % sz;
      const er = Math.floor(emptyIdx / sz);
      const ec = emptyIdx % sz;
      if (Math.abs(tr - er) + Math.abs(tc - ec) !== 1) return;

      const num = st.tiles[tileIdx];
      st.tiles[emptyIdx] = num;
      st.tiles[tileIdx] = 0;
      st.moves += 1;
      setMoves(st.moves);
      triggerHaptic('light');
      sfx.move();

      // Award +10 once per tile clicking into target slot
      if (emptyIdx === num - 1 && !st.rewardedNums.has(num)) {
        st.rewardedNums.add(num);
        st.score += 10;
        setScore(st.score);
        onLiveScore?.(st.score);
      }

      syncTargets(sz, st.tiles);

      if (isSolved(st.tiles)) {
        const bonus =
          sz === 3
            ? Math.max(200, 450 - st.moves * 4)
            : Math.max(400, 900 - st.moves * 4);
        st.score += bonus;
        st.solvedCount += 1;
        setScore(st.score);
        setSolvedCount(st.solvedCount);
        onLiveScore?.(st.score);
        if (!inRoom) onSubmitScore?.(st.score);
        setBanner(`🎉 Hoàn thành! +${bonus} đ`);
        sfx.win();
        triggerHaptic('medium');
        st.roundAdvanceAt = performance.now() + 1250;
      }
    };

    const slideDir = (dir: 'up' | 'down' | 'left' | 'right') => {
      const st = stateRef.current;
      const sz = st.size;
      const emptyIdx = st.tiles.indexOf(0);
      const er = Math.floor(emptyIdx / sz);
      const ec = emptyIdx % sz;
      // Moving a tile UP slides the tile BELOW the empty slot up into the gap
      let targetIdx = -1;
      if (dir === 'up' && er < sz - 1) targetIdx = emptyIdx + sz;
      else if (dir === 'down' && er > 0) targetIdx = emptyIdx - sz;
      else if (dir === 'left' && ec < sz - 1) targetIdx = emptyIdx + 1;
      else if (dir === 'right' && ec > 0) targetIdx = emptyIdx - 1;
      if (targetIdx !== -1) trySlideIndex(targetIdx);
    };
    slideDirRef.current = slideDir;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(rayMeshes);
      if (hits.length > 0) {
        const num = hits[0].object.userData.tileNum as number;
        const idx = stateRef.current.tiles.indexOf(num);
        if (idx !== -1) trySlideIndex(idx);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const renderOnce = () => {
      renderer?.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

    let raf = 0;
    let lastTime = performance.now();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      // Smooth lerp sliding animation
      const lerpAlpha = Math.min(1, dt * 16);
      tileMeshes.forEach((entry, num) => {
        const target = tileTargetPos.get(num);
        if (target) entry.mesh.position.lerp(target, lerpAlpha);
      });

      if (st.roundAdvanceAt > 0 && now >= st.roundAdvanceAt) {
        st.roundAdvanceAt = 0;
        const nextTiles = createSolvableShuffle(st.size);
        st.tiles = nextTiles;
        st.moves = 0;
        st.rewardedNums = new Set<number>();
        setMoves(0);
        setBanner(null);
        buildBoard(st.size, nextTiles);
      }

      renderer?.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 480;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      fitCamera();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      clearTilePool();
      boardGeo.dispose();
      boardMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        slideDirRef.current('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        slideDirRef.current('down');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        slideDirRef.current('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        slideDirRef.current('right');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#070a18' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-slate-700 text-xs font-bold text-slate-200">
            Bước {moves}
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-emerald-500/35 text-xs font-bold text-emerald-300">
            {solvedCount} ván
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-amber-400/35 text-xs font-bold text-amber-300">
            {elapsedSec}s
          </div>
          {!inRoom && phase !== 'ready' && (
            <button
              type="button"
              onClick={togglePause}
              aria-label={phase === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}
              className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200"
            >
              {phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* 3D Canvas */}
      <div ref={mountRef} className="flex-1 min-h-0 relative touch-none" />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-emerald-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Compact D-Pad */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-center gap-2 relative z-10">
        <button
          type="button"
          aria-label="Trượt lên"
          onClick={() => slideDirRef.current('up')}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center active:bg-cyan-500/20"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Trượt trái"
          onClick={() => slideDirRef.current('left')}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center active:bg-cyan-500/20"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Trượt xuống"
          onClick={() => slideDirRef.current('down')}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center active:bg-cyan-500/20"
        >
          <ArrowDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Trượt phải"
          onClick={() => slideDirRef.current('right')}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center active:bg-cyan-500/20"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🧩</div>
          <h2 className="text-2xl font-black text-white">Trượt Số Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Chạm ô cạnh khoảng trống hoặc dùng nút mũi tên để xếp các khối số 3D theo đúng thứ tự từ 1 đến hết! Ô đúng vị trí sẽ sáng xanh ngọc!
          </p>
          <div className="flex gap-2">
            {([3, 4] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  setSize(sz);
                  stateRef.current.size = sz;
                  const fresh = createSolvableShuffle(sz);
                  stateRef.current.tiles = fresh;
                  buildBoardRef.current(sz, fresh);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-black border ${
                  size === sz
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {sz === 3 ? '3×3 Nhanh' : '4×4 Thử thách'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              if (validSaved && (initScore > 0 || initMoves > 0)) {
                startBoard(initSize, initScore, initSolvedCount, initTiles, initMoves);
              } else {
                onSaveCheckpoint?.(null, '');
                startBoard(size, 0, 0);
              }
            }}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm shadow-xl"
          >
            {validSaved && (initScore > 0 || initMoves > 0)
              ? `TIẾP TỤC (${initMoves} bước • ${initScore} đ)`
              : 'BẮT ĐẦU XẾP SỐ'}
          </button>
          {validSaved && (initScore > 0 || initMoves > 0) && (
            <button
              type="button"
              onClick={() => {
                onSaveCheckpoint?.(null, '');
                startBoard(size, 0, 0);
              }}
              className="text-xs font-bold text-slate-400 underline"
            >
              Ván mới
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Đã tự lưu: {size}×{size} • {moves} bước • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-cyan-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục chơi
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveCheckpoint?.(null, '');
              startBoard(size, 0, 0);
            }}
            className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Trộn lại ván mới
          </button>
        </div>
      )}
    </div>
  );
};
