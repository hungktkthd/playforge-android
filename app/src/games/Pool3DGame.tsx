import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Pool3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const TABLE_W = 6.2;
const TABLE_L = 11.2;
const HALF_W = TABLE_W / 2;
const HALF_L = TABLE_L / 2;
const BALL_R = 0.28;
const POCKET_R = 0.56;

const POCKETS = [
  { x: -HALF_W + 0.12, z: -HALF_L + 0.12 },
  { x: HALF_W - 0.12, z: -HALF_L + 0.12 },
  { x: -HALF_W + 0.04, z: 0 },
  { x: HALF_W - 0.04, z: 0 },
  { x: -HALF_W + 0.12, z: HALF_L - 0.12 },
  { x: HALF_W - 0.12, z: HALF_L - 0.12 },
];

const BALL_COLORS = [
  0xffffff, // 0: cue ball
  0xfacc15, // 1: yellow
  0x3b82f6, // 2: blue
  0xef4444, // 3: red
  0xa855f7, // 4: violet
  0xf97316, // 5: orange
  0x06b6d4, // 6: cyan
];

interface BallEntity {
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  pocketed: boolean;
  mesh: THREE.Mesh;
}

export const Pool3DGame: React.FC<Pool3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initRack =
    !inRoom && typeof savedCheckpoint?.rack === 'number' ? Math.max(1, savedCheckpoint.rack) : 1;
  const initTime =
    !inRoom && typeof savedCheckpoint?.timeLeft === 'number'
      ? Math.max(10, Math.min(90, savedCheckpoint.timeLeft))
      : 90;

  const [phase, setPhase] = useState<'ready' | 'aim' | 'rolling' | 'paused' | 'over'>(
    inRoom ? 'aim' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [rack, setRack] = useState(initRack);
  const [ballsLeft, setBallsLeft] = useState(6);
  const [timeLeft, setTimeLeft] = useState(initTime);
  const [powerPct, setPowerPct] = useState(72);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'aim' : 'ready') as 'ready' | 'aim' | 'rolling' | 'paused' | 'over',
    score: initScore,
    rack: initRack,
    timeLeft: initTime,
    endAt: Date.now() + initTime * 1000,
    angle: 0,
    power: 0.72,
    powerDir: 1,
    shotPocketed: 0,
    cueScratched: false,
    rackClearingTimer: 0,
    bannerTimer: 0,
  });

  const rackBallsRef = useRef<() => void>(() => {});
  const shootRef = useRef<() => void>(() => {});
  const rotateAimRef = useRef<(delta: number) => void>(() => {});
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.4) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  // Wall-clock 250ms countdown timer
  useEffect(() => {
    if (phase !== 'aim' && phase !== 'rolling') return;
    stateRef.current.endAt = Date.now() + stateRef.current.timeLeft * 1000;
    const id = window.setInterval(() => {
      const st = stateRef.current;
      if (st.phase !== 'aim' && st.phase !== 'rolling') return;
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
    st.rack = resume ? initRack : 1;
    st.timeLeft = resume ? initTime : 90;
    st.endAt = Date.now() + st.timeLeft * 1000;
    st.angle = 0;
    st.power = 0.72;
    st.powerDir = 1;
    st.shotPocketed = 0;
    st.cueScratched = false;
    st.rackClearingTimer = 0;
    st.phase = 'aim';
    setScore(st.score);
    setRack(st.rack);
    setTimeLeft(st.timeLeft);
    setPowerPct(72);
    setPhase('aim');
    setBanner(resume ? `☁️ Tiếp tục Bàn ${st.rack}` : null);
    if (!resume) onSaveCheckpoint?.(null, '');
    rackBallsRef.current();
    renderOnceRef.current();
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready' || st.phase === 'over') return;
    if (st.phase === 'paused') {
      st.phase = 'aim';
      setPhase('aim');
      renderOnceRef.current();
    } else {
      st.phase = 'paused';
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, rack: st.rack, timeLeft: Math.max(10, st.timeLeft) },
        `Bàn ${st.rack} • ${st.score} đ • ${st.timeLeft}s`,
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
    const h = container.clientHeight || 500;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050b14, 0.02);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (48 * Math.PI) / 360;
      const distW = ((TABLE_W + 1.1) * 0.62) / (Math.tan(halfVFov) * aspect);
      const distH = ((TABLE_L + 1.2) * 0.64) / Math.tan(halfVFov);
      const dist = Math.max(11.0, Math.min(24.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.85, dist * 0.62);
      camera.lookAt(0, 0, -0.2);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(5, 16, 10);
    scene.add(dir);

    // Emerald neon felt surface
    const feltGeo = new THREE.BoxGeometry(TABLE_W, 0.3, TABLE_L);
    const feltMat = new THREE.MeshStandardMaterial({
      color: 0x065f46,
      emissive: 0x042f2e,
      emissiveIntensity: 0.28,
      roughness: 0.72,
    });
    const felt = new THREE.Mesh(feltGeo, feltMat);
    felt.position.y = -0.15;
    scene.add(felt);

    // Outer cushioned neon rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.32,
      metalness: 0.45,
      roughness: 0.35,
    });
    const sideRailGeo = new THREE.BoxGeometry(0.42, 0.55, TABLE_L + 0.84);
    const endRailGeo = new THREE.BoxGeometry(TABLE_W + 0.84, 0.55, 0.42);
    const rL = new THREE.Mesh(sideRailGeo, railMat);
    rL.position.set(-HALF_W - 0.21, 0.2, 0);
    const rR = new THREE.Mesh(sideRailGeo, railMat);
    rR.position.set(HALF_W + 0.21, 0.2, 0);
    const rT = new THREE.Mesh(endRailGeo, railMat);
    rT.position.set(0, 0.2, -HALF_L - 0.21);
    const rB = new THREE.Mesh(endRailGeo, railMat);
    rB.position.set(0, 0.2, HALF_L + 0.21);
    scene.add(rL, rR, rT, rB);

    // 6 Pockets
    const pGeo = new THREE.CylinderGeometry(POCKET_R * 0.88, POCKET_R * 0.88, 0.05, 22);
    const pMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    const ringGeo = new THREE.RingGeometry(POCKET_R * 0.82, POCKET_R * 1.02, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
    POCKETS.forEach((p) => {
      const m = new THREE.Mesh(pGeo, pMat);
      m.position.set(p.x, 0.01, p.z);
      const rg = new THREE.Mesh(ringGeo, ringMat);
      rg.rotation.x = -Math.PI / 2;
      rg.position.set(p.x, 0.02, p.z);
      scene.add(m, rg);
    });

    // Aim laser dots
    const aimGroup = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(0.095, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const aimDots: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const dm = new THREE.Mesh(dotGeo, dotMat);
      dm.scale.setScalar(1 - i * 0.08);
      aimGroup.add(dm);
      aimDots.push(dm);
    }
    scene.add(aimGroup);

    // Balls
    const ballGeo = new THREE.SphereGeometry(BALL_R, 20, 20);
    const ballMats = BALL_COLORS.map(
      (col, idx) =>
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: idx === 0 ? 0xbae6fd : col,
          emissiveIntensity: idx === 0 ? 0.25 : 0.3,
          roughness: 0.16,
          metalness: 0.2,
        })
    );
    const balls: BallEntity[] = BALL_COLORS.map((_, id) => {
      const mesh = new THREE.Mesh(ballGeo, ballMats[id]);
      scene.add(mesh);
      return { id, x: 0, z: 0, vx: 0, vz: 0, pocketed: false, mesh };
    });

    const rackBalls = () => {
      // Cue ball at (0, 3.1)
      const cue = balls[0];
      cue.x = 0;
      cue.z = 3.1;
      cue.vx = 0;
      cue.vz = 0;
      cue.pocketed = false;
      cue.mesh.visible = true;
      cue.mesh.position.set(cue.x, BALL_R, cue.z);

      // 6-ball triangle near (0, -2.2)
      const sp = BALL_R * 2.15;
      const rows = [
        [0, -1.6],
        [-sp * 0.5, -1.6 - sp * 0.88],
        [sp * 0.5, -1.6 - sp * 0.88],
        [-sp, -1.6 - sp * 1.76],
        [0, -1.6 - sp * 1.76],
        [sp, -1.6 - sp * 1.76],
      ];
      for (let i = 1; i <= 6; i++) {
        const b = balls[i];
        b.x = rows[i - 1][0];
        b.z = rows[i - 1][1];
        b.vx = 0;
        b.vz = 0;
        b.pocketed = false;
        b.mesh.visible = true;
        b.mesh.position.set(b.x, BALL_R, b.z);
      }
      setBallsLeft(6);
      stateRef.current.angle = 0;
      stateRef.current.cueScratched = false;
      stateRef.current.shotPocketed = 0;
      stateRef.current.rackClearingTimer = 0;
    };
    rackBallsRef.current = rackBalls;
    rackBalls();

    const rotateAim = (delta: number) => {
      const st = stateRef.current;
      if (st.phase !== 'aim') return;
      st.angle = Math.max(-Math.PI, Math.min(Math.PI, st.angle + delta));
    };
    rotateAimRef.current = rotateAim;

    const shoot = () => {
      const st = stateRef.current;
      if (st.phase !== 'aim') return;
      const cue = balls[0];
      if (cue.pocketed) return;
      const speed = 7.5 + st.power * 13.5;
      cue.vx = Math.sin(st.angle) * speed;
      cue.vz = -Math.cos(st.angle) * speed;
      st.shotPocketed = 0;
      st.cueScratched = false;
      st.phase = 'rolling';
      setPhase('rolling');
      sfx.shoot();
      triggerHaptic('medium');
    };
    shootRef.current = shoot;

    const renderOnce = () => {
      renderer?.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

    let raf = 0;
    let lastTime = performance.now();
    let uiTick = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (st.phase !== 'paused') {
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }

        if (st.phase === 'aim') {
          st.power += st.powerDir * dt * 0.6;
          if (st.power >= 1.0) {
            st.power = 1.0;
            st.powerDir = -1;
          } else if (st.power <= 0.35) {
            st.power = 0.35;
            st.powerDir = 1;
          }
          uiTick += dt;
          if (uiTick > 0.06) {
            uiTick = 0;
            setPowerPct(Math.round(st.power * 100));
          }
          const cue = balls[0];
          aimGroup.visible = !cue.pocketed;
          aimGroup.position.set(cue.x, BALL_R * 0.9, cue.z);
          const dx = Math.sin(st.angle);
          const dz = -Math.cos(st.angle);
          const step = 0.45 + st.power * 0.42;
          aimDots.forEach((dm, i) => {
            const lx = dx * (i + 1) * step;
            const lz = dz * (i + 1) * step;
            const wx = cue.x + lx;
            const wz = cue.z + lz;
            const inside =
              Math.abs(wx) <= HALF_W - BALL_R * 0.5 &&
              Math.abs(wz) <= HALF_L - BALL_R * 0.5;
            dm.visible = inside;
            dm.position.set(lx, 0.05, lz);
          });
        } else {
          aimGroup.visible = false;
        }

        if (st.phase === 'rolling') {
          if (st.rackClearingTimer > 0) {
            st.rackClearingTimer -= dt;
            if (st.rackClearingTimer <= 0) {
              st.rack += 1;
              setRack(st.rack);
              rackBalls();
              st.phase = 'aim';
              setPhase('aim');
            }
          } else {
            const subSteps = 4;
            const sdt = dt / subSteps;
            for (let s = 0; s < subSteps; s++) {
              // Move + rails + pockets
              for (const b of balls) {
                if (b.pocketed) continue;
                b.x += b.vx * sdt;
                b.z += b.vz * sdt;

                // Pocket check
                let inPocket = false;
                for (const p of POCKETS) {
                  if (Math.hypot(b.x - p.x, b.z - p.z) < POCKET_R) {
                    inPocket = true;
                    break;
                  }
                }
                if (inPocket) {
                  b.pocketed = true;
                  b.vx = 0;
                  b.vz = 0;
                  b.mesh.visible = false;
                  if (b.id === 0) {
                    st.cueScratched = true;
                    st.score = Math.max(0, st.score - 20);
                    setScore(st.score);
                    showBanner('⚠️ Bi trắng rơi lỗ! -20đ', 1.2);
                    sfx.lose();
                  } else {
                    st.shotPocketed += 1;
                    const pts = st.shotPocketed >= 2 ? 150 : 100;
                    st.score += pts;
                    setScore(st.score);
                    onLiveScore?.(st.score);
                    const rem = balls.filter((bb) => bb.id !== 0 && !bb.pocketed).length;
                    setBallsLeft(rem);
                    showBanner(
                      st.shotPocketed >= 2 ? `🔥 COMBO +${pts}đ!` : `🎱 Rơi lỗ! +${pts}đ`,
                      1.1
                    );
                    sfx.score();
                    triggerHaptic('medium');
                  }
                  continue;
                }

                // Rails
                const minX = -HALF_W + BALL_R;
                const maxX = HALF_W - BALL_R;
                const minZ = -HALF_L + BALL_R;
                const maxZ = HALF_L - BALL_R;
                if (b.x < minX) {
                  b.x = minX;
                  b.vx = Math.abs(b.vx) * 0.86;
                } else if (b.x > maxX) {
                  b.x = maxX;
                  b.vx = -Math.abs(b.vx) * 0.86;
                }
                if (b.z < minZ) {
                  b.z = minZ;
                  b.vz = Math.abs(b.vz) * 0.86;
                } else if (b.z > maxZ) {
                  b.z = maxZ;
                  b.vz = -Math.abs(b.vz) * 0.86;
                }
              }

              // Ball-to-ball elastic collisions
              for (let i = 0; i < balls.length; i++) {
                const a = balls[i];
                if (a.pocketed) continue;
                for (let j = i + 1; j < balls.length; j++) {
                  const b = balls[j];
                  if (b.pocketed) continue;
                  const dx = b.x - a.x;
                  const dz = b.z - a.z;
                  const dSq = dx * dx + dz * dz;
                  const minDist = BALL_R * 2;
                  if (dSq > 0 && dSq < minDist * minDist) {
                    const dist = Math.sqrt(dSq);
                    const nx = dx / dist;
                    const nz = dz / dist;
                    const overlap = (minDist - dist) * 0.5;
                    a.x -= nx * overlap;
                    a.z -= nz * overlap;
                    b.x += nx * overlap;
                    b.z += nz * overlap;
                    const rvx = b.vx - a.vx;
                    const rvz = b.vz - a.vz;
                    const velAlongNormal = rvx * nx + rvz * nz;
                    if (velAlongNormal < 0) {
                      const impulse = -0.97 * velAlongNormal;
                      a.vx -= impulse * nx;
                      a.vz -= impulse * nz;
                      b.vx += impulse * nx;
                      b.vz += impulse * nz;
                    }
                  }
                }
              }
            }

            // Friction & settle check
            const drag = Math.pow(0.32, dt);
            let maxSpeed = 0;
            for (const b of balls) {
              if (b.pocketed) continue;
              b.vx *= drag;
              b.vz *= drag;
              const spd = Math.hypot(b.vx, b.vz);
              if (spd < 0.08) {
                b.vx = 0;
                b.vz = 0;
              } else if (spd > maxSpeed) {
                maxSpeed = spd;
              }
              b.mesh.position.set(b.x, BALL_R, b.z);
            }

            // Check rack cleared (guarded!)
            const objectLeft = balls.filter((b) => b.id !== 0 && !b.pocketed).length;
            if (objectLeft === 0 && st.rackClearingTimer === 0) {
              st.score += 250;
              setScore(st.score);
              onLiveScore?.(st.score);
              showBanner('🏆 DỌN BÀN! +250đ', 1.4);
              sfx.win();
              st.rackClearingTimer = 1.1;
            } else if (maxSpeed === 0) {
              if (st.cueScratched) {
                const cue = balls[0];
                cue.pocketed = false;
                cue.x = 0;
                cue.z = 3.1;
                cue.vx = 0;
                cue.vz = 0;
                cue.mesh.visible = true;
                cue.mesh.position.set(cue.x, BALL_R, cue.z);
                st.cueScratched = false;
              }
              st.phase = 'aim';
              setPhase('aim');
            }
          }
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      fitCamera();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      feltGeo.dispose();
      feltMat.dispose();
      railMat.dispose();
      sideRailGeo.dispose();
      endRailGeo.dispose();
      pGeo.dispose();
      pMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      dotGeo.dispose();
      dotMat.dispose();
      ballGeo.dispose();
      ballMats.forEach((m) => m.dispose());
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'aim') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') rotateAimRef.current(-0.12);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') rotateAimRef.current(0.12);
      else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        shootRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#050b14' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-emerald-400/35 text-xs font-bold text-emerald-300">
            Bàn {rack} • {ballsLeft} bi
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div
            className={`px-2 py-1 rounded-xl border text-xs font-black ${
              timeLeft <= 15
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

      {/* 3D Pool Table */}
      <div
        ref={mountRef}
        className="flex-1 min-h-0 relative touch-none"
        onPointerDown={(e) => {
          dragRef.current = { active: true, lastX: e.clientX };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.lastX;
          dragRef.current.lastX = e.clientX;
          rotateAimRef.current(dx * 0.0085);
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-emerald-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Controls */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 space-y-2 relative z-10">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black text-amber-300 w-16 shrink-0">Lực {powerPct}%</span>
          <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
              style={{ width: `${powerPct}%` }}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-label="Xoay trái"
            disabled={phase !== 'aim'}
            onClick={() => rotateAimRef.current(-0.14)}
            className="touch-btn py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-black text-slate-100 flex items-center justify-center gap-1 disabled:opacity-45"
          >
            <ChevronLeft className="w-4 h-4" /> Xoay
          </button>
          <button
            type="button"
            disabled={phase !== 'aim'}
            onClick={() => shootRef.current()}
            className="touch-btn py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-xs font-black shadow-lg disabled:opacity-45"
          >
            🎱 ĐÁNH BI!
          </button>
          <button
            type="button"
            aria-label="Xoay phải"
            disabled={phase !== 'aim'}
            onClick={() => rotateAimRef.current(0.14)}
            className="touch-btn py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-black text-slate-100 flex items-center justify-center gap-1 disabled:opacity-45"
          >
            Xoay <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🎱</div>
          <h2 className="text-2xl font-black text-white">Bi-a Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo ngang hoặc nhấn Xoay để ngắm tia vàng, canh thanh lực & đánh bi trắng dọn sạch 6 bi màu vào 6 lỗ neon trong 90 giây!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC BÀN ${initRack} (${initScore} đ)`
              : 'BẮT ĐẦU PHÁ BI'}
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
          <p className="text-xs text-emerald-300 font-bold">
            Đã tự lưu: Bàn {rack} • {score} đ • còn {timeLeft}s
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-emerald-400 text-slate-950 font-black text-sm"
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
          <h3 className="text-xl font-black text-white">Hết 90 giây!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Tới Bàn {rack}
          </div>
          <div className="text-3xl font-black text-emerald-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
