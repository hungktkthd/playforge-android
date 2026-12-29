import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface FruitSlice3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

type TargetKind = 'melon' | 'orange' | 'berry' | 'star' | 'bomb';

interface LaunchedTarget {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  kind: TargetKind;
  color: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rotVx: number;
  rotVy: number;
  sliced: boolean;
}

const MATCH_SECONDS = 45;

export const FruitSlice3DGame: React.FC<FruitSlice3DGameProps> = ({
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
  const [lives, setLives] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.lives || 3) : 3));
  const [combo, setCombo] = useState(0);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    timeLeft: hasSaved ? Number(savedCheckpoint.timeLeft || MATCH_SECONDS) : MATCH_SECONDS,
    lives: hasSaved ? Number(savedCheckpoint.lives || 3) : 3,
    combo: 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
  });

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
        { score: st.score, timeLeft: Math.ceil(st.timeLeft), lives: st.lives },
        `Chém hoa quả • ${st.score} đ (${Math.ceil(st.timeLeft)}s)`,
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.03);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.72);
      const halfSpan = 3.2;
      const dist = halfSpan / (Math.tan((48 * Math.PI) / 360) * aspect);
      const z = Math.max(9.2, Math.min(13.2, dist + 1.8));
      camera.position.set(0, 0.4, z);
      camera.lookAt(0, 0.4, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 10, 9);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 12, 22);
    cyanLight.position.set(-4, 2, 4);
    scene.add(cyanLight);
    const pinkLight = new THREE.PointLight(0xf43f5e, 10, 22);
    pinkLight.position.set(4, -1, 4);
    scene.add(pinkLight);

    // Cyber Dojo Backdrop Ring
    const haloGeo = new THREE.TorusGeometry(3.8, 0.06, 10, 48);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.35 });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.set(0, 0.4, -3.2);
    scene.add(halo);

    // Shared geometries/materials
    const melonGeo = new THREE.SphereGeometry(0.68, 16, 16);
    const orangeGeo = new THREE.IcosahedronGeometry(0.62, 1);
    const berryGeo = new THREE.SphereGeometry(0.56, 14, 14);
    const starGeo = new THREE.OctahedronGeometry(0.68, 0);
    const bombGeo = new THREE.DodecahedronGeometry(0.62, 0);
    const halfGeo = new THREE.SphereGeometry(0.52, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const hitGeo = new THREE.SphereGeometry(0.95, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);

    const melonMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.35, roughness: 0.3 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.35, roughness: 0.3 });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.45, roughness: 0.25 });
    const starMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.85, metalness: 0.6, roughness: 0.15 });
    const bombMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.75, roughness: 0.4 });
    const trailMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });

    const targets: LaunchedTarget[] = [];
    const hitMeshes: THREE.Mesh[] = [];
    const particles: {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      life: number;
      rot: boolean;
    }[] = [];

    const showFeedback = (txt: string) => {
      setFeedback(txt);
      setTimeout(() => setFeedback(null), 700);
    };

    const finishGame = () => {
      const st = stateRef.current;
      if (st.over) return;
      st.over = true;
      setGameOver(true);
      onSaveCheckpoint?.(null, '', { score: st.score });
      if (st.score > 0) onSubmitScore?.(st.score);
    };

    const removeTargetAt = (idx: number) => {
      const t = targets[idx];
      scene.remove(t.group);
      const hIdx = hitMeshes.indexOf(t.hitMesh);
      if (hIdx !== -1) hitMeshes.splice(hIdx, 1);
      targets.splice(idx, 1);
    };

    const spawnSplash = (x: number, y: number, z: number, color: number) => {
      const mat = new THREE.MeshBasicMaterial({ color });
      // Two spinning halves
      [-1, 1].forEach((side) => {
        const half = new THREE.Mesh(halfGeo, mat);
        half.position.set(x + side * 0.15, y, z);
        half.rotation.z = side * 0.6;
        scene.add(half);
        particles.push({
          mesh: half,
          vx: side * (1.8 + Math.random() * 1.2),
          vy: 1.5 + Math.random() * 1.2,
          vz: (Math.random() - 0.5) * 1.5,
          life: 0.85,
          rot: true,
        });
      });
      // Juice sparks
      for (let i = 0; i < 9; i++) {
        const sp = new THREE.Mesh(sparkGeo, mat);
        sp.position.set(x, y, z);
        scene.add(sp);
        particles.push({
          mesh: sp,
          vx: (Math.random() - 0.5) * 4.8,
          vy: (Math.random() - 0.2) * 4.8,
          vz: (Math.random() - 0.5) * 2.5,
          life: 0.65,
          rot: false,
        });
      }
    };

    const spawnTarget = () => {
      const r = Math.random();
      let kind: TargetKind = 'melon';
      let geo: THREE.BufferGeometry = melonGeo;
      let mat: THREE.Material = melonMat;
      let color = 0x22c55e;

      if (r < 0.18) {
        kind = 'bomb';
        geo = bombGeo;
        mat = bombMat;
        color = 0xef4444;
      } else if (r < 0.3) {
        kind = 'star';
        geo = starGeo;
        mat = starMat;
        color = 0xfacc15;
      } else if (r < 0.54) {
        kind = 'orange';
        geo = orangeGeo;
        mat = orangeMat;
        color = 0xf97316;
      } else if (r < 0.77) {
        kind = 'berry';
        geo = berryGeo;
        mat = berryMat;
        color = 0xa855f7;
      }

      const group = new THREE.Group();
      const mesh = new THREE.Mesh(geo, mat);
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      group.add(mesh, hitMesh);

      const x = (Math.random() - 0.5) * 4.2;
      const y = -4.2;
      const z = (Math.random() - 0.5) * 0.8;
      group.position.set(x, y, z);
      scene.add(group);

      const targetObj: LaunchedTarget = {
        group,
        hitMesh,
        kind,
        color,
        x,
        y,
        z,
        vx: -x * 0.28 + (Math.random() - 0.5) * 0.9,
        vy: 8.6 + Math.random() * 2.2,
        rotVx: (Math.random() - 0.5) * 4,
        rotVy: (Math.random() - 0.5) * 4,
        sliced: false,
      };
      hitMesh.userData = { target: targetObj };
      targets.push(targetObj);
      hitMeshes.push(hitMesh);
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let slicing = false;

    const sliceAtClient = (clientX: number, clientY: number, emitTrail: boolean) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (emitTrail) {
        const pt = new THREE.Vector3();
        raycaster.ray.at(camera.position.z, pt);
        const tr = new THREE.Mesh(sparkGeo, trailMat);
        tr.position.copy(pt);
        scene.add(tr);
        particles.push({ mesh: tr, vx: 0, vy: 0, vz: 0, life: 0.22, rot: false });
      }

      const hits = raycaster.intersectObjects(hitMeshes);
      if (hits.length === 0) return;

      for (const hit of hits) {
        const t = hit.object.userData.target as LaunchedTarget | undefined;
        if (!t || t.sliced) continue;
        t.sliced = true;
        spawnSplash(t.x, t.y, t.z, t.color);
        const idx = targets.indexOf(t);
        if (idx !== -1) removeTargetAt(idx);

        if (t.kind === 'bomb') {
          st.combo = 0;
          st.lives -= 1;
          setCombo(0);
          setLives(st.lives);
          sfx.lose();
          triggerHaptic('medium');
          showFeedback('💣 TRÚNG BOM! -1❤️');
          if (st.lives <= 0) finishGame();
        } else {
          st.combo += 1;
          const gained = t.kind === 'star' ? 80 : 25 + Math.min(35, (st.combo - 1) * 5);
          st.score += gained;
          setCombo(st.combo);
          setScore(st.score);
          onLiveScore?.(st.score);
          sfx.eat();
          triggerHaptic('light');
          showFeedback(t.kind === 'star' ? `🌟 SIÊU SAO +${gained}đ!` : `⚔️ +${gained}đ`);
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      slicing = true;
      sliceAtClient(e.clientX, e.clientY, true);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!slicing) return;
      sliceAtClient(e.clientX, e.clientY, true);
    };
    const onPointerUp = () => {
      slicing = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    resetFnRef.current = () => {
      sfx.click();
      while (targets.length > 0) removeTargetAt(0);
      stateRef.current = {
        score: 0,
        timeLeft: MATCH_SECONDS,
        lives: 3,
        combo: 0,
        started: true,
        paused: false,
        over: false,
      };
      setScore(0);
      setTimeLeft(MATCH_SECONDS);
      setLives(3);
      setCombo(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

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
    let spawnTimer = 0.2;
    let uiTick = 0;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.06, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const st = stateRef.current;

      halo.rotation.z = now * 0.0005;

      if (st.started && !st.paused && !st.over) {
        st.timeLeft = Math.max(0, st.timeLeft - dt);
        uiTick += dt;
        if (uiTick >= 0.2) {
          uiTick = 0;
          setTimeLeft(Math.ceil(st.timeLeft));
        }
        if (st.timeLeft <= 0) finishGame();

        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          const wave = Math.random() < 0.45 ? 2 : 1;
          for (let i = 0; i < wave; i++) spawnTarget();
          const elapsed = MATCH_SECONDS - st.timeLeft;
          spawnTimer = Math.max(0.62, 1.15 - elapsed * 0.011);
        }

        for (let i = targets.length - 1; i >= 0; i--) {
          const t = targets[i];
          t.vy -= 9.5 * dt;
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.group.position.set(t.x, t.y, t.z);
          t.group.rotation.x += t.rotVx * dt;
          t.group.rotation.y += t.rotVy * dt;
          if (t.y < -5.2 && t.vy < 0) {
            removeTargetAt(i);
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt * 1.8;
        if (p.life <= 0) {
          scene.remove(p.mesh);
          particles.splice(i, 1);
        } else {
          if (p.rot) {
            p.vy -= 8.0 * dt;
            p.mesh.rotation.x += dt * 7;
            p.mesh.rotation.z += dt * 5;
          }
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.mesh.scale.setScalar(Math.max(0.05, p.life));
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
      while (targets.length > 0) removeTargetAt(0);
      particles.forEach((p) => scene.remove(p.mesh));
      haloGeo.dispose();
      haloMat.dispose();
      melonGeo.dispose();
      orangeGeo.dispose();
      berryGeo.dispose();
      starGeo.dispose();
      bombGeo.dispose();
      halfGeo.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      sparkGeo.dispose();
      melonMat.dispose();
      orangeMat.dispose();
      berryMat.dispose();
      starMat.dispose();
      bombMat.dispose();
      trailMat.dispose();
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
          ⚔️ {score} đ {combo >= 2 && <span className="text-amber-300 ml-1">🔥x{combo}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-amber-300">
            ⏱ {timeLeft}s
          </div>
          <div className="glass-panel rounded-xl px-2 py-1.5 text-xs font-bold">
            {'❤️'.repeat(Math.max(0, lives))}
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

      {feedback && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/60 text-sm font-black text-white whitespace-nowrap">
          {feedback}
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#070A18] touch-none" />

      {/* Legend Strip */}
      <div className="relative z-10 px-3 py-2 bg-slate-950/92 border-t border-fuchsia-500/25 flex items-center justify-around text-[11px] font-bold">
        <span className="text-emerald-300">🍈 Quả +25đ</span>
        <span className="text-amber-300">🌟 Siêu Sao +80đ</span>
        <span className="text-rose-400">💣 Bom né! -1❤️</span>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">⚔️</div>
          <h2 className="text-xl font-black text-white glow-text-3d">CHÉM HOA QUẢ 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Vuốt hoặc chạm thẳng vào trái cây 3D đang bay lên để chém đôi & nhận combo! Né bom đỏ nhé!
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
          <div className="text-xl font-black text-emerald-300">☁️ ĐÃ LƯU TRẬN ĐẤU</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ • còn {timeLeft}s
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục chém
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HẾT GIỜ!</div>
          <div className="text-base font-black text-emerald-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> Tổng điểm: {score} đ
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
