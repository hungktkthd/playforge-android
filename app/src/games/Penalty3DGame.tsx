import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Penalty3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const GOAL_W = 6.8;
const GOAL_H = 3.2;

export const Penalty3DGame: React.FC<Penalty3DGameProps> = ({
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
  const [lives, setLives] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.lives || 5) : 5));
  const [streak, setStreak] = useState(0);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [resultText, setResultText] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    lives: hasSaved ? Number(savedCheckpoint.lives || 5) : 5,
    streak: 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
    shooting: false,
  });

  const shootFnRef = useRef<(tx: number, ty: number) => void>(() => {});
  const resetFnRef = useRef<() => void>(() => {});

  const startOrResume = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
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
        { score: st.score, lives: st.lives },
        `Sút phạt • ${st.score} đ (${st.lives}⚽)`,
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
    scene.fog = new THREE.FogExp2(0x06131a, 0.03);

    const camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 80);
    const fitGoalCamera = () => {
      const aspect = Math.max(0.45, camera.aspect || 0.72);
      const goalDist = (GOAL_W + 1.8) / (2 * Math.tan((50 * Math.PI) / 360) * aspect);
      const z = Math.max(9.6, goalDist - 4.5);
      camera.position.set(0, 2.35, z);
      camera.lookAt(0, 1.35, -3.5);
    };
    fitGoalCamera();

    scene.add(new THREE.AmbientLight(0xd1fae5, 0.85));
    const flood = new THREE.DirectionalLight(0xffffff, 1.2);
    flood.position.set(4, 14, 10);
    scene.add(flood);
    const goalLight = new THREE.PointLight(0x22c55e, 14, 24);
    goalLight.position.set(0, 4, -4);
    scene.add(goalLight);

    // Pitch turf
    const pitchGeo = new THREE.BoxGeometry(20, 0.2, 24);
    const pitchMat = new THREE.MeshStandardMaterial({ color: 0x0b3b24, roughness: 0.9 });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.position.set(0, -0.1, 0);
    scene.add(pitch);

    const lineMat = new THREE.MeshBasicMaterial({ color: 0x86efac, transparent: true, opacity: 0.7 });
    const boxLine = new THREE.Mesh(new THREE.BoxGeometry(10, 0.02, 0.12), lineMat);
    boxLine.position.set(0, 0.01, 1.0);
    scene.add(boxLine);

    // Goal frame
    const postGeo = new THREE.CylinderGeometry(0.11, 0.11, GOAL_H, 12);
    const crossGeo = new THREE.CylinderGeometry(0.11, 0.11, GOAL_W + 0.22, 12);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x00f0ff, emissiveIntensity: 0.3 });
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-GOAL_W / 2, GOAL_H / 2, -4.5);
    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(GOAL_W / 2, GOAL_H / 2, -4.5);
    const crossbar = new THREE.Mesh(crossGeo, postMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, GOAL_H, -4.5);
    scene.add(leftPost, rightPost, crossbar);

    // Net wireframe
    const netGeo = new THREE.PlaneGeometry(GOAL_W, GOAL_H, 14, 7);
    const netMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, wireframe: true, transparent: true, opacity: 0.35 });
    const net = new THREE.Mesh(netGeo, netMat);
    net.position.set(0, GOAL_H / 2, -5.8);
    scene.add(net);

    // Bonus top-corner target rings
    const bonusGeo = new THREE.TorusGeometry(0.55, 0.06, 8, 24);
    const bonusMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const bonusL = new THREE.Mesh(bonusGeo, bonusMat);
    bonusL.position.set(-GOAL_W / 2 + 0.85, GOAL_H - 0.72, -4.55);
    const bonusR = new THREE.Mesh(bonusGeo, bonusMat);
    bonusR.position.set(GOAL_W / 2 - 0.85, GOAL_H - 0.72, -4.55);
    scene.add(bonusL, bonusR);

    // Raycast goal aim plane
    const aimPlaneGeo = new THREE.PlaneGeometry(GOAL_W + 0.8, GOAL_H + 0.8);
    const aimPlaneMat = new THREE.MeshBasicMaterial({ visible: false });
    const aimPlane = new THREE.Mesh(aimPlaneGeo, aimPlaneMat);
    aimPlane.position.set(0, GOAL_H / 2, -4.5);
    scene.add(aimPlane);

    // Goalkeeper 3D Cyber Figure
    const keeper = new THREE.Group();
    const kBodyGeo = new THREE.BoxGeometry(1.15, 1.45, 0.45);
    const kMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.65 });
    const kBody = new THREE.Mesh(kBodyGeo, kMat);
    kBody.position.y = 1.05;
    const kHeadGeo = new THREE.SphereGeometry(0.34, 12, 12);
    const kHeadMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.5 });
    const kHead = new THREE.Mesh(kHeadGeo, kHeadMat);
    kHead.position.y = 2.08;
    keeper.add(kBody, kHead);
    keeper.position.set(0, 0, -4.2);
    scene.add(keeper);

    // Soccer ball
    const ballGeo = new THREE.IcosahedronGeometry(0.42, 1);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.25,
      flatShading: true,
      roughness: 0.35,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(0, 0.42, 4.2);
    scene.add(ball);

    // Confetti burst pool
    const partGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const spawnConfetti = (x: number, y: number, z: number) => {
      for (let i = 0; i < 14; i++) {
        const m = new THREE.Mesh(partGeo, partMat);
        m.position.set(x, y, z);
        scene.add(m);
        particles.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.32,
          vy: 0.08 + Math.random() * 0.24,
          vz: (Math.random() - 0.5) * 0.25,
          life: 1,
        });
      }
    };

    let shotT = 0;
    let shotTarget = new THREE.Vector3(0, 1.5, -4.5);
    let keeperTargetX = 0;
    let keeperTargetY = 0;

    const showMsg = (txt: string) => {
      setResultText(txt);
      setTimeout(() => setResultText(null), 1100);
    };

    const launchShot = (tx: number, ty: number) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over || st.shooting) return;
      st.shooting = true;
      shotT = 0;
      const cx = Math.max(-GOAL_W / 2 + 0.35, Math.min(GOAL_W / 2 - 0.35, tx));
      const cy = Math.max(0.42, Math.min(GOAL_H - 0.35, ty));
      shotTarget.set(cx, cy, -4.5);

      // AI Goalkeeper guesses one of 3 zones with slight bias toward center
      const aiChoices = [-2.2, 0, 2.2];
      keeperTargetX = aiChoices[Math.floor(Math.random() * aiChoices.length)];
      keeperTargetY = cy > 1.8 && Math.random() < 0.5 ? 0.55 : 0;
      setResultText('💨 Đang sút...');
      sfx.shoot();
      triggerHaptic('light');
    };

    shootFnRef.current = launchShot;
    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        lives: 5,
        streak: 0,
        started: true,
        paused: false,
        over: false,
        shooting: false,
      };
      ball.position.set(0, 0.42, 4.2);
      keeper.position.set(0, 0, -4.2);
      keeper.rotation.z = 0;
      setScore(0);
      setLives(5);
      setStreak(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (!stateRef.current.started || stateRef.current.paused || stateRef.current.over || stateRef.current.shooting) return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(aimPlane);
      if (hits.length > 0) {
        launchShot(hits[0].point.x, hits[0].point.y);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      fitGoalCamera();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let lastTs = performance.now();
    const clock = new THREE.Clock();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.06, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const t = clock.getElapsedTime();
      const st = stateRef.current;

      bonusL.rotation.z = t * 2;
      bonusR.rotation.z = -t * 2;

      if (st.shooting) {
        shotT = Math.min(1, shotT + dt * 1.85);
        const arc = Math.sin(shotT * Math.PI) * 1.1;
        ball.position.x = THREE.MathUtils.lerp(0, shotTarget.x, shotT);
        ball.position.z = THREE.MathUtils.lerp(4.2, shotTarget.z, shotT);
        ball.position.y = THREE.MathUtils.lerp(0.42, shotTarget.y, shotT) + arc;
        ball.rotation.x -= dt * 14;
        ball.rotation.y += dt * 8;

        keeper.position.x += (keeperTargetX - keeper.position.x) * Math.min(1, dt * 8.5);
        keeper.position.y += (keeperTargetY - keeper.position.y) * Math.min(1, dt * 8.5);
        keeper.rotation.z = -keeper.position.x * 0.16;

        if (shotT >= 1) {
          st.shooting = false;
          const saved =
            Math.abs(shotTarget.x - keeper.position.x) < 1.1 &&
            shotTarget.y < 2.25 + keeper.position.y;
          if (saved) {
            st.streak = 0;
            st.lives -= 1;
            setStreak(0);
            setLives(st.lives);
            sfx.lose();
            triggerHaptic('medium');
            showMsg('🧤 THỦ MÔN CẢN PHÁ!');
            if (st.lives <= 0) {
              st.over = true;
              setGameOver(true);
              onSaveCheckpoint?.(null, '', { score: st.score });
              if (st.score > 0) onSubmitScore?.(st.score);
            }
          } else {
            const isCorner =
              Math.abs(shotTarget.x) > GOAL_W / 2 - 1.55 && shotTarget.y > GOAL_H - 1.25;
            st.streak += 1;
            const gained = 50 + (st.streak - 1) * 15 + (isCorner ? 40 : 0);
            st.score += gained;
            setStreak(st.streak);
            setScore(st.score);
            onLiveScore?.(st.score);
            sfx.win();
            triggerHaptic('medium');
            spawnConfetti(shotTarget.x, shotTarget.y, -4.5);
            showMsg(isCorner ? `🔥 SIÊU PHẨM GÓC A! +${gained}đ` : `⚽ VÀOOOO! +${gained}đ`);
            onSaveCheckpoint?.(
              { score: st.score, lives: st.lives },
              `Sút phạt • ${st.score} đ (${st.lives}⚽)`,
              { score: st.score }
            );
          }

          setTimeout(() => {
            if (!stateRef.current.shooting) {
              ball.position.set(0, 0.42, 4.2);
              keeper.position.set(0, 0, -4.2);
              keeper.rotation.z = 0;
            }
          }, 550);
        }
      } else if (!st.paused) {
        keeper.position.x = Math.sin(t * 2.2) * 0.9;
        keeper.position.y = 0;
        keeper.rotation.z = 0;
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= 0.035;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          particles.splice(i, 1);
        } else {
          p.vy -= 0.012;
          p.mesh.position.x += p.vx;
          p.mesh.position.y += p.vy;
          p.mesh.position.z += p.vz;
          p.mesh.scale.setScalar(p.life);
        }
      }

      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      particles.forEach((p) => scene.remove(p.mesh));
      pitchGeo.dispose();
      pitchMat.dispose();
      lineMat.dispose();
      postGeo.dispose();
      crossGeo.dispose();
      postMat.dispose();
      netGeo.dispose();
      netMat.dispose();
      bonusGeo.dispose();
      bonusMat.dispose();
      aimPlaneGeo.dispose();
      aimPlaneMat.dispose();
      kBodyGeo.dispose();
      kMat.dispose();
      kHeadGeo.dispose();
      kHeadMat.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      partGeo.dispose();
      partMat.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#06131A] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-emerald-300">
          ⚽ {score} đ {streak >= 2 && <span className="text-amber-300 ml-1">🔥x{streak}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="glass-panel rounded-xl px-2.5 py-1.5 text-xs font-bold">
            {'⚽'.repeat(Math.max(0, lives))}
          </span>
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

      {resultText && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/60 text-sm font-black text-amber-300 whitespace-nowrap">
          {resultText}
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#06131A] touch-none" />

      {/* Aim Power Buttons */}
      <div className="relative z-10 grid grid-cols-5 gap-1.5 p-2.5 bg-slate-950/90 border-t border-emerald-500/25">
        {[
          { label: '↖ Trái', x: -2.6, y: 2.55 },
          { label: '↙ Sệt T', x: -2.4, y: 0.75 },
          { label: '↑ Giữa', x: 0, y: 2.55 },
          { label: '↘ Sệt P', x: 2.4, y: 0.75 },
          { label: '↗ Phải', x: 2.6, y: 2.55 },
        ].map((btn) => (
          <button
            key={btn.label}
            type="button"
            onClick={() => shootFnRef.current(btn.x, btn.y)}
            className="btn-3d touch-btn py-2.5 px-1 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-black text-[10px]"
          >
            {btn.label}
          </button>
        ))}
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">⚽</div>
          <h2 className="text-xl font-black text-white glow-text-3d">SÚT PHẠT 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Chạm thẳng vào khung thành 3D hoặc bấm nút góc sút! Sút vào vòng vàng góc chữ A nhận +40đ!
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
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-emerald-300">☁️ ĐÃ LƯU LOẠT SÚT</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ ({lives}⚽)
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục sút
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HẾT LƯỢT SÚT!</div>
          <div className="text-base font-black text-emerald-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Sút lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
