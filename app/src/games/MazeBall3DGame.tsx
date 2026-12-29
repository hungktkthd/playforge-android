import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface MazeBall3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const GRID_SZ = 9;
const CELL = 1.05;
const BALL_R = 0.28;

// 0 = floor, 1 = wall, 2 = spawn, 3 = portal, 4 = coin, 5 = hazard
function generateMaze(level: number): number[][] {
  const g: number[][] = Array.from({ length: GRID_SZ }, () => Array(GRID_SZ).fill(1));
  const visited = new Set<string>();
  const dirs: [number, number][] = [
    [0, 2],
    [2, 0],
    [0, -2],
    [-2, 0],
  ];
  const carve = (r: number, c: number) => {
    visited.add(`${r},${c}`);
    g[r][c] = 0;
    const shuf = [...dirs].sort(() => Math.random() - 0.5);
    for (const [dr, dc] of shuf) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 1 && nr <= GRID_SZ - 2 && nc >= 1 && nc <= GRID_SZ - 2 && !visited.has(`${nr},${nc}`)) {
        g[r + dr / 2][c + dc / 2] = 0;
        carve(nr, nc);
      }
    }
  };
  carve(1, 1);

  // Open 4 extra corridors so tilting feels fluid and never frustrating
  for (let i = 0; i < 4; i++) {
    const rr = 1 + Math.floor(Math.random() * (GRID_SZ - 2));
    const cc = 1 + Math.floor(Math.random() * (GRID_SZ - 2));
    if (g[rr][cc] === 1) g[rr][cc] = 0;
  }

  g[1][1] = 2;
  g[GRID_SZ - 2][GRID_SZ - 2] = 3;

  const open: [number, number][] = [];
  for (let r = 1; r < GRID_SZ - 1; r++) {
    for (let c = 1; c < GRID_SZ - 1; c++) {
      if (g[r][c] === 0 && (r > 2 || c > 2) && (r < GRID_SZ - 3 || c < GRID_SZ - 3)) {
        open.push([r, c]);
      }
    }
  }
  open.sort(() => Math.random() - 0.5);

  for (let i = 0; i < Math.min(5, open.length); i++) {
    const [cr, cc] = open[i];
    g[cr][cc] = 4;
  }
  const hazardCount = Math.min(3, level);
  for (let i = 5; i < Math.min(5 + hazardCount, open.length); i++) {
    const [hr, hc] = open[i];
    g[hr][hc] = 5;
  }
  return g;
}

function cellWorld(r: number, c: number): [number, number] {
  const half = ((GRID_SZ - 1) * CELL) / 2;
  return [c * CELL - half, r * CELL - half];
}

