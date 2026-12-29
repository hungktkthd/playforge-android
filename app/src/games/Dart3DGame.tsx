import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Crosshair, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Dart3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const BOARD_R = 2.65;
const BOARD_Y = 0.2;
const BOARD_Z = -3.2;
const DARTS_PER_ROUND = 9;

function scoreDart(dx: number, dy: number): { pts: number; label: string; bonusDart: boolean } {
  const d = Math.hypot(dx, dy);
  if (d <= 0.34) return { pts: 150, label: '🎯 HỒNG TÂM! +150đ (+1 tiêu)', bonusDart: true };
  if (d <= 0.72) return { pts: 90, label: '✨ Tâm Xanh! +90đ', bonusDart: false };
  if (d >= 1.48 && d <= 1.78) return { pts: 120, label: '🔥 TRIPLE! +120đ', bonusDart: false };
  if (d >= 2.24 && d <= 2.62) return { pts: 80, label: '💎 DOUBLE! +80đ', bonusDart: false };
  if (d <= BOARD_R) return { pts: 40, label: '+40đ', bonusDart: false };
  return { pts: 0, label: '💨 Trượt bia!', bonusDart: false };
}

export const Dart3DGame: React.FC<Dart3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initRound =
    !inRoom && typeof savedCheckpoint?.round === 'number' ? Math.max(1, savedCheckpoint.round) : 1;

  const [phase, setPhase] = useState<'ready' | 'aim_x' | 'aim_y' | 'flying' | 'round_over'>(
    inRoom ? 'aim_x' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [round, setRound] = useState(initRound);
  const [dartsLeft, setDartsLeft] = useState(DARTS_PER_ROUND);
  const [banner, setBanner] = useState<string>('Khóa trục ngang rồi phóng tiêu!');

  const stateRef = useRef({
    phase: (inRoom ? 'aim_x' : 'ready') as 'ready' | 'aim_x' | 'aim_y' | 'flying' | 'round_over',
    score: initScore,
    round: initRound,
    dartsLeft: DARTS_PER_ROUND,
    aimX: 0,
    aimY: 0,
    dirX: 1,
    dirY: 1,
    flyT: 0,
    targetX: 0,
    targetY: 0,
    bannerTimer: 0,
  });

  const clearDartsRef = useRef<() => void>(() => {});
  const autoRefillRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (autoRefillRef.current) window.clearTimeout(autoRefillRef.current);
    },
    []
  );

  const startRound = (rd: number, keepScore: boolean) => {
    if (autoRefillRef.current) {
      window.clearTimeout(autoRefillRef.current);
      autoRefillRef.current = null;
    }
    clearDartsRef.current();
    const st = stateRef.current;
    st.round = rd;
    if (!keepScore) st.score = 0;
    st.dartsLeft = DARTS_PER_ROUND;
    st.aimX = 0;
    st.aimY = 0;
    st.phase = 'aim_x';
    setRound(rd);
    setScore(st.score);
    setDartsLeft(DARTS_PER_ROUND);
    setPhase('aim_x');
    setBanner(`🎯 Vòng ${rd} — Khóa trục ngang!`);
    st.bannerTimer = 1.4;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (!resume) onSaveCheckpoint?.(null, '');
    startRound(resume ? initRound : 1, resume);
  };

  const triggerAction = () => {
    const st = stateRef.current;
    if (st.phase === 'aim_x') {
      sfx.click();
      triggerHaptic('light');
      st.phase = 'aim_y';
      setPhase('aim_y');
      setBanner('🎯 Tuyệt! Khóa trục dọc để PHI TIÊU!');
    } else if (st.phase === 'aim_y') {
      sfx.click();
      triggerHaptic('medium');
      st.targetX = st.aimX;
      st.targetY = st.aimY;
      st.flyT = 0;
      st.phase = 'flying';
      setPhase('flying');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        if (stateRef.current.phase === 'aim_x' || stateRef.current.phase === 'aim_y') {
          e.preventDefault();
          triggerAction();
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

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);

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
      const dist = aspect < 0.85 ? Math.min(11.5, 5.2 / aspect) : 6.4;
      camera.position.set(0, 0.15, dist);
      camera.lookAt(0, BOARD_Y, BOARD_Z);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.72));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(3, 6, 8);
    scene.add(dir);

    // 3D Neon Dartboard
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0, BOARD_Y, BOARD_Z);
    scene.add(boardGroup);

    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(BOARD_R + 0.18, BOARD_R + 0.18, 0.28, 40),
      new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#1e1b4b', emissiveIntensity: 0.45 })
    );
    backing.rotation.x = Math.PI / 2;
    backing.position.z = -0.15;
    boardGroup.add(backing);

    const rings = [
      { r: BOARD_R, color: '#0f172a', z: 0.01 },
      { r: 2.62, color: '#00f0ff', z: 0.02 },
      { r: 2.24, color: '#1e293b', z: 0.03 },
      { r: 1.78, color: '#f43f5e', z: 0.04 },
      { r: 1.48, color: '#0f172a', z: 0.05 },
      { r: 0.72, color: '#10b981', z: 0.06 },
      { r: 0.34, color: '#facc15', z: 0.07 },
    ];
    rings.forEach((rg) => {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(rg.r, 40),
        new THREE.MeshBasicMaterial({ color: rg.color })
      );
      m.position.z = rg.z;
      boardGroup.add(m);
    });

    // 12 radial neon wires
    const wireMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.4 });
    for (let i = 0; i < 12; i++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.03, BOARD_R * 2, 0.02), wireMat);
      w.rotation.z = (i * Math.PI) / 12;
      w.position.z = 0.08;
      boardGroup.add(w);
    }

    // Oscillating crosshair reticle
    const reticle = new THREE.Group();
    const rRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.32, 24),
      new THREE.MeshBasicMaterial({ color: '#f8fafc', side: THREE.DoubleSide })
    );
    const rH = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: '#fde047' }));
    const rV = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.02), new THREE.MeshBasicMaterial({ color: '#fde047' }));
    reticle.add(rRing, rH, rV);
    reticle.position.set(0, BOARD_Y, BOARD_Z + 0.22);
    scene.add(reticle);

    // Guide axis lines
    const hGuide = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_R * 2.1, 0.03, 0.02),
      new THREE.MeshBasicMaterial({ color: '#00f0ff', transparent: true, opacity: 0.45 })
    );
    hGuide.position.set(0, BOARD_Y, BOARD_Z + 0.14);
    const vGuide = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, BOARD_R * 2.1, 0.02),
      new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.45 })
    );
    vGuide.position.set(0, BOARD_Y, BOARD_Z + 0.14);
    scene.add(hGuide, vGuide);

    const makeDartMesh = () => {
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.08, 0.95, 10),
        new THREE.MeshStandardMaterial({ color: '#00f0ff', emissive: '#00f0ff', emissiveIntensity: 0.9 })
      );
      shaft.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.28, 10),
        new THREE.MeshBasicMaterial({ color: '#f8fafc' })
      );
      tip.rotation.x = -Math.PI / 2;
      tip.position.z = -0.56;
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.04, 0.28),
        new THREE.MeshBasicMaterial({ color: '#facc15' })
      );
      fin.position.z = 0.42;
      g.add(shaft, tip, fin);
      return g;
    };

    const flyDart = makeDartMesh();
    flyDart.visible = false;
    scene.add(flyDart);

    const stuckGroup = new THREE.Group();
    scene.add(stuckGroup);
    clearDartsRef.current = () => {
      stuckGroup.clear();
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

      const sweepSpd = Math.min(4.8, 2.75 + (st.round - 1) * 0.32);

      if (st.phase === 'aim_x') {
        st.aimX += st.dirX * sweepSpd * dt;
        if (st.aimX > 2.35) {
          st.aimX = 2.35;
          st.dirX = -1;
        } else if (st.aimX < -2.35) {
          st.aimX = -2.35;
          st.dirX = 1;
        }
        st.aimY = 0;
        reticle.visible = true;
        vGuide.visible = true;
        hGuide.visible = false;
        vGuide.position.x = st.aimX;
        reticle.position.set(st.aimX, BOARD_Y, BOARD_Z + 0.24);
      } else if (st.phase === 'aim_y') {
        st.aimY += st.dirY * sweepSpd * dt;
        if (st.aimY > 2.35) {
          st.aimY = 2.35;
          st.dirY = -1;
        } else if (st.aimY < -2.35) {
          st.aimY = -2.35;
          st.dirY = 1;
        }
        reticle.visible = true;
        vGuide.visible = true;
        hGuide.visible = true;
        vGuide.position.x = st.aimX;
        hGuide.position.y = BOARD_Y + st.aimY;
        reticle.position.set(st.aimX, BOARD_Y + st.aimY, BOARD_Z + 0.24);
      } else if (st.phase === 'flying') {
        st.flyT += dt / 0.26;
        flyDart.visible = true;
        const t = Math.min(1, st.flyT);
        flyDart.position.set(
          st.targetX * t,
          BOARD_Y + st.targetY * t + Math.sin(t * Math.PI) * 0.45,
          2.8 + (BOARD_Z + 0.56 - 2.8) * t
        );
        flyDart.rotation.z = t * Math.PI * 3;
        if (st.flyT >= 1) {
          flyDart.visible = false;
          const stuck = makeDartMesh();
          stuck.position.set(st.targetX, BOARD_Y + st.targetY, BOARD_Z + 0.56);
          stuckGroup.add(stuck);

          const res = scoreDart(st.targetX, st.targetY);
          st.score += res.pts;
          st.dartsLeft = Math.max(0, st.dartsLeft - 1 + (res.bonusDart ? 1 : 0));
          setScore(st.score);
          setDartsLeft(st.dartsLeft);
          setBanner(res.label);
          onLiveScore?.(st.score);
          if (res.pts > 0) {
            sfx.score();
            triggerHaptic(res.bonusDart ? 'medium' : 'light');
          } else {
            sfx.lose();
          }

          if (st.dartsLeft <= 0) {
            if (!inRoom) {
              onSaveCheckpoint?.(
                { round: st.round + 1, score: st.score },
                `Vòng ${st.round + 1} • ${st.score} đ`,
                { score: st.score }
              );
              if (st.score > 0) onSubmitScore?.(st.score);
            }
            st.phase = 'round_over';
            setPhase('round_over');
            if (inRoom) {
              autoRefillRef.current = window.setTimeout(() => {
                startRound(st.round + 1, true);
              }, 950);
            }
          } else {
            st.phase = 'aim_x';
            setPhase('aim_x');
          }
        }
      } else {
        reticle.visible = false;
        hGuide.visible = false;
        vGuide.visible = false;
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

  const hasSaved = !inRoom && Boolean(savedCheckpoint && (initScore > 0 || initRound > 1));

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-black shrink-0">
            Vòng {round}
          </span>
          <span className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 font-black shrink-0">
            🎯 ×{dartsLeft}
          </span>
          <span className="text-[11px] font-bold text-slate-300 truncate">{banner}</span>
        </div>
        <span className="font-black text-cyan-300 flex items-center gap-1 shrink-0">
          <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
        </span>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[210px]' : 'min-h-[290px]'}`}>
        <div
          ref={mountRef}
          className="w-full h-full bg-[#070b18]"
          onPointerDown={() => {
            if (stateRef.current.phase === 'aim_x' || stateRef.current.phase === 'aim_y') {
              triggerAction();
            }
          }}
        />

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🎯</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Phi Tiêu 501 Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chạm khóa trục ngang, sau đó chạm phóng tiêu vào tâm vàng (+150đ +1 tiêu thưởng)! Vòng Đỏ Triple +120đ!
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
                  Tiếp tục Vòng {initRound}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'round_over' && !inRoom && (
          <div className="absolute inset-0 bg-slate-950/68 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-xl font-black text-white">HẾT VÒNG {round}!</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => startRound(round + 1, true)}
                className="touch-btn btn-3d px-5 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Vòng tiếp theo ({round + 1})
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

      {/* Action Button */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'aim_x' && phase !== 'aim_y'}
          onClick={triggerAction}
          className={`touch-btn w-full py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition ${
            phase === 'aim_y'
              ? 'bg-gradient-to-r from-rose-500 to-amber-400 text-slate-950'
              : 'bg-gradient-to-r from-cyan-400 to-blue-600 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          {phase === 'aim_y' ? '🎯 PHI TIÊU!' : phase === 'aim_x' ? '🎯 KHÓA NGANG' : 'Đang phóng...'}
        </button>
      </div>
    </div>
  );
};
