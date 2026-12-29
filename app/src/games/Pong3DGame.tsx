import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface Pong3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const TABLE_W = 8.4;
const TABLE_L = 13.0;
const PADDLE_W = 2.0;

export const Pong3DGame: React.FC<Pong3DGameProps> = ({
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
  const [lives, setLives] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.lives || 3) : 3));
  const [rally, setRally] = useState<number>(0);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState<boolean>(false);
  const [goalBanner, setGoalBanner] = useState<string | null>(null);

  const stateRef = useRef({
    targetX: 0,
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    lives: hasSaved ? Number(savedCheckpoint.lives || 3) : 3,
    rally: 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
  });

  const startOrResume = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (st.over || !st.started || inRoom) return;
    sfx.click();
    const next = !st.paused;
    st.paused = next;
    setPaused(next);
    if (next) {
      onSaveCheckpoint?.(
        { score: st.score, lives: st.lives },
        `Bóng Bàn • ${st.score} đ (${st.lives}❤️)`,
        { score: st.score }
      );
    }
  };

  const nudgePaddle = (dx: number) => {
    const limit = TABLE_W / 2 - PADDLE_W / 2 - 0.15;
    stateRef.current.targetX = Math.max(-limit, Math.min(limit, stateRef.current.targetX + dx));
  };

  const resetRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') nudgePaddle(-0.9);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') nudgePaddle(0.9);
      else if (e.code === 'Space' && !stateRef.current.started) {
        e.preventDefault();
        startOrResume();
      }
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
    const h = container.clientHeight || 500;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x050914, 1);
    renderer.domElement.style.backgroundColor = '#050914';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050914, 0.022);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    const baseCamPos = new THREE.Vector3(0, 10.6, 12.2);
    camera.position.copy(baseCamPos);
    camera.lookAt(0, 0, -0.4);

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.78));
    const keyCyan = new THREE.PointLight(0x00f0ff, 14, 24);
    keyCyan.position.set(0, 5, 5.5);
    scene.add(keyCyan);
    const keyMag = new THREE.PointLight(0xe879f9, 14, 24);
    keyMag.position.set(0, 5, -5.5);
    scene.add(keyMag);

    // Table surface
    const tableGeo = new THREE.BoxGeometry(TABLE_W, 0.4, TABLE_L);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x0b1329,
      metalness: 0.45,
      roughness: 0.35,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.22;
    scene.add(table);

    // Side rails
    const railGeo = new THREE.BoxGeometry(0.24, 0.55, TABLE_L + 0.3);
    const railMatL = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x0891b2, emissiveIntensity: 0.85 });
    const railMatR = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7c3aed, emissiveIntensity: 0.85 });
    const railL = new THREE.Mesh(railGeo, railMatL);
    railL.position.set(-TABLE_W / 2 - 0.12, 0.18, 0);
    const railR = new THREE.Mesh(railGeo, railMatR);
    railR.position.set(TABLE_W / 2 + 0.12, 0.18, 0);
    scene.add(railL, railR);

    // Center divider & circle
    const midLineGeo = new THREE.BoxGeometry(TABLE_W - 0.2, 0.03, 0.1);
    const midLineMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
    const midLine = new THREE.Mesh(midLineGeo, midLineMat);
    midLine.position.y = 0.01;
    scene.add(midLine);

    const midRingGeo = new THREE.RingGeometry(1.1, 1.24, 32);
    const midRing = new THREE.Mesh(midRingGeo, midLineMat);
    midRing.rotation.x = -Math.PI / 2;
    midRing.position.y = 0.012;
    scene.add(midRing);

    // Paddles
    const padGeo = new THREE.BoxGeometry(PADDLE_W, 0.45, 0.48);
    const pMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x00b4d8, emissiveIntensity: 0.85, metalness: 0.5, roughness: 0.2 });
    const aiMat = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xc026d3, emissiveIntensity: 0.85, metalness: 0.5, roughness: 0.2 });

    const playerPad = new THREE.Mesh(padGeo, pMat);
    playerPad.position.set(0, 0.24, TABLE_L / 2 - 0.8);
    const aiPad = new THREE.Mesh(padGeo, aiMat);
    aiPad.position.set(0, 0.24, -TABLE_L / 2 + 0.8);
    scene.add(playerPad, aiPad);

    // Plasma puck
    const puckGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20);
    const puckMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.95,
      metalness: 0.3,
      roughness: 0.2,
    });
    const puck = new THREE.Mesh(puckGeo, puckMat);
    puck.position.set(0, 0.16, 0);
    const puckLight = new THREE.PointLight(0xfacc15, 7, 6);
    puckLight.position.y = 0.35;
    puck.add(puckLight);
    scene.add(puck);

    // Spark particles
    const sparkGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
    const spawnSparks = (x: number, z: number) => {
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(sparkGeo, sparkMat);
        m.position.set(x, 0.24, z);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.26,
          vy: 0.08 + Math.random() * 0.14,
          vz: (Math.random() - 0.5) * 0.26,
          life: 1,
        });
      }
    };

    let pvx = 0.1;
    let pvz = 0.17;
    let shake = 0;

    const resetPuck = (towardPlayer = true) => {
      puck.position.set(0, 0.16, 0);
      pvx = (Math.random() > 0.5 ? 1 : -1) * (0.08 + Math.random() * 0.05);
      pvz = towardPlayer ? 0.16 : -0.16;
      stateRef.current.rally = 0;
      setRally(0);
    };

    const showBanner = (txt: string) => {
      setGoalBanner(txt);
      setTimeout(() => setGoalBanner(null), 950);
    };

    resetRef.current = () => {
      sfx.click();
      stateRef.current = {
        targetX: 0,
        score: 0,
        lives: 3,
        rally: 0,
        started: true,
        paused: false,
        over: false,
      };
      playerPad.position.x = 0;
      aiPad.position.x = 0;
      resetPuck(true);
      setScore(0);
      setLives(3);
      setRally(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const st = stateRef.current;

      if (st.started && !st.paused && !st.over) {
        // Player paddle smooth follow
        playerPad.position.x += (st.targetX - playerPad.position.x) * 0.24;

        // Smart AI opponent scales with score
        const aiSpeed = Math.min(0.165, 0.082 + st.score * 0.00012);
        const aiLimit = TABLE_W / 2 - PADDLE_W / 2 - 0.15;
        const aiTarget = pvz < 0 ? puck.position.x : puck.position.x * 0.25;
        const aiDx = Math.max(-aiSpeed, Math.min(aiSpeed, aiTarget - aiPad.position.x));
        aiPad.position.x = Math.max(-aiLimit, Math.min(aiLimit, aiPad.position.x + aiDx));

        // Move puck
        puck.position.x += pvx;
        puck.position.z += pvz;
        puck.rotation.y += 0.12;

        // Side wall bounce
        const wallX = TABLE_W / 2 - 0.38;
        if (puck.position.x < -wallX) {
          puck.position.x = -wallX;
          pvx = Math.abs(pvx);
          spawnSparks(puck.position.x, puck.position.z);
        } else if (puck.position.x > wallX) {
          puck.position.x = wallX;
          pvx = -Math.abs(pvx);
          spawnSparks(puck.position.x, puck.position.z);
        }

        // Player paddle hit
        if (
          pvz > 0 &&
          puck.position.z >= playerPad.position.z - 0.56 &&
          puck.position.z <= playerPad.position.z + 0.35 &&
          Math.abs(puck.position.x - playerPad.position.x) <= PADDLE_W / 2 + 0.36
        ) {
          const offset = (puck.position.x - playerPad.position.x) / (PADDLE_W / 2);
          const nextSpeed = Math.min(0.32, Math.abs(pvz) + 0.012);
          pvz = -nextSpeed;
          pvx = offset * 0.22;
          puck.position.z = playerPad.position.z - 0.57;
          st.rally += 1;
          st.score += 10;
          setRally(st.rally);
          setScore(st.score);
          onLiveScore?.(st.score);
          sfx.move();
          triggerHaptic('light');
          spawnSparks(puck.position.x, puck.position.z);
        }

        // AI paddle hit
        if (
          pvz < 0 &&
          puck.position.z <= aiPad.position.z + 0.56 &&
          puck.position.z >= aiPad.position.z - 0.35 &&
          Math.abs(puck.position.x - aiPad.position.x) <= PADDLE_W / 2 + 0.36
        ) {
          const offset = (puck.position.x - aiPad.position.x) / (PADDLE_W / 2);
          pvz = Math.min(0.31, Math.abs(pvz) + 0.01);
          pvx = offset * 0.2;
          puck.position.z = aiPad.position.z + 0.57;
          sfx.click();
          spawnSparks(puck.position.x, puck.position.z);
        }

        // Goal against AI!
        if (puck.position.z < -TABLE_L / 2 - 0.4) {
          st.score += 50;
          setScore(st.score);
          onLiveScore?.(st.score);
          sfx.score();
          triggerHaptic('medium');
          shake = 0.28;
          showBanner('🔥 GHI BÀN! +50đ');
          resetPuck(true);
        }

        // Missed by player
        if (puck.position.z > TABLE_L / 2 + 0.4) {
          st.lives -= 1;
          setLives(st.lives);
          sfx.lose();
          triggerHaptic('medium');
          shake = 0.35;
          if (st.lives <= 0) {
            st.over = true;
            setGameOver(true);
            onSaveCheckpoint?.(null, '', { score: st.score });
            if (st.score > 0) onSubmitScore?.(st.score);
          } else {
            showBanner('💔 Mất 1 mạng!');
            resetPuck(false);
          }
        }
      }

      // Camera shake decay
      if (shake > 0.01) {
        camera.position.x = baseCamPos.x + (Math.random() - 0.5) * shake;
        camera.position.y = baseCamPos.y + (Math.random() - 0.5) * shake;
        shake *= 0.85;
      } else {
        camera.position.lerp(baseCamPos, 0.1);
      }
      camera.lookAt(0, 0, -0.4);

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= 0.07;
        if (s.life <= 0) {
          scene.remove(s.mesh);
          sparks.splice(i, 1);
        } else {
          s.mesh.position.x += s.vx;
          s.mesh.position.y += s.vy;
          s.mesh.position.z += s.vz;
          s.mesh.scale.setScalar(s.life);
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sparks.forEach((s) => scene.remove(s.mesh));
      tableGeo.dispose();
      tableMat.dispose();
      railGeo.dispose();
      railMatL.dispose();
      railMatR.dispose();
      midLineGeo.dispose();
      midLineMat.dispose();
      midRingGeo.dispose();
      padGeo.dispose();
      pMat.dispose();
      aiMat.dispose();
      puckGeo.dispose();
      puckMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, []);

  const steerByPointer = (clientX: number) => {
    const el = mountRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const limit = TABLE_W / 2 - PADDLE_W / 2 - 0.15;
    stateRef.current.targetX = Math.max(-limit, Math.min(limit, norm * (TABLE_W / 2)));
  };

  return (
    <div className="relative flex flex-col h-full w-full bg-[#050914]">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🏓 {score} đ {rally >= 2 && <span className="text-amber-300 ml-1">🔥x{rally}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-xs">
            {'❤️'.repeat(Math.max(0, lives)) || '💀'}
          </div>
          {!inRoom && started && !gameOver && (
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

      {goalBanner && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/60 text-sm font-black text-amber-300 glow-text-3d">
          {goalBanner}
        </div>
      )}

      {/* 3D Table */}
      <div
        ref={mountRef}
        className="flex-1 w-full touch-none bg-[#050914]"
        onPointerDown={(e) => steerByPointer(e.clientX)}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === 'touch') steerByPointer(e.clientX);
        }}
      />

      {/* Android Paddle Controls */}
      <div className="grid grid-cols-2 gap-3 p-3 bg-slate-950/90 border-t border-cyan-500/25">
        <button
          type="button"
          onPointerDown={() => nudgePaddle(-1.2)}
          className="btn-3d touch-btn py-3.5 rounded-2xl bg-slate-800/90 border border-cyan-500/40 text-cyan-300 font-black text-sm flex items-center justify-center gap-1"
        >
          <ChevronLeft className="w-5 h-5" /> TRÁI
        </button>
        <button
          type="button"
          onPointerDown={() => nudgePaddle(1.2)}
          className="btn-3d touch-btn py-3.5 rounded-2xl bg-slate-800/90 border border-cyan-500/40 text-cyan-300 font-black text-sm flex items-center justify-center gap-1"
        >
          PHẢI <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🏓</div>
          <h2 className="text-xl font-black text-white glow-text-3d">BÓNG BÀN NEON 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo tay trên mặt bàn hoặc bấm TRÁI/PHẢI để đỡ đĩa plasma. Đỡ trúng +10đ, sút qua AI +50đ!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU TRẬN BÓNG BÀN</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ ({lives}❤️)
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục chơi
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">KẾT THÚC TRẬN!</div>
          <div className="text-base font-black text-cyan-300">Tổng điểm: {score} đ</div>
          <button
            type="button"
            onClick={() => resetRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Đấu lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
