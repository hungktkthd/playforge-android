import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Match3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 6;
const CELL = 1.05;
const TYPES = 5;

const GEM_COLORS = [0xf43f5e, 0x06b6d4, 0x22c55e, 0xfacc15, 0xa855f7];

function findMatches(grid: number[][]): { r: number; c: number }[] {
  const matched = new Set<string>();
  // Horizontal
  for (let r = 0; r < SIZE; r++) {
    let run = 1;
    for (let c = 1; c <= SIZE; c++) {
      if (c < SIZE && grid[r][c] === grid[r][c - 1] && grid[r][c] >= 0) {
        run++;
      } else {
        if (run >= 3 && grid[r][c - 1] >= 0) {
          for (let k = 0; k < run; k++) matched.add(`${r},${c - 1 - k}`);
        }
        run = 1;
      }
    }
  }
  // Vertical
  for (let c = 0; c < SIZE; c++) {
    let run = 1;
    for (let r = 1; r <= SIZE; r++) {
      if (r < SIZE && grid[r][c] === grid[r - 1][c] && grid[r][c] >= 0) {
        run++;
      } else {
        if (run >= 3 && grid[r - 1][c] >= 0) {
          for (let k = 0; k < run; k++) matched.add(`${r - 1 - k},${c}`);
        }
        run = 1;
      }
    }
  }
  return [...matched].map((k) => {
    const [r, c] = k.split(',').map(Number);
    return { r, c };
  });
}

function findValidSwap(grid: number[][]): [{ r: number; c: number }, { r: number; c: number }] | null {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const dirs: [number, number][] = [[0, 1], [1, 0]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= SIZE || nc >= SIZE || grid[r][c] === grid[nr][nc]) continue;
        [grid[r][c], grid[nr][nc]] = [grid[nr][nc], grid[r][c]];
        const has = findMatches(grid).length > 0;
        [grid[r][c], grid[nr][nc]] = [grid[nr][nc], grid[r][c]];
        if (has) return [{ r, c }, { r: nr, c: nc }];
      }
    }
  }
  return null;
}

function createPlayableBoard(): number[][] {
  for (let attempt = 0; attempt < 25; attempt++) {
    const g: number[][] = Array.from({ length: SIZE }, () =>
      Array.from({ length: SIZE }, () => 0)
    );
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        let pick = 0;
        let tries = 0;
        do {
          pick = Math.floor(Math.random() * TYPES);
          tries++;
        } while (
          tries < 15 &&
          ((c >= 2 && g[r][c - 1] === pick && g[r][c - 2] === pick) ||
            (r >= 2 && g[r - 1][c] === pick && g[r - 2][c] === pick))
        );
        g[r][c] = pick;
      }
    }
    if (findMatches(g).length === 0 && findValidSwap(g)) return g;
  }
  return Array.from({ length: SIZE }, (_, r) =>
    Array.from({ length: SIZE }, (_, c) => (r * 2 + c) % TYPES)
  );
}

