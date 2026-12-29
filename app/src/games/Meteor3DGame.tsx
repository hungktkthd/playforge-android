import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Trophy,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Meteor3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const HALF_ARENA = 3.6;

interface MeteorObj {
  x: number;
  z: number;
  timer: number;
  maxTimer: number;
  impacted: boolean;
  flash: number;
  ring: THREE.Mesh;
  rock: THREE.Mesh;
}

interface StarPickup {
  x: number;
  z: number;
  kind: 'star' | 'shield';
  mesh: THREE.Mesh;
}

export const Meteor3DGame: React.FC<Meteor3DGameProps> = ({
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
    px: 0,
    pz: 0,
    targetX: null as number | null,
    targetZ: null as number | null,
    keys: { left: false, right: false, up: false, down: false },
    shield: false,
    invulnTimer: 1.4,
    survAccum: 0,
    spawnTimer: 0.7,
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
    st.px = 0;
    st.pz = 0;
    st.targetX = null;
    st.targetZ = null;
    st.shield = false;
    st.invulnTimer = 1.4;
    st.survAccum = 0;
    st.spawnTimer = 0.6;
    st.pickupTimer = 1.8;
    st.phase = 'playing';
    setScore(st.score);
    setShieldOn(false);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục (${st.score} đ)` : '☄️ Né vòng đỏ & gom Sao Vàng!');
    st.bannerTimer = 1.2;
    if (!resume) onSaveCheckpoint?.(null, '');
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

  const nudge = (dx: number, dz: number) => {
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    st.targetX = null;
    st.targetZ = null;
    st.px = Math.max(-HALF_ARENA + 0.45, Math.min(HALF_ARENA - 0.45, st.px + dx));
    st.pz = Math.max(-HALF_ARENA + 0.45, Math.min(HALF_ARENA - 0.45, st.pz + dz));
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const st = stateRef.current;
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || k === 'a') {
        st.keys.left = true;
        st.targetX = st.targetZ = null;
      } else if (e.key === 'ArrowRight' || k === 'd') {
        st.keys.right = true;
        st.targetX = st.targetZ = null;
      } else if (e.key === 'ArrowUp' || k === 'w') {
        st.keys.up = true;
        st.targetX = st.targetZ = null;
      } else if (e.key === 'ArrowDown' || k === 's') {
        st.keys.down = true;
        st.targetX = st.targetZ = null;
      } else if (k === 'p') {
        togglePause();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const st = stateRef.current;
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || k === 'a') st.keys.left = false;
      else if (e.key === 'ArrowRight' || k === 'd') st.keys.right = false;
      else if (e.key === 'ArrowUp' || k === 'w') st.keys.up = false;
      else if (e.key === 'ArrowDown' || k === 's') st.keys.down = false;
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

    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);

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
      camera.position.set(0, dist * 0.78, dist * 0.65);
      camera.lookAt(0, 0, 0.25);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.68));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.2);
    dir.position.set(5, 12, 7);
    scene.add(dir);
    const lC = new THREE.PointLight('#00f0ff', 1.7, 16);
    lC.position.set(0, 3.5, 0);
    scene.add(lC);

    // Arena deck + grid helper
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_ARENA * 2 + 0.4, 0.36, HALF_ARENA * 2 + 0.4),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0c4a6e',
        emissiveIntensity: 0.35,
        metalness: 0.5,
        roughness: 0.28,
      })
    );
    deck.position.y = -0.2;
    scene.add(deck);

    const grid = new THREE.GridHelper(HALF_ARENA * 2, 8, '#0284c7', '#1e293b');
    grid.position.y = 0.005;
    scene.add(grid);

    // Hovercraft player
    const ship = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.92, 6),
      new THREE.MeshStandardMaterial({
        color: '#06b6d4',
        emissive: '#00f0ff',
        emissiveIntensity: 0.78,
        metalness: 0.45,
        roughness: 0.2,
      })
    );
    body.rotation.x = -Math.PI / 2;
    body.position.y = 0.3;
    const shieldBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 16, 14),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.3, wireframe: true })
    );
    shieldBall.position.y = 0.32;
    shieldBall.visible = false;
    ship.add(body, shieldBall);
    scene.add(ship);

    const meteors: MeteorObj[] = [];
    const pickups: StarPickup[] = [];

    const ringGeo = new THREE.RingGeometry(0.62, 0.84, 24);
    const rockGeo = new THREE.DodecahedronGeometry(0.48, 0);
    const starGeo = new THREE.OctahedronGeometry(0.32, 0);
    const shGeo = new THREE.IcosahedronGeometry(0.34, 0);
    const starMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.0 });
    const shMat = new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 0.95 });

    const spawnMeteor = () => {
      const st = stateRef.current;
      // 45% aim near player, 55% random
      const near = Math.random() < 0.45;
      const x = near
        ? Math.max(-HALF_ARENA + 0.7, Math.min(HALF_ARENA - 0.7, st.px + (Math.random() - 0.5) * 2.2))
        : (Math.random() * 2 - 1) * (HALF_ARENA - 0.7);
      const z = near
        ? Math.max(-HALF_ARENA + 0.7, Math.min(HALF_ARENA - 0.7, st.pz + (Math.random() - 0.5) * 2.2))
        : (Math.random() * 2 - 1) * (HALF_ARENA - 0.7);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.75, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, 0.02, z);
      const rock = new THREE.Mesh(
        rockGeo,
        new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#f43f5e', emissiveIntensity: 0.85 })
      );
      rock.position.set(x, 7.5, z);
      scene.add(ring, rock);
      const maxT = Math.max(0.85, 1.15 - Math.min(0.28, st.score / 2500));
      meteors.push({ x, z, timer: maxT, maxTimer: maxT, impacted: false, flash: 0.25, ring, rock });
    };

    const spawnPickup = (kind: 'star' | 'shield') => {
      const x = (Math.random() * 2 - 1) * (HALF_ARENA - 0.8);
      const z = (Math.random() * 2 - 1) * (HALF_ARENA - 0.8);
      const mesh = new THREE.Mesh(kind === 'star' ? starGeo : shGeo, kind === 'star' ? starMat : shMat);
      mesh.position.set(x, 0.42, z);
      scene.add(mesh);
      pickups.push({ x, z, kind, mesh });
    };

    // Demo preview items visible behind pre-start overlay
    spawnMeteor();
    spawnPickup('star');

    const resetWorld = () => {
      while (meteors.length) {
        const m = meteors.pop()!;
        scene.remove(m.ring, m.rock);
      }
      while (pickups.length) {
        const pk = pickups.pop()!;
        scene.remove(pk.mesh);
      }
      ship.position.set(0, 0, 0);
      spawnPickup('star');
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

    const handleHit = () => {
      const st = stateRef.current;
      if (st.invulnTimer > 0) return;
      if (st.shield) {
        st.shield = false;
        st.invulnTimer = 1.1;
        setShieldOn(false);
        setBanner('🛡️ Khiên đã chặn thiên thạch!');
        st.bannerTimer = 1.0;
        sfx.click();
        triggerHaptic('medium');
        return;
      }
      sfx.lose();
      triggerHaptic('medium');
      if (inRoom) {
        st.invulnTimer = 1.2;
        st.score = Math.max(0, st.score - 40);
        setScore(st.score);
        onLiveScore?.(st.score);
        setBanner('💥 Trúng thiên thạch! -40đ');
        st.bannerTimer = 0.9;
      } else {
        st.phase = 'over';
        setPhase('over');
        setBanner('💥 Tàu bị trúng thiên thạch!');
        onSaveCheckpoint?.(null, '');
        onSubmitScore?.(st.score);
      }
    };

    // Pointer drag steering
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();
    let dragging = false;

    const setTarget = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(plane, hitPt)) {
        stateRef.current.targetX = Math.max(-HALF_ARENA + 0.45, Math.min(HALF_ARENA - 0.45, hitPt.x));
        stateRef.current.targetZ = Math.max(-HALF_ARENA + 0.45, Math.min(HALF_ARENA - 0.45, hitPt.z));
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      dragging = true;
      setTarget(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      if (dragging) setTarget(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      dragging = false;
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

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

      shieldBall.visible = st.shield;
      shieldBall.rotation.y += dt * 2;

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0 && st.phase !== 'over') setBanner(null);
      }

      if (st.phase === 'ready') {
        ship.rotation.y = st.clock * 0.7;
        pickups.forEach((pk) => {
          pk.mesh.rotation.y = st.clock * 2.2;
        });
      } else if (st.phase === 'playing') {
        if (st.invulnTimer > 0) st.invulnTimer -= dt;
        ship.visible = st.invulnTimer <= 0 || Math.floor(st.clock * 14) % 2 === 0;

        const prevX = st.px;
        const prevZ = st.pz;
        if (st.targetX !== null && st.targetZ !== null) {
          st.px += (st.targetX - st.px) * Math.min(1, dt * 12);
          st.pz += (st.targetZ - st.pz) * Math.min(1, dt * 12);
        } else {
          const sp = 6.6;
          if (st.keys.left) st.px -= sp * dt;
          if (st.keys.right) st.px += sp * dt;
          if (st.keys.up) st.pz -= sp * dt;
          if (st.keys.down) st.pz += sp * dt;
        }
        st.px = Math.max(-HALF_ARENA + 0.45, Math.min(HALF_ARENA - 0.45, st.px));
        st.pz = Math.max(-HALF_ARENA + 0.45, Math.min(HALF_ARENA - 0.45, st.pz));
        ship.position.set(st.px, 0, st.pz);
        const mx = st.px - prevX;
        const mz = st.pz - prevZ;
        if (Math.hypot(mx, mz) > 0.005) {
          ship.rotation.y = Math.atan2(-mx, -mz);
        }

        // Survival score
        st.survAccum += dt;
        if (st.survAccum >= 0.8) {
          st.survAccum -= 0.8;
          addPoints(10);
        }

        // Spawns
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          spawnMeteor();
          if (st.score >= 250 && Math.random() < 0.45) spawnMeteor();
          st.spawnTimer = Math.max(0.42, 0.85 - Math.min(0.4, st.score / 2200));
        }
        st.pickupTimer -= dt;
        if (st.pickupTimer <= 0 && pickups.length < 2) {
          spawnPickup(!st.shield && Math.random() < 0.3 ? 'shield' : 'star');
          st.pickupTimer = 2.6 + Math.random() * 1.4;
        }

        // Update meteors
        for (let i = meteors.length - 1; i >= 0; i--) {
          const m = meteors[i];
          if (!m.impacted) {
            m.timer -= dt;
            const prog = 1 - Math.max(0, m.timer / m.maxTimer);
            m.rock.position.y = 7.5 * (1 - prog);
            m.rock.rotation.x += dt * 4;
            m.ring.scale.setScalar(0.55 + prog * 0.55);
            if (m.timer <= 0) {
              m.impacted = true;
              m.rock.scale.setScalar(1.45);
              if (Math.hypot(st.px - m.x, st.pz - m.z) < 0.92) {
                handleHit();
              }
            }
          } else {
            m.flash -= dt;
            m.ring.scale.setScalar(1.2 + (0.25 - m.flash) * 2.0);
            if (m.flash <= 0) {
              scene.remove(m.ring, m.rock);
              meteors.splice(i, 1);
            }
          }
        }

        // Update pickups
        for (let i = pickups.length - 1; i >= 0; i--) {
          const pk = pickups[i];
          pk.mesh.rotation.y += dt * 2.6;
          if (Math.hypot(st.px - pk.x, st.pz - pk.z) < 0.78) {
            if (pk.kind === 'shield') {
              st.shield = true;
              setShieldOn(true);
              setBanner('🛡️ Nhận Khiên Năng Lượng!');
              st.bannerTimer = 1.1;
            } else {
              addPoints(50);
              setBanner('⭐ Sao vàng +50đ!');
              st.bannerTimer = 0.85;
            }
            sfx.score();
            triggerHaptic('light');
            scene.remove(pk.mesh);
            pickups.splice(i, 1);
          }
        }
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposeRendererSafely(renderer);
    };
  }, [inRoom]);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && initScore > 0);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-rose-300 font-black">
            ☄️ Sinh tồn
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
        <div ref={mountRef} className="w-full h-full bg-[#070b18]" />

        {banner && phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-200 font-black text-xs whitespace-nowrap shadow-xl">
            {banner}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">☄️</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Né Mưa Thiên Thạch 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Lướt tàu năng lượng né vòng cảnh báo đỏ, gom Sao vàng (+50đ) & Khiên xanh bảo vệ!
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
            <h3 className="text-xl font-black text-white">KẾT THÚC SINH TỒN</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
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

      {/* Compact Mobile Nudge Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 flex items-center justify-center gap-2 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          aria-label="Di chuyển trái"
          onClick={() => nudge(-0.75, 0)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Di chuyển lên"
          onClick={() => nudge(0, -0.75)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Di chuyển xuống"
          onClick={() => nudge(0, 0.75)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Di chuyển phải"
          onClick={() => nudge(0.75, 0)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
