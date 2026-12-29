import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, ArrowRight, Play, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Curling3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const HALF_W = 2.6;
const HOUSE_Z = -4.2;
const LAUNCH_Z = 5.0;
const STONE_R = 0.34;
const STONES_PER_END = 5;

interface Stone {
  x: number;
  z: number;
  vx: number;
  vz: number;
  isPlayer: boolean;
  active: boolean;
  mesh: THREE.Group;
}

function pointsForDist(d: number): number {
  if (d <= 0.45) return 250;
  if (d <= 0.95) return 150;
  if (d <= 1.55) return 90;
  if (d <= 2.18) return 40;
  return 0;
}

export const Curling3DGame: React.FC<Curling3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initEnd =
    !inRoom && typeof savedCheckpoint?.end === 'number' ? Math.max(1, savedCheckpoint.end) : 1;

  const [phase, setPhase] = useState<'ready' | 'aim' | 'sliding' | 'end_summary'>(
    inRoom ? 'aim' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [endNo, setEndNo] = useState(initEnd);
  const [stonesLeft, setStonesLeft] = useState(STONES_PER_END);
  const [powerPct, setPowerPct] = useState(55);
  const [sweeping, setSweeping] = useState(false);
  const [banner, setBanner] = useState<string>('Ngắm góc & canh lực đẩy đá vào tâm vàng!');

  const phaseRef = useRef<'ready' | 'aim' | 'sliding' | 'end_summary'>(inRoom ? 'aim' : 'ready');
  const scoreRef = useRef(initScore);
  const endRef = useRef(initEnd);
  const stonesLeftRef = useRef(STONES_PER_END);
  const aimAngleRef = useRef(0);
  const powerRef = useRef(0.55);
  const powerDirRef = useRef(1);
  const sweepTimerRef = useRef(0);
  const slideStartedAtRef = useRef(0);
  const settleTimeoutRef = useRef<number | null>(null);
  const settleNowRef = useRef<() => void>(() => {});
  const autoNextTimerRef = useRef<number | null>(null);

  const setupEndRef = useRef<(end: number) => void>(() => {});
  const launchStoneRef = useRef<() => void>(() => {});

  useEffect(
    () => () => {
      if (autoNextTimerRef.current) window.clearTimeout(autoNextTimerRef.current);
      if (settleTimeoutRef.current) window.clearTimeout(settleTimeoutRef.current);
    },
    []
  );

  const adjustAim = (delta: number) => {
    if (phaseRef.current !== 'aim') return;
    sfx.click();
    aimAngleRef.current = Math.max(-0.28, Math.min(0.28, aimAngleRef.current + delta));
  };

  const triggerSweep = () => {
    if (phaseRef.current !== 'sliding') return;
    sfx.click();
    triggerHaptic('light');
    sweepTimerRef.current = 0.45;
    setSweeping(true);
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (autoNextTimerRef.current) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
    const targetEnd = resume ? initEnd : 1;
    scoreRef.current = resume ? initScore : 0;
    endRef.current = targetEnd;
    setScore(scoreRef.current);
    setEndNo(targetEnd);
    if (!resume) onSaveCheckpoint?.(null, '');
    setupEndRef.current(targetEnd);
    phaseRef.current = 'aim';
    setPhase('aim');
    setBanner(resume ? `☁️ Tiếp tục Lượt ${targetEnd}` : `🥌 Lượt ${targetEnd} — 5 viên đá!`);
  };

  const nextEnd = () => {
    sfx.click();
    const nxt = endRef.current + 1;
    endRef.current = nxt;
    setEndNo(nxt);
    setupEndRef.current(nxt);
    phaseRef.current = 'aim';
    setPhase('aim');
    setBanner(`🥌 Lượt ${nxt} — 5 viên đá!`);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') adjustAim(-0.04);
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') adjustAim(0.04);
      else if (e.key === ' ') {
        if (phaseRef.current === 'aim') {
          e.preventDefault();
          launchStoneRef.current();
        } else if (phaseRef.current === 'sliding') {
          e.preventDefault();
          triggerSweep();
        }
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
      const dist = aspect < 0.85 ? Math.min(18.0, 10.6 / aspect) : 11.4;
      camera.position.set(0, dist * 0.58, LAUNCH_Z + dist * 0.58);
      camera.lookAt(0, 0, -1.6);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#dbeafe', 0.72));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(4, 12, 6);
    scene.add(dir);
    const lCyan = new THREE.PointLight('#00f0ff', 1.6, 18);
    lCyan.position.set(0, 4, HOUSE_Z);
    scene.add(lCyan);

    // Ice sheet
    const ice = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_W * 2, 13.8),
      new THREE.MeshStandardMaterial({
        color: '#0d2240',
        emissive: '#08203e',
        emissiveIntensity: 0.45,
        metalness: 0.55,
        roughness: 0.15,
      })
    );
    ice.rotation.x = -Math.PI / 2;
    ice.position.set(0, 0, -0.5);
    scene.add(ice);

    // Side rails
    const railMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
    });
    const railGeo = new THREE.BoxGeometry(0.24, 0.34, 14.0);
    const lRail = new THREE.Mesh(railGeo, railMat);
    lRail.position.set(-HALF_W - 0.12, 0.15, -0.5);
    const rRail = new THREE.Mesh(railGeo, railMat);
    rRail.position.set(HALF_W + 0.12, 0.15, -0.5);
    scene.add(lRail, rRail);

    // Glowing Target House rings
    const ringDefs = [
      { r: 2.15, color: '#1d4ed8' },
      { r: 1.5, color: '#06b6d4' },
      { r: 0.9, color: '#f43f5e' },
      { r: 0.4, color: '#facc15' },
    ];
    ringDefs.forEach((rd, idx) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(rd.r, 40),
        new THREE.MeshBasicMaterial({ color: rd.color, transparent: true, opacity: idx === 3 ? 0.92 : 0.72 })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.01 + idx * 0.004, HOUSE_Z);
      scene.add(m);
    });

    // Aim dots
    const aimDots: THREE.Mesh[] = [];
    const dotGeo = new THREE.SphereGeometry(0.08, 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    for (let i = 0; i < 8; i++) {
      const d = new THREE.Mesh(dotGeo, dotMat);
      scene.add(d);
      aimDots.push(d);
    }

    // Stone builder
    const makeStone = (isPlayer: boolean) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(STONE_R * 0.92, STONE_R, 0.24, 24),
        new THREE.MeshStandardMaterial({
          color: '#334155',
          metalness: 0.65,
          roughness: 0.2,
        })
      );
      body.position.y = 0.12;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(STONE_R * 0.76, STONE_R * 0.76, 0.12, 22),
        new THREE.MeshStandardMaterial({
          color: isPlayer ? '#00f0ff' : '#f43f5e',
          emissive: isPlayer ? '#00f0ff' : '#f43f5e',
          emissiveIntensity: 0.85,
        })
      );
      band.position.y = 0.25;
      grp.add(body, band);
      return grp;
    };

    const stonesGroup = new THREE.Group();
    scene.add(stonesGroup);
    let stones: Stone[] = [];
    let currentStone: Stone | null = null;

    const clearStones = () => {
      stonesGroup.clear();
      stones = [];
      currentStone = null;
    };

    const spawnStone = (x: number, z: number, isPlayer: boolean): Stone => {
      const mesh = makeStone(isPlayer);
      mesh.position.set(x, 0, z);
      stonesGroup.add(mesh);
      const st: Stone = { x, z, vx: 0, vz: 0, isPlayer, active: true, mesh };
      stones.push(st);
      return st;
    };

    const setupEnd = (end: number) => {
      clearStones();
      stonesLeftRef.current = STONES_PER_END;
      setStonesLeft(STONES_PER_END);
      aimAngleRef.current = 0;
      // Rival crimson guard stones
      const rivalCount = Math.min(3, 1 + Math.floor((end + 1) / 2));
      for (let i = 0; i < rivalCount; i++) {
        const rx = (i - (rivalCount - 1) / 2) * 1.15 + (Math.random() - 0.5) * 0.35;
        const rz = HOUSE_Z + 0.3 + Math.random() * 1.1;
        spawnStone(rx, rz, false);
      }
      currentStone = spawnStone(0, LAUNCH_Z, true);
    };
    setupEndRef.current = setupEnd;
    setupEnd(initEnd);

    launchStoneRef.current = () => {
      if (phaseRef.current !== 'aim' || !currentStone) return;
      const spd = 6.2 + powerRef.current * 6.8;
      currentStone.vx = Math.sin(aimAngleRef.current) * spd;
      currentStone.vz = -Math.cos(aimAngleRef.current) * spd;
      stonesLeftRef.current -= 1;
      setStonesLeft(stonesLeftRef.current);
      slideStartedAtRef.current = Date.now();
      phaseRef.current = 'sliding';
      setPhase('sliding');
      setBanner('🧹 Bấm QUÉT BĂNG để đá trượt xa hơn!');
      if (settleTimeoutRef.current) window.clearTimeout(settleTimeoutRef.current);
      settleTimeoutRef.current = window.setTimeout(() => {
        if (phaseRef.current === 'sliding') settleNowRef.current();
      }, 3800);
      sfx.click();
      triggerHaptic('light');
    };

    const settleNow = () => {
      if (phaseRef.current !== 'sliding') return;
      if (settleTimeoutRef.current) {
        window.clearTimeout(settleTimeoutRef.current);
        settleTimeoutRef.current = null;
      }
      stones.forEach((s) => {
        s.vx = 0;
        s.vz = 0;
      });
      setSweeping(false);
      sweepTimerRef.current = 0;
      if (stonesLeftRef.current > 0) {
        currentStone = spawnStone(0, LAUNCH_Z, true);
        aimAngleRef.current = 0;
        phaseRef.current = 'aim';
        setPhase('aim');
        setBanner(`🥌 Còn ${stonesLeftRef.current} viên đá — Ngắm & đẩy!`);
      } else {
        scoreEnd();
      }
    };
    settleNowRef.current = settleNow;

    const scoreEnd = () => {
      let gained = 0;
      let closestDist = Infinity;
      let closestIsPlayer = false;
      for (const s of stones) {
        if (!s.active) continue;
        const d = Math.hypot(s.x, s.z - HOUSE_Z);
        if (d < closestDist) {
          closestDist = d;
          closestIsPlayer = s.isPlayer;
        }
        if (s.isPlayer) gained += pointsForDist(d);
      }
      const hammer = closestIsPlayer && gained > 0 ? 100 : 0;
      const total = gained + hammer;
      scoreRef.current += total;
      setScore(scoreRef.current);
      onLiveScore?.(scoreRef.current);
      if (!inRoom) {
        onSaveCheckpoint?.(
          { end: endRef.current + 1, score: scoreRef.current },
          `Lượt ${endRef.current + 1} • ${scoreRef.current} đ`,
          { score: scoreRef.current }
        );
        if (scoreRef.current > 0) onSubmitScore?.(scoreRef.current);
      }
      sfx.score();
      triggerHaptic('medium');
      phaseRef.current = 'end_summary';
      setPhase('end_summary');
      setBanner(
        hammer > 0
          ? `🏆 Đá gần tâm nhất! +${total}đ (gồm +100đ thưởng)`
          : total > 0
          ? `🎉 Ghi +${total}đ lượt ${endRef.current}!`
          : '💨 Chưa vào vòng điểm — thử lại lượt sau!'
      );
      if (inRoom) {
        autoNextTimerRef.current = window.setTimeout(() => {
          nextEnd();
        }, 1200);
      }
    };

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.04, (now - lastTs) / 1000);
      lastTs = now;

      if (phaseRef.current === 'aim') {
        powerRef.current += powerDirRef.current * dt * 0.9;
        if (powerRef.current >= 1) {
          powerRef.current = 1;
          powerDirRef.current = -1;
        } else if (powerRef.current <= 0.15) {
          powerRef.current = 0.15;
          powerDirRef.current = 1;
        }
        setPowerPct(Math.round(powerRef.current * 100));
        aimDots.forEach((dot, i) => {
          const dist = (i + 1) * 0.95;
          const x = Math.sin(aimAngleRef.current) * dist;
          const z = LAUNCH_Z - Math.cos(aimAngleRef.current) * dist;
          dot.visible = Math.abs(x) < HALF_W - 0.15;
          dot.position.set(x, 0.18, z);
        });
      } else {
        aimDots.forEach((d) => {
          d.visible = false;
        });
      }

      if (phaseRef.current === 'sliding') {
        if (sweepTimerRef.current > 0) {
          sweepTimerRef.current -= dt;
          if (sweepTimerRef.current <= 0) setSweeping(false);
        }
        const friction = sweepTimerRef.current > 0 ? 0.85 : 1.45;
        const subDt = dt / 2;
        for (let step = 0; step < 2; step++) {
          for (const s of stones) {
            if (!s.active) continue;
            s.x += s.vx * subDt;
            s.z += s.vz * subDt;

            const spd = Math.hypot(s.vx, s.vz);
            if (spd > 0.001) {
              const drop = Math.min(spd, friction * 2.4 * subDt);
              const scale = (spd - drop) / spd;
              s.vx *= scale;
              s.vz *= scale;
            }
            if (s.z > 6.8) {
              s.vx = 0;
              s.vz = 0;
              s.active = false;
              s.mesh.visible = false;
              continue;
            }

            // Side cushions
            if (s.x < -HALF_W + STONE_R) {
              s.x = -HALF_W + STONE_R;
              s.vx = Math.abs(s.vx) * 0.72;
            } else if (s.x > HALF_W - STONE_R) {
              s.x = HALF_W - STONE_R;
              s.vx = -Math.abs(s.vx) * 0.72;
            }
            if (s.z < -7.2 + STONE_R) {
              s.z = -7.2 + STONE_R;
              s.vz = Math.abs(s.vz) * 0.5;
            }
            s.mesh.position.set(s.x, 0, s.z);
          }

          // Stone-stone elastic collisions
          for (let i = 0; i < stones.length; i++) {
            for (let j = i + 1; j < stones.length; j++) {
              const a = stones[i];
              const b = stones[j];
              if (!a.active || !b.active) continue;
              const dx = b.x - a.x;
              const dz = b.z - a.z;
              const dist = Math.hypot(dx, dz);
              const minD = STONE_R * 2;
              if (dist > 0.0001 && dist < minD) {
                const nx = dx / dist;
                const nz = dz / dist;
                const overlap = (minD - dist) * 0.5 + 0.005;
                a.x -= nx * overlap;
                a.z -= nz * overlap;
                b.x += nx * overlap;
                b.z += nz * overlap;
                const rvx = b.vx - a.vx;
                const rvz = b.vz - a.vz;
                const vn = rvx * nx + rvz * nz;
                if (vn < 0) {
                  const imp = -0.92 * vn;
                  a.vx -= imp * nx;
                  a.vz -= imp * nz;
                  b.vx += imp * nx;
                  b.vz += imp * nz;
                  sfx.click();
                  triggerHaptic('light');
                }
              }
            }
          }
        }

        const anyMoving =
          Date.now() - slideStartedAtRef.current < 3600 &&
          stones.some((s) => s.active && Math.hypot(s.vx, s.vz) > 0.22);
        if (!anyMoving) {
          settleNow();
        }
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      disposeRendererSafely(renderer);
    };
  }, [inRoom]);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && (initScore > 0 || initEnd > 1));

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 font-black shrink-0">
            Lượt {endNo}
          </span>
          <span className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 font-black shrink-0">
            🥌 ×{stonesLeft}
          </span>
          <span className="text-[11px] font-bold text-slate-300 truncate">{banner}</span>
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
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🥌</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Đẩy Đá Băng 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Ngắm hướng, canh thanh lực & bấm Quét Băng để trượt đá xanh vào tâm vàng (+250đ) hoặc đánh bật đá đỏ đối thủ!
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
                  Tiếp tục Lượt {initEnd}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'end_summary' && !inRoom && (
          <div className="absolute inset-0 bg-slate-950/65 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-lg font-black text-white">{banner}</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={nextEnd}
                className="touch-btn btn-3d px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Lượt tiếp theo ({endNo + 1})
              </button>
              <button
                type="button"
                onClick={() => startFresh(false)}
                className="touch-btn px-4 py-2.5 rounded-2xl bg-slate-800 border border-slate-700 text-white font-bold text-xs flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Chơi lại
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5 space-y-1.5' : 'py-2 space-y-2'}`}>
        {phase === 'aim' && (
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-amber-300 w-10 shrink-0">Lực {powerPct}%</span>
            <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-500 transition-[width] duration-75"
                style={{ width: `${powerPct}%` }}
              />
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={phase !== 'aim'}
            aria-label="Ngắm trái"
            onClick={() => adjustAim(-0.045)}
            className="touch-btn py-2 rounded-xl bg-slate-900 border border-cyan-500/40 disabled:opacity-40 text-cyan-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" /> Trái
          </button>
          {phase === 'sliding' ? (
            <button
              type="button"
              onClick={triggerSweep}
              className={`touch-btn py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1 transition ${
                sweeping
                  ? 'bg-emerald-400 text-slate-950 ring-2 ring-white'
                  : 'bg-gradient-to-r from-sky-400 to-cyan-400 text-slate-950'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" /> QUÉT BĂNG
            </button>
          ) : (
            <button
              type="button"
              disabled={phase !== 'aim'}
              onClick={() => launchStoneRef.current()}
              className="touch-btn py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
            >
              🥌 ĐẨY ĐÁ
            </button>
          )}
          <button
            type="button"
            disabled={phase !== 'aim'}
            aria-label="Ngắm phải"
            onClick={() => adjustAim(0.045)}
            className="touch-btn py-2 rounded-xl bg-slate-900 border border-cyan-500/40 disabled:opacity-40 text-cyan-200 font-black text-xs flex items-center justify-center gap-1"
          >
            Phải <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
