import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Tower3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const DISC_COLORS = ['#00f0ff', '#a855f7', '#f43f5e', '#facc15', '#22c55e', '#38bdf8'];
const PEG_XS = [-2.7, 0, 2.7];

function discsForLevel(level: number): number {
  return Math.min(6, 2 + Math.max(1, level));
}

function makeStartPegs(n: number): number[][] {
  return [Array.from({ length: n }, (_, i) => n - i), [], []];
}

function clonePegs(pegs: number[][]): number[][] {
  return pegs.map((p) => [...p]);
}

// Compute the exact optimal next move from any valid Tower of Hanoi configuration to targetPeg
function findNextOptimalMove(
  pegs: number[][],
  n: number,
  targetPeg: number
): [number, number] | null {
  if (n <= 0) return null;
  let currentPeg = -1;
  for (let p = 0; p < 3; p++) {
    if (pegs[p].includes(n)) {
      currentPeg = p;
      break;
    }
  }
  if (currentPeg === -1) return null;
  if (currentPeg === targetPeg) {
    return findNextOptimalMove(pegs, n - 1, targetPeg);
  }
  const auxPeg = 3 - currentPeg - targetPeg;
  // First move discs 1..n-1 onto auxPeg
  const sub = findNextOptimalMove(pegs, n - 1, auxPeg);
  if (sub) return sub;
  return [currentPeg, targetPeg];
}