export const Match3DGame: React.FC<Match3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initMatches =
    !inRoom && typeof savedCheckpoint?.matches === 'number' ? savedCheckpoint.matches : 0;
  const initTime =
    !inRoom && typeof savedCheckpoint?.timeLeft === 'number'
      ? Math.max(5, Math.min(60, savedCheckpoint.timeLeft))
      : 60;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [matchesCount, setMatchesCount] = useState(initMatches);
  const [timeLeft, setTimeLeft] = useState(initTime);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    matches: initMatches,
    timeLeft: initTime,
    endAt: Date.now() + initTime * 1000,
    grid: createPlayableBoard(),
    selected: null as { r: number; c: number } | null,
    hintPair: null as [{ r: number; c: number }, { r: number; c: number }] | null,
    busy: false,
  });

  const rebuildMeshesRef = useRef<() => void>(() => {});
  const showHintRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  // Wall-clock 250ms countdown timer
  useEffect(() => {
    if (phase !== 'playing') return;
    stateRef.current.endAt = Date.now() + stateRef.current.timeLeft * 1000;
    const id = window.setInterval(() => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      const rem = Math.max(0, Math.ceil((st.endAt - Date.now()) / 1000));
      st.timeLeft = rem;
      setTimeLeft(rem);
      if (rem <= 0) {
        if (inRoom) {
          st.timeLeft = 60;
          st.endAt = Date.now() + 60000;
          setTimeLeft(60);
        } else {
          st.phase = 'over';
          setPhase('over');
          sfx.win();
          onSaveCheckpoint?.(null, '', { score: st.score });
          onSubmitScore?.(st.score);
        }
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [phase, inRoom, onSaveCheckpoint, onSubmitScore]);

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.matches = resume ? initMatches : 0;
    st.timeLeft = resume ? initTime : 60;
    st.endAt = Date.now() + st.timeLeft * 1000;
    st.selected = null;
    st.hintPair = null;
    st.busy = false;
    st.grid = createPlayableBoard();
    st.phase = 'playing';
    setScore(st.score);
    setMatchesCount(st.matches);
    setTimeLeft(st.timeLeft);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục (${st.timeLeft}s)` : null);
    if (!resume) onSaveCheckpoint?.(null, '');
    rebuildMeshesRef.current();
    renderOnceRef.current();
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready' || st.phase === 'over') return;
    if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
      renderOnceRef.current();
    } else {
      st.phase = 'paused';
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, matches: st.matches, timeLeft: Math.max(5, st.timeLeft) },
        `${st.score} đ • ${st.timeLeft}s`,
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.022);

    const boardSpan = SIZE * CELL + 0.65;
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (45 * Math.PI) / 360;
      const distW = (boardSpan * 0.62) / (Math.tan(halfVFov) * aspect);
      const distH = (boardSpan * 0.62) / Math.tan(halfVFov);
      const dist = Math.max(9.0, Math.min(20.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.85, dist * 0.52);
      camera.lookAt(0, 0, 0.15);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.92));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
    keyLight.position.set(5, 14, 8);
    scene.add(keyLight);

    // Board base
    const baseGeo = new THREE.BoxGeometry(boardSpan, 0.3, boardSpan);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x312e81,
      emissiveIntensity: 0.25,
      roughness: 0.5,
      metalness: 0.4,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.25;
    scene.add(base);

    // Distinct geometry per gem type
    const gemGeos: THREE.BufferGeometry[] = [
      new THREE.OctahedronGeometry(0.42, 0),
      new THREE.BoxGeometry(0.66, 0.55, 0.66),
      new THREE.IcosahedronGeometry(0.4, 0),
      new THREE.ConeGeometry(0.4, 0.72, 6),
      new THREE.DodecahedronGeometry(0.39, 0),
    ];
    const gemMats = GEM_COLORS.map(
      (col) =>
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.42,
          roughness: 0.2,
          metalness: 0.35,
        })
    );

    const selRingGeo = new THREE.RingGeometry(0.44, 0.54, 24);
    const selRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
    });
    const selRing = new THREE.Mesh(selRingGeo, selRingMat);
    selRing.rotation.x = -Math.PI / 2;
    selRing.visible = false;
    scene.add(selRing);

    const hintRingA = new THREE.Mesh(selRingGeo, new THREE.MeshBasicMaterial({ color: 0x6ee7b7, side: THREE.DoubleSide }));
    const hintRingB = new THREE.Mesh(selRingGeo, hintRingA.material);
    hintRingA.rotation.x = -Math.PI / 2;
    hintRingB.rotation.x = -Math.PI / 2;
    hintRingA.visible = false;
    hintRingB.visible = false;
    scene.add(hintRingA, hintRingB);

    const gemGroup = new THREE.Group();
    scene.add(gemGroup);
    const cellMeshes: (THREE.Mesh | null)[][] = Array.from({ length: SIZE }, () =>
      Array(SIZE).fill(null)
    );
    const hitMeshes: THREE.Mesh[] = [];

    const cellToPos = (r: number, c: number) => {
      const start = -((SIZE - 1) * CELL) / 2;
      return new THREE.Vector3(start + c * CELL, 0.26, start + r * CELL);
    };

    const rebuildMeshes = () => {
      while (gemGroup.children.length > 0) gemGroup.remove(gemGroup.children[0]);
      hitMeshes.length = 0;
      const g = stateRef.current.grid;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const t = g[r][c];
          if (t < 0) {
            cellMeshes[r][c] = null;
            continue;
          }
          const m = new THREE.Mesh(gemGeos[t], gemMats[t]);
          m.position.copy(cellToPos(r, c));
          m.userData = { r, c };
          gemGroup.add(m);
          hitMeshes.push(m);
          cellMeshes[r][c] = m;
        }
      }
    };
    rebuildMeshesRef.current = rebuildMeshes;
    rebuildMeshes();

    const showHint = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      const pair = findValidSwap(st.grid);
      if (pair) {
        st.hintPair = pair;
        const pA = cellToPos(pair[0].r, pair[0].c);
        const pB = cellToPos(pair[1].r, pair[1].c);
        hintRingA.position.set(pA.x, 0.02, pA.z);
        hintRingB.position.set(pB.x, 0.02, pB.z);
        hintRingA.visible = true;
        hintRingB.visible = true;
        sfx.click();
        setBanner('💡 Đổi 2 ô phát sáng xanh!');
      } else {
        st.grid = createPlayableBoard();
        rebuildMeshes();
        setBanner('🔄 Đã trộn lại bảng!');
      }
    };
    showHintRef.current = showHint;

    const resolveCascades = () => {
      const st = stateRef.current;
      let combo = 0;
      let guard = 0;
      while (guard < 12) {
        guard++;
        const matches = findMatches(st.grid);
        if (matches.length === 0) break;
        combo++;
        const pts = matches.length * 30 * combo;
        st.score += pts;
        st.matches += matches.length;
        matches.forEach(({ r, c }) => {
          st.grid[r][c] = -1;
        });

        // Gravity drop + refill
        for (let c = 0; c < SIZE; c++) {
          let writeR = SIZE - 1;
          for (let r = SIZE - 1; r >= 0; r--) {
            if (st.grid[r][c] >= 0) {
              st.grid[writeR][c] = st.grid[r][c];
              if (writeR !== r) st.grid[r][c] = -1;
              writeR--;
            }
          }
          for (let r = writeR; r >= 0; r--) {
            st.grid[r][c] = Math.floor(Math.random() * TYPES);
          }
        }
        sfx.stack(combo);
        setBanner(combo > 1 ? `🔥 COMBO x${combo}! +${pts} đ` : `💎 +${pts} đ`);
      }

      if (!findValidSwap(st.grid)) {
        st.grid = createPlayableBoard();
        setBanner('🔄 Tự động trộn bảng mới!');
      }
      setScore(st.score);
      setMatchesCount(st.matches);
      onLiveScore?.(st.score);
      hintRingA.visible = false;
      hintRingB.visible = false;
      st.hintPair = null;
      rebuildMeshes();
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.busy) return;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes);
      if (hits.length === 0) return;
      const { r, c } = hits[0].object.userData as { r: number; c: number };

      if (!st.selected) {
        st.selected = { r, c };
        const p = cellToPos(r, c);
        selRing.position.set(p.x, 0.04, p.z);
        selRing.visible = true;
        sfx.click();
        return;
      }

      const prev = st.selected;
      if (prev.r === r && prev.c === c) {
        st.selected = null;
        selRing.visible = false;
        return;
      }

      const dist = Math.abs(prev.r - r) + Math.abs(prev.c - c);
      if (dist !== 1) {
        st.selected = { r, c };
        const p = cellToPos(r, c);
        selRing.position.set(p.x, 0.04, p.z);
        selRing.visible = true;
        sfx.click();
        return;
      }

      // Attempt swap
      st.selected = null;
      selRing.visible = false;
      [st.grid[prev.r][prev.c], st.grid[r][c]] = [st.grid[r][c], st.grid[prev.r][prev.c]];
      if (findMatches(st.grid).length > 0) {
        triggerHaptic('light');
        resolveCascades();
      } else {
        // Revert invalid swap
        [st.grid[prev.r][prev.c], st.grid[r][c]] = [st.grid[r][c], st.grid[prev.r][prev.c]];
        sfx.move();
        setBanner('Không tạo được hàng 3!');
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const renderOnce = () => {
      renderer?.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

    let raf = 0;
    let lastTime = performance.now();
    let clock = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      clock += dt;

      const st = stateRef.current;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const m = cellMeshes[r][c];
          if (!m) continue;
          m.rotation.y += dt * 0.9;
          const isSel = st.selected && st.selected.r === r && st.selected.c === c;
          const targetScale = isSel ? 1.24 + Math.sin(clock * 8) * 0.06 : 1.0;
          m.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), Math.min(1, dt * 12));
        }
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
      baseGeo.dispose();
      baseMat.dispose();
      gemGeos.forEach((g) => g.dispose());
      gemMats.forEach((m) => m.dispose());
      selRingGeo.dispose();
      selRingMat.dispose();
      (hintRingA.material as THREE.Material).dispose();
      disposeRendererSafely(renderer);
    };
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
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-violet-400/35 text-xs font-bold text-violet-200">
            💎 {matchesCount}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div
            className={`px-2.5 py-1 rounded-xl border text-xs font-black ${
              timeLeft <= 10
                ? 'bg-rose-500/20 border-rose-400 text-rose-300 animate-pulse'
                : 'bg-slate-900/90 border-amber-400/35 text-amber-300'
            }`}
          >
            ⏱ {timeLeft}s
          </div>
          {!inRoom && phase !== 'ready' && phase !== 'over' && (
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
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-violet-500/95 text-white font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Action Footer */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-center gap-2 relative z-10">
        <button
          type="button"
          onClick={() => showHintRef.current()}
          className="touch-btn px-5 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-black flex items-center gap-1.5"
        >
          <Lightbulb className="w-4 h-4" /> Gợi ý
        </button>
        <button
          type="button"
          onClick={() => startFresh(false)}
          className="touch-btn px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Bảng mới
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">💎</div>
          <h2 className="text-2xl font-black text-white">Xếp Kim Cương 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Chạm đổi chỗ 2 viên kim cương 3D kề nhau để tạo hàng 3 trở lên! Chuỗi nổ liên hoàn nhân điểm COMBO cực lớn trong 60 giây!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC (${initScore} đ • ${initTime}s)`
              : 'BẮT ĐẦU 60 GIÂY'}
          </button>
          {savedCheckpoint && initScore > 0 && (
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chơi lại từ đầu
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Đã tự lưu: {score} đ • còn {timeLeft}s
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
            onClick={() => startFresh(false)}
            className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Chơi lại từ đầu
          </button>
        </div>
      )}

      {/* Game Over Overlay */}
      {phase === 'over' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <Trophy className="w-12 h-12 text-amber-400" />
          <h3 className="text-xl font-black text-white">Hết 60 giây!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Phá {matchesCount} viên
          </div>
          <div className="text-3xl font-black text-cyan-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
