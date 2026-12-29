import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Trophy, Zap } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface SpaceShooter3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

export const SpaceShooter3DGame: React.FC<SpaceShooter3DGameProps> = ({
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
  const [wave, setWave] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.wave || 1) : 1));
  const [lives, setLives] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.lives || 3) : 3));
  const [blastSecs, setBlastSecs] = useState(0);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom || hasSaved));
  const [paused, setPaused] = useState(hasSaved);
  const [gameOver, setGameOver] = useState(false);

  const stateRef = useRef({
    targetX: 0,
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    wave: hasSaved ? Number(savedCheckpoint.wave || 1) : 1,
    lives: hasSaved ? Number(savedCheckpoint.lives || 3) : 3,
    blastCd: 0,
    started: Boolean(inRoom || hasSaved),
    paused: hasSaved,
    over: false,
  });

  const startMission = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
  };

  const fireWaveRef = useRef<() => void>(() => {});
  const resetRef = useRef<() => void>(() => {});

  const togglePause = () => {
    if (stateRef.current.over || inRoom) return;
    sfx.click();
    const next = !stateRef.current.paused;
    stateRef.current.paused = next;
    setPaused(next);
    if (next) {
      const st = stateRef.current;
      onSaveCheckpoint?.(
        { score: st.score, wave: st.wave, lives: st.lives },
        `Đợt ${st.wave} • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        stateRef.current.targetX = Math.max(-4.5, stateRef.current.targetX - 0.8);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        stateRef.current.targetX = Math.min(4.5, stateRef.current.targetX + 0.8);
      } else if (e.code === 'Space') {
        e.preventDefault();
        fireWaveRef.current();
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
    const h = container.clientHeight || 520;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x040712, 1);
    renderer.domElement.style.backgroundColor = '#040712';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x040712, 0.015);

    const camera = new THREE.PerspectiveCamera(58, w / h, 0.1, 140);
    camera.position.set(0, 7.6, 11.4);
    camera.lookAt(0, 0, -9);

    scene.add(new THREE.AmbientLight(0x94a3b8, 0.75));
    const key = new THREE.DirectionalLight(0x00f0ff, 1.3);
    key.position.set(6, 12, 8);
    scene.add(key);

    // Starfield
    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 44;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 18;
      starPos[i * 3 + 2] = -Math.random() * 80 + 10;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe0f2fe, size: 0.14 });
    scene.add(new THREE.Points(starGeo, starMat));

    // Player Starfighter
    const ship = new THREE.Group();
    const hullGeo = new THREE.ConeGeometry(0.65, 2.2, 6);
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      metalness: 0.65,
      roughness: 0.25,
    });
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.rotation.x = -Math.PI / 2;
    ship.add(hull);

    const wingGeo = new THREE.BoxGeometry(2.6, 0.12, 0.8);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7c3aed, emissiveIntensity: 0.55 });
    const wings = new THREE.Mesh(wingGeo, wingMat);
    wings.position.set(0, 0, 0.35);
    ship.add(wings);

    const shipLight = new THREE.PointLight(0x00f0ff, 8, 8);
    shipLight.position.set(0, 0.4, 1.2);
    ship.add(shipLight);

    ship.position.set(0, 0, 1.8);
    scene.add(ship);

    // Shared geometries/materials
    const laserGeo = new THREE.BoxGeometry(0.14, 0.14, 1.15);
    const laserMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const waveMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const rockGeo = new THREE.DodecahedronGeometry(0.95, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.45, flatShading: true });
    const droneGeo = new THREE.OctahedronGeometry(0.85, 0);
    const droneMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.65 });
    const healGeo = new THREE.IcosahedronGeometry(0.55, 0);
    const healMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.9 });
    const shardGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);

    const lasers: { mesh: THREE.Mesh; vz: number; vx: number; big?: boolean }[] = [];
    const enemies: { mesh: THREE.Mesh; kind: 'rock' | 'drone' | 'heal'; hp: number; vz: number }[] = [];
    const shards: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const spawnExplosion = (pos: THREE.Vector3, mat: THREE.Material) => {
      for (let i = 0; i < 8; i++) {
        const m = new THREE.Mesh(shardGeo, mat);
        m.position.copy(pos);
        scene.add(m);
        shards.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
          vz: (Math.random() - 0.5) * 0.35,
          life: 1,
        });
      }
    };

    const clearDynamic = () => {
      lasers.forEach((l) => scene.remove(l.mesh));
      enemies.forEach((e) => scene.remove(e.mesh));
      shards.forEach((s) => scene.remove(s.mesh));
      lasers.length = 0;
      enemies.length = 0;
      shards.length = 0;
    };

    fireWaveRef.current = () => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over || st.blastCd > 0) return;
      st.blastCd = 240;
      setBlastSecs(4);
      sfx.win();
      triggerHaptic('medium');
      for (let i = -3; i <= 3; i++) {
        const l = new THREE.Mesh(laserGeo, waveMat);
        l.scale.set(1.8, 1.8, 1.6);
        l.position.set(ship.position.x + i * 0.35, 0, ship.position.z - 1.2);
        scene.add(l);
        lasers.push({ mesh: l, vz: -1.15, vx: i * 0.08, big: true });
      }
    };

    resetRef.current = () => {
      sfx.click();
      clearDynamic();
      stateRef.current = {
        targetX: 0,
        score: 0,
        wave: 1,
        lives: 3,
        blastCd: 0,
        started: true,
        paused: false,
        over: false,
      };
      ship.position.x = 0;
      setScore(0);
      setWave(1);
      setLives(3);
      setBlastSecs(0);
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
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let tick = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const st = stateRef.current;

      // Drift background stars always
      const posAttr = starGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < starCount; i++) {
        let z = posAttr.getZ(i) + (st.paused ? 0.06 : 0.32);
        if (z > 12) z = -68;
        posAttr.setZ(i, z);
      }
      posAttr.needsUpdate = true;

      if (st.started && !st.paused && !st.over) {
        tick++;
        if (st.blastCd > 0) {
          st.blastCd--;
          if (st.blastCd % 60 === 0) setBlastSecs(Math.ceil(st.blastCd / 60));
        }

        const dx = st.targetX - ship.position.x;
        ship.position.x += dx * 0.18;
        ship.rotation.z = -dx * 0.22;

        // Auto-fire cyan lasers
        if (tick % 11 === 0) {
          const l = new THREE.Mesh(laserGeo, laserMat);
          l.position.set(ship.position.x, 0, ship.position.z - 1.35);
          scene.add(l);
          lasers.push({ mesh: l, vz: -0.95, vx: 0 });
          if (tick % 22 === 0) sfx.shoot();
        }

        // Spawn wave targets
        const spawnRate = Math.max(22, 48 - st.wave * 3);
        if (tick % spawnRate === 0) {
          const x = (Math.random() - 0.5) * 9.0;
          const r = Math.random();
          if (r < 0.1 && st.lives < 3) {
            const m = new THREE.Mesh(healGeo, healMat);
            m.position.set(x, 0, -48);
            scene.add(m);
            enemies.push({ mesh: m, kind: 'heal', hp: 1, vz: 0.26 });
          } else if (r < 0.42) {
            const m = new THREE.Mesh(droneGeo, droneMat);
            m.position.set(x, 0, -48);
            scene.add(m);
            enemies.push({ mesh: m, kind: 'drone', hp: 2, vz: 0.24 + st.wave * 0.025 });
          } else {
            const m = new THREE.Mesh(rockGeo, rockMat);
            m.position.set(x, 0, -48);
            scene.add(m);
            enemies.push({ mesh: m, kind: 'rock', hp: 1, vz: 0.28 + st.wave * 0.028 });
          }
        }

        // Update lasers
        for (let i = lasers.length - 1; i >= 0; i--) {
          const l = lasers[i];
          l.mesh.position.z += l.vz;
          l.mesh.position.x += l.vx;
          if (l.mesh.position.z < -56) {
            scene.remove(l.mesh);
            lasers.splice(i, 1);
          }
        }

        // Update enemies & collisions
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          e.mesh.position.z += e.vz;
          e.mesh.rotation.x += 0.03;
          e.mesh.rotation.y += 0.04;

          let destroyed = false;
          for (let j = lasers.length - 1; j >= 0; j--) {
            if (e.kind === 'heal') break;
            const l = lasers[j];
            if (l.mesh.position.distanceTo(e.mesh.position) < 1.3) {
              e.hp -= l.big ? 3 : 1;
              if (!l.big) {
                scene.remove(l.mesh);
                lasers.splice(j, 1);
              }
              if (e.hp <= 0) {
                destroyed = true;
                spawnExplosion(e.mesh.position, e.kind === 'drone' ? droneMat : rockMat);
                sfx.explode();
                const pts = e.kind === 'drone' ? 35 : 20;
                st.score += pts;
                const nextWave = Math.floor(st.score / 250) + 1;
                if (nextWave > st.wave) {
                  st.wave = nextWave;
                  setWave(nextWave);
                }
                setScore(st.score);
                onLiveScore?.(st.score);
                scene.remove(e.mesh);
                enemies.splice(i, 1);
                break;
              }
            }
          }
          if (destroyed) continue;

          // Ship collision
          if (e.mesh.position.distanceTo(ship.position) < 1.35) {
            if (e.kind === 'heal') {
              st.lives = Math.min(3, st.lives + 1);
              setLives(st.lives);
              sfx.eat();
            } else {
              spawnExplosion(e.mesh.position, rockMat);
              sfx.explode();
              triggerHaptic('medium');
              st.lives -= 1;
              setLives(st.lives);
              if (st.lives <= 0) {
                st.over = true;
                setGameOver(true);
                onSaveCheckpoint?.(null, '', { score: st.score });
                if (st.score > 0) onSubmitScore?.(st.score);
              }
            }
            scene.remove(e.mesh);
            enemies.splice(i, 1);
            continue;
          }

          if (e.mesh.position.z > 9) {
            scene.remove(e.mesh);
            enemies.splice(i, 1);
          }
        }
      }

      // Shards
      for (let i = shards.length - 1; i >= 0; i--) {
        const s = shards[i];
        s.life -= 0.045;
        if (s.life <= 0) {
          scene.remove(s.mesh);
          shards.splice(i, 1);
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
      clearDynamic();
      starGeo.dispose();
      starMat.dispose();
      hullGeo.dispose();
      hullMat.dispose();
      wingGeo.dispose();
      wingMat.dispose();
      laserGeo.dispose();
      laserMat.dispose();
      waveMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
      droneGeo.dispose();
      droneMat.dispose();
      healGeo.dispose();
      healMat.dispose();
      shardGeo.dispose();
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
    stateRef.current.targetX = Math.max(-4.5, Math.min(4.5, norm * 4.8));
  };

  return (
    <div className="relative flex flex-col h-full w-full bg-[#040712]">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🚀 {score} đ • Đợt {wave}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-xs">
            {'❤️'.repeat(Math.max(0, lives)) || '💀'}
          </div>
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

      {/* 3D Canvas */}
      <div
        ref={mountRef}
        className="flex-1 w-full touch-none bg-[#040712]"
        onPointerDown={(e) => steerByPointer(e.clientX)}
        onPointerMove={(e) => {
          if (e.buttons > 0 || e.pointerType === 'touch') steerByPointer(e.clientX);
        }}
      />

      {/* Bottom Steer + Super Blast Controls */}
      <div className="p-2.5 bg-slate-950/90 border-t border-violet-500/25 flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <button
            type="button"
            onPointerDown={() => (stateRef.current.targetX = Math.max(-4.5, stateRef.current.targetX - 1.15))}
            className="btn-3d touch-btn px-3.5 py-2.5 rounded-xl bg-slate-800/90 border border-cyan-500/40 text-cyan-300"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={() => (stateRef.current.targetX = Math.min(4.5, stateRef.current.targetX + 1.15))}
            className="btn-3d touch-btn px-3.5 py-2.5 rounded-xl bg-slate-800/90 border border-cyan-500/40 text-cyan-300"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        <button
          type="button"
          disabled={blastSecs > 0}
          onClick={() => fireWaveRef.current()}
          className="btn-3d touch-btn flex-1 max-w-[180px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5"
        >
          <Zap className="w-4 h-4 fill-current" />
          {blastSecs === 0 ? 'SIÊU ĐẠN' : `Nạp ${blastSecs}s`}
        </button>
      </div>

      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🚀</div>
          <h2 className="text-xl font-black text-white glow-text-3d">BẮN THIÊN THẠCH 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Kéo tay hoặc bấm ◀/▶ để né & bắn tự động. Gom orb xanh lá hồi máu & tung SIÊU ĐẠN càn quét!
          </p>
          <button
            type="button"
            onClick={startMission}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> XUẤT KÍCH
          </button>
        </div>
      )}

      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU TRẬN CHIẾN</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Đợt {wave} • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Chiến tiếp
          </button>
        </div>
      )}

      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">PHI THUYỀN BỊ HẠ!</div>
          <div className="text-base font-black text-cyan-300">
            Đợt {wave} • Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-violet-500 to-cyan-500 text-white font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
