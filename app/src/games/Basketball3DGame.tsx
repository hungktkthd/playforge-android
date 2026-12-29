import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Basketball3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const MATCH_SECONDS = 60;
const HOOP_Z = -4.2;
const HOOP_Y = 3.25;
const RIM_RADIUS = 0.72;
const BALL_START_Z = 4.2;
const BALL_START_Y = 1.0;

export const Basketball3DGame: React.FC<Basketball3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasSaved = Boolean(
    !inRoom &&
      savedCheckpoint &&
      Number(savedCheckpoint.timeLeft || 0) > 2 &&
      Number(savedCheckpoint.score || 0) > 0
  );

  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score) : 0));
  const [timeLeft, setTimeLeft] = useState<number>(() =>
    hasSaved ? Number(savedCheckpoint.timeLeft || MATCH_SECONDS) : MATCH_SECONDS
  );
  const [streak, setStreak] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.streak || 0) : 0));
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [powerPct, setPowerPct] = useState(80);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    timeLeft: hasSaved ? Number(savedCheckpoint.timeLeft || MATCH_SECONDS) : MATCH_SECONDS,
    streak: hasSaved ? Number(savedCheckpoint.streak || 0) : 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
    shooting: false,
    shotT: 0,
    shotStartX: 0,
    shotTargetX: 0,
    shotTargetY: HOOP_Y,
    shotTargetZ: HOOP_Z,
    shotQuality: 'swish' as 'swish' | 'bank' | 'miss',
    aimX: 0,
    powerVal: 0.8,
    powerDir: 1,
    hoopX: 0,
    hoopPhase: 0,
  });

  const shootFnRef = useRef<() => void>(() => {});
  const aimDeltaRef = useRef<(dx: number) => void>(() => {});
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

  useEffect(() => {
    const id = window.setInterval(() => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      st.timeLeft = Math.max(0, st.timeLeft - 0.25);
      setTimeLeft(Math.ceil(st.timeLeft));
      if (st.timeLeft <= 0) {
        st.over = true;
        setGameOver(true);
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  const togglePause = () => {
    const st = stateRef.current;
    if (!st.started || st.over || inRoom) return;
    sfx.click();
    const next = !st.paused;
    st.paused = next;
    setPaused(next);
    if (next) {
      onSaveCheckpoint?.(
        { score: st.score, timeLeft: Math.ceil(st.timeLeft), streak: st.streak },
        `Bóng rổ • ${st.score} đ (${Math.ceil(st.timeLeft)}s)`,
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.028);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.72);
      const halfSpan = 3.2;
      const dist = halfSpan / (Math.tan((50 * Math.PI) / 360) * aspect);
      const z = Math.max(8.2, Math.min(11.6, dist + 2.2));
      camera.position.set(0, 2.55, z);
      camera.lookAt(0, 2.25, HOOP_Z);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(4, 12, 9);
    scene.add(keyLight);
    const rimSpot = new THREE.PointLight(0xfb923c, 15, 22);
    rimSpot.position.set(0, 5.2, HOOP_Z + 1.5);
    scene.add(rimSpot);
    const courtGlow = new THREE.PointLight(0x00f0ff, 10, 18);
    courtGlow.position.set(0, 1.5, 2.5);
    scene.add(courtGlow);

    // Cyber Court Floor
    const floorGeo = new THREE.BoxGeometry(12, 0.25, 16);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x111a34,
      metalness: 0.3,
      roughness: 0.45,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.125, 0);
    scene.add(floor);

    const arcGeo = new THREE.RingGeometry(2.7, 2.84, 36, 1, 0, Math.PI);
    const arcMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
    const arc = new THREE.Mesh(arcGeo, arcMat);
    arc.rotation.x = -Math.PI / 2;
    arc.position.set(0, 0.01, HOOP_Z + 0.6);
    scene.add(arc);

    // Hoop Group (oscillates when streak >= 3)
    const hoopGroup = new THREE.Group();
    hoopGroup.position.set(0, 0, HOOP_Z);
    scene.add(hoopGroup);

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.2, 12);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.3 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(0, 2.1, -1.0);
    hoopGroup.add(pole);

    const boardGeo = new THREE.BoxGeometry(3.4, 2.2, 0.12);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.78,
    });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, HOOP_Y + 0.7, -0.65);
    hoopGroup.add(board);

    const sqGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.1, 0.9, 0.14));
    const sqMat = new THREE.LineBasicMaterial({ color: 0xfb923c });
    const sq = new THREE.LineSegments(sqGeo, sqMat);
    sq.position.set(0, HOOP_Y + 0.35, -0.65);
    hoopGroup.add(sq);

    const rimGeo = new THREE.TorusGeometry(RIM_RADIUS, 0.065, 12, 32);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.85,
      metalness: 0.5,
      roughness: 0.2,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, HOOP_Y, 0);
    hoopGroup.add(rim);

    const netGeo = new THREE.CylinderGeometry(RIM_RADIUS - 0.04, 0.42, 0.92, 12, 4, true);
    const netMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const net = new THREE.Mesh(netGeo, netMat);
    net.position.set(0, HOOP_Y - 0.46, 0);
    hoopGroup.add(net);

    // Aim Guide Arrow
    const aimGeo = new THREE.ConeGeometry(0.18, 0.95, 4);
    const aimMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 });
    const aimArrow = new THREE.Mesh(aimGeo, aimMat);
    aimArrow.rotation.x = -Math.PI / 2;
    aimArrow.position.set(0, 1.0, 2.5);
    scene.add(aimArrow);

    // Basketball
    const ballGeo = new THREE.IcosahedronGeometry(0.45, 2);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0x9a3412,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.1,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(0, BALL_START_Y, BALL_START_Z);
    scene.add(ball);

    const ballSeamGeo = new THREE.TorusGeometry(0.455, 0.018, 6, 24);
    const ballSeamMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    const seam = new THREE.Mesh(ballSeamGeo, ballSeamMat);
    ball.add(seam);

    // Confetti Burst Pool
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const spawnBurst = (x: number, y: number, z: number) => {
      for (let i = 0; i < 16; i++) {
        const m = new THREE.Mesh(sparkGeo, sparkMat);
        m.position.set(x, y, z);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.3,
          vy: 0.1 + Math.random() * 0.24,
          vz: (Math.random() - 0.5) * 0.25,
          life: 1,
        });
      }
    };

    const flash = (msg: string) => {
      setBanner(msg);
      setTimeout(() => setBanner(null), 950);
    };

    const finishGame = () => {
      const st = stateRef.current;
      if (st.over) return;
      st.over = true;
      setGameOver(true);
      onSaveCheckpoint?.(null, '', { score: st.score });
      if (st.score > 0) onSubmitScore?.(st.score);
    };
    void finishGame;

    const shiftAim = (dx: number) => {
      const st = stateRef.current;
      if (st.shooting) return;
      st.aimX = Math.max(-2.1, Math.min(2.1, st.aimX + dx));
      ball.position.x = st.aimX;
      aimArrow.position.x = st.aimX;
    };

    const launchShot = () => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over || st.shooting) return;
      st.shooting = true;
      st.shotT = 0;
      st.shotStartX = st.aimX;

      const xErr = Math.abs(st.aimX - st.hoopX);
      const pPct = st.powerVal * 100;
      const pErr = Math.abs(pPct - 80);

      if (xErr < 0.55 && pErr < 13) {
        st.shotQuality = 'swish';
        st.shotTargetX = st.hoopX;
        st.shotTargetY = HOOP_Y;
        st.shotTargetZ = HOOP_Z;
      } else if (xErr < 1.05 && pErr < 24) {
        st.shotQuality = 'bank';
        st.shotTargetX = st.hoopX + (st.aimX - st.hoopX) * 0.25;
        st.shotTargetY = HOOP_Y;
        st.shotTargetZ = HOOP_Z;
      } else {
        st.shotQuality = 'miss';
        st.shotTargetX = st.aimX;
        st.shotTargetY = HOOP_Y + (pPct > 80 ? 0.45 : -0.35);
        st.shotTargetZ = HOOP_Z + (pPct > 80 ? -0.45 : 0.7);
      }

      aimArrow.visible = false;
      setBanner('💨 Đang ném...');
      sfx.shoot();
      triggerHaptic('light');
    };

    shootFnRef.current = launchShot;
    aimDeltaRef.current = shiftAim;
    renderOnceRef.current = () => {
      renderer?.render(scene, camera);
    };
    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        timeLeft: MATCH_SECONDS,
        streak: 0,
        started: true,
        paused: false,
        over: false,
        shooting: false,
        shotT: 0,
        shotStartX: 0,
        shotTargetX: 0,
        shotTargetY: HOOP_Y,
        shotTargetZ: HOOP_Z,
        shotQuality: 'swish',
        aimX: 0,
        powerVal: 0.8,
        powerDir: 1,
        hoopX: 0,
        hoopPhase: 0,
      };
      ball.position.set(0, BALL_START_Y, BALL_START_Z);
      hoopGroup.position.x = 0;
      aimArrow.position.set(0, 1.0, 2.5);
      aimArrow.visible = true;
      setScore(0);
      setTimeLeft(MATCH_SECONDS);
      setStreak(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

    let dragX: number | null = null;
    let dragY: number | null = null;
    let moved = false;
    const onPointerDown = (e: PointerEvent) => {
      if (!stateRef.current.started || stateRef.current.paused || stateRef.current.over) return;
      dragX = e.clientX;
      dragY = e.clientY;
      moved = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (dragX === null || dragY === null) return;
      const dx = e.clientX - dragX;
      const dy = e.clientY - dragY;
      if (Math.abs(dx) > 4) {
        moved = true;
        shiftAim(dx * 0.015);
        dragX = e.clientX;
      }
      if (dy < -42) {
        dragX = null;
        dragY = null;
        launchShot();
      }
    };
    const onPointerUp = () => {
      if (dragX !== null && !moved) launchShot();
      dragX = null;
      dragY = null;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') shiftAim(-0.3);
      else if (e.key === 'ArrowRight' || e.key === 'd') shiftAim(0.3);
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') launchShot();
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
    let powerTick = 0;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.06, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const st = stateRef.current;

      if (st.started && !st.paused && !st.over) {
        if (st.streak >= 3) {
          st.hoopPhase += dt * (1.2 + Math.min(1.3, (st.streak - 3) * 0.18));
          st.hoopX = Math.sin(st.hoopPhase) * 1.35;
          hoopGroup.position.x = st.hoopX;
        } else if (Math.abs(st.hoopX) > 0.01) {
          st.hoopX *= Math.pow(0.05, dt);
          hoopGroup.position.x = st.hoopX;
        }

        if (!st.shooting) {
          st.powerVal += st.powerDir * dt * 0.85;
          if (st.powerVal >= 1) {
            st.powerVal = 1;
            st.powerDir = -1;
          } else if (st.powerVal <= 0.45) {
            st.powerVal = 0.45;
            st.powerDir = 1;
          }
          powerTick++;
          if (powerTick % 4 === 0) setPowerPct(Math.round(st.powerVal * 100));
          aimArrow.position.x = st.aimX;
          aimArrow.scale.setScalar(0.85 + Math.sin(now * 0.008) * 0.12);
        } else {
          st.shotT = Math.min(1, st.shotT + dt * 1.45);
          const u = st.shotT;
          const arc = Math.sin(u * Math.PI) * 2.45;
          ball.position.x = THREE.MathUtils.lerp(st.shotStartX, st.shotTargetX, u);
          ball.position.z = THREE.MathUtils.lerp(BALL_START_Z, st.shotTargetZ, u);
          ball.position.y = THREE.MathUtils.lerp(BALL_START_Y, st.shotTargetY, u) + arc;
          ball.rotation.x -= dt * 12;
          ball.rotation.z += dt * 4;

          if (st.shotT >= 1) {
            st.shooting = false;
            if (st.shotQuality === 'miss') {
              st.streak = 0;
              setStreak(0);
              sfx.lose();
              flash('Chệch vành rồi! Canh vạch vàng nhé');
            } else {
              st.streak += 1;
              const isFire = st.streak >= 3;
              const base = st.shotQuality === 'swish' ? 50 : 40;
              const gained = (base + (st.streak - 1) * 10) * (isFire ? 2 : 1);
              st.score += gained;
              setStreak(st.streak);
              setScore(st.score);
              onLiveScore?.(st.score);
              sfx.win();
              triggerHaptic('medium');
              spawnBurst(st.hoopX, HOOP_Y, HOOP_Z);
              flash(
                isFire
                  ? `🔥 ON FIRE x2! +${gained}đ`
                  : st.shotQuality === 'swish'
                  ? `🏀 SWISH! +${gained}đ`
                  : `✨ VÀO RỔ! +${gained}đ`
              );
              onSaveCheckpoint?.(
                { score: st.score, timeLeft: Math.ceil(st.timeLeft), streak: st.streak },
                `Bóng rổ • ${st.score} đ (${Math.ceil(st.timeLeft)}s)`,
                { score: st.score }
              );
            }
            ball.position.set(st.aimX, BALL_START_Y, BALL_START_Z);
            aimArrow.visible = true;
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt * 2.1;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sparks.splice(i, 1);
        } else {
          sp.vy -= dt * 0.9;
          sp.mesh.position.x += sp.vx;
          sp.mesh.position.y += sp.vy;
          sp.mesh.position.z += sp.vz;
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
      renderer?.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      sparks.forEach((sp) => scene.remove(sp.mesh));
      floorGeo.dispose();
      floorMat.dispose();
      arcGeo.dispose();
      arcMat.dispose();
      poleGeo.dispose();
      poleMat.dispose();
      boardGeo.dispose();
      boardMat.dispose();
      sqGeo.dispose();
      sqMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      netGeo.dispose();
      netMat.dispose();
      aimGeo.dispose();
      aimMat.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      ballSeamGeo.dispose();
      ballSeamMat.dispose();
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
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-amber-300">
          🏀 {score} đ {streak >= 2 && <span className="text-orange-400 ml-1">🔥x{streak}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-cyan-300">
            ⏱ {timeLeft}s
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
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-orange-400/60 text-sm font-black text-amber-300 whitespace-nowrap">
          {banner}
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#070A18] touch-none" style={{ backgroundColor: '#070A18' }} />

      {/* Power Sweet-Spot Bar & Controls */}
      <div className="relative z-10 p-2.5 bg-slate-950/92 border-t border-orange-500/25 space-y-2">
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
          <span>LỰC</span>
          <div className="relative flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
            {/* Sweet spot marker 72-88% */}
            <div className="absolute top-0 bottom-0 left-[50%] right-[22%] bg-emerald-500/25 border-x border-emerald-400/70" />
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-500 transition-all duration-75"
              style={{ width: `${powerPct}%` }}
            />
          </div>
          <span className={`w-8 text-right ${powerPct >= 68 && powerPct <= 92 ? 'text-emerald-300' : 'text-amber-300'}`}>
            {powerPct}%
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => aimDeltaRef.current(-0.35)}
            className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-orange-400/35 text-orange-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Trái
          </button>
          <button
            type="button"
            onClick={() => shootFnRef.current()}
            className="btn-3d touch-btn col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-orange-400 to-rose-500 text-slate-950 font-black text-sm"
          >
            🏀 NÉM RỔ!
          </button>
          <button
            type="button"
            onClick={() => aimDeltaRef.current(0.35)}
            className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-orange-400/35 text-orange-200 font-black text-xs flex items-center justify-center gap-1"
          >
            Phải <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🏀</div>
          <h2 className="text-xl font-black text-white glow-text-3d">BÓNG RỔ NEON 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Canh vạch lực vùng xanh lá (~80%) để ném SWISH +50đ! Chuỗi 3 quả liên tiếp bật 🔥 ON FIRE x2 điểm!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-orange-400 to-rose-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/88 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-amber-300">☁️ ĐÃ LƯU TRẬN ĐẤU</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ • còn {timeLeft}s
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-orange-400 to-rose-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục ném
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HẾT GIỜ NÉM RỔ!</div>
          <div className="text-base font-black text-amber-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-orange-400" /> Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-orange-400 to-rose-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
