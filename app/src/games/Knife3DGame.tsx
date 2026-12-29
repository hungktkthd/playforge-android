import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Knife3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const DRUM_Y = 1.1;
const DRUM_R = 1.32;
const LAUNCH_Y = -2.85;
const HIT_Y = DRUM_Y - DRUM_R - 0.12;
const MIN_ANGLE_DIFF = 0.24;

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function knivesForStage(stage: number): number {
  return 5 + Math.min(4, stage - 1);
}

export const Knife3DGame: React.FC<Knife3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initStage =
    !inRoom && typeof savedCheckpoint?.stage === 'number' ? Math.max(1, savedCheckpoint.stage) : 1;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [stage, setStage] = useState(initStage);
  const [knivesLeft, setKnivesLeft] = useState(knivesForStage(initStage));
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    stage: initStage,
    knivesLeft: knivesForStage(initStage),
    drumAngle: 0,
    recoil: 0,
    flying: false,
    flyY: LAUNCH_Y,
    stuckAngles: [0.4, 2.5] as number[], // 2 demo stuck daggers visible on pre-start
    orbAngles: [1.4] as number[],
    stageClearing: false,
    stageTimer: 0,
    bannerTimer: 0,
    clock: 0,
  });

  const throwRef = useRef<() => void>(() => {});
  const rebuildDrumRef = useRef<() => void>(() => {});

  const startStage = (stNo: number, keepScore: boolean) => {
    const st = stateRef.current;
    st.stage = stNo;
    if (!keepScore) st.score = 0;
    const need = knivesForStage(stNo);
    st.knivesLeft = need;
    st.flying = false;
    st.flyY = LAUNCH_Y;
    st.stageClearing = false;
    st.drumAngle = 0;
    st.recoil = 0;
    // Seed 1-3 stuck obstacle knives spaced cleanly apart
    const preCount = Math.min(3, Math.floor((stNo + 1) / 2));
    st.stuckAngles = Array.from({ length: preCount }, (_, i) => (i * Math.PI * 2) / preCount + 0.35);
    st.orbAngles = [st.stuckAngles[0] + Math.PI / Math.max(1, preCount)];
    setStage(stNo);
    setScore(st.score);
    setKnivesLeft(need);
    setPhase('playing');
    st.phase = 'playing';
    setBanner(`🗡️ Màn ${stNo}! Ghim đủ ${need} phi dao!`);
    st.bannerTimer = 1.2;
    rebuildDrumRef.current();
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (!resume) onSaveCheckpoint?.(null, '');
    startStage(resume ? initStage : 1, resume);
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (st.phase === 'playing') {
      st.phase = 'paused';
      setPhase('paused');
    } else if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        if (stateRef.current.phase === 'playing') {
          e.preventDefault();
          throwRef.current();
        }
      } else if (e.key.toLowerCase() === 'p') {
        togglePause();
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
      const dist = aspect < 0.85 ? Math.min(13.5, 6.2 / aspect) : 9.4;
      camera.position.set(0, -0.35, dist);
      camera.lookAt(0, -0.35, 0);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.72));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(3, 8, 8);
    scene.add(dir);
    const lC = new THREE.PointLight('#00f0ff', 1.7, 16);
    lC.position.set(0, DRUM_Y, 4);
    scene.add(lC);

    // Rotating drum group
    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, DRUM_Y, 0);
    scene.add(drumGroup);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(DRUM_R, DRUM_R, 0.7, 32),
      new THREE.MeshStandardMaterial({
        color: '#1e1b4b',
        emissive: '#3730a3',
        emissiveIntensity: 0.65,
        metalness: 0.5,
        roughness: 0.25,
      })
    );
    core.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(DRUM_R, 0.09, 12, 36),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#00f0ff', emissiveIntensity: 0.9 })
    );
    rim.position.z = 0.34;
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(DRUM_R * 0.58, 0.06, 10, 28),
      new THREE.MeshStandardMaterial({ color: '#a855f7', emissive: '#a855f7', emissiveIntensity: 0.85 })
    );
    innerRing.position.z = 0.36;
    drumGroup.add(core, rim, innerRing);

    const stuckGroup = new THREE.Group();
    drumGroup.add(stuckGroup);

    const makeKnifeMesh = (hex: string) => {
      const g = new THREE.Group();
      const blade = new THREE.Mesh(
        new THREE.ConeGeometry(0.11, 0.78, 4),
        new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.88 })
      );
      blade.position.y = 0.35;
      const hilt = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.08, 0.08),
        new THREE.MeshBasicMaterial({ color: '#f8fafc' })
      );
      hilt.position.y = -0.05;
      const grip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.28, 0.08),
        new THREE.MeshBasicMaterial({ color: '#94a3b8' })
      );
      grip.position.y = -0.22;
      g.add(blade, hilt, grip);
      return g;
    };

    const orbGeo = new THREE.OctahedronGeometry(0.24, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 1.1,
    });

    const rebuildDrumItems = () => {
      stuckGroup.clear();
      const st = stateRef.current;
      st.stuckAngles.forEach((ang) => {
        const k = makeKnifeMesh('#f43f5e');
        const dist = DRUM_R + 0.36;
        k.position.set(Math.sin(ang) * dist, -Math.cos(ang) * dist, 0.12);
        k.rotation.z = ang;
        stuckGroup.add(k);
      });
      st.orbAngles.forEach((ang) => {
        const o = new THREE.Mesh(orbGeo, orbMat);
        const dist = DRUM_R + 0.24;
        o.position.set(Math.sin(ang) * dist, -Math.cos(ang) * dist, 0.12);
        stuckGroup.add(o);
      });
    };
    rebuildDrumRef.current = rebuildDrumItems;
    rebuildDrumItems();

    // Player ready/flying dagger
    const activeKnife = makeKnifeMesh('#00f0ff');
    activeKnife.position.set(0, LAUNCH_Y, 0.14);
    scene.add(activeKnife);

    throwRef.current = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.flying || st.stageClearing || st.knivesLeft <= 0) return;
      st.flying = true;
      st.flyY = LAUNCH_Y;
      sfx.click();
      triggerHaptic('light');
    };

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.04, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;
      st.clock += dt;

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0 && st.phase !== 'over') setBanner(null);
      }

      if (st.phase === 'ready' || st.phase === 'playing') {
        const baseSpeed = 1.25 + Math.min(1.4, (st.stage - 1) * 0.22);
        const wave = st.stage >= 2 ? Math.sin(st.clock * 1.4) * 0.55 : 0;
        st.drumAngle += (baseSpeed + wave) * dt;
      }

      if (st.recoil > 0) st.recoil = Math.max(0, st.recoil - dt * 2.8);
      drumGroup.rotation.z = st.drumAngle;
      drumGroup.position.y = DRUM_Y + st.recoil * 0.24;

      if (st.phase === 'playing') {
        if (st.stageClearing) {
          st.stageTimer -= dt;
          if (st.stageTimer <= 0) {
            startStage(st.stage + 1, true);
          }
        } else if (st.flying) {
          st.flyY += 22 * dt;
          if (st.flyY >= HIT_Y) {
            st.flying = false;
            st.flyY = LAUNCH_Y;
            // Local angle at bottom of drum (where knife impacts) is -drumAngle
            const hitAngle = (-st.drumAngle) % (Math.PI * 2);
            const collided = st.stuckAngles.some((a) => angleDiff(a, hitAngle) < MIN_ANGLE_DIFF);
            if (collided) {
              sfx.lose();
              triggerHaptic('medium');
              if (inRoom) {
                st.score = Math.max(0, st.score - 30);
                setScore(st.score);
                onLiveScore?.(st.score);
                setBanner('💥 Chạm dao! -30đ');
                st.bannerTimer = 0.85;
              } else {
                st.phase = 'over';
                setPhase('over');
                setBanner('💥 Trúng phi dao đã ghim!');
                onSaveCheckpoint?.(null, '');
                onSubmitScore?.(st.score);
              }
            } else {
              // Check bonus orb slice
              let orbBonus = 0;
              st.orbAngles = st.orbAngles.filter((oa) => {
                if (angleDiff(oa, hitAngle) < 0.34) {
                  orbBonus += 40;
                  return false;
                }
                return true;
              });
              st.stuckAngles.push(hitAngle);
              st.knivesLeft -= 1;
              st.recoil = 1;
              const gained = 35 + orbBonus;
              st.score += gained;
              setScore(st.score);
              setKnivesLeft(st.knivesLeft);
              onLiveScore?.(st.score);
              rebuildDrumItems();

              if (st.knivesLeft <= 0) {
                st.stageClearing = true;
                st.stageTimer = 0.85;
                const clearBonus = 150 + st.stage * 40;
                st.score += clearBonus;
                setScore(st.score);
                onLiveScore?.(st.score);
                if (!inRoom) {
                  onSaveCheckpoint?.(
                    { stage: st.stage + 1, score: st.score },
                    `Màn ${st.stage + 1} • ${st.score} đ`,
                    { score: st.score }
                  );
                }
                sfx.score();
                triggerHaptic('medium');
                setBanner(`✨ PHÁ VỠ MÀN ${st.stage}! +${clearBonus}đ`);
                st.bannerTimer = 0.9;
              } else {
                sfx.score();
                triggerHaptic('light');
                setBanner(orbBonus > 0 ? `⚡ Chém quả cầu vàng! +${gained}đ` : `+${gained}đ`);
                st.bannerTimer = 0.6;
              }
            }
          }
        }
      }

      activeKnife.visible = st.phase !== 'over' && !st.stageClearing && st.knivesLeft > 0;
      activeKnife.position.y = st.flyY;
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      disposeRendererSafely(renderer);
    };
  }, [inRoom]);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && (initScore > 0 || initStage > 1));

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-black">
            Màn {stage}
          </span>
          <span className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 font-black">
            🗡️ ×{knivesLeft}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-black text-cyan-300 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
          </span>
          {(phase === 'playing' || phase === 'paused') && (
            <button
              type="button"
              onClick={togglePause}
              aria-label={phase === 'paused' ? 'Tiếp tục từ thanh trên' : 'Tạm dừng'}
              className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-200"
            >
              {phase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[210px]' : 'min-h-[290px]'}`}>
        <div
          ref={mountRef}
          className="w-full h-full bg-[#070b18]"
          onPointerDown={() => {
            if (stateRef.current.phase === 'playing') throwRef.current();
          }}
        />

        {banner && phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-200 font-black text-xs whitespace-nowrap shadow-xl">
            {banner}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🗡️</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Phi Dao Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chạm để phóng phi dao xanh vào lõi năng lượng xoay 3D! Tránh dao đỏ đã ghim & chém cầu vàng (+40đ)!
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
                  Tiếp tục Màn {initStage}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'paused' && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
            <div className="text-lg font-black text-white">Đang tạm dừng</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Tiếp tục
              </button>
              <button
                type="button"
                onClick={() => startFresh(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Chơi lại
              </button>
            </div>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-xl font-black text-white">KẾT THÚC LƯỢT CHƠI</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <div className="text-xs text-slate-300">Đạt tới Màn {stage}</div>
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

      {/* Throw Button */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'playing'}
          onClick={() => throwRef.current()}
          className="touch-btn w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 disabled:opacity-40 text-slate-950 font-black text-sm"
        >
          🗡️ PHI DAO!
        </button>
      </div>
    </div>
  );
};