export const Tower3DGame: React.FC<Tower3DGameProps> = ({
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
  const [selectedPeg, setSelectedPeg] = useState<number | null>(null);
  const [hintMove, setHintMove] = useState<[number, number] | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Chuyển toàn bộ đĩa sang Cột 3!');

  const phaseRef = useRef<'ready' | 'playing' | 'clear'>(inRoom ? 'playing' : 'ready');
  const levelRef = useRef(initLevel);
  const numDiscsRef = useRef(discsForLevel(initLevel));
  const pegsRef = useRef<number[][]>(makeStartPegs(discsForLevel(initLevel)));
  const scoreRef = useRef(initScore);
  const movesRef = useRef(0);
  const selectedPegRef = useRef<number | null>(null);
  const clearingRef = useRef(false);
  const historyRef = useRef<number[][][]>([]);
  const clearTimerRef = useRef<number | null>(null);

  const onPegTapRef = useRef<(pegIdx: number) => void>(() => {});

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
    const n = discsForLevel(lvl);
    levelRef.current = lvl;
    numDiscsRef.current = n;
    pegsRef.current = makeStartPegs(n);
    movesRef.current = 0;
    selectedPegRef.current = null;
    clearingRef.current = false;
    historyRef.current = [];
    if (!keepScore) scoreRef.current = 0;

    setLevel(lvl);
    setScore(scoreRef.current);
    setMoves(0);
    setSelectedPeg(null);
    setHintMove(null);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg(`Màn ${lvl} (${n} đĩa) — Tối thiểu ${Math.pow(2, n) - 1} bước!`);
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

  const onPegTap = (pegIdx: number) => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    if (pegIdx < 0 || pegIdx > 2) return;
    const pegs = pegsRef.current;
    const sel = selectedPegRef.current;

    if (sel === null) {
      if (pegs[pegIdx].length === 0) {
        setStatusMsg(`Cột ${pegIdx + 1} đang trống!`);
        return;
      }
      sfx.click();
      selectedPegRef.current = pegIdx;
      setSelectedPeg(pegIdx);
      setStatusMsg(`Đã nhấc đĩa từ Cột ${pegIdx + 1} — chọn cột đặt!`);
      return;
    }

    if (sel === pegIdx) {
      sfx.click();
      selectedPegRef.current = null;
      setSelectedPeg(null);
      setStatusMsg('Đã hạ đĩa lại vị trí cũ');
      return;
    }

    const fromStack = pegs[sel];
    const toStack = pegs[pegIdx];
    const disc = fromStack[fromStack.length - 1];
    const topTarget = toStack[toStack.length - 1];
    if (topTarget !== undefined && disc > topTarget) {
      sfx.lose();
      triggerHaptic('light');
      setStatusMsg('⚠️ Không thể đặt đĩa lớn lên đĩa nhỏ!');
      return;
    }

    historyRef.current.push(clonePegs(pegs));
    if (historyRef.current.length > 60) historyRef.current.shift();

    fromStack.pop();
    toStack.push(disc);
    movesRef.current += 1;
    selectedPegRef.current = null;

    setSelectedPeg(null);
    setHintMove(null);
    setMoves(movesRef.current);
    setCanUndo(true);
    sfx.click();
    triggerHaptic('light');

    if (pegs[2].length === numDiscsRef.current) {
      clearingRef.current = true;
      const minMoves = Math.pow(2, numDiscsRef.current) - 1;
      const eff = Math.max(0, 120 - (movesRef.current - minMoves) * 12);
      const gained = 200 + levelRef.current * 60 + eff;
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
      setStatusMsg(`🎉 Xếp xong Tháp Màn ${levelRef.current}! +${gained}đ`);

      clearTimerRef.current = window.setTimeout(() => {
        loadLevel(levelRef.current + 1, true);
      }, 950);
    } else {
      setStatusMsg(`Cột ${sel + 1} → Cột ${pegIdx + 1} (${movesRef.current} bước)`);
    }
  };
  onPegTapRef.current = onPegTap;

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const mv = findNextOptimalMove(pegsRef.current, numDiscsRef.current, 2);
    if (!mv) return;
    sfx.click();
    setHintMove(mv);
    setStatusMsg(`💡 Gợi ý tối ưu: Cột ${mv[0] + 1} → Cột ${mv[1] + 1}`);
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    pegsRef.current = prev;
    movesRef.current = Math.max(0, movesRef.current - 1);
    selectedPegRef.current = null;
    setSelectedPeg(null);
    setHintMove(null);
    setMoves(movesRef.current);
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác 1 bước');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === '1' || e.key === '2' || e.key === '3') {
        onPegTapRef.current(Number(e.key) - 1);
      }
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

    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);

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
      const dist = aspect < 0.85 ? Math.min(18.0, 10.6 / aspect) : 10.6;
      camera.position.set(0, 3.8, dist);
      camera.lookAt(0, 0.65, 0);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.68));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(4, 10, 8);
    scene.add(dir);
    const lC = new THREE.PointLight('#00f0ff', 1.7, 16);
    lC.position.set(-3, 4, 4);
    const lV = new THREE.PointLight('#a855f7', 1.7, 16);
    lV.position.set(3, 4, 4);
    scene.add(lC, lV);

    // Base platform
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(8.4, 0.42, 2.6),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0c4a6e',
        emissiveIntensity: 0.42,
        metalness: 0.6,
        roughness: 0.25,
      })
    );
    base.position.y = -0.22;
    scene.add(base);

    // 3 glowing pillars + invisible generous hitboxes
    const pillarGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.1, 18);
    const hitGeo = new THREE.BoxGeometry(2.3, 4.2, 2.4);
    const hitMeshes: THREE.Mesh[] = [];
    PEG_XS.forEach((px, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: idx === 2 ? '#34d399' : '#38bdf8',
        emissive: idx === 2 ? '#10b981' : '#00f0ff',
        emissiveIntensity: idx === 2 ? 0.72 : 0.45,
        metalness: 0.5,
        roughness: 0.2,
      });
      const p = new THREE.Mesh(pillarGeo, mat);
      p.position.set(px, 1.5, 0);
      scene.add(p);

      const hb = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }));
      hb.position.set(px, 1.8, 0);
      hb.userData = { pegIdx: idx };
      scene.add(hb);
      hitMeshes.push(hb);
    });

    const discsGroup = new THREE.Group();
    scene.add(discsGroup);
    const discMeshes = new Map<number, THREE.Mesh>();

    const syncDiscs = (clock: number) => {
      const n = numDiscsRef.current;
      // Remove stale discs if level changed
      for (const [id, m] of Array.from(discMeshes.entries())) {
        if (id > n) {
          discsGroup.remove(m);
          discMeshes.delete(id);
        }
      }
      for (let d = 1; d <= n; d++) {
        if (!discMeshes.has(d)) {
          const rad = 0.42 + d * 0.14;
          const color = DISC_COLORS[(d - 1) % DISC_COLORS.length];
          const m = new THREE.Mesh(
            new THREE.CylinderGeometry(rad, rad * 1.04, 0.34, 28),
            new THREE.MeshStandardMaterial({
              color,
              emissive: color,
              emissiveIntensity: 0.68,
              metalness: 0.35,
              roughness: 0.2,
            })
          );
          discsGroup.add(m);
          discMeshes.set(d, m);
        }
      }

      const pegs = pegsRef.current;
      for (let p = 0; p < 3; p++) {
        const stack = pegs[p];
        for (let i = 0; i < stack.length; i++) {
          const id = stack[i];
          const mesh = discMeshes.get(id);
          if (!mesh) continue;
          const isLifted = selectedPegRef.current === p && i === stack.length - 1;
          const tx = PEG_XS[p];
          const ty = isLifted ? 3.55 + Math.sin(clock * 7) * 0.12 : 0.18 + i * 0.38;
          mesh.position.x += (tx - mesh.position.x) * 0.28;
          mesh.position.y += (ty - mesh.position.y) * 0.28;
          mesh.position.z = 0;
        }
      }
    };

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
        const idx = hits[0].object.userData.pegIdx;
        if (typeof idx === 'number') onPegTapRef.current(idx);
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
      clock += Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      syncDiscs(clock);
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
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🗼</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Tháp Hà Nội Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chuyển toàn bộ đĩa phát sáng sang Cột 3 (màu xanh ngọc). Không được đặt đĩa lớn lên trên đĩa nhỏ! Có Gợi ý tối ưu!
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

      {/* Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5 space-y-1.5' : 'py-2 space-y-2'}`}>
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((p) => {
            const isSel = selectedPeg === p;
            const isHintFrom = hintMove && hintMove[0] === p;
            const isHintTo = hintMove && hintMove[1] === p;
            return (
              <button
                key={p}
                type="button"
                disabled={phase !== 'playing'}
                onClick={() => onPegTap(p)}
                className={`touch-btn py-2 rounded-xl text-xs font-black border transition ${
                  isSel
                    ? 'bg-cyan-400 border-white text-slate-950 scale-[1.03]'
                    : isHintFrom || isHintTo
                    ? 'bg-amber-400 border-amber-200 text-slate-950'
                    : p === 2
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                    : 'bg-slate-900 border-cyan-500/35 text-cyan-200'
                }`}
              >
                {isHintFrom ? `↑ Cột ${p + 1}` : isHintTo ? `↓ Cột ${p + 1}` : `Cột ${p + 1}${p === 2 ? ' ★' : ''}`}
              </button>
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
            <RotateCcw className="w-3.5 h-3.5" /> Đặt lại ({moves})
          </button>
        </div>
      </div>
    </div>
  );
};
