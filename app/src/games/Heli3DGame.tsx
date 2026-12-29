import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, Pause, Play, RotateCcw, Shield, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Heli3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const HELI_X = -2.6;
const CEIL_Y = 3.25;
const FLOOR_Y = -3.25;
const SCROLL_SPEED = 4.6;

interface Pillar {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
  topMesh: THREE.Mesh;
  botMesh: THREE.Mesh;
}

interface Pickup {
  x: number;
  y: number;
  kind: 'fuel' | 'shield';
  alive: boolean;
  mesh: THREE.Mesh;
}

export const Heli3DGame: React.FC<Heli3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [shieldOn, setShieldOn] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    lastSavedMilestone: Math.floor(initScore / 150),
    y: 0,
    vy: 0,
    holding: false,
    shield: false,
    invulnTimer: 1.2,
    distAccum: 0,
    spawnTimer: 1.1,
    pickupTimer: 2.0,
    bannerTimer: 0,
    clock: 0,
  });

  const resetWorldRef = useRef<() => void>(() => {});

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    resetWorldRef.current();
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.lastSavedMilestone = Math.floor(st.score / 150);
    st.y = 0;
    st.vy = 0;
    st.holding = false;
    st.shield = false;
    st.invulnTimer = 1.2;
    st.distAccum = 0;
    st.spawnTimer = 1.0;
    st.pickupTimer = 1.8;
    st.phase = 'playing';
    setScore(st.score);
    setShieldOn(false);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục (${st.score} đ)` : '🚁 Giữ BAY LÊN vượt hầm laser!');
    st.bannerTimer = 1.2;
    if (!resume) onSaveCheckpoint?.(null, '');
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (st.phase === 'playing') {
      st.holding = false;
      st.phase = 'paused';
      setPhase('paused');
    } else if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        if (stateRef.current.phase === 'playing') {
          e.preventDefault();
          stateRef.current.holding = true;
        }
      } else if (e.key.toLowerCase() === 'p') {
        togglePause();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        stateRef.current.holding = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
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
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const fitCamera = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      const aspect = w / h;
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      const dist = aspect < 0.85 ? Math.min(18.0, 10.6 / aspect) : 11.4;
      camera.position.set(0, 0.25, dist);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.7));
    const key = new THREE.DirectionalLight('#f8fafc', 1.2);
    key.position.set(4, 10, 8);
    scene.add(key);
    const lCyan = new THREE.PointLight('#00f0ff', 1.8, 16);
    lCyan.position.set(HELI_X, 0, 3);
    scene.add(lCyan);

    // Ceiling & floor rails
    const boundMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.25,
    });
    const boundGeo = new THREE.BoxGeometry(28, 0.55, 1.8);
    const ceilBar = new THREE.Mesh(boundGeo, boundMat);
    ceilBar.position.set(0, CEIL_Y + 0.35, 0);
    const floorBar = new THREE.Mesh(boundGeo, boundMat);
    floorBar.position.set(0, FLOOR_Y - 0.35, 0);
    scene.add(ceilBar, floorBar);

    // Scrolling neon background grid bars
    const bgLines: THREE.Mesh[] = [];
    const bgMat = new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.16 });
    const bgGeo = new THREE.BoxGeometry(0.08, 6.8, 0.08);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(bgGeo, bgMat);
      m.position.set(-10 + i * 2.0, 0, -2.5);
      scene.add(m);
      bgLines.push(m);
    }

    // Helicopter 3D model
    const heli = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 16, 14),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        emissive: '#00f0ff',
        emissiveIntensity: 0.72,
        metalness: 0.45,
        roughness: 0.2,
      })
    );
    hull.scale.set(1.45, 0.85, 0.85);
    const tail = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.14, 0.14),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.6 })
    );
    tail.position.set(-0.78, 0.08, 0);
    const rotorTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.06, 0.14),
      new THREE.MeshBasicMaterial({ color: '#f8fafc' })
    );
    rotorTop.position.set(0, 0.46, 0);
    const rotorTail = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.48, 0.08),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    rotorTail.position.set(-1.18, 0.18, 0.08);
    const shieldSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.76, 18, 16),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.28, wireframe: true })
    );
    shieldSphere.visible = false;
    heli.add(hull, tail, rotorTop, rotorTail, shieldSphere);
    heli.position.set(HELI_X, 0, 0);
    scene.add(heli);

    // Dynamic obstacles & pickups
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#f43f5e',
      emissiveIntensity: 0.85,
      metalness: 0.35,
      roughness: 0.22,
    });
    const fuelGeo = new THREE.OctahedronGeometry(0.32, 0);
    const fuelMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 0.95 });
    const shGeo = new THREE.IcosahedronGeometry(0.34, 0);
    const shMat = new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 0.95 });

    const pillars: Pillar[] = [];
    const pickups: Pickup[] = [];

    const spawnPillar = (startX: number) => {
      const gapH = Math.max(2.25, 2.75 - Math.min(0.45, stateRef.current.score / 2500));
      const gapY = (Math.random() - 0.5) * 2.5;
      const topBottom = gapY + gapH / 2;
      const botTop = gapY - gapH / 2;
      const topH = Math.max(0.4, CEIL_Y - topBottom);
      const botH = Math.max(0.4, botTop - FLOOR_Y);

      const topMesh = new THREE.Mesh(new THREE.BoxGeometry(0.78, topH, 0.9), pillarMat);
      topMesh.position.set(startX, topBottom + topH / 2, 0);
      const botMesh = new THREE.Mesh(new THREE.BoxGeometry(0.78, botH, 0.9), pillarMat);
      botMesh.position.set(startX, botTop - botH / 2, 0);
      scene.add(topMesh, botMesh);
      pillars.push({ x: startX, gapY, gapH, passed: false, topMesh, botMesh });
    };

    // Pre-populate 2 distant demo pillars so pre-start looks awesome
    spawnPillar(2.2);
    spawnPillar(7.4);

    const resetWorld = () => {
      while (pillars.length) {
        const p = pillars.pop()!;
        scene.remove(p.topMesh, p.botMesh);
      }
      while (pickups.length) {
        const pk = pickups.pop()!;
        scene.remove(pk.mesh);
      }
      spawnPillar(4.5);
      spawnPillar(9.6);
      heli.position.set(HELI_X, 0, 0);
      heli.rotation.z = 0;
    };
    resetWorldRef.current = resetWorld;

    const addPoints = (pts: number) => {
      const st = stateRef.current;
      st.score += pts;
      setScore(st.score);
      onLiveScore?.(st.score);
      const ms = Math.floor(st.score / 150);
      if (!inRoom && ms > st.lastSavedMilestone) {
        st.lastSavedMilestone = ms;
        onSaveCheckpoint?.({ score: st.score }, `${st.score} đ`, { score: st.score });
      }
    };

    const handleCrash = () => {
      const st = stateRef.current;
      if (st.invulnTimer > 0) return;
      if (st.shield) {
        st.shield = false;
        st.invulnTimer = 1.1;
        setShieldOn(false);
        setBanner('🛡️ Khiên đã đỡ 1 va chạm!');
        st.bannerTimer = 1.0;
        sfx.click();
        triggerHaptic('medium');
        return;
      }
      sfx.lose();
      triggerHaptic('medium');
      if (inRoom) {
        st.invulnTimer = 1.25;
        st.score = Math.max(0, st.score - 40);
        setScore(st.score);
        onLiveScore?.(st.score);
        st.y = 0;
        st.vy = 0;
        setBanner('💥 Va chạm! -40đ');
        st.bannerTimer = 0.9;
      } else {
        st.holding = false;
        st.phase = 'over';
        setPhase('over');
        setBanner('💥 Rơi máy bay! Kết thúc lượt.');
        onSaveCheckpoint?.(null, '');
        onSubmitScore?.(st.score);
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
      const st = stateRef.current;
      st.clock += dt;

      rotorTop.rotation.y += dt * 26;
      rotorTail.rotation.x += dt * 26;
      shieldSphere.visible = st.shield;
      shieldSphere.rotation.y += dt * 1.8;

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0 && st.phase !== 'over') setBanner(null);
      }

      if (st.phase === 'ready') {
        heli.position.y = Math.sin(st.clock * 2.5) * 0.35;
      } else if (st.phase === 'playing') {
        if (st.invulnTimer > 0) st.invulnTimer -= dt;
        const speed = SCROLL_SPEED + Math.min(2.6, st.score / 900);

        // Physics
        const accel = st.holding ? 16.5 : -11.5;
        st.vy = Math.max(-7.5, Math.min(7.5, st.vy + accel * dt));
        st.y += st.vy * dt;

        if (st.y > CEIL_Y - 0.36) {
          st.y = CEIL_Y - 0.36;
          st.vy = -1.2;
          handleCrash();
        } else if (st.y < FLOOR_Y + 0.36) {
          st.y = FLOOR_Y + 0.36;
          st.vy = 1.2;
          handleCrash();
        }

        heli.position.y = st.y;
        heli.rotation.z = Math.max(-0.35, Math.min(0.35, st.vy * 0.045));
        hull.visible = st.invulnTimer <= 0 || Math.floor(st.clock * 14) % 2 === 0;

        // Distance score
        st.distAccum += dt;
        if (st.distAccum >= 0.6) {
          st.distAccum -= 0.6;
          addPoints(10);
        }

        // Scroll bg lines
        bgLines.forEach((m) => {
          m.position.x -= speed * 0.6 * dt;
          if (m.position.x < -12) m.position.x += 24;
        });

        // Spawn pillars & pickups
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          spawnPillar(10.5);
          st.spawnTimer = Math.max(1.25, 1.75 - Math.min(0.4, st.score / 2500));
        }
        st.pickupTimer -= dt;
        if (st.pickupTimer <= 0) {
          const kind = !st.shield && Math.random() < 0.3 ? 'shield' : 'fuel';
          const mesh = new THREE.Mesh(kind === 'fuel' ? fuelGeo : shGeo, kind === 'fuel' ? fuelMat : shMat);
          const py = (Math.random() - 0.5) * 3.8;
          mesh.position.set(10.2, py, 0);
          scene.add(mesh);
          pickups.push({ x: 10.2, y: py, kind, alive: true, mesh });
          st.pickupTimer = 2.4 + Math.random() * 1.4;
        }

        // Update pillars
        for (let i = pillars.length - 1; i >= 0; i--) {
          const p = pillars[i];
          p.x -= speed * dt;
          p.topMesh.position.x = p.x;
          p.botMesh.position.x = p.x;

          if (!p.passed && p.x < HELI_X - 0.6) {
            p.passed = true;
            addPoints(15);
          }
          if (Math.abs(p.x - HELI_X) < 0.68) {
            if (st.y + 0.28 > p.gapY + p.gapH / 2 || st.y - 0.28 < p.gapY - p.gapH / 2) {
              handleCrash();
            }
          }
          if (p.x < -12) {
            scene.remove(p.topMesh, p.botMesh);
            pillars.splice(i, 1);
          }
        }

        // Update pickups
        for (let i = pickups.length - 1; i >= 0; i--) {
          const pk = pickups[i];
          pk.x -= speed * dt;
          pk.mesh.position.x = pk.x;
          pk.mesh.rotation.y += dt * 3;
          if (pk.alive && Math.hypot(pk.x - HELI_X, pk.y - st.y) < 0.85) {
            pk.alive = false;
            if (pk.kind === 'shield') {
              st.shield = true;
              setShieldOn(true);
              setBanner('🛡️ Nhận Khiên Năng Lượng!');
              st.bannerTimer = 1.1;
            } else {
              addPoints(40);
              setBanner('⚡ Nhiên liệu +40đ!');
              st.bannerTimer = 0.85;
            }
            sfx.score();
            triggerHaptic('light');
            scene.remove(pk.mesh);
            pickups.splice(i, 1);
            continue;
          }
          if (pk.x < -12) {
            scene.remove(pk.mesh);
            pickups.splice(i, 1);
          }
        }
      }

      lCyan.position.y = heli.position.y;
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      disposeRendererSafely(renderer);
    };
  }, [inRoom]);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && initScore > 0);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-cyan-200 font-black">
            🚁 Hầm Neon
          </span>
          {shieldOn && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-black text-[10px] flex items-center gap-1">
              <Shield className="w-3 h-3" /> Khiên
            </span>
          )}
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
            if (stateRef.current.phase === 'playing') stateRef.current.holding = true;
          }}
          onPointerUp={() => {
            stateRef.current.holding = false;
          }}
          onPointerCancel={() => {
            stateRef.current.holding = false;
          }}
          onPointerLeave={() => {
            stateRef.current.holding = false;
          }}
        />

        {banner && phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-200 font-black text-xs whitespace-nowrap shadow-xl">
            {banner}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🚁</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Trực Thăng Hầm Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Giữ màn hình / nút BAY LÊN (hoặc phím Space) để lượn qua cột laser đỏ, gom Nhiên Liệu vàng & Khiên xanh!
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
                  Tiếp tục ({initScore} đ)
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
            <h3 className="text-xl font-black text-white">KẾT THÚC CHUYẾN BAY</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="touch-btn btn-3d mt-1 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Bay lại
            </button>
          </div>
        )}
      </div>

      {/* Hold Thrust Button */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'playing'}
          onPointerDown={() => {
            if (stateRef.current.phase === 'playing') stateRef.current.holding = true;
          }}
          onPointerUp={() => {
            stateRef.current.holding = false;
          }}
          onPointerLeave={() => {
            stateRef.current.holding = false;
          }}
          onPointerCancel={() => {
            stateRef.current.holding = false;
          }}
          className="touch-btn w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500/30 to-violet-500/30 border border-cyan-400/50 disabled:opacity-40 text-cyan-100 font-black text-sm flex items-center justify-center gap-2 active:from-cyan-400 active:to-blue-500 active:text-slate-950"
        >
          <ArrowUp className="w-4 h-4" /> GIỮ ĐỂ BAY LÊN
        </button>
      </div>
    </div>
  );
};
