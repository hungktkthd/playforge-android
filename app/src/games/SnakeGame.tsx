import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { get3DPixelRatio } from '../lib/theme';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Grid2x2,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { PlayerProfile, RoomFull } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface SnakeGameProps {
  profile: PlayerProfile;
  socket: Socket;
  room?: RoomFull | null;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onRematch?: () => void;
}

type Dir = 'U' | 'D' | 'L' | 'R';
const GRID = 20;

export const SnakeGame: React.FC<SnakeGameProps> = ({
  profile,
  socket,
  room,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onRematch,
}) => {
  const isOnline = Boolean(room && room.gameState?.type === 'snake');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [webglFailed, setWebglFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mount3DRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [onlineGs, setOnlineGs] = useState<any>(isOnline ? room!.gameState : null);
  const onlineGsRef = useRef<any>(onlineGs);
  onlineGsRef.current = onlineGs;

  const hasSaved = Boolean(
    !isOnline && savedCheckpoint && Array.isArray(savedCheckpoint.body) && savedCheckpoint.body.length >= 3
  );

  const [soloScore, setSoloScore] = useState<number>(() =>
    hasSaved ? Number(savedCheckpoint.score || 0) : 0
  );
  const [soloOver, setSoloOver] = useState(false);
  const [started, setStarted] = useState<boolean>(Boolean(isOnline || hasSaved));
  const [speedMs, setSpeedMs] = useState<number>(135);
  const [paused, setPaused] = useState(hasSaved);
  const pausedRef = useRef(hasSaved || (!isOnline && !hasSaved));
  const soloRef = useRef({
    body: (hasSaved
      ? savedCheckpoint.body.map((b: any) => ({ x: Number(b.x), y: Number(b.y) }))
      : [
          { x: 10, y: 10 },
          { x: 9, y: 10 },
          { x: 8, y: 10 },
        ]) as { x: number; y: number }[],
    dir: (hasSaved ? savedCheckpoint.dir : 'R') as Dir,
    nextDir: (hasSaved ? savedCheckpoint.dir : 'R') as Dir,
    food: hasSaved && savedCheckpoint.food ? savedCheckpoint.food : { x: 15, y: 10, golden: false },
    score: hasSaved ? Number(savedCheckpoint.score || 0) : 0,
    over: false,
  });

  const burstQueueRef = useRef<{ x: number; y: number; color: number }[]>([]);

  const togglePauseAndSave = () => {
    if (isOnline || soloOver) return;
    sfx.click();
    const nextPaused = !pausedRef.current;
    pausedRef.current = nextPaused;
    setPaused(nextPaused);
    if (nextPaused) {
      const st = soloRef.current;
      onSaveCheckpoint?.(
        { body: st.body, dir: st.dir, food: st.food, score: st.score },
        `Rắn dài ${st.body.length} • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  useEffect(() => {
    if (isOnline && room?.gameState) setOnlineGs(room.gameState);
  }, [isOnline, room?.gameState]);

  useEffect(() => {
    if (!isOnline) return;
    const onTick = (gs: any) => setOnlineGs(gs);
    socket.on('snake:tick', onTick);
    return () => {
      socket.off('snake:tick', onTick);
    };
  }, [isOnline, socket]);

  const sendDirection = (dir: Dir) => {
    triggerHaptic('light');
    if (isOnline) {
      socket.emit('snake:dir', { dir });
      return;
    }
    const opposite: Record<Dir, Dir> = { U: 'D', D: 'U', L: 'R', R: 'L' };
    if (opposite[soloRef.current.dir] !== dir) {
      soloRef.current.nextDir = dir;
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        sendDirection('U');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        sendDirection('D');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        sendDirection('L');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        sendDirection('R');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOnline]);

  const resetSolo = () => {
    sfx.click();
    soloRef.current = {
      body: [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 },
      ],
      dir: 'R',
      nextDir: 'R',
      food: { x: 15, y: 10, golden: false },
      score: 0,
      over: false,
    };
    pausedRef.current = false;
    setStarted(true);
    setPaused(false);
    setSoloScore(0);
    setSoloOver(false);
    onSaveCheckpoint?.(null, '');
  };

  const startSolo = () => {
    sfx.click();
    pausedRef.current = false;
    setStarted(true);
    setPaused(false);
  };

  // Solo game simulation tick
  useEffect(() => {
    if (isOnline) return;
    const spawnFood = (body: { x: number; y: number }[]) => {
      const occ = new Set(body.map((b) => `${b.x},${b.y}`));
      for (let i = 0; i < 60; i++) {
        const x = Math.floor(Math.random() * GRID);
        const y = Math.floor(Math.random() * GRID);
        if (!occ.has(`${x},${y}`)) return { x, y, golden: Math.random() < 0.2 };
      }
      return { x: 5, y: 5, golden: false };
    };

    const timer = setInterval(() => {
      const st = soloRef.current;
      if (st.over || pausedRef.current) return;
      st.dir = st.nextDir;
      const head = st.body[0];
      let nx = head.x + (st.dir === 'R' ? 1 : st.dir === 'L' ? -1 : 0);
      let ny = head.y + (st.dir === 'D' ? 1 : st.dir === 'U' ? -1 : 0);
      if (nx < 0) nx = GRID - 1;
      if (nx >= GRID) nx = 0;
      if (ny < 0) ny = GRID - 1;
      if (ny >= GRID) ny = 0;

      if (st.body.some((seg) => seg.x === nx && seg.y === ny)) {
        st.over = true;
        setSoloOver(true);
        triggerHaptic('medium');
        sfx.lose();
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
        return;
      }

      st.body.unshift({ x: nx, y: ny });
      if (nx === st.food.x && ny === st.food.y) {
        st.score += st.food.golden ? 30 : 10;
        sfx.eat();
        burstQueueRef.current.push({ x: nx, y: ny, color: st.food.golden ? 0xfacc15 : 0xfb7185 });
        setSoloScore(st.score);
        st.food = spawnFood(st.body);
        onSaveCheckpoint?.(
          { body: st.body, dir: st.dir, food: st.food, score: st.score },
          `Rắn dài ${st.body.length} • ${st.score} đ`,
          { score: st.score }
        );
      } else {
        st.body.pop();
      }
    }, speedMs);

    return () => clearInterval(timer);
  }, [isOnline, speedMs]);

  // 3D WebGL Arena
  useEffect(() => {
    if (viewMode !== '3d' || webglFailed) return;
    const container = mount3DRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      setViewMode('2d');
      return;
    }

    const w = container.clientWidth || 360;
    const h = container.clientHeight || 360;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060b16, 0.024);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 100);
    camera.position.set(0, 18.5, 16.5);
    camera.lookAt(0, 0, 0.4);

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.9));
    const dirLight = new THREE.DirectionalLight(0x22c55e, 1.3);
    dirLight.position.set(10, 20, 12);
    scene.add(dirLight);
    const rimLight = new THREE.PointLight(0x00f0ff, 12, 35);
    rimLight.position.set(-8, 8, -8);
    scene.add(rimLight);

    // Arena floor & grid
    const floorGeo = new THREE.BoxGeometry(GRID, 0.4, GRID);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b1224, metalness: 0.5, roughness: 0.4 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.25;
    scene.add(floor);

    const grid = new THREE.GridHelper(GRID, GRID, 0x00f0ff, 0x1e293b);
    grid.position.y = -0.02;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.45;
    scene.add(grid);

    // Glowing perimeter walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0891b2,
      emissiveIntensity: 0.7,
      transparent: true,
      opacity: 0.65,
    });
    const wallHGeo = new THREE.BoxGeometry(GRID + 0.4, 0.55, 0.2);
    const wallVGeo = new THREE.BoxGeometry(0.2, 0.55, GRID + 0.4);
    const wallN = new THREE.Mesh(wallHGeo, wallMat);
    wallN.position.set(0, 0.22, -GRID / 2);
    const wallS = new THREE.Mesh(wallHGeo, wallMat);
    wallS.position.set(0, 0.22, GRID / 2);
    const wallW = new THREE.Mesh(wallVGeo, wallMat);
    wallW.position.set(-GRID / 2, 0.22, 0);
    const wallE = new THREE.Mesh(wallVGeo, wallMat);
    wallE.position.set(GRID / 2, 0.22, 0);
    scene.add(wallN, wallS, wallW, wallE);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);

    const segGeo = new THREE.BoxGeometry(0.84, 0.62, 0.84);
    const headGeo = new THREE.BoxGeometry(0.92, 0.76, 0.92);
    const eyeGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const foodGeo = new THREE.OctahedronGeometry(0.42, 0);
    const partGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);

    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const getColorMat = (hex: string, emissiveBoost = 0.45) => {
      const k = `${hex}-${emissiveBoost}`;
      if (!matCache.has(k)) {
        matCache.set(
          k,
          new THREE.MeshStandardMaterial({
            color: hex,
            emissive: hex,
            emissiveIntensity: emissiveBoost,
            metalness: 0.35,
            roughness: 0.25,
          })
        );
      }
      return matCache.get(k)!;
    };

    const foodMatPink = getColorMat('#fb7185', 0.8);
    const foodMatGold = getColorMat('#facc15', 0.95);

    // Zero-GC reusable mesh pools
    const MAX_SEGS = 160;
    const MAX_HEADS = 4;
    const MAX_FOODS = 8;
    const segPool: THREE.Mesh[] = Array.from({ length: MAX_SEGS }, () => {
      const m = new THREE.Mesh(segGeo, foodMatPink);
      m.visible = false;
      dynamicGroup.add(m);
      return m;
    });
    const headPool: { mesh: THREE.Mesh; e1: THREE.Mesh; e2: THREE.Mesh }[] = Array.from(
      { length: MAX_HEADS },
      () => {
        const m = new THREE.Mesh(headGeo, foodMatGold);
        const e1 = new THREE.Mesh(eyeGeo, eyeMat);
        const e2 = new THREE.Mesh(eyeGeo, eyeMat);
        m.add(e1, e2);
        m.visible = false;
        dynamicGroup.add(m);
        return { mesh: m, e1, e2 };
      }
    );
    const foodPool: THREE.Mesh[] = Array.from({ length: MAX_FOODS }, () => {
      const m = new THREE.Mesh(foodGeo, foodMatPink);
      m.visible = false;
      dynamicGroup.add(m);
      return m;
    });

    const particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const toWorld = (gx: number, gy: number) => ({
      x: gx - GRID / 2 + 0.5,
      z: gy - GRID / 2 + 0.5,
    });

    const spawnBurst = (gx: number, gy: number, colorHex: number) => {
      const { x, z } = toWorld(gx, gy);
      const pm = getColorMat(`#${colorHex.toString(16).padStart(6, '0')}`, 0.9);
      for (let i = 0; i < 10; i++) {
        const mesh = new THREE.Mesh(partGeo, pm);
        mesh.position.set(x, 0.5, z);
        scene.add(mesh);
        particles.push({
          mesh,
          vx: (Math.random() - 0.5) * 0.28,
          vy: 0.14 + Math.random() * 0.18,
          vz: (Math.random() - 0.5) * 0.28,
          life: 1,
        });
      }
    };

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 360;
      const nh = container.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Hide pools before updating (zero per-frame allocations!)
      for (let i = 0; i < MAX_SEGS; i++) segPool[i].visible = false;
      for (let i = 0; i < MAX_HEADS; i++) headPool[i].mesh.visible = false;
      for (let i = 0; i < MAX_FOODS; i++) foodPool[i].visible = false;

      // Process burst queue
      while (burstQueueRef.current.length > 0) {
        const b = burstQueueRef.current.shift()!;
        spawnBurst(b.x, b.y, b.color);
      }

      const snakesToDraw: { body: { x: number; y: number }[]; dir: Dir; color: string; alive: boolean }[] = [];
      const foodsToDraw: { x: number; y: number; golden?: boolean }[] = [];

      if (isOnline && onlineGsRef.current) {
        for (const s of Object.values<any>(onlineGsRef.current.snakes || {})) {
          snakesToDraw.push({ body: s.body, dir: s.dir, color: s.color || '#00f0ff', alive: s.alive });
        }
        for (const f of onlineGsRef.current.foods || []) {
          foodsToDraw.push(f);
        }
      } else {
        const st = soloRef.current;
        snakesToDraw.push({ body: st.body, dir: st.dir, color: '#22c55e', alive: !st.over });
        foodsToDraw.push(st.food);
      }

      // Draw Foods using pool
      foodsToDraw.slice(0, MAX_FOODS).forEach((f, idx) => {
        const { x, z } = toWorld(f.x, f.y);
        const orb = foodPool[idx];
        orb.material = f.golden ? foodMatGold : foodMatPink;
        orb.position.set(x, 0.55 + Math.sin(t * 5 + f.x) * 0.14, z);
        orb.rotation.y = t * 2.8;
        orb.rotation.x = t * 1.4;
        orb.visible = true;
      });

      // Draw Snakes using pool
      let segIdx = 0;
      snakesToDraw.slice(0, MAX_HEADS).forEach((s, hIdx) => {
        const bodyMat = getColorMat(s.alive ? s.color : '#475569', s.alive ? 0.4 : 0.1);
        const headMat = getColorMat(s.alive ? '#00f0ff' : '#64748b', s.alive ? 0.75 : 0.1);
        s.body.forEach((seg, idx) => {
          const { x, z } = toWorld(seg.x, seg.y);
          if (idx === 0) {
            const hp = headPool[hIdx];
            hp.mesh.material = headMat;
            hp.mesh.position.set(x, 0.4, z);
            const dx = s.dir === 'R' ? 0.25 : s.dir === 'L' ? -0.25 : 0;
            const dz = s.dir === 'D' ? 0.25 : s.dir === 'U' ? -0.25 : 0;
            const perpX = dz !== 0 ? 0.22 : 0;
            const perpZ = dx !== 0 ? 0.22 : 0;
            hp.e1.position.set(dx + perpX, 0.26, dz + perpZ);
            hp.e2.position.set(dx - perpX, 0.26, dz - perpZ);
            hp.mesh.visible = true;
          } else if (segIdx < MAX_SEGS) {
            const sm = segPool[segIdx++];
            sm.material = bodyMat;
            sm.position.set(x, 0.33, z);
            sm.visible = true;
          }
        });
      });

      // Animate particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= 0.04;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          particles.splice(i, 1);
          continue;
        }
        p.vy -= 0.012;
        p.mesh.position.x += p.vx;
        p.mesh.position.y += p.vy;
        p.mesh.position.z += p.vz;
        p.mesh.scale.setScalar(p.life);
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      particles.forEach((p) => scene.remove(p.mesh));
      floorGeo.dispose();
      floorMat.dispose();
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
      else grid.material.dispose();
      wallMat.dispose();
      wallHGeo.dispose();
      wallVGeo.dispose();
      segGeo.dispose();
      headGeo.dispose();
      eyeGeo.dispose();
      eyeMat.dispose();
      foodGeo.dispose();
      partGeo.dispose();
      matCache.forEach((m) => m.dispose());
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [viewMode, webglFailed, isOnline]);

  // 2D fallback renderer
  useEffect(() => {
    if (viewMode === '3d' && !webglFailed) return;
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const size = canvas.width;
      const cell = size / GRID;
      ctx.fillStyle = '#080C18';
      ctx.fillRect(0, 0, size, size);

      if (isOnline && onlineGs) {
        for (const f of onlineGs.foods || []) {
          ctx.fillStyle = f.golden ? '#FACC15' : '#FB7185';
          ctx.beginPath();
          ctx.arc(f.x * cell + cell / 2, f.y * cell + cell / 2, cell * 0.36, 0, Math.PI * 2);
          ctx.fill();
        }
        for (const s of Object.values<any>(onlineGs.snakes || {})) {
          ctx.globalAlpha = s.alive ? 1 : 0.28;
          s.body.forEach((seg: any, idx: number) => {
            ctx.fillStyle = idx === 0 ? '#FFFFFF' : s.color;
            ctx.fillRect(seg.x * cell + 2, seg.y * cell + 2, cell - 4, cell - 4);
          });
        }
        ctx.globalAlpha = 1;
      } else {
        const st = soloRef.current;
        ctx.fillStyle = st.food.golden ? '#FACC15' : '#F43F5E';
        ctx.beginPath();
        ctx.arc(st.food.x * cell + cell / 2, st.food.y * cell + cell / 2, cell * 0.36, 0, Math.PI * 2);
        ctx.fill();
        st.body.forEach((seg, idx) => {
          ctx.fillStyle = idx === 0 ? '#00F0FF' : '#22C55E';
          ctx.fillRect(seg.x * cell + 2, seg.y * cell + 2, cell - 4, cell - 4);
        });
      }
    };
    const id = setInterval(draw, 100);
    draw();
    return () => clearInterval(id);
  }, [viewMode, webglFailed, isOnline, onlineGs]);

  const snakesList = isOnline && onlineGs ? Object.values<any>(onlineGs.snakes || {}) : [];

  return (
    <div className="flex flex-col h-full w-full items-center justify-between px-3 py-2 gap-2">
      {/* Scoreboard Bar */}
      <div className="w-full max-w-[400px] glass-panel rounded-2xl px-3 py-2 flex items-center justify-between gap-2">
        {isOnline ? (
          <>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
              {snakesList.map((s) => (
                <div
                  key={s.id}
                  className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/90 border text-xs"
                  style={{ borderColor: s.alive ? s.color : '#334155', opacity: s.alive ? 1 : 0.5 }}
                >
                  <span>{s.avatar}</span>
                  <span className="font-bold max-w-[56px] truncate">{s.name}</span>
                  <span className="font-black" style={{ color: s.color }}>{s.score}</span>
                </div>
              ))}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-black text-amber-400">⏱ {onlineGs?.timeLeft ?? 60}s</span>
              <button
                type="button"
                onClick={() => setViewMode((m) => (m === '3d' ? '2d' : '3d'))}
                className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-black text-cyan-200"
              >
                {viewMode === '3d' ? '2D' : '3D'}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-xs font-bold min-w-0">
              <span>{profile.avatar}</span>
              <span className="truncate max-w-[90px]">{profile.name}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="text-xs font-black text-emerald-400">ĐIỂM: {soloScore}</div>
              {!soloOver && (
                <button
                  type="button"
                  onClick={togglePauseAndSave}
                  className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-bold text-cyan-300 flex items-center gap-1"
                >
                  {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  {paused ? 'Tiếp' : 'Tạm dừng'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  sfx.click();
                  setViewMode((m) => (m === '3d' ? '2d' : '3d'));
                }}
                className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-black text-cyan-200 flex items-center gap-1"
              >
                {viewMode === '3d' ? <Grid2x2 className="w-3 h-3" /> : <Box className="w-3 h-3" />}
                {viewMode === '3d' ? '2D' : '3D'}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Arena Viewport */}
      <div
        className="relative w-full max-w-[390px] aspect-square rounded-2xl overflow-hidden border border-emerald-500/45 shadow-[0_0_28px_rgba(34,197,94,0.18)] bg-[#060B16] touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 20) {
            if (Math.abs(dx) > Math.abs(dy)) sendDirection(dx > 0 ? 'R' : 'L');
            else sendDirection(dy > 0 ? 'D' : 'U');
          }
          touchStartRef.current = null;
        }}
      >
        {viewMode === '3d' && !webglFailed ? (
          <div ref={mount3DRef} className="w-full h-full" />
        ) : (
          <canvas ref={canvasRef} width={400} height={400} className="w-full h-full block" />
        )}

        {!isOnline && !started && !soloOver && (
          <div className="absolute inset-0 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <div className="text-3xl">🐍</div>
            <div className="text-lg font-black text-emerald-300">ĐẤU TRƯỜNG RẮN 3D</div>
            <div className="flex gap-1.5">
              {[
                { label: 'Thư giãn', ms: 175 },
                { label: 'Chuẩn', ms: 135 },
                { label: 'Siêu tốc', ms: 95 },
              ].map((opt) => (
                <button
                  key={opt.ms}
                  type="button"
                  onClick={() => setSpeedMs(opt.ms)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border ${
                    speedMs === opt.ms
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={startSolo}
              className="btn-3d px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU CHƠI
            </button>
          </div>
        )}

        {!isOnline && started && paused && !soloOver && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <div className="text-lg font-black text-cyan-300">☁️ ĐÃ LƯU QUÁ TRÌNH CHƠI</div>
            <div className="text-xs text-slate-300">Điểm hiện tại: {soloScore} • Nhấn Tiếp tục để chơi tiếp</div>
            <button
              type="button"
              onClick={togglePauseAndSave}
              className="btn-3d px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> Tiếp tục chơi
            </button>
          </div>
        )}

        {!isOnline && soloOver && (
          <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <Trophy className="w-10 h-10 text-amber-400" />
            <div className="text-xl font-black">GAME OVER!</div>
            <div className="text-sm text-emerald-300 font-bold">Tổng điểm: {soloScore}</div>
            <button
              type="button"
              onClick={resetSolo}
              className="btn-3d px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại
            </button>
          </div>
        )}

        {isOnline && room!.status === 'finished' && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <Trophy className="w-10 h-10 text-amber-400" />
            <div className="text-xl font-black">KẾT THÚC ĐẤU TRƯỜNG 3D</div>
            {onlineGs?.winner && (
              <div className="text-sm font-bold text-cyan-300">
                🏆 {onlineGs.winner.avatar} {onlineGs.winner.name} thắng với {onlineGs.winner.score} điểm!
              </div>
            )}
            {room!.hostId === socket.id && (
              <button
                type="button"
                onClick={onRematch}
                className="btn-3d px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" /> Trận mới
              </button>
            )}
          </div>
        )}
      </div>

      {/* Android On-Screen D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-44">
        <div />
        <button
          type="button"
          onPointerDown={() => sendDirection('U')}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowUp className="w-5 h-5 text-cyan-300" />
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => sendDirection('L')}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => sendDirection('D')}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowDown className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => sendDirection('R')}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowRight className="w-5 h-5 text-cyan-300" />
        </button>
      </div>
    </div>
  );
};
