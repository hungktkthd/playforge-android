import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Crossy3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const LANE_DEPTH = 1.4;
const LANE_WIDTH = 9.8;
const MAX_COL = 3;

interface CarData {
  mesh: THREE.Mesh;
  x: number;
  speed: number;
  len: number;
}

interface LaneData {
  row: number;
  type: 'safe' | 'road';
  group: THREE.Group;
  cars: CarData[];
  coinMesh: THREE.Mesh | null;
  coinCol: number;
  coinTaken: boolean;
}

export const Crossy3DGame: React.FC<Crossy3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasSaved = Boolean(!inRoom && savedCheckpoint && Number(savedCheckpoint.score || 0) > 0);

  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score) : 0));
  const [maxRow, setMaxRow] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.maxRow || 0) : 0));
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    maxRow: hasSaved ? Number(savedCheckpoint.maxRow || 0) : 0,
    row: 0,
    col: 0,
    hopT: 1,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
  });

  const moveFnRef = useRef<(dr: number, dc: number) => void>(() => {});
  const resetFnRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const startOrResume = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
    renderOnceRef.current();
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (!st.started || st.over || inRoom) return;
    sfx.click();
    const next = !st.paused;
    st.paused = next;
    setPaused(next);
    if (next) {
      onSaveCheckpoint?.(
        { score: st.score, maxRow: st.maxRow },
        `Vượt đường • Hàng ${st.maxRow} • ${st.score} đ`,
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
    const h = container.clientHeight || 520;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x070a18, 0.032);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    const fitCameraOffset = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.72);
      const halfSpan = LANE_WIDTH * 0.45;
      const dist = halfSpan / (Math.tan((46 * Math.PI) / 360) * aspect);
      return Math.max(8.2, Math.min(12.2, dist * 0.95));
    };
    let camZOffset = fitCameraOffset();
    camera.position.set(2.4, 7.6, camZOffset);
    camera.lookAt(0, 0, -2.5);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(5, 14, 8);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 12, 24);
    cyanLight.position.set(-4, 4, 2);
    scene.add(cyanLight);

    // Shared geometries/materials
    const safeGeo = new THREE.BoxGeometry(LANE_WIDTH, 0.35, LANE_DEPTH - 0.06);
    const safeMat = new THREE.MeshStandardMaterial({ color: 0x0f3b2f, emissive: 0x059669, emissiveIntensity: 0.25 });
    const roadGeo = new THREE.BoxGeometry(LANE_WIDTH, 0.35, LANE_DEPTH - 0.06);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 });
    const carGeo = new THREE.BoxGeometry(1.45, 0.62, 0.85);
    const carMats = [
      new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.65 }),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.6 }),
      new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.65 }),
    ];
    const coinGeo = new THREE.OctahedronGeometry(0.32, 0);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      metalness: 0.6,
    });

    // 3D Cyber Hopper Player
    const playerGroup = new THREE.Group();
    const pBodyGeo = new THREE.BoxGeometry(0.72, 0.72, 0.72);
    const pBodyMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.7,
    });
    const pBody = new THREE.Mesh(pBodyGeo, pBodyMat);
    pBody.position.y = 0.54;
    const pVisorGeo = new THREE.BoxGeometry(0.56, 0.18, 0.2);
    const pVisorMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    const pVisor = new THREE.Mesh(pVisorGeo, pVisorMat);
    pVisor.position.set(0, 0.66, -0.32);
    playerGroup.add(pBody, pVisor);
    scene.add(playerGroup);

    const lanes: LaneData[] = [];
    let highestGenerated = -1;

    const buildLane = (row: number) => {
      const group = new THREE.Group();
      const z = -row * LANE_DEPTH;
      group.position.set(0, 0, z);
      const isRoad = row >= 2 && Math.random() < 0.68;

      const deck = new THREE.Mesh(isRoad ? roadGeo : safeGeo, isRoad ? roadMat : safeMat);
      deck.position.y = -0.175;
      group.add(deck);

      const cars: CarData[] = [];
      if (isRoad) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const speed = dir * (2.2 + Math.min(2.8, row * 0.04) + Math.random() * 1.1);
        const count = row > 10 && Math.random() < 0.45 ? 2 : 1;
        const mat = carMats[Math.floor(Math.random() * carMats.length)];
        for (let i = 0; i < count; i++) {
          const mesh = new THREE.Mesh(carGeo, mat);
          const startX = -LANE_WIDTH / 2 + 1.5 + i * (LANE_WIDTH / count) + Math.random() * 1.4;
          mesh.position.set(startX, 0.31, 0);
          group.add(mesh);
          cars.push({ mesh, x: startX, speed, len: 1.45 });
        }
      }

      let coinMesh: THREE.Mesh | null = null;
      let coinCol = 0;
      if (row >= 1 && Math.random() < 0.35) {
        coinCol = Math.floor(Math.random() * (MAX_COL * 2 + 1)) - MAX_COL;
        coinMesh = new THREE.Mesh(coinGeo, coinMat);
        coinMesh.position.set(coinCol * 1.25, 0.52, 0);
        group.add(coinMesh);
      }

      scene.add(group);
      lanes.push({
        row,
        type: isRoad ? 'road' : 'safe',
        group,
        cars,
        coinMesh,
        coinCol,
        coinTaken: false,
      });
      highestGenerated = Math.max(highestGenerated, row);
    };

    const ensureLanes = (centerRow: number) => {
      while (highestGenerated < centerRow + 12) {
        buildLane(highestGenerated + 1);
      }
      for (let i = lanes.length - 1; i >= 0; i--) {
        if (lanes[i].row < centerRow - 4) {
          scene.remove(lanes[i].group);
          lanes.splice(i, 1);
        }
      }
    };

    const flash = (msg: string) => {
      setBanner(msg);
      setTimeout(() => setBanner(null), 800);
    };

    const finishGame = () => {
      const st = stateRef.current;
      if (st.over) return;
      st.over = true;
      setGameOver(true);
      sfx.explode();
      triggerHaptic('medium');
      onSaveCheckpoint?.(null, '', { score: st.score });
      if (st.score > 0) onSubmitScore?.(st.score);
    };

    for (let r = 0; r <= 12; r++) buildLane(r);

    const doMove = (dr: number, dc: number) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      const nextRow = Math.max(0, st.row + dr);
      const nextCol = Math.max(-MAX_COL, Math.min(MAX_COL, st.col + dc));
      if (nextRow === st.row && nextCol === st.col) return;

      st.row = nextRow;
      st.col = nextCol;
      st.hopT = 0;
      sfx.move();
      triggerHaptic('light');
      ensureLanes(st.row);

      if (st.row > st.maxRow) {
        st.maxRow = st.row;
        st.score += 15;
        setMaxRow(st.maxRow);
        setScore(st.score);
        onLiveScore?.(st.score);
        if (st.maxRow % 3 === 0) {
          onSaveCheckpoint?.(
            { score: st.score, maxRow: st.maxRow },
            `Vượt đường • Hàng ${st.maxRow} • ${st.score} đ`,
            { score: st.score }
          );
        }
      }

      const lane = lanes.find((l) => l.row === st.row);
      if (lane && lane.coinMesh && !lane.coinTaken && lane.coinCol === st.col) {
        lane.coinTaken = true;
        lane.coinMesh.visible = false;
        st.score += 40;
        setScore(st.score);
        onLiveScore?.(st.score);
        sfx.score();
        flash('🪙 +40đ!');
      }
    };

    moveFnRef.current = doMove;
    renderOnceRef.current = () => {
      renderer?.render(scene, camera);
    };
    resetFnRef.current = () => {
      sfx.click();
      while (lanes.length > 0) {
        scene.remove(lanes[0].group);
        lanes.shift();
      }
      highestGenerated = -1;
      for (let r = 0; r <= 12; r++) buildLane(r);
      stateRef.current = {
        score: 0,
        maxRow: 0,
        row: 0,
        col: 0,
        hopT: 1,
        started: true,
        paused: false,
        over: false,
      };
      playerGroup.position.set(0, 0, 0);
      setScore(0);
      setMaxRow(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

    let touchX: number | null = null;
    let touchY: number | null = null;
    const onPointerDown = (e: PointerEvent) => {
      touchX = e.clientX;
      touchY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (touchX === null || touchY === null) return;
      const dx = e.clientX - touchX;
      const dy = e.clientY - touchY;
      touchX = null;
      touchY = null;
      if (Math.hypot(dx, dy) < 18) {
        doMove(1, 0);
      } else if (Math.abs(dx) > Math.abs(dy)) {
        doMove(0, dx > 0 ? 1 : -1);
      } else {
        doMove(dy < 0 ? 1 : -1, 0);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w') doMove(1, 0);
      else if (e.key === 'ArrowDown' || e.key === 's') doMove(-1, 0);
      else if (e.key === 'ArrowLeft' || e.key === 'a') doMove(0, -1);
      else if (e.key === 'ArrowRight' || e.key === 'd') doMove(0, 1);
    };
    window.addEventListener('keydown', onKeyDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      camZOffset = fitCameraOffset();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let lastTs = performance.now();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const st = stateRef.current;

      const targetX = st.col * 1.25;
      const targetZ = -st.row * LANE_DEPTH;
      playerGroup.position.x += (targetX - playerGroup.position.x) * Math.min(1, dt * 18);
      playerGroup.position.z += (targetZ - playerGroup.position.z) * Math.min(1, dt * 18);
      if (st.hopT < 1) {
        st.hopT = Math.min(1, st.hopT + dt * 7);
        playerGroup.position.y = Math.sin(st.hopT * Math.PI) * 0.55;
      } else {
        playerGroup.position.y = 0;
      }

      // Smooth camera track
      const desiredCamZ = targetZ + camZOffset;
      camera.position.z += (desiredCamZ - camera.position.z) * Math.min(1, dt * 7);
      camera.position.x += (playerGroup.position.x * 0.35 + 1.8 - camera.position.x) * Math.min(1, dt * 5);
      camera.lookAt(playerGroup.position.x * 0.25, 0, targetZ - 2.2);

      if (!st.paused && !st.over) {
        for (const l of lanes) {
          if (l.coinMesh && !l.coinTaken) l.coinMesh.rotation.y += dt * 3;
          for (const car of l.cars) {
            car.x += car.speed * dt;
            const halfWrap = LANE_WIDTH / 2 + 1.2;
            if (car.speed > 0 && car.x > halfWrap) car.x = -halfWrap;
            else if (car.speed < 0 && car.x < -halfWrap) car.x = halfWrap;
            car.mesh.position.x = car.x;

            if (
              st.started &&
              l.row === st.row &&
              Math.abs(car.x - playerGroup.position.x) < car.len * 0.48 + 0.28
            ) {
              finishGame();
            }
          }
        }
      }

      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      while (lanes.length > 0) {
        scene.remove(lanes[0].group);
        lanes.shift();
      }
      safeGeo.dispose();
      safeMat.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      carGeo.dispose();
      carMats.forEach((m) => m.dispose());
      coinGeo.dispose();
      coinMat.dispose();
      pBodyGeo.dispose();
      pBodyMat.dispose();
      pVisorGeo.dispose();
      pVisorMat.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#070A18] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-emerald-300">
          🐸 {score} đ
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
            Hàng: {maxRow}
          </div>
          {!inRoom && started && !gameOver && (
            <button
              type="button"
              onClick={togglePause}
              className="pointer-events-auto glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white flex items-center gap-1"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              {paused ? 'Tiếp' : 'Tạm dừng'}
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/60 text-sm font-black text-amber-300 whitespace-nowrap">
          {banner}
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#070A18] touch-none" style={{ backgroundColor: '#070A18' }} />

      {/* 4-Way Mobile D-Pad */}
      <div className="relative z-10 grid grid-cols-4 gap-2 p-2.5 bg-slate-950/92 border-t border-emerald-500/25">
        <button
          type="button"
          aria-label="Sang trái"
          onClick={() => moveFnRef.current(0, -1)}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-black text-xs flex items-center justify-center"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => moveFnRef.current(1, 0)}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
        >
          <ArrowUp className="w-4 h-4" /> Tiến
        </button>
        <button
          type="button"
          aria-label="Lùi"
          onClick={() => moveFnRef.current(-1, 0)}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-black text-xs flex items-center justify-center"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Sang phải"
          onClick={() => moveFnRef.current(0, 1)}
          className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-black text-xs flex items-center justify-center"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🐸</div>
          <h2 className="text-xl font-black text-white glow-text-3d">VƯỢT ĐƯỜNG 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Vuốt hoặc bấm nút D-Pad để nhảy vượt qua làn xe neon 3D! Ăn xu vàng +40đ, tiến xa nhất có thể!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/88 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-emerald-300">☁️ ĐÃ LƯU VỊ TRÍ</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Hàng {maxRow} • {score} đ
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục chạy
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/86 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">BỊ XE NEON ĐỤNG!</div>
          <div className="text-base font-black text-emerald-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> {score} đ • Hàng {maxRow}
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
