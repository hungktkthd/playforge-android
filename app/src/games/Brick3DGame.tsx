import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Heart, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Brick3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const ARENA_W = 8.4;
const ARENA_H = 11.4;
const HALF_W = ARENA_W / 2;
const TOP_Z = -5.6;
const PADDLE_Z = 4.6;
const BASE_PADDLE_W = 2.05;
const WIDE_PADDLE_W = 3.1;
const PADDLE_D = 0.42;
const BALL_R = 0.24;
const BRICK_ROWS = 5;
const BRICK_COLS = 6;
const BRICK_W = 1.18;
const BRICK_D = 0.56;
const BRICK_GAP_X = 0.14;
const BRICK_GAP_Z = 0.16;

const ROW_COLORS = [0xf43f5e, 0xf59e0b, 0xa855f7, 0x0ea5e9, 0x10b981];

interface BrickEntity {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  row: number;
  alive: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
}

interface PowerUpEntity {
  x: number;
  z: number;
  kind: 'wide' | 'bonus';
  mesh: THREE.Mesh;
}

export const Brick3DGame: React.FC<Brick3DGameProps> = ({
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
    !inRoom && typeof savedCheckpoint?.level === 'number'
      ? Math.max(1, savedCheckpoint.level)
      : 1;
  const initLives =
    !inRoom && typeof savedCheckpoint?.lives === 'number'
      ? Math.max(1, Math.min(3, savedCheckpoint.lives))
      : 3;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [level, setLevel] = useState(initLevel);
  const [lives, setLives] = useState(initLives);
  const [wideTimerSec, setWideTimerSec] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    level: initLevel,
    lives: initLives,
    paddleX: 0,
    paddleW: BASE_PADDLE_W,
    wideLeft: 0,
    moveDir: 0, // -1 left, 1 right, 0 idle
    ballX: 0,
    ballZ: PADDLE_Z - 0.65,
    vx: 3.1,
    vz: -5.4,
    bannerTimer: 0,
    levelClearing: false,
    clearingTimer: 0,
  });

  const buildLevelRef = useRef<(lv: number) => void>(() => {});
  const resetBallRef = useRef<(lv: number) => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const keyStateRef = useRef({ left: false, right: false });

  const showBanner = (msg: string, dur = 1.3) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.level = resume ? initLevel : 1;
    st.lives = resume ? initLives : 3;
    st.paddleX = 0;
    st.wideLeft = 0;
    st.paddleW = BASE_PADDLE_W;
    st.levelClearing = false;
    st.clearingTimer = 0;
    st.phase = 'playing';
    setScore(st.score);
    setLevel(st.level);
    setLives(st.lives);
    setWideTimerSec(0);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục Màn ${st.level}` : null);
    if (resume) st.bannerTimer = 1.2;
    else onSaveCheckpoint?.(null, '');
    buildLevelRef.current(st.level);
    resetBallRef.current(st.level);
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
      st.moveDir = 0;
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, level: st.level, lives: st.lives },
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
    const h = container.clientHeight || 500;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060a16, 0.02);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (48 * Math.PI) / 360;
      const distW = ((ARENA_W + 1.4) * 0.56) / (Math.tan(halfVFov) * aspect);
      const distH = ((ARENA_H + 1.6) * 0.56) / Math.tan(halfVFov);
      const dist = Math.max(11.5, Math.min(25.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.88, dist * 0.62);
      camera.lookAt(0, 0, -0.2);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(5, 16, 10);
    scene.add(dir);

    // Arena floor
    const floorGeo = new THREE.BoxGeometry(ARENA_W, 0.25, ARENA_H);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1224,
      roughness: 0.7,
      metalness: 0.3,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.18, -0.15);
    scene.add(floor);

    const grid = new THREE.GridHelper(ARENA_W, 8, 0x1e293b, 0x111827);
    grid.position.set(0, -0.04, -0.15);
    scene.add(grid);

    // Neon side rails
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const sideRailGeo = new THREE.BoxGeometry(0.24, 0.55, ARENA_H + 0.3);
    const topRailGeo = new THREE.BoxGeometry(ARENA_W + 0.48, 0.55, 0.26);
    const leftRail = new THREE.Mesh(sideRailGeo, railMat);
    leftRail.position.set(-HALF_W - 0.12, 0.15, -0.15);
    const rightRail = new THREE.Mesh(sideRailGeo, railMat);
    rightRail.position.set(HALF_W + 0.12, 0.15, -0.15);
    const topRail = new THREE.Mesh(topRailGeo, railMat);
    topRail.position.set(0, 0.15, TOP_Z - 0.25);
    scene.add(leftRail, rightRail, topRail);

    // Paddle
    const paddleGeo = new THREE.BoxGeometry(1, 0.36, PADDLE_D);
    const paddleMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.4,
    });
    const paddle = new THREE.Mesh(paddleGeo, paddleMat);
    paddle.scale.x = BASE_PADDLE_W;
    paddle.position.set(0, 0.18, PADDLE_Z);
    scene.add(paddle);

    // Ball
    const ballGeo = new THREE.SphereGeometry(BALL_R, 18, 18);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfacc15,
      emissiveIntensity: 0.75,
      roughness: 0.15,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(0, BALL_R + 0.04, PADDLE_Z - 0.65);
    scene.add(ball);

    const ballLight = new THREE.PointLight(0xfacc15, 7, 6);
    ball.add(ballLight);

    // Brick & powerup pools
    const brickGeo = new THREE.BoxGeometry(BRICK_W, 0.42, BRICK_D);
    const capGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.48, 12);
    const wideCapMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.9,
    });
    const bonusCapMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.9,
    });

    const brickGroup = new THREE.Group();
    scene.add(brickGroup);
    const bricks: BrickEntity[] = [];
    const powerUps: PowerUpEntity[] = [];

    const clearBricks = () => {
      while (bricks.length > 0) {
        const b = bricks.pop()!;
        brickGroup.remove(b.mesh);
        b.mat.dispose();
      }
      while (powerUps.length > 0) {
        const p = powerUps.pop()!;
        scene.remove(p.mesh);
      }
    };

    const buildLevel = (lv: number) => {
      clearBricks();
      const totalW = BRICK_COLS * BRICK_W + (BRICK_COLS - 1) * BRICK_GAP_X;
      const startX = -totalW / 2 + BRICK_W / 2;
      const startZ = -4.25;

      for (let r = 0; r < BRICK_ROWS; r++) {
        const maxHp = r === 0 || (r === 1 && lv >= 2) ? 2 : 1;
        for (let c = 0; c < BRICK_COLS; c++) {
          const x = startX + c * (BRICK_W + BRICK_GAP_X);
          const z = startZ + r * (BRICK_D + BRICK_GAP_Z);
          const mat = new THREE.MeshStandardMaterial({
            color: maxHp === 2 ? 0xe2e8f0 : ROW_COLORS[r % ROW_COLORS.length],
            emissive: ROW_COLORS[r % ROW_COLORS.length],
            emissiveIntensity: maxHp === 2 ? 0.35 : 0.62,
            metalness: maxHp === 2 ? 0.72 : 0.28,
            roughness: maxHp === 2 ? 0.22 : 0.35,
          });
          const mesh = new THREE.Mesh(brickGeo, mat);
          mesh.position.set(x, 0.22, z);
          brickGroup.add(mesh);
          bricks.push({ x, z, hp: maxHp, maxHp, row: r, alive: true, mesh, mat });
        }
      }
    };
    buildLevelRef.current = buildLevel;
    buildLevel(initLevel);

    const resetBall = (lv: number) => {
      const st = stateRef.current;
      const speedBoost = Math.min(2.6, (lv - 1) * 0.45);
      st.ballX = st.paddleX;
      st.ballZ = PADDLE_Z - 0.68;
      const dirSign = Math.random() < 0.5 ? 1 : -1;
      st.vx = dirSign * (2.6 + speedBoost * 0.45);
      st.vz = -(5.5 + speedBoost);
      ball.position.set(st.ballX, BALL_R + 0.04, st.ballZ);
    };
    resetBallRef.current = resetBall;
    resetBall(initLevel);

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

      if (st.phase === 'playing') {
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }

        // Paddle movement (button hold + keyboard)
        const dirInput =
          st.moveDir !== 0
            ? st.moveDir
            : (keyStateRef.current.right ? 1 : 0) - (keyStateRef.current.left ? 1 : 0);
        if (dirInput !== 0) {
          st.paddleX += dirInput * 7.8 * dt;
        }
        const maxPadX = HALF_W - st.paddleW / 2 - 0.08;
        st.paddleX = Math.max(-maxPadX, Math.min(maxPadX, st.paddleX));
        paddle.position.x = st.paddleX;
        paddle.scale.x = st.paddleW;

        // Wide paddle timer
        if (st.wideLeft > 0) {
          st.wideLeft = Math.max(0, st.wideLeft - dt);
          st.paddleW = st.wideLeft > 0 ? WIDE_PADDLE_W : BASE_PADDLE_W;
          paddleMat.emissive.setHex(st.wideLeft > 0 ? 0x22c55e : 0x00f0ff);
          uiTick += dt;
          if (uiTick > 0.15) {
            uiTick = 0;
            setWideTimerSec(Math.ceil(st.wideLeft));
          }
          if (st.wideLeft === 0) setWideTimerSec(0);
        }

        // Powerups falling
        for (let i = powerUps.length - 1; i >= 0; i--) {
          const p = powerUps[i];
          p.z += 3.2 * dt;
          p.mesh.position.z = p.z;
          p.mesh.rotation.z += dt * 4;
          if (
            Math.abs(p.z - PADDLE_Z) < 0.45 &&
            Math.abs(p.x - st.paddleX) < st.paddleW / 2 + 0.28
          ) {
            scene.remove(p.mesh);
            powerUps.splice(i, 1);
            if (p.kind === 'wide') {
              st.wideLeft = 8.0;
              st.paddleW = WIDE_PADDLE_W;
              setWideTimerSec(8);
              showBanner('↔️ Thanh Đỡ Siêu Rộng 8s!', 1.2);
            } else {
              st.score += 50;
              setScore(st.score);
              onLiveScore?.(st.score);
              showBanner('⭐ Thưởng +50đ!', 1.1);
            }
            sfx.eat();
            triggerHaptic('light');
          } else if (p.z > PADDLE_Z + 2.0) {
            scene.remove(p.mesh);
            powerUps.splice(i, 1);
          }
        }

        // Level clearing pause
        if (st.levelClearing) {
          st.clearingTimer -= dt;
          if (st.clearingTimer <= 0) {
            st.levelClearing = false;
            st.level += 1;
            setLevel(st.level);
            buildLevel(st.level);
            resetBall(st.level);
            if (!inRoom) {
              onSaveCheckpoint?.(
                { score: st.score, level: st.level, lives: st.lives },
                `Màn ${st.level} • ${st.score} đ`,
                { score: st.score }
              );
            }
          }
        } else {
          // Sub-stepped ball physics
          const subSteps = 3;
          const sdt = dt / subSteps;
          for (let s = 0; s < subSteps; s++) {
            st.ballX += st.vx * sdt;
            st.ballZ += st.vz * sdt;

            // Walls
            if (st.ballX < -HALF_W + BALL_R) {
              st.ballX = -HALF_W + BALL_R;
              st.vx = Math.abs(st.vx);
              sfx.move();
            } else if (st.ballX > HALF_W - BALL_R) {
              st.ballX = HALF_W - BALL_R;
              st.vx = -Math.abs(st.vx);
              sfx.move();
            }
            if (st.ballZ < TOP_Z + BALL_R) {
              st.ballZ = TOP_Z + BALL_R;
              st.vz = Math.abs(st.vz);
              sfx.move();
            }

            // Paddle collision
            if (
              st.vz > 0 &&
              st.ballZ + BALL_R >= PADDLE_Z - PADDLE_D / 2 &&
              st.ballZ - BALL_R <= PADDLE_Z + PADDLE_D / 2 &&
              Math.abs(st.ballX - st.paddleX) <= st.paddleW / 2 + BALL_R
            ) {
              st.ballZ = PADDLE_Z - PADDLE_D / 2 - BALL_R;
              const hitOffset = (st.ballX - st.paddleX) / (st.paddleW / 2);
              const speed = Math.min(9.8, Math.hypot(st.vx, st.vz) * 1.015);
              const angle = Math.max(-1.05, Math.min(1.05, hitOffset * 0.92));
              st.vx = Math.sin(angle) * speed;
              st.vz = -Math.cos(angle) * speed;
              triggerHaptic('light');
              sfx.click();
            }

            // Bricks AABB
            for (const b of bricks) {
              if (!b.alive) continue;
              const hw = BRICK_W / 2;
              const hd = BRICK_D / 2;
              const cx = Math.max(b.x - hw, Math.min(st.ballX, b.x + hw));
              const cz = Math.max(b.z - hd, Math.min(st.ballZ, b.z + hd));
              const dx = st.ballX - cx;
              const dz = st.ballZ - cz;
              if (dx * dx + dz * dz < BALL_R * BALL_R) {
                if (Math.abs(dx) > Math.abs(dz)) st.vx = -st.vx;
                else st.vz = -st.vz;
                b.hp -= 1;
                if (b.hp <= 0) {
                  b.alive = false;
                  brickGroup.remove(b.mesh);
                  b.mat.dispose();
                  const pts = b.maxHp === 2 ? 35 : 20;
                  st.score += pts;
                  setScore(st.score);
                  onLiveScore?.(st.score);
                  sfx.stack(b.row + 1);
                  triggerHaptic('light');

                  // Occasional power-up drop
                  if (Math.random() < 0.18) {
                    const kind = Math.random() < 0.55 ? 'wide' : 'bonus';
                    const cap = new THREE.Mesh(capGeo, kind === 'wide' ? wideCapMat : bonusCapMat);
                    cap.rotation.x = Math.PI / 2;
                    cap.position.set(b.x, 0.28, b.z);
                    scene.add(cap);
                    powerUps.push({ x: b.x, z: b.z, kind, mesh: cap });
                  }
                } else {
                  b.mat.color.setHex(ROW_COLORS[b.row % ROW_COLORS.length]);
                  b.mat.emissiveIntensity = 0.85;
                  st.score += 10;
                  setScore(st.score);
                  onLiveScore?.(st.score);
                  sfx.move();
                }
                break;
              }
            }
          }

          ball.position.set(st.ballX, BALL_R + 0.04, st.ballZ);

          // Check level cleared
          if (bricks.every((b) => !b.alive)) {
            st.levelClearing = true;
            st.clearingTimer = 0.9;
            st.score += 150;
            setScore(st.score);
            onLiveScore?.(st.score);
            showBanner(`🎉 Qua Màn ${st.level}! +150đ`, 1.2);
            sfx.win();
            triggerHaptic('medium');
          }

          // Missed ball
          if (st.ballZ > PADDLE_Z + 1.45) {
            st.lives = Math.max(0, st.lives - 1);
            setLives(st.lives);
            triggerHaptic('medium');
            sfx.lose();
            if (st.lives <= 0) {
              if (inRoom) {
                st.lives = 3;
                setLives(3);
                resetBall(st.level);
                showBanner('🔄 Hồi sinh! Đua tiếp!', 1.0);
              } else {
                st.phase = 'over';
                setPhase('over');
                onSaveCheckpoint?.(null, '', { score: st.score });
                onSubmitScore?.(st.score);
              }
            } else {
              resetBall(st.level);
              showBanner(`Mất 1 tim! Còn ${st.lives}`, 1.0);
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
      clearBricks();
      floorGeo.dispose();
      floorMat.dispose();
      railMat.dispose();
      sideRailGeo.dispose();
      topRailGeo.dispose();
      paddleGeo.dispose();
      paddleMat.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      brickGeo.dispose();
      capGeo.dispose();
      wideCapMat.dispose();
      bonusCapMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyStateRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyStateRef.current.right = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keyStateRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keyStateRef.current.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const nudgePaddle = (delta: number) => {
    const st = stateRef.current;
    const maxPadX = HALF_W - st.paddleW / 2 - 0.08;
    st.paddleX = Math.max(-maxPadX, Math.min(maxPadX, st.paddleX + delta));
  };

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#060a16' }}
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
          {wideTimerSec > 0 && (
            <div className="px-2 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-[11px] font-black text-emerald-300">
              ↔ {wideTimerSec}s
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 px-2 py-1 rounded-xl bg-slate-900/90 border border-rose-500/35">
            {Array.from({ length: 3 }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${i < lives ? 'text-rose-400 fill-rose-400' : 'text-slate-700'}`}
              />
            ))}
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
      <div
        ref={mountRef}
        className="flex-1 min-h-0 relative touch-none"
        onPointerDown={(e) => {
          dragRef.current = { active: true, lastX: e.clientX };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || stateRef.current.phase !== 'playing') return;
          const dx = e.clientX - dragRef.current.lastX;
          dragRef.current.lastX = e.clientX;
          nudgePaddle(dx * 0.025);
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-cyan-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Touch Paddle Controls */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 grid grid-cols-2 gap-3 relative z-10">
        <button
          type="button"
          aria-label="Di chuyển trái"
          onPointerDown={() => {
            stateRef.current.moveDir = -1;
            nudgePaddle(-0.55);
          }}
          onPointerUp={() => {
            if (stateRef.current.moveDir === -1) stateRef.current.moveDir = 0;
          }}
          onPointerLeave={() => {
            if (stateRef.current.moveDir === -1) stateRef.current.moveDir = 0;
          }}
          onPointerCancel={() => {
            stateRef.current.moveDir = 0;
          }}
          className="touch-btn py-3 rounded-2xl bg-slate-900 border border-cyan-500/40 text-sm font-black text-cyan-200 flex items-center justify-center gap-1.5 active:bg-cyan-500/20"
        >
          <ChevronLeft className="w-5 h-5" /> Trái
        </button>
        <button
          type="button"
          aria-label="Di chuyển phải"
          onPointerDown={() => {
            stateRef.current.moveDir = 1;
            nudgePaddle(0.55);
          }}
          onPointerUp={() => {
            if (stateRef.current.moveDir === 1) stateRef.current.moveDir = 0;
          }}
          onPointerLeave={() => {
            if (stateRef.current.moveDir === 1) stateRef.current.moveDir = 0;
          }}
          onPointerCancel={() => {
            stateRef.current.moveDir = 0;
          }}
          className="touch-btn py-3 rounded-2xl bg-slate-900 border border-cyan-500/40 text-sm font-black text-cyan-200 flex items-center justify-center gap-1.5 active:bg-cyan-500/20"
        >
          Phải <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🧱</div>
          <h2 className="text-2xl font-black text-white">Đập Gạch Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo ngang màn hình hoặc giữ nút Trái / Phải để đỡ bóng phá gạch 3D! Gạch giáp bạc cần 2 phát, ăn vật phẩm để mở rộng thanh đỡ!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC MÀN ${initLevel} (${initScore} đ)`
              : 'BẮT ĐẦU PHÁ GẠCH'}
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
            Đã tự động lưu: Màn {level} • {score} đ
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
          <h3 className="text-xl font-black text-white">Hết lượt chơi!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Đạt Màn {level}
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
