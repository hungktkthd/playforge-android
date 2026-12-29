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
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { MapData } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface MapGamePlayerProps {
  title: string;
  mapData: MapData;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { completed?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
}

const THEMES = {
  cyber: {
    bg: 0x070c1b,
    bgHex: '#080D1B',
    floor: 0x101a33,
    floorHex: '#0F172A',
    wallFill: 0x1e293b,
    wallFillHex: '#1E293B',
    wallEdge: 0x38bdf8,
    wallHex: '#38BDF8',
    lava: 0xf43f5e,
    lavaHex: '#F43F5E',
    portal: 0xa855f7,
    portalHex: '#A855F7',
  },
  lava: {
    bg: 0x160808,
    bgHex: '#140908',
    floor: 0x241311,
    floorHex: '#1F110F',
    wallFill: 0x3b1d14,
    wallFillHex: '#3B1D14',
    wallEdge: 0xf59e0b,
    wallHex: '#F59E0B',
    lava: 0xef4444,
    lavaHex: '#EF4444',
    portal: 0x22c55e,
    portalHex: '#22C55E',
  },
  forest: {
    bg: 0x06140e,
    bgHex: '#06140E',
    floor: 0x0e241a,
    floorHex: '#0D2118',
    wallFill: 0x143326,
    wallFillHex: '#143326',
    wallEdge: 0x22c55e,
    wallHex: '#22C55E',
    lava: 0xfb7185,
    lavaHex: '#FB7185',
    portal: 0x38bdf8,
    portalHex: '#38BDF8',
  },
};

export const MapGamePlayer: React.FC<MapGamePlayerProps> = ({
  title,
  mapData,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
}) => {
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [webglFailed, setWebglFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mount3DRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [coinsLeft, setCoinsLeft] = useState(0);
  const [score, setScore] = useState(0);
  const [status, setStatus] = useState<'playing' | 'won' | 'dead'>('playing');

  const stateRef = useRef({
    px: 1,
    py: 1,
    coins: new Set<string>(),
    bots: [] as { x: number; y: number; dx: number }[],
    score: 0,
    startTime: Date.now(),
    status: 'playing' as 'playing' | 'won' | 'dead',
  });

  const initGame = (useSaved = false) => {
    let sx = 1;
    let sy = 1;
    const coins = new Set<string>();
    const bots: { x: number; y: number; dx: number }[] = [];

    for (let r = 0; r < mapData.rows; r++) {
      for (let c = 0; c < mapData.cols; c++) {
        const tile = mapData.grid[r]?.[c] ?? 0;
        if (tile === 2) {
          sx = c;
          sy = r;
        } else if (tile === 4) {
          coins.add(`${c},${r}`);
        } else if (tile === 6) {
          bots.push({ x: c, y: r, dx: 1 });
        }
      }
    }

    const canRestore = Boolean(
      useSaved &&
        savedCheckpoint &&
        typeof savedCheckpoint.px === 'number' &&
        typeof savedCheckpoint.py === 'number' &&
        Array.isArray(savedCheckpoint.coins)
    );

    const restoredCoins = canRestore ? new Set<string>(savedCheckpoint.coins) : coins;
    const restoredScore = canRestore ? Number(savedCheckpoint.score || 0) : 0;

    stateRef.current = {
      px: canRestore ? savedCheckpoint.px : sx,
      py: canRestore ? savedCheckpoint.py : sy,
      coins: restoredCoins,
      bots,
      score: restoredScore,
      startTime: Date.now(),
      status: 'playing',
    };
    setCoinsLeft(restoredCoins.size);
    setScore(restoredScore);
    setStatus('playing');
    if (!useSaved) onSaveCheckpoint?.(null, '');
  };

  useEffect(() => {
    initGame(true);
  }, [mapData]);

  const movePlayer = (dx: number, dy: number) => {
    const st = stateRef.current;
    if (st.status !== 'playing') return;
    const nx = st.px + dx;
    const ny = st.py + dy;
    if (nx < 0 || nx >= mapData.cols || ny < 0 || ny >= mapData.rows) return;
    const tile = mapData.grid[ny]?.[nx] ?? 0;
    if (tile === 1) return;

    triggerHaptic('light');
    sfx.move();
    st.px = nx;
    st.py = ny;

    if (tile === 5 || st.bots.some((b) => b.x === nx && b.y === ny)) {
      st.status = 'dead';
      setStatus('dead');
      triggerHaptic('medium');
      sfx.lose();
      return;
    }

    const coinKey = `${nx},${ny}`;
    if (st.coins.has(coinKey)) {
      st.coins.delete(coinKey);
      st.score += 100;
      sfx.eat();
      setCoinsLeft(st.coins.size);
      setScore(st.score);
      onLiveScore?.(st.score);
      onSaveCheckpoint?.(
        { px: st.px, py: st.py, coins: [...st.coins], score: st.score },
        `Còn ${st.coins.size} xu vàng • ${st.score} đ`,
        { score: st.score }
      );
    }

    if (tile === 3 && st.coins.size === 0) {
      const elapsedSec = Math.max(1, Math.floor((Date.now() - st.startTime) / 1000));
      const bonus = Math.max(100, 600 - elapsedSec * 12);
      st.score += bonus;
      st.status = 'won';
      setScore(st.score);
      setStatus('won');
      triggerHaptic('medium');
      sfx.win();
      onLiveScore?.(st.score);
      onSaveCheckpoint?.(null, '', { completed: true, score: st.score });
      onSubmitScore?.(st.score);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        movePlayer(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        movePlayer(0, 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        movePlayer(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        movePlayer(1, 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mapData]);

  // Bot movement timer
  useEffect(() => {
    const botTimer = setInterval(() => {
      const st = stateRef.current;
      if (st.status !== 'playing') return;
      for (const b of st.bots) {
        const nx = b.x + b.dx;
        const tile = mapData.grid[b.y]?.[nx] ?? 1;
        if (nx < 0 || nx >= mapData.cols || tile === 1 || tile === 5) {
          b.dx *= -1;
        } else {
          b.x = nx;
        }
        if (b.x === st.px && b.y === st.py) {
          st.status = 'dead';
          setStatus('dead');
          triggerHaptic('medium');
          sfx.lose();
        }
      }
    }, 420);
    return () => clearInterval(botTimer);
  }, [mapData]);

  // 3D WebGL Dungeon Scene
  useEffect(() => {
    if (viewMode !== '3d' || webglFailed) return;
    const container = mount3DRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: false });
    } catch {
      setWebglFailed(true);
      setViewMode('2d');
      return;
    }

    const theme = THEMES[mapData.theme || 'cyber'] || THEMES.cyber;
    const w = container.clientWidth || 420;
    const h = container.clientHeight || 310;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(theme.bg, 0.032);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    camera.position.set(0, 12.2, 11.2);
    camera.lookAt(0, 0, 0.6);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.78));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(8, 18, 10);
    scene.add(sun);

    const toW = (c: number, r: number) => ({
      x: c - mapData.cols / 2 + 0.5,
      z: r - mapData.rows / 2 + 0.5,
    });

    // Shared geometries & materials
    const floorGeo = new THREE.BoxGeometry(mapData.cols, 0.3, mapData.rows);
    const floorMat = new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 0.7, metalness: 0.25 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.18;
    scene.add(floor);

    const wallGeo = new THREE.BoxGeometry(0.96, 1.05, 0.96);
    const wallMat = new THREE.MeshStandardMaterial({
      color: theme.wallFill,
      roughness: 0.45,
      metalness: 0.5,
    });
    const wallEdgeGeo = new THREE.EdgesGeometry(wallGeo);
    const wallEdgeMat = new THREE.LineBasicMaterial({ color: theme.wallEdge });

    const lavaGeo = new THREE.BoxGeometry(0.92, 0.12, 0.92);
    const lavaMat = new THREE.MeshStandardMaterial({
      color: theme.lava,
      emissive: theme.lava,
      emissiveIntensity: 0.85,
    });

    const coinGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.1, 16);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.8,
      metalness: 0.8,
      roughness: 0.2,
    });

    const botGeo = new THREE.BoxGeometry(0.68, 0.68, 0.68);
    const botMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.7,
    });

    const portalRingGeo1 = new THREE.TorusGeometry(0.42, 0.08, 12, 24);
    const portalRingGeo2 = new THREE.TorusGeometry(0.28, 0.05, 10, 20);
    const portalMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      emissive: 0x334155,
      emissiveIntensity: 0.5,
    });

    const lavaMeshes: THREE.Mesh[] = [];
    const coinMeshes = new Map<string, THREE.Mesh>();
    let portalGroup: THREE.Group | null = null;
    let portalRing1: THREE.Mesh | null = null;
    let portalRing2: THREE.Mesh | null = null;

    for (let r = 0; r < mapData.rows; r++) {
      for (let c = 0; c < mapData.cols; c++) {
        const tile = mapData.grid[r]?.[c] ?? 0;
        const { x, z } = toW(c, r);
        if (tile === 1) {
          const wMesh = new THREE.Mesh(wallGeo, wallMat);
          wMesh.position.set(x, 0.5, z);
          wMesh.add(new THREE.LineSegments(wallEdgeGeo, wallEdgeMat));
          scene.add(wMesh);
        } else if (tile === 5) {
          const lMesh = new THREE.Mesh(lavaGeo, lavaMat);
          lMesh.position.set(x, 0.02, z);
          scene.add(lMesh);
          lavaMeshes.push(lMesh);
        } else if (tile === 4) {
          const cMesh = new THREE.Mesh(coinGeo, coinMat);
          cMesh.rotation.z = Math.PI / 2;
          cMesh.position.set(x, 0.45, z);
          scene.add(cMesh);
          coinMeshes.set(`${c},${r}`, cMesh);
        } else if (tile === 3) {
          portalGroup = new THREE.Group();
          portalGroup.position.set(x, 0.55, z);
          portalRing1 = new THREE.Mesh(portalRingGeo1, portalMat);
          portalRing2 = new THREE.Mesh(portalRingGeo2, portalMat);
          portalGroup.add(portalRing1, portalRing2);
          scene.add(portalGroup);
        }
      }
    }

    // Player hero sphere + dynamic light
    const heroGeo = new THREE.SphereGeometry(0.36, 16, 16);
    const heroMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00b4d8,
      emissiveIntensity: 0.9,
      metalness: 0.4,
      roughness: 0.2,
    });
    const hero = new THREE.Mesh(heroGeo, heroMat);
    const heroLight = new THREE.PointLight(0x00f0ff, 6, 6);
    hero.add(heroLight);
    scene.add(hero);

    const botMeshes: THREE.Mesh[] = stateRef.current.bots.map((b) => {
      const m = new THREE.Mesh(botGeo, botMat);
      const { x, z } = toW(b.x, b.y);
      m.position.set(x, 0.45, z);
      scene.add(m);
      return m;
    });

    const initHeroPos = toW(stateRef.current.px, stateRef.current.py);
    hero.position.set(initHeroPos.x, 0.42, initHeroPos.z);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 420;
      const nh = container.clientHeight || 310;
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
      const st = stateRef.current;

      // Sync hero smoothly
      const target = toW(st.px, st.py);
      hero.position.x += (target.x - hero.position.x) * 0.25;
      hero.position.z += (target.z - hero.position.z) * 0.25;
      hero.position.y = 0.42 + Math.sin(t * 5) * 0.05;

      // Gentle follow camera
      camera.position.x += (hero.position.x * 0.35 - camera.position.x) * 0.06;
      camera.lookAt(hero.position.x * 0.25, 0, hero.position.z * 0.2 + 0.4);

      // Sync coins
      for (const [key, mesh] of coinMeshes.entries()) {
        mesh.visible = st.coins.has(key);
        if (mesh.visible) {
          mesh.rotation.y = t * 3;
          mesh.position.y = 0.46 + Math.sin(t * 4 + mesh.position.x) * 0.1;
        }
      }

      // Sync bots
      st.bots.forEach((b, i) => {
        const bm = botMeshes[i];
        if (!bm) return;
        const bp = toW(b.x, b.y);
        bm.position.x += (bp.x - bm.position.x) * 0.2;
        bm.position.z += (bp.z - bm.position.z) * 0.2;
        bm.position.y = 0.46 + Math.sin(t * 6 + i) * 0.08;
        bm.rotation.y = t * 2;
      });

      // Lava pulse
      lavaMat.emissiveIntensity = 0.7 + Math.sin(t * 5) * 0.3;

      // Portal swirl
      if (portalGroup && portalRing1 && portalRing2) {
        const unlocked = st.coins.size === 0;
        portalMat.color.setHex(unlocked ? theme.portal : 0x64748b);
        portalMat.emissive.setHex(unlocked ? theme.portal : 0x334155);
        portalMat.emissiveIntensity = unlocked ? 1.1 : 0.3;
        portalRing1.rotation.y = t * (unlocked ? 3.5 : 0.7);
        portalRing2.rotation.x = t * (unlocked ? 4.2 : 0.8);
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      floorGeo.dispose();
      floorMat.dispose();
      wallGeo.dispose();
      wallMat.dispose();
      wallEdgeGeo.dispose();
      wallEdgeMat.dispose();
      lavaGeo.dispose();
      lavaMat.dispose();
      coinGeo.dispose();
      coinMat.dispose();
      botGeo.dispose();
      botMat.dispose();
      portalRingGeo1.dispose();
      portalRingGeo2.dispose();
      portalMat.dispose();
      heroGeo.dispose();
      heroMat.dispose();
      if (renderer) {
        const ref = renderer;
        try {
          const gl = ref.getContext();
          if (gl) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
          }
        } catch {
          // ignore
        }
        ref.domElement.style.visibility = 'hidden';
        ref.domElement.style.display = 'none';
        ref.domElement.remove();
        window.setTimeout(() => {
          try {
            ref.dispose();
          } catch {
            // ignore
          }
        }, 160);
      }
    };
  }, [viewMode, webglFailed, mapData]);

  // 2D fallback render loop
  useEffect(() => {
    if (viewMode === '3d' && !webglFailed) return;
    let raf = 0;
    const render = () => {
      raf = requestAnimationFrame(render);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const theme = THEMES[mapData.theme || 'cyber'] || THEMES.cyber;
      const cw = canvas.width / mapData.cols;
      const ch = canvas.height / mapData.rows;
      const st = stateRef.current;

      ctx.fillStyle = theme.bgHex;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let r = 0; r < mapData.rows; r++) {
        for (let c = 0; c < mapData.cols; c++) {
          const tile = mapData.grid[r]?.[c] ?? 0;
          const x = c * cw;
          const y = r * ch;
          ctx.fillStyle = theme.floorHex;
          ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
          if (tile === 1) {
            ctx.fillStyle = theme.wallFillHex;
            ctx.strokeStyle = theme.wallHex;
            ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
            ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
          } else if (tile === 5) {
            ctx.fillStyle = theme.lavaHex;
            ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
          } else if (tile === 3) {
            ctx.fillStyle = st.coins.size === 0 ? theme.portalHex : '#475569';
            ctx.beginPath();
            ctx.arc(x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.36, 0, Math.PI * 2);
            ctx.fill();
          }
          if (st.coins.has(`${c},${r}`)) {
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.25, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      for (const b of st.bots) {
        ctx.fillStyle = '#FB7185';
        ctx.fillRect(b.x * cw + 4, b.y * ch + 4, cw - 8, ch - 8);
      }
      ctx.fillStyle = '#00F0FF';
      ctx.beginPath();
      ctx.arc(st.px * cw + cw / 2, st.py * ch + ch / 2, Math.min(cw, ch) * 0.35, 0, Math.PI * 2);
      ctx.fill();
    };
    render();
    return () => cancelAnimationFrame(raf);
  }, [viewMode, webglFailed, mapData]);

  return (
    <div className="flex flex-col h-full w-full items-center justify-between px-3 py-2 gap-2.5">
      <div className="w-full max-w-[480px] glass-panel rounded-2xl px-3 py-2 flex items-center justify-between text-xs font-bold gap-2">
        <span className="hidden sm:inline truncate max-w-[140px] text-white">{title}</span>
        <span className="text-amber-400 whitespace-nowrap">🪙 {coinsLeft}</span>
        <span className="text-cyan-400 font-black whitespace-nowrap">{score} đ</span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Chơi lại từ đầu"
            onClick={() => {
              sfx.click();
              initGame(false);
            }}
            className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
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
      </div>

      <div
        className="relative w-full max-w-[480px] aspect-[15/11] rounded-2xl overflow-hidden border border-cyan-500/40 bg-slate-950 shadow-[0_0_26px_rgba(0,240,255,0.14)] touch-none"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) {
            if (Math.abs(dx) > Math.abs(dy)) movePlayer(dx > 0 ? 1 : -1, 0);
            else movePlayer(0, dy > 0 ? 1 : -1);
          }
          touchStartRef.current = null;
        }}
      >
        {viewMode === '3d' && !webglFailed ? (
          <div ref={mount3DRef} className="w-full h-full bg-[#070B14]" style={{ backgroundColor: '#070B14' }} />
        ) : (
          <canvas ref={canvasRef} width={450} height={330} className="w-full h-full block" />
        )}

        {status !== 'playing' && (
          <div className="absolute inset-0 bg-slate-950/82 backdrop-blur-sm flex flex-col items-center justify-center text-center p-4 gap-2.5">
            <Trophy className={`w-10 h-10 ${status === 'won' ? 'text-amber-400' : 'text-rose-400'}`} />
            <div className="text-xl font-black text-white">
              {status === 'won' ? 'QUA MÀN 3D XUẤT SẮC!' : 'BẠN ĐÃ CHẠM BẪY!'}
            </div>
            <div className="text-sm font-bold text-cyan-300">Điểm: {score}</div>
            <button
              type="button"
              onClick={() => {
                sfx.click();
                initGame(false);
              }}
              className="btn-3d mt-1 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 font-extrabold text-white flex items-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại
            </button>
          </div>
        )}
      </div>

      <div className="text-[11px] text-slate-400 text-center">
        Thu thập hết xu vàng 🪙 để mở cổng dịch chuyển 3D và né bẫy đỏ!
      </div>

      <div className="grid grid-cols-3 gap-2 w-44">
        <div />
        <button
          type="button"
          onPointerDown={() => movePlayer(0, -1)}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowUp className="w-5 h-5 text-cyan-300" />
        </button>
        <div />
        <button
          type="button"
          onPointerDown={() => movePlayer(-1, 0)}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowLeft className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => movePlayer(0, 1)}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowDown className="w-5 h-5 text-cyan-300" />
        </button>
        <button
          type="button"
          onPointerDown={() => movePlayer(1, 0)}
          className="btn-3d touch-btn h-11 rounded-xl bg-slate-800/90 active:bg-cyan-500/30 border border-slate-600 flex items-center justify-center"
        >
          <ArrowRight className="w-5 h-5 text-cyan-300" />
        </button>
      </div>
    </div>
  );
};
