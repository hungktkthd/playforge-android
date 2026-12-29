import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Wind,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Archery3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const TARGET_Z = -8.5;
const TARGET_CENTER_Y = 2.0;

function randomWind(): number {
  return Math.round(((Math.random() - 0.5) * 4.0) * 10) / 10; // -2.0 .. +2.0
}

export const Archery3DGame: React.FC<Archery3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initArrows =
    !inRoom && typeof savedCheckpoint?.arrowsLeft === 'number'
      ? Math.max(1, Math.min(12, savedCheckpoint.arrowsLeft))
      : 10;

  const [phase, setPhase] = useState<'ready' | 'aim' | 'flying' | 'paused' | 'over'>(
    inRoom ? 'aim' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [arrowsLeft, setArrowsLeft] = useState(initArrows);
  const [wind, setWind] = useState<number>(() => randomWind());
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'aim' : 'ready') as 'ready' | 'aim' | 'flying' | 'paused' | 'over',
    score: initScore,
    arrowsLeft: initArrows,
    windX: randomWind(),
    aimX: 0,
    aimY: TARGET_CENTER_Y,
    targetX: 0,
    flightT: 0,
    flightStart: { x: 0, y: 0.7, z: 3.4 },
    flightEnd: { x: 0, y: TARGET_CENTER_Y, z: TARGET_Z + 0.16 },
    scoredThisShot: false,
    bannerTimer: 0,
    clock: 0,
  });

  const shootRef = useRef<() => void>(() => {});
  const clearArrowsRef = useRef<() => void>(() => {});
  const dragRef = useRef<{ active: boolean; lx: number; ly: number }>({ active: false, lx: 0, ly: 0 });
  const btnAimRef = useRef({ x: 0, y: 0 });
  const keysRef = useRef({ u: false, d: false, l: false, r: false });
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.3) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    clearArrowsRef.current();
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.arrowsLeft = resume ? initArrows : 10;
    st.aimX = 0;
    st.aimY = TARGET_CENTER_Y;
    st.windX = randomWind();
    st.scoredThisShot = false;
    st.phase = 'aim';
    setScore(st.score);
    setArrowsLeft(st.arrowsLeft);
    setWind(st.windX);
    setPhase('aim');
    setBanner(resume ? `☁️ Tiếp tục (${st.arrowsLeft} tên)` : null);
    if (!resume) onSaveCheckpoint?.(null, '');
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
      btnAimRef.current = { x: 0, y: 0 };
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, arrowsLeft: st.arrowsLeft },
        `${st.score} đ • còn ${st.arrowsLeft} tên`,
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
    scene.fog = new THREE.FogExp2(0x060a16, 0.028);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.55);
      const halfVFov = (50 * Math.PI) / 360;
      const distW = 4.5 / (Math.tan(halfVFov) * aspect);
      camera.position.set(0, 2.35, Math.max(5.8, Math.min(8.6, distW)));
      camera.lookAt(0, TARGET_CENTER_Y, TARGET_Z);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(5, 10, 8);
    scene.add(dir);

    // Range floor & lane guides
    const floorGeo = new THREE.BoxGeometry(12, 0.25, 22);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b1224, roughness: 0.8 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.15, -3);
    scene.add(floor);

    const grid = new THREE.GridHelper(16, 16, 0x1e293b, 0x0f172a);
    grid.position.set(0, 0, -3);
    scene.add(grid);

    // Target board group (concentric neon rings)
    const targetGroup = new THREE.Group();
    targetGroup.position.set(0, TARGET_CENTER_Y, TARGET_Z);
    scene.add(targetGroup);

    const standGeo = new THREE.BoxGeometry(0.24, 2.2, 0.24);
    const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5 });
    const stand = new THREE.Mesh(standGeo, standMat);
    stand.position.set(0, -1.1, -0.15);
    targetGroup.add(stand);

    const rings = [
      { r: 2.05, col: 0xe2e8f0, z: 0 },
      { r: 1.52, col: 0x0ea5e9, z: 0.02 },
      { r: 1.0, col: 0xf43f5e, z: 0.04 },
      { r: 0.48, col: 0xfacc15, z: 0.06 },
    ];
    const ringGeos: THREE.BufferGeometry[] = [];
    const ringMats: THREE.Material[] = [];
    rings.forEach((rg) => {
      const gg = new THREE.CylinderGeometry(rg.r, rg.r, 0.08, 32);
      const gm = new THREE.MeshStandardMaterial({
        color: rg.col,
        emissive: rg.col,
        emissiveIntensity: rg.r < 0.6 ? 0.55 : 0.2,
        roughness: 0.35,
      });
      ringGeos.push(gg);
      ringMats.push(gm);
      const disc = new THREE.Mesh(gg, gm);
      disc.rotation.x = Math.PI / 2;
      disc.position.z = rg.z;
      targetGroup.add(disc);
    });

    // Crosshair reticle hovering in front of target
    const crossGeo = new THREE.RingGeometry(0.18, 0.26, 20);
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
    const crosshair = new THREE.Mesh(crossGeo, crossMat);
    crosshair.position.set(0, TARGET_CENTER_Y, TARGET_Z + 0.38);
    scene.add(crosshair);

    // Flying arrow
    const arrowGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.35, 8);
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.85,
    });
    const tipGeo = new THREE.ConeGeometry(0.09, 0.26, 8);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const flyingArrow = new THREE.Group();
    const shaft = new THREE.Mesh(arrowGeo, arrowMat);
    shaft.rotation.x = Math.PI / 2;
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = -0.78;
    flyingArrow.add(shaft, tip);
    flyingArrow.visible = false;
    scene.add(flyingArrow);

    const stuckArrows: THREE.Group[] = [];
    const clearArrows = () => {
      while (stuckArrows.length > 0) {
        targetGroup.remove(stuckArrows.pop()!);
      }
      flyingArrow.visible = false;
    };
    clearArrowsRef.current = clearArrows;

    const shoot = () => {
      const st = stateRef.current;
      if (st.phase !== 'aim' || st.arrowsLeft <= 0) return;
      st.arrowsLeft -= 1;
      setArrowsLeft(st.arrowsLeft);
      st.scoredThisShot = false;
      st.flightT = 0;
      st.flightStart = { x: st.aimX * 0.25, y: 0.85, z: 3.6 };
      st.flightEnd = {
        x: st.aimX + st.windX * 0.42,
        y: st.aimY - 0.1,
        z: TARGET_Z + 0.18,
      };
      flyingArrow.position.set(st.flightStart.x, st.flightStart.y, st.flightStart.z);
      flyingArrow.visible = true;
      st.phase = 'flying';
      setPhase('flying');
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

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (st.phase !== 'paused') {
        st.clock += dt;
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }

        // Gentle target sway when score >= 250
        st.targetX = st.score >= 250 ? Math.sin(st.clock * 1.1) * 1.1 : 0;
        targetGroup.position.x = st.targetX;

        if (st.phase === 'aim') {
          const ix =
            btnAimRef.current.x !== 0
              ? btnAimRef.current.x
              : (keysRef.current.r ? 1 : 0) - (keysRef.current.l ? 1 : 0);
          const iy =
            btnAimRef.current.y !== 0
              ? btnAimRef.current.y
              : (keysRef.current.u ? 1 : 0) - (keysRef.current.d ? 1 : 0);
          st.aimX = Math.max(-2.6, Math.min(2.6, st.aimX + ix * 3.0 * dt));
          st.aimY = Math.max(0.2, Math.min(4.0, st.aimY + iy * 3.0 * dt));
          crosshair.visible = true;
          crosshair.position.set(st.aimX, st.aimY, TARGET_Z + 0.38);
        } else {
          crosshair.visible = false;
        }

        if (st.phase === 'flying') {
          st.flightT = Math.min(1, st.flightT + dt / 0.44);
          const t = st.flightT;
          const x = st.flightStart.x + (st.flightEnd.x - st.flightStart.x) * t;
          const y =
            st.flightStart.y +
            (st.flightEnd.y - st.flightStart.y) * t +
            Math.sin(t * Math.PI) * 0.65;
          const z = st.flightStart.z + (st.flightEnd.z - st.flightStart.z) * t;
          flyingArrow.position.set(x, y, z);

          if (t >= 1 && !st.scoredThisShot) {
            st.scoredThisShot = true;
            flyingArrow.visible = false;
            const localX = x - st.targetX;
            const localY = y - TARGET_CENTER_Y;
            const dist = Math.hypot(localX, localY);

            // Stick arrow visually into target
            if (dist <= 2.25) {
              const stuck = flyingArrow.clone();
              stuck.visible = true;
              stuck.position.set(localX, localY, 0.55);
              targetGroup.add(stuck);
              stuckArrows.push(stuck);
              if (stuckArrows.length > 8) {
                targetGroup.remove(stuckArrows.shift()!);
              }
            }

            let pts = 0;
            let msg = '💨 Trượt hồng tâm!';
            if (dist <= 0.48) {
              pts = 100;
              msg = '🎯 HỒNG TÂM! +100đ (+1 tên)';
              st.arrowsLeft = Math.min(12, st.arrowsLeft + 1);
              setArrowsLeft(st.arrowsLeft);
              sfx.win();
            } else if (dist <= 1.0) {
              pts = 70;
              msg = '🔥 Vòng Đỏ! +70đ';
              sfx.score();
            } else if (dist <= 1.52) {
              pts = 40;
              msg = '👍 Vòng Xanh! +40đ';
              sfx.eat();
            } else if (dist <= 2.08) {
              pts = 20;
              msg = 'Trúng bia +20đ';
              sfx.click();
            } else {
              sfx.lose();
            }
            if (pts > 0) {
              st.score += pts;
              setScore(st.score);
              onLiveScore?.(st.score);
            }
            showBanner(msg, 1.25);

            if (st.arrowsLeft <= 0) {
              if (inRoom) {
                st.arrowsLeft = 10;
                setArrowsLeft(10);
                clearArrows();
                st.windX = randomWind();
                setWind(st.windX);
                st.phase = 'aim';
                setPhase('aim');
                showBanner('🔄 Nạp 10 tên mới!', 1.0);
              } else {
                st.phase = 'over';
                setPhase('over');
                onSaveCheckpoint?.(null, '', { score: st.score });
                onSubmitScore?.(st.score);
              }
            } else {
              st.windX = randomWind();
              setWind(st.windX);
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
      clearArrows();
      floorGeo.dispose();
      floorMat.dispose();
      standGeo.dispose();
      standMat.dispose();
      ringGeos.forEach((g) => g.dispose());
      ringMats.forEach((m) => m.dispose());
      crossGeo.dispose();
      crossMat.dispose();
      arrowGeo.dispose();
      arrowMat.dispose();
      tipGeo.dispose();
      tipMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.u = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.d = true;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.l = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.r = true;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        shootRef.current();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.u = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.d = false;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.l = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.r = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const setAimDir = (x: number, y: number) => {
    btnAimRef.current = { x, y };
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
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-amber-400/35 text-xs font-bold text-amber-300">
            🏹 {arrowsLeft}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-sky-400/35 text-xs font-bold text-sky-200 flex items-center gap-1">
            <Wind className="w-3.5 h-3.5" />
            {wind === 0 ? 'Lặng' : `${wind > 0 ? '→' : '←'} ${Math.abs(wind).toFixed(1)}`}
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

      {/* 3D Range */}
      <div
        ref={mountRef}
        className="flex-1 min-h-0 relative touch-none"
        onPointerDown={(e) => {
          dragRef.current = { active: true, lx: e.clientX, ly: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || stateRef.current.phase !== 'aim') return;
          const dx = e.clientX - dragRef.current.lx;
          const dy = e.clientY - dragRef.current.ly;
          dragRef.current.lx = e.clientX;
          dragRef.current.ly = e.clientY;
          stateRef.current.aimX = Math.max(-2.6, Math.min(2.6, stateRef.current.aimX + dx * 0.014));
          stateRef.current.aimY = Math.max(0.2, Math.min(4.0, stateRef.current.aimY - dy * 0.014));
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-amber-400/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Aim D-pad + Fire */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-between gap-2 relative z-10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Ngắm trái"
            onPointerDown={() => setAimDir(-1, 0)}
            onPointerUp={() => setAimDir(0, 0)}
            onPointerLeave={() => setAimDir(0, 0)}
            onPointerCancel={() => setAimDir(0, 0)}
            className="touch-btn w-11 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              aria-label="Ngắm lên"
              onPointerDown={() => setAimDir(0, 1)}
              onPointerUp={() => setAimDir(0, 0)}
              onPointerLeave={() => setAimDir(0, 0)}
              onPointerCancel={() => setAimDir(0, 0)}
              className="touch-btn w-11 h-10 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Ngắm xuống"
              onPointerDown={() => setAimDir(0, -1)}
              onPointerUp={() => setAimDir(0, 0)}
              onPointerLeave={() => setAimDir(0, 0)}
              onPointerCancel={() => setAimDir(0, 0)}
              className="touch-btn w-11 h-10 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            aria-label="Ngắm phải"
            onPointerDown={() => setAimDir(1, 0)}
            onPointerUp={() => setAimDir(0, 0)}
            onPointerLeave={() => setAimDir(0, 0)}
            onPointerCancel={() => setAimDir(0, 0)}
            className="touch-btn w-11 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          disabled={phase !== 'aim'}
          onClick={() => shootRef.current()}
          className="touch-btn flex-1 max-w-[160px] h-14 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 font-black text-sm flex items-center justify-center gap-1.5 shadow-lg disabled:opacity-45"
        >
          <Crosshair className="w-5 h-5" /> 🏹 BẮN TÊN!
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🏹</div>
          <h2 className="text-2xl font-black text-white">Bắn Cung Gió 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo hoặc dùng nút mũi tên ngắm tâm xanh, bù hướng gió ngang & bắn trúng hồng tâm vàng (+100đ + 1 tên thưởng)!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC (${initScore} đ • ${initArrows} tên)`
              : 'BẮT ĐẦU 10 MŨI TÊN'}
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
          <p className="text-xs text-amber-300 font-bold">
            Đã tự lưu: {score} đ • còn {arrowsLeft} tên
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-amber-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục bắn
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
          <h3 className="text-xl font-black text-white">Hết mũi tên!</h3>
          <div className="text-xs text-slate-300">{profile.avatar} {profile.name}</div>
          <div className="text-3xl font-black text-amber-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-rose-500 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
