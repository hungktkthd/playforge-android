import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Flappy3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const GAP_SIZE = 3.15;
const PIPE_SPACING = 5.4;
const CEIL_Y = 4.5;
const FLOOR_Y = -4.0;
const BIRD_X = -1.6;
const GRAVITY = -18.0;
const FLAP_VEL = 6.7;

interface GateEntity {
  group: THREE.Group;
  topMesh: THREE.Mesh;
  botMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  x: number;
  gapY: number;
  passed: boolean;
  ringActive: boolean;
}

export const Flappy3DGame: React.FC<Flappy3DGameProps> = ({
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
  const [gates, setGates] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.gates || 0) : 0));
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    gates: hasSaved ? Number(savedCheckpoint.gates || 0) : 0,
    birdY: 0.3,
    birdVy: 0,
    wingPhase: 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
  });

  const flapFnRef = useRef<() => void>(() => {});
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
        { score: st.score, gates: st.gates },
        `Bay cổng • ${st.gates} cổng • ${st.score} đ`,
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

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.72);
      const halfSpan = 3.4;
      const dist = halfSpan / (Math.tan((48 * Math.PI) / 360) * aspect);
      const z = Math.max(10.5, Math.min(14.5, dist + 1.8));
      camera.position.set(0.3, 0.25, z);
      camera.lookAt(0.3, 0.2, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 10, 9);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 12, 24);
    cyanLight.position.set(-2, 2, 4);
    scene.add(cyanLight);
    const magLight = new THREE.PointLight(0xe879f9, 10, 22);
    magLight.position.set(4, -2, 3);
    scene.add(magLight);

    // Tunnel Floor & Ceiling rails
    const railGeo = new THREE.BoxGeometry(28, 0.25, 2.6);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
    });
    const floorRail = new THREE.Mesh(railGeo, railMat);
    floorRail.position.set(0, FLOOR_Y - 0.15, 0);
    const ceilRail = new THREE.Mesh(railGeo, railMat);
    ceilRail.position.set(0, CEIL_Y + 0.15, 0);
    scene.add(floorRail, ceilRail);

    // Scrolling Starfield
    const starCount = 90;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 24;
      starPos[i * 3 + 1] = FLOOR_Y + 0.5 + Math.random() * (CEIL_Y - FLOOR_Y - 1);
      starPos[i * 3 + 2] = -2 - Math.random() * 8;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0x7dd3fc, size: 0.11, transparent: true, opacity: 0.8 });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // 3D Cyber Bird
    const birdGroup = new THREE.Group();
    const bodyGeo = new THREE.OctahedronGeometry(0.42, 1);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      metalness: 0.5,
      roughness: 0.2,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    const beakGeo = new THREE.ConeGeometry(0.16, 0.42, 4);
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.5 });
    const beak = new THREE.Mesh(beakGeo, beakMat);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.48, 0, 0);
    const wingGeo = new THREE.BoxGeometry(0.45, 0.08, 0.62);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.7 });
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.set(-0.08, 0.1, 0.36);
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.set(-0.08, 0.1, -0.36);
    birdGroup.add(bodyMesh, beak, wingL, wingR);
    birdGroup.position.set(BIRD_X, 0.3, 0);
    scene.add(birdGroup);

    // 5 Reusable Neon Laser Gate Pairs
    const pillarGeo = new THREE.BoxGeometry(0.95, 10, 0.95);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xbe123c,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.65,
      metalness: 0.4,
      roughness: 0.25,
    });
    const ringGeo = new THREE.TorusGeometry(0.62, 0.08, 8, 22);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
    });

    const gatePool: GateEntity[] = [];
    const randomGapY = () => -1.35 + Math.random() * 2.9;

    const placeGate = (g: GateEntity, x: number, withRing: boolean) => {
      g.x = x;
      g.gapY = randomGapY();
      g.passed = false;
      g.ringActive = withRing;
      g.group.position.x = x;
      g.topMesh.position.y = g.gapY + GAP_SIZE / 2 + 5;
      g.botMesh.position.y = g.gapY - GAP_SIZE / 2 - 5;
      g.ringMesh.position.y = g.gapY;
      g.ringMesh.visible = withRing;
    };

    for (let i = 0; i < 5; i++) {
      const group = new THREE.Group();
      const topMesh = new THREE.Mesh(pillarGeo, pillarMat);
      const botMesh = new THREE.Mesh(pillarGeo, pillarMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.y = Math.PI / 2;
      group.add(topMesh, botMesh, ringMesh);
      scene.add(group);
      const gate: GateEntity = {
        group,
        topMesh,
        botMesh,
        ringMesh,
        x: 0,
        gapY: 0,
        passed: false,
        ringActive: false,
      };
      placeGate(gate, 4.5 + i * PIPE_SPACING, i % 2 === 1);
      gatePool.push(gate);
    }

    // Spark particles
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const sparks: { mesh: THREE.Mesh; vx: number; vy: number; life: number }[] = [];

    const spawnBurst = (x: number, y: number, count = 12) => {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(sparkGeo, sparkMat);
        m.position.set(x, y, 0);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 5,
          vy: (Math.random() - 0.5) * 5,
          life: 0.65,
        });
      }
    };

    const flash = (msg: string) => {
      setBanner(msg);
      setTimeout(() => setBanner(null), 850);
    };

    const finishGame = () => {
      const st = stateRef.current;
      if (st.over) return;
      st.over = true;
      setGameOver(true);
      sfx.explode();
      triggerHaptic('medium');
      spawnBurst(BIRD_X, st.birdY, 16);
      onSaveCheckpoint?.(null, '', { score: st.score });
      if (st.score > 0) onSubmitScore?.(st.score);
    };

    const doFlap = () => {
      const st = stateRef.current;
      if (st.over || st.paused) return;
      if (!st.started) {
        startOrResume();
      }
      st.birdVy = FLAP_VEL;
      st.wingPhase = 1.0;
      sfx.click();
      triggerHaptic('light');
    };

    flapFnRef.current = doFlap;
    renderOnceRef.current = () => {
      renderer?.render(scene, camera);
    };
    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        gates: 0,
        birdY: 0.3,
        birdVy: 0,
        wingPhase: 0,
        started: true,
        paused: false,
        over: false,
      };
      birdGroup.position.set(BIRD_X, 0.3, 0);
      birdGroup.rotation.z = 0;
      gatePool.forEach((g, i) => placeGate(g, 4.5 + i * PIPE_SPACING, i % 2 === 1));
      setScore(0);
      setGates(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

    const onPointerDown = () => {
      if (stateRef.current.started && !stateRef.current.paused && !stateRef.current.over) {
        doFlap();
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
        e.preventDefault();
        doFlap();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      fitCamera();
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

      if (!st.paused && !st.over) {
        // Parallax stars
        const pos = starGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < starCount; i++) {
          let sx = pos.getX(i) - dt * (st.started ? 2.6 : 1.0);
          if (sx < -12) sx = 12;
          pos.setX(i, sx);
        }
        pos.needsUpdate = true;

        if (!st.started) {
          birdGroup.position.y = 0.3 + Math.sin(now * 0.004) * 0.25;
          wingL.rotation.x = Math.sin(now * 0.01) * 0.35;
          wingR.rotation.x = -Math.sin(now * 0.01) * 0.35;
        } else {
          st.birdVy += GRAVITY * dt;
          st.birdY += st.birdVy * dt;
          birdGroup.position.y = st.birdY;
          birdGroup.rotation.z = Math.max(-0.55, Math.min(0.55, st.birdVy * 0.075));

          st.wingPhase = Math.max(0, st.wingPhase - dt * 4);
          const wingAngle = Math.sin(st.wingPhase * Math.PI) * 0.85;
          wingL.rotation.x = wingAngle;
          wingR.rotation.x = -wingAngle;

          if (st.birdY < FLOOR_Y + 0.36 || st.birdY > CEIL_Y - 0.36) {
            finishGame();
          }

          const speed = Math.min(5.6, 3.6 + st.gates * 0.1);
          const maxX = Math.max(...gatePool.map((g) => g.x));
          for (const g of gatePool) {
            g.x -= speed * dt;
            g.group.position.x = g.x;
            if (g.ringActive) g.ringMesh.rotation.z += dt * 3;

            // Golden ring pickup
            if (g.ringActive && Math.abs(g.x - BIRD_X) < 0.72 && Math.abs(st.birdY - g.gapY) < 0.9) {
              g.ringActive = false;
              g.ringMesh.visible = false;
              st.score += 30;
              setScore(st.score);
              onLiveScore?.(st.score);
              sfx.score();
              spawnBurst(g.x, g.gapY, 10);
              flash('🌟 VÒNG VÀNG +30đ!');
            }

            // Gate pass
            if (!g.passed && g.x < BIRD_X - 0.55) {
              g.passed = true;
              st.gates += 1;
              st.score += 20;
              setGates(st.gates);
              setScore(st.score);
              onLiveScore?.(st.score);
              sfx.eat();
              onSaveCheckpoint?.(
                { score: st.score, gates: st.gates },
                `Bay cổng • ${st.gates} cổng • ${st.score} đ`,
                { score: st.score }
              );
            }

            // Collision
            if (Math.abs(g.x - BIRD_X) < 0.72) {
              const inGap =
                st.birdY < g.gapY + GAP_SIZE / 2 - 0.32 &&
                st.birdY > g.gapY - GAP_SIZE / 2 + 0.32;
              if (!inGap) {
                finishGame();
              }
            }

            if (g.x < -9.5) {
              placeGate(g, maxX + PIPE_SPACING, Math.random() < 0.55);
            }
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt * 1.8;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sparks.splice(i, 1);
        } else {
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.scale.setScalar(Math.max(0.05, sp.life));
        }
      }

      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      sparks.forEach((sp) => scene.remove(sp.mesh));
      railGeo.dispose();
      railMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      bodyGeo.dispose();
      bodyMat.dispose();
      beakGeo.dispose();
      beakMat.dispose();
      wingGeo.dispose();
      wingMat.dispose();
      pillarGeo.dispose();
      pillarMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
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
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🦅 {score} đ
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
            Cổng: {gates}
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

      <div ref={mountRef} className="flex-1 min-h-0 w-full bg-[#070A18] touch-none" style={{ backgroundColor: '#070A18' }} />

      {/* Big Flap Control Bar */}
      <div className="relative z-10 p-2.5 bg-slate-950/92 border-t border-cyan-500/25">
        <button
          type="button"
          onClick={() => flapFnRef.current()}
          className="btn-3d touch-btn w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-500 to-violet-500 text-slate-950 font-black text-sm"
        >
          🦅 VỖ CÁNH!
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🦅</div>
          <h2 className="text-xl font-black text-white glow-text-3d">BAY VƯỢT CỔNG 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Chạm màn hình hoặc bấm VỖ CÁNH để bay qua cổng laser 3D! Ăn vòng vàng giữa cổng nhận thêm +30đ!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/88 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU CHUYẾN BAY</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {gates} cổng • {score} đ
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục bay
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/86 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">VA CHẠM CỔNG LASER!</div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> {score} đ • {gates} cổng
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Bay lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
