import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Heart,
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

interface Runner3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const LANES_X = [-2.1, 0, 2.1];
const HERO_Z = 3.2;

interface ObstacleItem {
  lane: number;
  z: number;
  kind: 'low' | 'tall';
  hit: boolean;
  mesh: THREE.Mesh;
}

interface PickupItem {
  lane: number;
  z: number;
  kind: 'coin' | 'shield';
  taken: boolean;
  mesh: THREE.Mesh;
}

export const Runner3DGame: React.FC<Runner3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initDist = !inRoom && typeof savedCheckpoint?.dist === 'number' ? savedCheckpoint.dist : 0;
  const initLives =
    !inRoom && typeof savedCheckpoint?.lives === 'number'
      ? Math.max(1, Math.min(3, savedCheckpoint.lives))
      : 3;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [distM, setDistM] = useState(Math.floor(initDist));
  const [lives, setLives] = useState(initLives);
  const [hasShield, setHasShield] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    coinBonus: initScore,
    dist: initDist,
    lives: initLives,
    lane: 1, // 0, 1, 2
    heroX: 0,
    heroY: 0,
    vy: 0,
    hasShield: false,
    invuln: 0,
    spawnTimer: 0.7,
    bannerTimer: 0,
    lastReportedScore: 0,
  });

  const shiftLaneRef = useRef<(delta: number) => void>(() => {});
  const jumpRef = useRef<() => void>(() => {});
  const clearWorldRef = useRef<() => void>(() => {});
  const swipeRef = useRef<{ active: boolean; sx: number; sy: number }>({ active: false, sx: 0, sy: 0 });
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.1) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    clearWorldRef.current();
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.coinBonus = resume ? initScore : 0;
    st.dist = resume ? initDist : 0;
    st.lives = resume ? initLives : 3;
    st.lane = 1;
    st.heroX = 0;
    st.heroY = 0;
    st.vy = 0;
    st.hasShield = false;
    st.invuln = 0.8;
    st.spawnTimer = 0.6;
    st.lastReportedScore = st.score;
    st.phase = 'playing';
    setScore(st.score);
    setDistM(Math.floor(st.dist));
    setLives(st.lives);
    setHasShield(false);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục ${Math.floor(st.dist)}m` : null);
    if (!resume) onSaveCheckpoint?.(null, '');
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
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, dist: st.dist, lives: st.lives },
        `${Math.floor(st.dist)}m • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x060916, 0.032);

    const camera = new THREE.PerspectiveCamera(56, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.55);
      const halfVFov = (56 * Math.PI) / 360;
      const distW = 4.5 / (Math.tan(halfVFov) * aspect);
      camera.position.set(0, 4.6, Math.max(8.9, Math.min(12.6, distW)));
      camera.lookAt(0, 0.85, -3.5);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(4, 12, 6);
    scene.add(dir);

    // Track deck & dividers
    const trackGeo = new THREE.BoxGeometry(7.2, 0.3, 60);
    const trackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.3 });
    const track = new THREE.Mesh(trackGeo, trackMat);
    track.position.set(0, -0.15, -20);
    scene.add(track);

    const lineGeo = new THREE.BoxGeometry(0.08, 0.05, 60);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    [-3.2, -1.05, 1.05, 3.2].forEach((x) => {
      const m = new THREE.Mesh(lineGeo, lineMat);
      m.position.set(x, 0.02, -20);
      scene.add(m);
    });

    // Scrolling neon road stripes
    const stripes: THREE.Mesh[] = [];
    const stripeGeo = new THREE.BoxGeometry(6.6, 0.04, 0.45);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    for (let i = 0; i < 14; i++) {
      const sm = new THREE.Mesh(stripeGeo, stripeMat);
      sm.position.set(0, 0.01, -40 + i * 3.5);
      scene.add(sm);
      stripes.push(sm);
    }

    // Cyber Runner Hero
    const heroGroup = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(0.75, 1.15, 0.55);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.62;
    const headGeo = new THREE.SphereGeometry(0.32, 14, 14);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.5,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.y = 1.48;
    const shieldGeo = new THREE.TorusGeometry(0.88, 0.06, 8, 22);
    const shieldMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 });
    const shieldRing = new THREE.Mesh(shieldGeo, shieldMat);
    shieldRing.position.y = 0.85;
    shieldRing.visible = false;
    heroGroup.add(body, head, shieldRing);
    heroGroup.position.set(0, 0, HERO_Z);
    scene.add(heroGroup);

    // Obstacle & pickup geometries
    const lowGeo = new THREE.BoxGeometry(1.72, 0.82, 0.45);
    const lowMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.72,
    });
    const tallGeo = new THREE.BoxGeometry(1.72, 2.35, 0.65);
    const tallMat = new THREE.MeshStandardMaterial({
      color: 0x7c3aed,
      emissive: 0xa855f7,
      emissiveIntensity: 0.68,
    });
    const coinGeo = new THREE.OctahedronGeometry(0.3, 0);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.85,
    });
    const orbGeo = new THREE.TorusGeometry(0.34, 0.1, 10, 18);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
    });

    const obstacles: ObstacleItem[] = [];
    const pickups: PickupItem[] = [];

    const clearWorld = () => {
      while (obstacles.length > 0) scene.remove(obstacles.pop()!.mesh);
      while (pickups.length > 0) scene.remove(pickups.pop()!.mesh);
    };
    clearWorldRef.current = clearWorld;

    const shiftLane = (delta: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      const next = Math.max(0, Math.min(2, st.lane + delta));
      if (next !== st.lane) {
        st.lane = next;
        sfx.move();
        triggerHaptic('light');
      }
    };
    shiftLaneRef.current = shiftLane;

    const jump = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.heroY > 0.06) return;
      st.vy = 11.2;
      sfx.click();
      triggerHaptic('light');
    };
    jumpRef.current = jump;

    const spawnRow = () => {
      const obsLane = Math.floor(Math.random() * 3);
      const isLow = Math.random() < 0.52;
      const m = new THREE.Mesh(isLow ? lowGeo : tallGeo, isLow ? lowMat : tallMat);
      m.position.set(LANES_X[obsLane], isLow ? 0.41 : 1.18, -38);
      scene.add(m);
      obstacles.push({ lane: obsLane, z: -38, kind: isLow ? 'low' : 'tall', hit: false, mesh: m });

      // Spawn coins or shield in an open lane
      const otherLanes = [0, 1, 2].filter((l) => l !== obsLane);
      const pickLane = otherLanes[Math.floor(Math.random() * otherLanes.length)];
      if (Math.random() < 0.14 && !stateRef.current.hasShield) {
        const sm = new THREE.Mesh(orbGeo, orbMat);
        sm.position.set(LANES_X[pickLane], 0.9, -38);
        scene.add(sm);
        pickups.push({ lane: pickLane, z: -38, kind: 'shield', taken: false, mesh: sm });
      } else {
        for (let k = 0; k < 3; k++) {
          const cm = new THREE.Mesh(coinGeo, coinMat);
          cm.position.set(LANES_X[pickLane], 0.65, -38 - k * 2.1);
          scene.add(cm);
          pickups.push({ lane: pickLane, z: -38 - k * 2.1, kind: 'coin', taken: false, mesh: cm });
        }
      }
    };

    const renderOnce = () => {
      renderer?.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

    let raf = 0;
    let lastTime = performance.now();
    let clock = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (st.phase === 'playing') {
        clock += dt;
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }

        const speed = Math.min(22.0, 11.2 + st.dist * 0.045);
        st.dist += speed * dt * 0.35;
        setDistM(Math.floor(st.dist));

        const nextScore = Math.max(st.score, Math.floor(st.dist * 3) + st.coinBonus);
        if (nextScore > st.score) {
          st.score = nextScore;
          setScore(st.score);
          if (st.score - st.lastReportedScore >= 10) {
            st.lastReportedScore = st.score;
            onLiveScore?.(st.score);
          }
        }

        // Scroll road stripes
        for (const sm of stripes) {
          sm.position.z += speed * dt;
          if (sm.position.z > 9) sm.position.z -= 49;
        }

        // Hero lane lerp & jump arc
        const targetX = LANES_X[st.lane];
        st.heroX += (targetX - st.heroX) * Math.min(1, dt * 15);
        if (st.heroY > 0 || st.vy > 0) {
          st.vy -= 28 * dt;
          st.heroY += st.vy * dt;
          if (st.heroY <= 0) {
            st.heroY = 0;
            st.vy = 0;
          }
        }
        const bob = st.heroY === 0 ? Math.abs(Math.sin(clock * 14)) * 0.14 : 0;
        heroGroup.position.set(st.heroX, st.heroY + bob, HERO_Z);
        shieldRing.visible = st.hasShield;
        shieldRing.rotation.z = clock * 4;

        if (st.invuln > 0) {
          st.invuln = Math.max(0, st.invuln - dt);
          heroGroup.visible = Math.floor(st.invuln * 14) % 2 === 0;
        } else {
          heroGroup.visible = true;
        }

        // Spawning
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          st.spawnTimer = Math.max(0.75, 1.4 - st.dist * 0.0025);
          spawnRow();
        }

        // Obstacles
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.z += speed * dt;
          o.mesh.position.z = o.z;
          if (
            !o.hit &&
            Math.abs(o.z - HERO_Z) < 0.65 &&
            Math.abs(LANES_X[o.lane] - st.heroX) < 0.85
          ) {
            const jumpedOver = o.kind === 'low' && st.heroY > 0.72;
            if (!jumpedOver && st.invuln <= 0) {
              o.hit = true;
              if (st.hasShield) {
                st.hasShield = false;
                setHasShield(false);
                st.invuln = 0.9;
                showBanner('🛡️ Khiên chặn va chạm!', 1.0);
                sfx.click();
              } else {
                st.lives = Math.max(0, st.lives - 1);
                st.invuln = 1.2;
                setLives(st.lives);
                sfx.explode();
                triggerHaptic('medium');
                if (st.lives <= 0) {
                  if (inRoom) {
                    st.lives = 3;
                    setLives(3);
                    showBanner('🔄 Hồi sinh!', 1.0);
                  } else {
                    st.phase = 'over';
                    setPhase('over');
                    onSaveCheckpoint?.(null, '', { score: st.score });
                    onSubmitScore?.(st.score);
                  }
                } else {
                  showBanner(`Va chạm! Còn ${st.lives} tim`, 1.0);
                }
              }
            }
          }
          if (o.z > 9) {
            scene.remove(o.mesh);
            obstacles.splice(i, 1);
          }
        }

        // Pickups
        for (let i = pickups.length - 1; i >= 0; i--) {
          const p = pickups[i];
          p.z += speed * dt;
          p.mesh.position.z = p.z;
          p.mesh.rotation.y += dt * 4;
          if (
            !p.taken &&
            Math.abs(p.z - HERO_Z) < 0.85 &&
            Math.abs(LANES_X[p.lane] - st.heroX) < 0.95
          ) {
            p.taken = true;
            scene.remove(p.mesh);
            pickups.splice(i, 1);
            if (p.kind === 'shield') {
              st.hasShield = true;
              setHasShield(true);
              showBanner('🛡️ Đã nhận Khiên!', 1.0);
              sfx.score();
            } else {
              st.coinBonus += 20;
              sfx.eat();
            }
            continue;
          }
          if (p.z > 9) {
            scene.remove(p.mesh);
            pickups.splice(i, 1);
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
      clearWorld();
      trackGeo.dispose();
      trackMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      stripeGeo.dispose();
      stripeMat.dispose();
      bodyGeo.dispose();
      bodyMat.dispose();
      headGeo.dispose();
      headMat.dispose();
      shieldGeo.dispose();
      shieldMat.dispose();
      lowGeo.dispose();
      lowMat.dispose();
      tallGeo.dispose();
      tallMat.dispose();
      coinGeo.dispose();
      coinMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') shiftLaneRef.current(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') shiftLaneRef.current(1);
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        jumpRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#060916' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-violet-400/35 text-xs font-bold text-violet-200">
            {distM}m
          </div>
          {hasShield && (
            <div className="px-2 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 flex items-center">
              <Shield className="w-3.5 h-3.5" />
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

      {/* 3D Runner Track */}
      <div
        ref={mountRef}
        className="flex-1 min-h-0 relative touch-none"
        onPointerDown={(e) => {
          swipeRef.current = { active: true, sx: e.clientX, sy: e.clientY };
        }}
        onPointerUp={(e) => {
          if (!swipeRef.current.active) return;
          const dx = e.clientX - swipeRef.current.sx;
          const dy = e.clientY - swipeRef.current.sy;
          swipeRef.current.active = false;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 26) {
            shiftLaneRef.current(dx > 0 ? 1 : -1);
          } else if (dy < -26) {
            jumpRef.current();
          }
        }}
      />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-cyan-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* 3-Button Touch Bar */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 grid grid-cols-3 gap-2 relative z-10">
        <button
          type="button"
          aria-label="Sang làn trái"
          onClick={() => shiftLaneRef.current(-1)}
          className="touch-btn py-3 rounded-2xl bg-slate-900 border border-cyan-500/40 text-sm font-black text-cyan-200 flex items-center justify-center gap-1"
        >
          <ChevronLeft className="w-5 h-5" /> Trái
        </button>
        <button
          type="button"
          aria-label="Nhảy vượt rào"
          onClick={() => jumpRef.current()}
          className="touch-btn py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 text-sm font-black flex items-center justify-center gap-1 shadow-lg"
        >
          <ArrowUp className="w-5 h-5" /> Nhảy
        </button>
        <button
          type="button"
          aria-label="Sang làn phải"
          onClick={() => shiftLaneRef.current(1)}
          className="touch-btn py-3 rounded-2xl bg-slate-900 border border-cyan-500/40 text-sm font-black text-cyan-200 flex items-center justify-center gap-1"
        >
          Phải <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🏃</div>
          <h2 className="text-2xl font-black text-white">Chạy Vượt Chướng Ngại 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Vuốt trái/phải/lên hoặc nhấn nút để né cổng tím, nhảy qua rào laser đỏ, nhặt xu vàng (+20đ) & Khiên năng lượng!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC ${Math.floor(initDist)}m (${initScore} đ)`
              : 'BẮT ĐẦU CHẠY'}
          </button>
          {savedCheckpoint && initScore > 0 && (
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chạy lại từ đầu
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Đã tự lưu: {distM}m • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-cyan-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục chạy
          </button>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Chạy lại từ đầu
          </button>
        </div>
      )}

      {/* Game Over Overlay */}
      {phase === 'over' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <Trophy className="w-12 h-12 text-amber-400" />
          <h3 className="text-xl font-black text-white">Hết lượt chạy!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Quãng đường {distM}m
          </div>
          <div className="text-3xl font-black text-cyan-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm"
          >
            Chạy lại
          </button>
        </div>
      )}
    </div>
  );
};
