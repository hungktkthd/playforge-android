import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Doodle3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const WRAP_X = 4.2;
const GRAVITY = -19.5;
const JUMP_VY = 11.4;
const SPRING_VY = 16.5;
const HERO_R = 0.36;
const PLAT_W = 1.65;
const PLAT_H = 0.28;

type PlatKind = 'normal' | 'spring' | 'moving';

interface PlatEntity {
  x: number;
  y: number;
  baseX: number;
  kind: PlatKind;
  amp: number;
  speed: number;
  phase: number;
  mesh: THREE.Mesh;
}

interface OrbEntity {
  x: number;
  y: number;
  taken: boolean;
  mesh: THREE.Mesh;
}

export const Doodle3DGame: React.FC<Doodle3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initHeight =
    !inRoom && typeof savedCheckpoint?.maxHeight === 'number' ? savedCheckpoint.maxHeight : 0;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [heightM, setHeightM] = useState(Math.floor(initHeight));
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    bonus: 0,
    heroX: 0,
    heroY: 0.7,
    vx: 0,
    vy: JUMP_VY,
    camY: 2.6,
    maxY: 0,
    highestPlatY: 0,
    moveDir: 0,
    clock: 0,
    bannerTimer: 0,
    lastReportedScore: 0,
  });

  const resetWorldRef = useRef<(keepScore?: number) => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});
  const dragRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const keysRef = useRef({ left: false, right: false });

  const showBanner = (msg: string, dur = 1.1) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.bonus = resume ? initScore : 0;
    st.lastReportedScore = st.score;
    st.phase = 'playing';
    setScore(st.score);
    setHeightM(resume ? Math.floor(initHeight) : 0);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục từ ${st.score} đ` : null);
    if (resume) st.bannerTimer = 1.1;
    else onSaveCheckpoint?.(null, '');
    resetWorldRef.current(st.score);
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
        { score: st.score, maxHeight: st.maxY },
        `${Math.floor(st.maxY)}m • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x060a18, 0.025);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (50 * Math.PI) / 360;
      const distW = (WRAP_X * 1.18) / (Math.tan(halfVFov) * aspect);
      const dist = Math.max(12.2, Math.min(24.0, distW));
      camera.position.set(0, stateRef.current.camY, dist);
      camera.lookAt(0, stateRef.current.camY, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(5, 12, 10);
    scene.add(dir);

    // Side glowing boundary guide rails
    const railGeo = new THREE.BoxGeometry(0.08, 60, 0.08);
    const railMat = new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.5 });
    const railL = new THREE.Mesh(railGeo, railMat);
    const railR = new THREE.Mesh(railGeo, railMat);
    railL.position.set(-WRAP_X, 2, -0.4);
    railR.position.set(WRAP_X, 2, -0.4);
    scene.add(railL, railR);

    // Hero glowing capsule/sphere
    const heroGeo = new THREE.SphereGeometry(HERO_R, 20, 20);
    const heroMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.72,
      roughness: 0.18,
    });
    const hero = new THREE.Mesh(heroGeo, heroMat);
    scene.add(hero);
    const heroLight = new THREE.PointLight(0x00f0ff, 6, 7);
    hero.add(heroLight);

    const platGeo = new THREE.BoxGeometry(PLAT_W, PLAT_H, 0.78);
    const matNormal = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    const matSpring = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 0.78,
      roughness: 0.2,
    });
    const matMoving = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.22,
    });

    const orbGeo = new THREE.OctahedronGeometry(0.28, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.9,
      metalness: 0.3,
    });

    const platforms: PlatEntity[] = [];
    const orbs: OrbEntity[] = [];

    const clearEntities = () => {
      while (platforms.length > 0) scene.remove(platforms.pop()!.mesh);
      while (orbs.length > 0) scene.remove(orbs.pop()!.mesh);
    };

    const spawnPlatform = (y: number, forceNormalCenter = false) => {
      const r = Math.random();
      const kind: PlatKind = forceNormalCenter
        ? 'normal'
        : r < 0.16 && y > 3
        ? 'spring'
        : r < 0.38 && y > 4
        ? 'moving'
        : 'normal';
      const x = forceNormalCenter ? 0 : (Math.random() - 0.5) * (WRAP_X * 1.55);
      const mat = kind === 'spring' ? matSpring : kind === 'moving' ? matMoving : matNormal;
      const mesh = new THREE.Mesh(platGeo, mat);
      mesh.position.set(x, y, 0);
      scene.add(mesh);
      platforms.push({
        x,
        y,
        baseX: x,
        kind,
        amp: kind === 'moving' ? 1.15 + Math.random() * 0.75 : 0,
        speed: kind === 'moving' ? 1.4 + Math.random() * 0.9 : 0,
        phase: Math.random() * Math.PI * 2,
        mesh,
      });

      if (!forceNormalCenter && Math.random() < 0.26) {
        const orb = new THREE.Mesh(orbGeo, orbMat);
        orb.position.set(x, y + 0.85, 0);
        scene.add(orb);
        orbs.push({ x, y: y + 0.85, taken: false, mesh: orb });
      }
    };

    const resetWorld = (keepScore = 0) => {
      clearEntities();
      const st = stateRef.current;
      st.heroX = 0;
      st.heroY = 0.75;
      st.vx = 0;
      st.vy = JUMP_VY;
      st.camY = 2.6;
      st.maxY = 0;
      st.bonus = keepScore;
      st.score = keepScore;
      st.highestPlatY = 0;

      spawnPlatform(0, true);
      spawnPlatform(1.6, false);
      while (st.highestPlatY < 16) {
        const gap = 1.45 + Math.random() * 0.7;
        st.highestPlatY += gap;
        spawnPlatform(st.highestPlatY);
      }
      hero.position.set(st.heroX, st.heroY, 0);
      railL.position.y = st.camY;
      railR.position.y = st.camY;
      fitCamera();
    };
    resetWorldRef.current = resetWorld;
    resetWorld(initScore);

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

      if (st.phase === 'playing') {
        st.clock += dt;
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }

        // Moving platforms
        for (const p of platforms) {
          if (p.kind === 'moving') {
            p.x = Math.max(
              -WRAP_X + PLAT_W * 0.55,
              Math.min(WRAP_X - PLAT_W * 0.55, p.baseX + Math.sin(st.clock * p.speed + p.phase) * p.amp)
            );
            p.mesh.position.x = p.x;
          }
        }

        // Horizontal movement
        const dirInput =
          st.moveDir !== 0
            ? st.moveDir
            : (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        st.heroX += dirInput * 7.2 * dt;
        if (st.heroX < -WRAP_X) st.heroX = WRAP_X;
        else if (st.heroX > WRAP_X) st.heroX = -WRAP_X;

        // Vertical physics
        const prevY = st.heroY;
        st.vy += GRAVITY * dt;
        st.heroY += st.vy * dt;

        // Platform landing (only while falling!)
        if (st.vy < 0) {
          for (const p of platforms) {
            const topY = p.y + PLAT_H / 2 + HERO_R;
            const prevBottom = prevY;
            if (
              prevBottom >= topY - 0.35 &&
              st.heroY <= topY + 0.15 &&
              Math.abs(st.heroX - p.x) <= PLAT_W / 2 + HERO_R * 0.65
            ) {
              st.heroY = topY;
              if (p.kind === 'spring') {
                st.vy = SPRING_VY;
                st.bonus += 30;
                showBanner('⚡ SIÊU NHẢY +30đ!', 0.9);
                sfx.score();
                triggerHaptic('medium');
              } else {
                st.vy = JUMP_VY;
                sfx.move();
                triggerHaptic('light');
              }
              break;
            }
          }
        }

        // Collect golden energy orbs
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i];
          o.mesh.rotation.y += dt * 3;
          o.mesh.rotation.x += dt * 1.6;
          if (!o.taken && Math.hypot(st.heroX - o.x, st.heroY - o.y) < HERO_R + 0.42) {
            o.taken = true;
            scene.remove(o.mesh);
            orbs.splice(i, 1);
            st.bonus += 25;
            showBanner('⭐ +25đ!', 0.75);
            sfx.eat();
            triggerHaptic('light');
          }
        }

        // Track height & score
        if (st.heroY > st.maxY) {
          st.maxY = st.heroY;
          setHeightM(Math.floor(st.maxY));
        }
        const computedScore = Math.max(st.score, Math.floor(st.maxY * 12) + st.bonus);
        if (computedScore > st.score) {
          st.score = computedScore;
          setScore(st.score);
          if (st.score - st.lastReportedScore >= 10) {
            st.lastReportedScore = st.score;
            onLiveScore?.(st.score);
          }
        }

        // Camera follows upward smoothly
        if (st.heroY + 1.2 > st.camY) {
          st.camY += (st.heroY + 1.2 - st.camY) * Math.min(1, dt * 6);
        }
        camera.position.y = st.camY;
        camera.lookAt(0, st.camY, 0);
        railL.position.y = st.camY;
        railR.position.y = st.camY;

        // Spawn ahead & prune below
        while (st.highestPlatY < st.camY + 14) {
          const gap = 1.45 + Math.random() * 0.7;
          st.highestPlatY += gap;
          spawnPlatform(st.highestPlatY);
        }
        for (let i = platforms.length - 1; i >= 0; i--) {
          if (platforms[i].y < st.camY - 9) {
            scene.remove(platforms[i].mesh);
            platforms.splice(i, 1);
          }
        }
        for (let i = orbs.length - 1; i >= 0; i--) {
          if (orbs[i].y < st.camY - 9) {
            scene.remove(orbs[i].mesh);
            orbs.splice(i, 1);
          }
        }

        hero.position.set(st.heroX, st.heroY, 0);
        hero.scale.y = st.vy > 0 ? 1.08 : 0.94;

        // Fall check
        if (st.heroY < st.camY - 7.5) {
          if (inRoom) {
            const topPlat = platforms.reduce((best, p) => (p.y > best.y ? p : best), platforms[0]);
            if (topPlat) {
              st.heroX = topPlat.x;
              st.heroY = topPlat.y + 1.2;
              st.vy = JUMP_VY;
              showBanner('🔄 Hồi sinh!', 1.0);
              sfx.move();
            } else {
              resetWorld(st.score);
            }
          } else {
            st.phase = 'over';
            setPhase('over');
            sfx.lose();
            triggerHaptic('medium');
            onSaveCheckpoint?.(null, '', { score: st.score });
            onSubmitScore?.(st.score);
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
      clearEntities();
      railGeo.dispose();
      railMat.dispose();
      heroGeo.dispose();
      heroMat.dispose();
      platGeo.dispose();
      matNormal.dispose();
      matSpring.dispose();
      matMoving.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const nudgeHero = (dx: number) => {
    const st = stateRef.current;
    st.heroX += dx;
    if (st.heroX < -WRAP_X) st.heroX = WRAP_X;
    else if (st.heroX > WRAP_X) st.heroX = -WRAP_X;
  };

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#060a18' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-emerald-400/35 text-xs font-bold text-emerald-300">
            ↑ {heightM}m
          </div>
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
          nudgeHero(dx * 0.025);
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

      {/* Touch Controls */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 grid grid-cols-2 gap-3 relative z-10">
        <button
          type="button"
          aria-label="Nhảy sang trái"
          onPointerDown={() => {
            stateRef.current.moveDir = -1;
            nudgeHero(-0.45);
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
          aria-label="Nhảy sang phải"
          onPointerDown={() => {
            stateRef.current.moveDir = 1;
            nudgeHero(0.45);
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
          <div className="text-5xl">🦘</div>
          <h2 className="text-2xl font-black text-white">Nhảy Đệm Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo ngang màn hình hoặc giữ Trái / Phải để nhảy lên các bệ neon 3D! Đệm xanh lá bật siêu cao (+30đ), ăn sao vàng (+25đ)!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC (${initScore} đ)`
              : 'BẮT ĐẦU NHẢY'}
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
            Đã tự lưu: {heightM}m • {score} đ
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
          <h3 className="text-xl font-black text-white">Hết lượt nhảy!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Cao nhất {heightM}m
          </div>
          <div className="text-3xl font-black text-cyan-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
