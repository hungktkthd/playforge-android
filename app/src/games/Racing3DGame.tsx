import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Shield, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface Racing3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const LANES = [-2.6, 0, 2.6];

export const Racing3DGame: React.FC<Racing3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const touchXRef = useRef<number | null>(null);

  const hasSaved = Boolean(!inRoom && savedCheckpoint && Number(savedCheckpoint.score || 0) > 0);
  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score) : 0));
  const [shield, setShield] = useState<boolean>(() => (hasSaved ? Boolean(savedCheckpoint.shield) : false));
  const [speedKmh, setSpeedKmh] = useState(140);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom || hasSaved));
  const [paused, setPaused] = useState(hasSaved);
  const [gameOver, setGameOver] = useState(false);

  const stateRef = useRef({
    lane: 1,
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    speed: hasSaved ? Number(savedCheckpoint.speed || 0.42) : 0.42,
    shield: hasSaved ? Boolean(savedCheckpoint.shield) : false,
    boostFrames: 0,
    started: Boolean(inRoom || hasSaved),
    paused: hasSaved,
    over: false,
  });

  const startRace = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
  };

  const shiftLane = (delta: number) => {
    const st = stateRef.current;
    if (st.over || st.paused) return;
    const next = Math.max(0, Math.min(2, st.lane + delta));
    if (next !== st.lane) {
      st.lane = next;
      triggerHaptic('light');
      sfx.move();
    }
  };

  const togglePause = () => {
    if (stateRef.current.over || inRoom) return;
    sfx.click();
    const next = !stateRef.current.paused;
    stateRef.current.paused = next;
    setPaused(next);
    if (next) {
      const st = stateRef.current;
      onSaveCheckpoint?.(
        { score: st.score, speed: st.speed, shield: st.shield },
        `Đang đua • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  const resetFnRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') shiftLane(-1);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') shiftLane(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x050814, 1);
    renderer.domElement.style.backgroundColor = '#050814';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050814, 0.022);

    const camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 130);
    camera.position.set(0, 4.4, 8.2);
    camera.lookAt(0, 1.0, -14);

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.85));
    const topLight = new THREE.DirectionalLight(0x00f0ff, 1.4);
    topLight.position.set(0, 16, 6);
    scene.add(topLight);
    const backLight = new THREE.PointLight(0xa855f7, 16, 45);
    backLight.position.set(0, 5, -24);
    scene.add(backLight);

    // Road deck
    const roadGeo = new THREE.BoxGeometry(9.6, 0.2, 160);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x0b1224, roughness: 0.55, metalness: 0.35 });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.position.set(0, -0.1, -60);
    scene.add(road);

    // Neon road borders
    const railGeo = new THREE.BoxGeometry(0.18, 0.38, 160);
    const railMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const railL = new THREE.Mesh(railGeo, railMat);
    railL.position.set(-4.6, 0.15, -60);
    const railR = new THREE.Mesh(railGeo, railMat);
    railR.position.set(4.6, 0.15, -60);
    scene.add(railL, railR);

    // Scrolling lane dashes
    const dashGeo = new THREE.BoxGeometry(0.12, 0.04, 2.2);
    const dashMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const dashes: THREE.Mesh[] = [];
    for (let z = 6; z > -100; z -= 6.5) {
      const d1 = new THREE.Mesh(dashGeo, dashMat);
      d1.position.set(-1.3, 0.03, z);
      const d2 = new THREE.Mesh(dashGeo, dashMat);
      d2.position.set(1.3, 0.03, z);
      scene.add(d1, d2);
      dashes.push(d1, d2);
    }

    // Tunnel arches
    const archGeo = new THREE.TorusGeometry(5.6, 0.12, 8, 28, Math.PI);
    const archMat = new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.65 });
    const arches: THREE.Mesh[] = [];
    for (let z = -8; z > -104; z -= 16) {
      const a = new THREE.Mesh(archGeo, archMat);
      a.position.set(0, 0, z);
      scene.add(a);
      arches.push(a);
    }

    // Player Supercar
    const playerGroup = new THREE.Group();
    const chassisGeo = new THREE.BoxGeometry(1.55, 0.45, 2.9);
    const chassisMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      metalness: 0.7,
      roughness: 0.2,
    });
    const chassis = new THREE.Mesh(chassisGeo, chassisMat);
    chassis.position.y = 0.45;
    playerGroup.add(chassis);

    const cabinGeo = new THREE.BoxGeometry(1.15, 0.42, 1.4);
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.1 });
    const cabin = new THREE.Mesh(cabinGeo, cabinMat);
    cabin.position.set(0, 0.82, 0.1);
    playerGroup.add(cabin);

    const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
    [
      [-0.82, 0.28, -0.95],
      [0.82, 0.28, -0.95],
      [-0.82, 0.28, 0.95],
      [0.82, 0.28, 0.95],
    ].forEach(([wx, wy, wz]) => {
      const wh = new THREE.Mesh(wheelGeo, wheelMat);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(wx, wy, wz);
      playerGroup.add(wh);
    });

    const tailGeo = new THREE.BoxGeometry(0.42, 0.12, 0.08);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const tl = new THREE.Mesh(tailGeo, tailMat);
    tl.position.set(-0.48, 0.48, 1.48);
    const tr = new THREE.Mesh(tailGeo, tailMat);
    tr.position.set(0.48, 0.48, 1.48);
    playerGroup.add(tl, tr);

    const shieldBubbleGeo = new THREE.SphereGeometry(1.75, 16, 16);
    const shieldBubbleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.38,
    });
    const shieldBubble = new THREE.Mesh(shieldBubbleGeo, shieldBubbleMat);
    shieldBubble.position.y = 0.6;
    shieldBubble.visible = stateRef.current.shield;
    playerGroup.add(shieldBubble);

    const carLight = new THREE.PointLight(0x00f0ff, 8, 9);
    carLight.position.set(0, 0.2, 0.8);
    playerGroup.add(carLight);

    playerGroup.position.set(LANES[1], 0, 2.2);
    scene.add(playerGroup);

    // Dynamic obstacle / pickup pool
    const enemyBodyGeo = new THREE.BoxGeometry(1.55, 0.65, 2.8);
    const enemyMatRed = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.55 });
    const enemyMatAmb = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.5 });
    const nitroGeo = new THREE.OctahedronGeometry(0.55, 0);
    const nitroMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.9 });
    const shieldOrbGeo = new THREE.IcosahedronGeometry(0.52, 0);
    const shieldOrbMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 });

    interface SpawnEntity {
      kind: 'car' | 'nitro' | 'shield';
      lane: number;
      mesh: THREE.Object3D;
    }
    const entities: SpawnEntity[] = [];

    const clearEntities = () => {
      for (const e of entities) scene.remove(e.mesh);
      entities.length = 0;
    };

    resetFnRef.current = () => {
      sfx.click();
      clearEntities();
      stateRef.current = {
        lane: 1,
        score: 0,
        speed: 0.42,
        shield: false,
        boostFrames: 0,
        started: true,
        paused: false,
        over: false,
      };
      shieldBubble.visible = false;
      playerGroup.position.x = LANES[1];
      setScore(0);
      setShield(false);
      setSpeedKmh(140);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

    const spawnRow = () => {
      const freeLane = Math.floor(Math.random() * 3);
      const carCount = Math.random() < 0.48 ? 2 : 1;
      const used = new Set<number>();

      for (let i = 0; i < carCount; i++) {
        let lane = Math.floor(Math.random() * 3);
        while (lane === freeLane || used.has(lane)) lane = (lane + 1) % 3;
        used.add(lane);
        const car = new THREE.Mesh(enemyBodyGeo, i === 0 ? enemyMatRed : enemyMatAmb);
        car.position.set(LANES[lane], 0.45, -88);
        scene.add(car);
        entities.push({ kind: 'car', lane, mesh: car });
      }

      if (Math.random() < 0.55) {
        const roll = Math.random();
        const isShield = roll < 0.22 && !stateRef.current.shield;
        const orb = new THREE.Mesh(
          isShield ? shieldOrbGeo : nitroGeo,
          isShield ? shieldOrbMat : nitroMat
        );
        orb.position.set(LANES[freeLane], 0.85, -88);
        scene.add(orb);
        entities.push({ kind: isShield ? 'shield' : 'nitro', lane: freeLane, mesh: orb });
      }
    };

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let tick = 0;
    let distSinceSpawn = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const st = stateRef.current;

      if (st.started && !st.paused && !st.over) {
        tick++;
        const effSpeed = st.speed + (st.boostFrames > 0 ? 0.22 : 0);
        if (st.boostFrames > 0) st.boostFrames--;

        // Smooth lane glide + bank tilt
        const tx = LANES[st.lane];
        const dx = tx - playerGroup.position.x;
        playerGroup.position.x += dx * 0.2;
        playerGroup.rotation.z = -dx * 0.14;
        shieldBubble.visible = st.shield;
        shieldBubble.rotation.y += 0.03;

        // Scroll road elements
        const dzMove = effSpeed * 1.65;
        for (const d of dashes) {
          d.position.z += dzMove;
          if (d.position.z > 10) d.position.z -= 104;
        }
        for (const a of arches) {
          a.position.z += dzMove;
          if (a.position.z > 10) a.position.z -= 96;
        }

        // Distance-based spawning guarantees fair reaction gap at all speeds
        distSinceSpawn += dzMove;
        if (distSinceSpawn >= 24) {
          distSinceSpawn = 0;
          spawnRow();
        }

        if (tick % 6 === 0) {
          st.score += 2 + (st.boostFrames > 0 ? 3 : 0);
          st.speed = Math.min(0.95, 0.42 + st.score * 0.00038);
          setScore(st.score);
          setSpeedKmh(Math.round(140 + (effSpeed - 0.42) * 320));
          onLiveScore?.(st.score);
        }

        for (let i = entities.length - 1; i >= 0; i--) {
          const e = entities[i];
          e.mesh.position.z += effSpeed * 1.65;
          if (e.kind !== 'car') e.mesh.rotation.y += 0.06;

          const dz = Math.abs(e.mesh.position.z - playerGroup.position.z);
          const dxHit = Math.abs(e.mesh.position.x - playerGroup.position.x);

          if (dz < 2.2 && dxHit < 1.35) {
            if (e.kind === 'nitro') {
              st.score += 50;
              st.boostFrames = 70;
              setScore(st.score);
              sfx.score();
              onLiveScore?.(st.score);
              scene.remove(e.mesh);
              entities.splice(i, 1);
              continue;
            }
            if (e.kind === 'shield') {
              st.shield = true;
              setShield(true);
              sfx.eat();
              scene.remove(e.mesh);
              entities.splice(i, 1);
              continue;
            }
            // Car collision
            if (st.shield) {
              st.shield = false;
              setShield(false);
              sfx.explode();
              triggerHaptic('medium');
              scene.remove(e.mesh);
              entities.splice(i, 1);
              continue;
            }
            st.over = true;
            setGameOver(true);
            sfx.explode();
            triggerHaptic('medium');
            onSaveCheckpoint?.(null, '', { score: st.score });
            if (st.score > 0) onSubmitScore?.(st.score);
            break;
          }

          if (e.mesh.position.z > 14) {
            scene.remove(e.mesh);
            entities.splice(i, 1);
          }
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      clearEntities();
      roadGeo.dispose();
      roadMat.dispose();
      railGeo.dispose();
      railMat.dispose();
      dashGeo.dispose();
      dashMat.dispose();
      archGeo.dispose();
      archMat.dispose();
      chassisGeo.dispose();
      chassisMat.dispose();
      cabinGeo.dispose();
      cabinMat.dispose();
      wheelGeo.dispose();
      wheelMat.dispose();
      tailGeo.dispose();
      tailMat.dispose();
      shieldBubbleGeo.dispose();
      shieldBubbleMat.dispose();
      enemyBodyGeo.dispose();
      enemyMatRed.dispose();
      enemyMatAmb.dispose();
      nitroGeo.dispose();
      nitroMat.dispose();
      shieldOrbGeo.dispose();
      shieldOrbMat.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#050814]">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🏎️ {score} đ
        </div>
        <div className="flex items-center gap-1.5">
          {shield && (
            <span className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-sky-300 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> KHIÊN
            </span>
          )}
          <span className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-amber-300">
            {speedKmh} km/h
          </span>
          {!inRoom && !gameOver && (
            <button
              type="button"
              onClick={togglePause}
              className="pointer-events-auto glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white flex items-center gap-1"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? 'Tiếp' : 'Tạm dừng'}
            </button>
          )}
        </div>
      </div>

      {/* 3D Viewport */}
      <div
        ref={mountRef}
        className="flex-1 w-full relative overflow-hidden touch-none bg-[#050814]"
        onTouchStart={(e) => {
          touchXRef.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchXRef.current === null) return;
          const dx = e.changedTouches[0].clientX - touchXRef.current;
          if (Math.abs(dx) > 26) shiftLane(dx > 0 ? 1 : -1);
          touchXRef.current = null;
        }}
      />

      {/* Touch Steer Controls */}
      <div className="grid grid-cols-2 gap-3 p-3 bg-slate-950/90 border-t border-cyan-500/20">
        <button
          type="button"
          onPointerDown={() => shiftLane(-1)}
          className="btn-3d touch-btn py-4 rounded-2xl bg-slate-800/90 border border-cyan-500/40 text-cyan-300 font-black text-sm flex items-center justify-center gap-1"
        >
          <ChevronLeft className="w-6 h-6" /> TRÁI
        </button>
        <button
          type="button"
          onPointerDown={() => shiftLane(1)}
          className="btn-3d touch-btn py-4 rounded-2xl bg-slate-800/90 border border-cyan-500/40 text-cyan-300 font-black text-sm flex items-center justify-center gap-1"
        >
          PHẢI <ChevronRight className="w-6 h-6" />
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/72 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🏎️</div>
          <h2 className="text-xl font-black text-white glow-text-3d">ĐUA XE NEON 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Vuốt màn hình hoặc bấm TRÁI / PHẢI để né xe cản, gom Nitro vàng ⚡ (+50đ) & Khiên xanh 🛡️!
          </p>
          <button
            type="button"
            onClick={startRace}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU ĐUA
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU ĐƯỜNG ĐUA</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Điểm hiện tại: {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Đua tiếp ngay
          </button>
        </div>
      )}

      {/* Game Over Overlay */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">VA CHẠM!</div>
          <div className="text-base font-black text-cyan-300">Tổng điểm: {score} đ</div>
          <p className="text-xs text-emerald-400">Đã lưu kỷ lục vào bảng xếp hạng Online!</p>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Đua lại
          </button>
        </div>
      )}
    </div>
  );
};