export const MazeBall3DGame: React.FC<MazeBall3DGameProps> = ({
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
    !inRoom && typeof savedCheckpoint?.level === 'number' ? Math.max(1, savedCheckpoint.level) : 1;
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
  const [coinsLeft, setCoinsLeft] = useState(5);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    level: initLevel,
    lives: initLives,
    bx: 0,
    bz: 0,
    vx: 0,
    vz: 0,
    tiltX: 0,
    tiltZ: 0,
    clearingTimer: 0,
    invuln: 0,
    bannerTimer: 0,
    grid: generateMaze(initLevel),
  });

  const keysRef = useRef({ u: false, d: false, l: false, r: false });
  const btnTiltRef = useRef({ x: 0, z: 0 });
  const dragRef = useRef<{ active: boolean; ox: number; oy: number }>({ active: false, ox: 0, oy: 0 });
  const buildMazeRef = useRef<(lv: number) => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.2) => {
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
    st.clearingTimer = 0;
    st.invuln = 0;
    st.phase = 'playing';
    setScore(st.score);
    setLevel(st.level);
    setLives(st.lives);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục Màn ${st.level}` : `🌀 Màn ${st.level}! Vào cổng xanh!`);
    st.bannerTimer = 1.3;
    if (!resume) onSaveCheckpoint?.(null, '');
    buildMazeRef.current(st.level);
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
      btnTiltRef.current = { x: 0, z: 0 };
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
    const h = container.clientHeight || 480;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a18, 0.018);

    const tableSpan = GRID_SZ * CELL;
    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (45 * Math.PI) / 360;
      const distW = ((tableSpan + 1.4) * 0.6) / (Math.tan(halfVFov) * aspect);
      const distH = ((tableSpan + 1.4) * 0.6) / Math.tan(halfVFov);
      const dist = Math.max(12.2, Math.min(26.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.88, dist * 0.52);
      camera.lookAt(0, 0, 0.15);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(6, 16, 10);
    scene.add(dir);

    const tableGroup = new THREE.Group();
    scene.add(tableGroup);

    const floorGeo = new THREE.BoxGeometry(tableSpan + 0.3, 0.32, tableSpan + 0.3);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.6,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.18;
    tableGroup.add(floor);

    const wallGeo = new THREE.BoxGeometry(CELL * 0.98, 0.68, CELL * 0.98);
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.34,
      roughness: 0.3,
    });
    const coinGeo = new THREE.OctahedronGeometry(0.24, 0);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.85,
    });
    const hazardGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.06, 20);
    const hazardMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.78,
    });
    const portalGeo = new THREE.TorusGeometry(0.34, 0.09, 10, 24);
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x34d399,
      emissiveIntensity: 1.0,
    });

    const ballGeo = new THREE.SphereGeometry(BALL_R, 20, 20);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.6,
      metalness: 0.45,
      roughness: 0.15,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    tableGroup.add(ball);

    const dynamicGroup = new THREE.Group();
    tableGroup.add(dynamicGroup);

    const coins: { r: number; c: number; x: number; z: number; taken: boolean; mesh: THREE.Mesh }[] = [];
    const hazards: { x: number; z: number }[] = [];
    let portalMesh: THREE.Mesh | null = null;
    let portalPos = { x: 0, z: 0 };
    let spawnPos = { x: 0, z: 0 };

    const buildMaze = (lv: number) => {
      while (dynamicGroup.children.length > 0) dynamicGroup.remove(dynamicGroup.children[0]);
      coins.length = 0;
      hazards.length = 0;
      portalMesh = null;

      const grid = generateMaze(lv);
      const st = stateRef.current;
      st.grid = grid;

      for (let r = 0; r < GRID_SZ; r++) {
        for (let c = 0; c < GRID_SZ; c++) {
          const v = grid[r][c];
          const [wx, wz] = cellWorld(r, c);
          if (v === 1) {
            const wm = new THREE.Mesh(wallGeo, wallMat);
            wm.position.set(wx, 0.3, wz);
            dynamicGroup.add(wm);
          } else if (v === 2) {
            spawnPos = { x: wx, z: wz };
          } else if (v === 3) {
            portalPos = { x: wx, z: wz };
            const pm = new THREE.Mesh(portalGeo, portalMat);
            pm.rotation.x = Math.PI / 2;
            pm.position.set(wx, 0.12, wz);
            dynamicGroup.add(pm);
            portalMesh = pm;
          } else if (v === 4) {
            const cm = new THREE.Mesh(coinGeo, coinMat);
            cm.position.set(wx, 0.3, wz);
            dynamicGroup.add(cm);
            coins.push({ r, c, x: wx, z: wz, taken: false, mesh: cm });
          } else if (v === 5) {
            const hm = new THREE.Mesh(hazardGeo, hazardMat);
            hm.position.set(wx, 0.02, wz);
            dynamicGroup.add(hm);
            hazards.push({ x: wx, z: wz });
          }
        }
      }

      st.bx = spawnPos.x;
      st.bz = spawnPos.z;
      st.vx = 0;
      st.vz = 0;
      st.tiltX = 0;
      st.tiltZ = 0;
      st.clearingTimer = 0;
      ball.position.set(st.bx, BALL_R, st.bz);
      setCoinsLeft(coins.length);
    };

    buildMazeRef.current = buildMaze;
    buildMaze(initLevel);

    const resolveWalls = (st: typeof stateRef.current) => {
      const halfCell = CELL / 2;
      for (let r = 0; r < GRID_SZ; r++) {
        for (let c = 0; c < GRID_SZ; c++) {
          if (st.grid[r][c] !== 1) continue;
          const [wx, wz] = cellWorld(r, c);
          const cx = Math.max(wx - halfCell, Math.min(st.bx, wx + halfCell));
          const cz = Math.max(wz - halfCell, Math.min(st.bz, wz + halfCell));
          const dx = st.bx - cx;
          const dz = st.bz - cz;
          const dSq = dx * dx + dz * dz;
          if (dSq < BALL_R * BALL_R) {
            const dist = Math.sqrt(dSq) || 0.001;
            const nx = dx / dist;
            const nz = dz / dist;
            const push = BALL_R - dist;
            st.bx += nx * push;
            st.bz += nz * push;
            const dot = st.vx * nx + st.vz * nz;
            if (dot < 0) {
              st.vx -= 1.35 * dot * nx;
              st.vz -= 1.35 * dot * nz;
            }
          }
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
      clock += dt;
      const st = stateRef.current;

      if (portalMesh) portalMesh.rotation.z = clock * 3.0;
      coins.forEach((cn) => {
        if (!cn.taken) cn.mesh.rotation.y += dt * 3;
      });

      if (st.phase === 'playing') {
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }
        if (st.invuln > 0) st.invuln = Math.max(0, st.invuln - dt);

        if (st.clearingTimer > 0) {
          st.clearingTimer -= dt;
          if (st.clearingTimer <= 0) {
            st.level += 1;
            setLevel(st.level);
            buildMaze(st.level);
            if (!inRoom) {
              onSaveCheckpoint?.(
                { score: st.score, level: st.level, lives: st.lives },
                `Màn ${st.level} • ${st.score} đ`,
                { score: st.score }
              );
            }
          }
        } else {
          const ix =
            btnTiltRef.current.x !== 0
              ? btnTiltRef.current.x
              : (keysRef.current.r ? 1 : 0) - (keysRef.current.l ? 1 : 0);
          const iz =
            btnTiltRef.current.z !== 0
              ? btnTiltRef.current.z
              : (keysRef.current.d ? 1 : 0) - (keysRef.current.u ? 1 : 0);

          const maxTilt = 0.16;
          st.tiltZ += (-ix * maxTilt - st.tiltZ) * Math.min(1, dt * 8);
          st.tiltX += (iz * maxTilt - st.tiltX) * Math.min(1, dt * 8);
          tableGroup.rotation.x = st.tiltX;
          tableGroup.rotation.z = st.tiltZ;

          const accel = 16.5;
          st.vx += ix * accel * dt;
          st.vz += iz * accel * dt;
          const drag = Math.pow(0.08, dt);
          st.vx *= drag;
          st.vz *= drag;

          st.bx += st.vx * dt;
          st.bz += st.vz * dt;
          resolveWalls(st);

          // Collect orbs
          for (const cn of coins) {
            if (!cn.taken && Math.hypot(st.bx - cn.x, st.bz - cn.z) < 0.56) {
              cn.taken = true;
              dynamicGroup.remove(cn.mesh);
              st.score += 30;
              setScore(st.score);
              setCoinsLeft(coins.filter((c) => !c.taken).length);
              onLiveScore?.(st.score);
              sfx.eat();
              triggerHaptic('light');
            }
          }

          // Hazards
          if (st.invuln <= 0) {
            for (const h of hazards) {
              if (Math.hypot(st.bx - h.x, st.bz - h.z) < 0.44) {
                st.invuln = 1.0;
                st.lives = Math.max(0, st.lives - 1);
                setLives(st.lives);
                triggerHaptic('medium');
                sfx.lose();
                if (st.lives <= 0) {
                  if (inRoom) {
                    st.lives = 3;
                    setLives(3);
                    st.bx = spawnPos.x;
                    st.bz = spawnPos.z;
                    st.vx = 0;
                    st.vz = 0;
                    showBanner('🔄 Hồi sinh!', 1.0);
                  } else {
                    st.phase = 'over';
                    setPhase('over');
                    onSaveCheckpoint?.(null, '', { score: st.score });
                    onSubmitScore?.(st.score);
                  }
                } else {
                  st.bx = spawnPos.x;
                  st.bz = spawnPos.z;
                  st.vx = 0;
                  st.vz = 0;
                  showBanner(`Rơi bẫy đỏ! Còn ${st.lives} tim`, 1.0);
                }
                break;
              }
            }
          }

          // Exit portal check (guarded so bonus triggers ONCE per level)
          if (
            st.clearingTimer === 0 &&
            Math.hypot(st.bx - portalPos.x, st.bz - portalPos.z) < 0.52
          ) {
            st.clearingTimer = 0.9;
            st.score += 150;
            setScore(st.score);
            onLiveScore?.(st.score);
            showBanner(`🎉 Qua Màn ${st.level}! +150đ`, 1.1);
            sfx.win();
            triggerHaptic('medium');
          }

          ball.position.set(st.bx, BALL_R, st.bz);
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 480;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      fitCamera();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      floorGeo.dispose();
      floorMat.dispose();
      wallGeo.dispose();
      wallMat.dispose();
      coinGeo.dispose();
      coinMat.dispose();
      hazardGeo.dispose();
      hazardMat.dispose();
      portalGeo.dispose();
      portalMat.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.u = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.d = true;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.l = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.r = true;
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

  const setTilt = (x: number, z: number) => {
    btnTiltRef.current = { x, z };
  };

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#070a18' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-emerald-400/35 text-xs font-bold text-emerald-300">
            Màn {level} • 🪙{coinsLeft}
          </div>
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

      {/* 3D Tilt Table */}
      <div
        ref={mountRef}
        className="flex-1 min-h-0 relative touch-none"
        onPointerDown={(e) => {
          dragRef.current = { active: true, ox: e.clientX, oy: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || stateRef.current.phase !== 'playing') return;
          const dx = Math.max(-1, Math.min(1, (e.clientX - dragRef.current.ox) / 42));
          const dy = Math.max(-1, Math.min(1, (e.clientY - dragRef.current.oy) / 42));
          setTilt(dx, dy);
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
          setTilt(0, 0);
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
          setTilt(0, 0);
        }}
      />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-emerald-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Controls */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-center gap-2 relative z-10">
        <button
          type="button"
          aria-label="Nghiêng lên"
          onPointerDown={() => setTilt(0, -1)}
          onPointerUp={() => setTilt(0, 0)}
          onPointerLeave={() => setTilt(0, 0)}
          onPointerCancel={() => setTilt(0, 0)}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Nghiêng trái"
          onPointerDown={() => setTilt(-1, 0)}
          onPointerUp={() => setTilt(0, 0)}
          onPointerLeave={() => setTilt(0, 0)}
          onPointerCancel={() => setTilt(0, 0)}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Nghiêng xuống"
          onPointerDown={() => setTilt(0, 1)}
          onPointerUp={() => setTilt(0, 0)}
          onPointerLeave={() => setTilt(0, 0)}
          onPointerCancel={() => setTilt(0, 0)}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
        >
          <ArrowDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="Nghiêng phải"
          onPointerDown={() => setTilt(1, 0)}
          onPointerUp={() => setTilt(0, 0)}
          onPointerLeave={() => setTilt(0, 0)}
          onPointerCancel={() => setTilt(0, 0)}
          className="touch-btn w-12 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🌀</div>
          <h2 className="text-2xl font-black text-white">Mê Cung Bi Lăn 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo hoặc nhấn mũi tên để nghiêng bàn cờ 3D, lăn bi qua mê cung né bẫy đỏ, nhặt sao vàng & vào cổng xanh ngọc!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC MÀN ${initLevel} (${initScore} đ)`
              : 'BẮT ĐẦU LĂN BI'}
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
            Đã tự lưu: Màn {level} • {score} đ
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
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
