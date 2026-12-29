import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface SortTube3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const CAP = 4;
const LIQUID_COLORS = [0x00f0ff, 0xf43f5e, 0xfacc15, 0x22c55e, 0xa855f7];
const LIQUID_FREQS = [329.63, 392.0, 440.0, 523.25, 587.33];

function createLevelTubes(level: number): number[][] {
  const numColors = level <= 2 ? 3 : level <= 4 ? 4 : 5;
  for (let attempt = 0; attempt < 20; attempt++) {
    const pool: number[] = [];
    for (let c = 0; c < numColors; c++) {
      for (let k = 0; k < CAP; k++) pool.push(c);
    }
    pool.sort(() => Math.random() - 0.5);
    const tubes: number[][] = [];
    for (let i = 0; i < numColors; i++) {
      tubes.push(pool.slice(i * CAP, (i + 1) * CAP));
    }
    tubes.push([], []);
    const anyAlreadySorted = tubes.some(
      (t) => t.length === CAP && t.every((v) => v === t[0])
    );
    if (!anyAlreadySorted) return tubes;
  }
  return [[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []];
}

function isTubeSorted(t: number[]): boolean {
  return t.length === CAP && t.every((v) => v === t[0]);
}

function isLevelSolved(tubes: number[][]): boolean {
  return tubes.every((t) => t.length === 0 || isTubeSorted(t));
}

export const SortTube3DGame: React.FC<SortTube3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  void profile;
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initLevel =
    !inRoom && typeof savedCheckpoint?.level === 'number' ? Math.max(1, savedCheckpoint.level) : 1;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused'>(inRoom ? 'playing' : 'ready');
  const [score, setScore] = useState(initScore);
  const [level, setLevel] = useState(initLevel);
  const [tubeCount, setTubeCount] = useState(() => createLevelTubes(initLevel).length);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused',
    score: initScore,
    level: initLevel,
    tubes: createLevelTubes(initLevel),
    startSnapshot: [] as number[][],
    history: [] as number[][][],
    scoredColors: new Set<number>(),
    selected: null as number | null,
    clearingTimer: 0,
    bannerTimer: 0,
  });

  const buildSceneTubesRef = useRef<() => void>(() => {});
  const tapTubeRef = useRef<(idx: number) => void>(() => {});
  const undoRef = useRef<() => void>(() => {});
  const resetLevelRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.2) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const loadLevel = (lv: number, keepScore: number) => {
    const st = stateRef.current;
    const fresh = createLevelTubes(lv);
    st.level = lv;
    st.score = keepScore;
    st.tubes = fresh;
    st.startSnapshot = fresh.map((t) => [...t]);
    st.history = [];
    st.scoredColors = new Set<number>();
    st.selected = null;
    st.clearingTimer = 0;
    setLevel(lv);
    setScore(keepScore);
    setTubeCount(fresh.length);
    setSelectedIdx(null);
    setCanUndo(false);
    buildSceneTubesRef.current();
    renderOnceRef.current();
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    stateRef.current.phase = 'playing';
    setPhase('playing');
    if (resume) {
      loadLevel(initLevel, initScore);
      showBanner(`☁️ Tiếp tục Màn ${initLevel}`, 1.2);
    } else {
      onSaveCheckpoint?.(null, '');
      loadLevel(1, 0);
      setBanner(null);
    }
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready') return;
    if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
      renderOnceRef.current();
    } else {
      st.phase = 'paused';
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, level: st.level },
        `Màn ${st.level} • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.02);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    const fitCamera = () => {
      const count = Math.max(5, stateRef.current.tubes.length);
      const spanW = count * 1.15 + 1.0;
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (46 * Math.PI) / 360;
      const distW = (spanW * 0.58) / (Math.tan(halfVFov) * aspect);
      const distH = 3.2 / Math.tan(halfVFov);
      const dist = Math.max(9.0, Math.min(22.0, Math.max(distW, distH)));
      camera.position.set(0, 3.2, dist);
      camera.lookAt(0, 1.35, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.95));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(4, 12, 8);
    scene.add(dir);

    const shelfGeo = new THREE.BoxGeometry(10.5, 0.25, 2.2);
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.4 });
    const shelf = new THREE.Mesh(shelfGeo, shelfMat);
    shelf.position.set(0, -0.15, 0);
    scene.add(shelf);

    const glassGeo = new THREE.CylinderGeometry(0.42, 0.42, 2.7, 20, 1, true);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.22,
      roughness: 0.15,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const baseRimGeo = new THREE.TorusGeometry(0.44, 0.055, 8, 22);
    const hitGeo = new THREE.BoxGeometry(1.0, 3.1, 1.2);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const liqGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.56, 18);
    const liqMats = LIQUID_COLORS.map(
      (col) =>
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.5,
          roughness: 0.2,
        })
    );

    const tubesGroup = new THREE.Group();
    scene.add(tubesGroup);

    const tubeGroups: THREE.Group[] = [];
    const rimMats: THREE.MeshBasicMaterial[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    const buildSceneTubes = () => {
      while (tubesGroup.children.length > 0) tubesGroup.remove(tubesGroup.children[0]);
      rimMats.forEach((m) => m.dispose());
      tubeGroups.length = 0;
      rimMats.length = 0;
      hitMeshes.length = 0;

      const tubes = stateRef.current.tubes;
      const spacing = 1.1;
      const startX = -((tubes.length - 1) * spacing) / 2;

      tubes.forEach((contents, idx) => {
        const g = new THREE.Group();
        g.position.set(startX + idx * spacing, 0, 0);

        const glass = new THREE.Mesh(glassGeo, glassMat);
        glass.position.y = 1.38;
        g.add(glass);

        const rm = new THREE.MeshBasicMaterial({
          color: stateRef.current.selected === idx ? 0xfacc15 : isTubeSorted(contents) ? 0x22c55e : 0x38bdf8,
        });
        rimMats.push(rm);
        const rim = new THREE.Mesh(baseRimGeo, rm);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = 0.04;
        g.add(rim);

        contents.forEach((colorIdx, slot) => {
          const lm = new THREE.Mesh(liqGeo, liqMats[colorIdx % liqMats.length]);
          lm.position.y = 0.34 + slot * 0.6;
          g.add(lm);
        });

        const collider = new THREE.Mesh(hitGeo, hitMat);
        collider.position.y = 1.45;
        collider.userData = { tubeIdx: idx };
        g.add(collider);
        hitMeshes.push(collider);

        tubesGroup.add(g);
        tubeGroups.push(g);
      });
      fitCamera();
    };
    buildSceneTubesRef.current = buildSceneTubes;
    buildSceneTubes();

    const tapTube = (idx: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.clearingTimer > 0) return;
      if (idx < 0 || idx >= st.tubes.length) return;

      if (st.selected === null) {
        if (st.tubes[idx].length === 0) return;
        st.selected = idx;
        setSelectedIdx(idx);
        sfx.click();
        buildSceneTubes();
        return;
      }

      if (st.selected === idx) {
        st.selected = null;
        setSelectedIdx(null);
        buildSceneTubes();
        return;
      }

      const from = st.tubes[st.selected];
      const to = st.tubes[idx];
      if (from.length === 0 || to.length >= CAP) {
        st.selected = null;
        setSelectedIdx(null);
        sfx.move();
        buildSceneTubes();
        return;
      }

      const topColor = from[from.length - 1];
      if (to.length > 0 && to[to.length - 1] !== topColor) {
        st.selected = idx;
        setSelectedIdx(idx);
        sfx.move();
        buildSceneTubes();
        return;
      }

      // Pour contiguous matching top segments
      st.history.push(st.tubes.map((t) => [...t]));
      if (st.history.length > 25) st.history.shift();
      setCanUndo(true);

      while (from.length > 0 && to.length < CAP && from[from.length - 1] === topColor) {
        to.push(from.pop()!);
      }
      st.selected = null;
      setSelectedIdx(null);
      sfx.tone(LIQUID_FREQS[topColor % LIQUID_FREQS.length], 0.22);
      triggerHaptic('light');

      // Award +25 once per color sorted
      if (isTubeSorted(to) && !st.scoredColors.has(topColor)) {
        st.scoredColors.add(topColor);
        st.score += 25;
        setScore(st.score);
        onLiveScore?.(st.score);
        showBanner('✨ Xong 1 ống! +25đ', 0.9);
      }

      buildSceneTubes();

      if (isLevelSolved(st.tubes) && st.clearingTimer === 0) {
        st.clearingTimer = 1.05;
        st.score += 150;
        setScore(st.score);
        onLiveScore?.(st.score);
        if (!inRoom) onSubmitScore?.(st.score);
        showBanner(`🎉 Qua Màn ${st.level}! +150đ`, 1.3);
        sfx.win();
        triggerHaptic('medium');
      }
    };
    tapTubeRef.current = tapTube;

    undoRef.current = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.history.length === 0 || st.clearingTimer > 0) return;
      st.tubes = st.history.pop()!;
      st.selected = null;
      setSelectedIdx(null);
      setCanUndo(st.history.length > 0);
      sfx.click();
      buildSceneTubes();
    };

    resetLevelRef.current = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.clearingTimer > 0) return;
      st.tubes = st.startSnapshot.map((t) => [...t]);
      st.history = [];
      st.selected = null;
      st.scoredColors = new Set<number>();
      setSelectedIdx(null);
      setCanUndo(false);
      sfx.click();
      buildSceneTubes();
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes);
      if (hits.length > 0) {
        tapTube(hits[0].object.userData.tubeIdx as number);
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

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0) setBanner(null);
      }

      tubeGroups.forEach((g, idx) => {
        const targetY = st.selected === idx ? 0.65 : 0;
        g.position.y += (targetY - g.position.y) * Math.min(1, dt * 14);
      });

      if (st.phase === 'playing' && st.clearingTimer > 0) {
        st.clearingTimer -= dt;
        if (st.clearingTimer <= 0) {
          const nextLv = st.level + 1;
          loadLevel(nextLv, st.score);
          if (!inRoom) {
            onSaveCheckpoint?.(
              { score: st.score, level: nextLv },
              `Màn ${nextLv} • ${st.score} đ`,
              { score: st.score }
            );
          }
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
      rimMats.forEach((m) => m.dispose());
      shelfGeo.dispose();
      shelfMat.dispose();
      glassGeo.dispose();
      glassMat.dispose();
      baseRimGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      liqGeo.dispose();
      liqMats.forEach((m) => m.dispose());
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
            Màn {level}
          </div>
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

      {/* 3D Tubes */}
      <div ref={mountRef} className="flex-1 min-h-0 relative touch-none" />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-emerald-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Quick Tube Select + Undo/Reset */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 space-y-2 relative z-10">
        <div className="flex items-center justify-center gap-1.5">
          {Array.from({ length: tubeCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => tapTubeRef.current(idx)}
              className={`touch-btn flex-1 max-w-[46px] h-9 rounded-xl text-xs font-black border transition ${
                selectedIdx === idx
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-900 text-cyan-200 border-slate-700'
              }`}
            >
              {idx + 1}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={!canUndo}
            onClick={() => undoRef.current()}
            className="touch-btn px-4 py-2 rounded-xl bg-slate-900 border border-cyan-500/35 disabled:opacity-40 text-xs font-bold text-cyan-200 flex items-center gap-1"
          >
            <Undo2 className="w-3.5 h-3.5" /> Đi lại
          </button>
          <button
            type="button"
            onClick={() => resetLevelRef.current()}
            className="touch-btn px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Xếp lại
          </button>
        </div>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🧪</div>
          <h2 className="text-2xl font-black text-white">Phân Loại Nước Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Chạm thẳng vào ống nghiệm 3D (hoặc bấm số 1..N) để rót các lớp chất lỏng cùng màu vào 1 ống! Hoàn tất màn +150đ!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC MÀN ${initLevel} (${initScore} đ)`
              : 'BẮT ĐẦU RÓT MÀU'}
          </button>
          {savedCheckpoint && initScore > 0 && (
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chơi lại từ Màn 1
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Đã tự lưu: Màn {level} • {score} đ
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
    </div>
  );
};
