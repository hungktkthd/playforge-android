import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Crosshair, Pause, Play, RotateCcw, Shield, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Defense3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const DOME_XS = [-3.0, 0, 3.0];
const DOME_Y = -3.2;

interface Threat {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetDome: number;
  alive: boolean;
  mesh: THREE.Mesh;
}

interface Blast {
  x: number;
  y: number;
  age: number;
  maxAge: number;
  kills: number;
  mesh: THREE.Mesh;
}

export const Defense3DGame: React.FC<Defense3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initWave =
    !inRoom && typeof savedCheckpoint?.wave === 'number' ? Math.max(1, savedCheckpoint.wave) : 1;
  const initDomes: boolean[] =
    !inRoom && Array.isArray(savedCheckpoint?.domes) && savedCheckpoint.domes.length === 3
      ? savedCheckpoint.domes.map(Boolean)
      : [true, true, true];
  if (!initDomes.some(Boolean)) {
    initDomes[0] = initDomes[1] = initDomes[2] = true;
  }

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [wave, setWave] = useState(initWave);
  const [domesAlive, setDomesAlive] = useState<number>(initDomes.filter(Boolean).length);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    wave: initWave,
    killsInWave: 0,
    domes: [...initDomes],
    spawnTimer: 0.6,
    laserTimer: 0,
    bannerTimer: 0,
    clock: 0,
  });

  const fireAtRef = useRef<(tx: number, ty: number) => void>(() => {});
  const fireSectorRef = useRef<(sector: 'left' | 'mid' | 'right') => void>(() => {});
  const clearWorldRef = useRef<() => void>(() => {});
  const syncDomesRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.2) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    clearWorldRef.current();
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.wave = resume ? initWave : 1;
    st.killsInWave = 0;
    st.domes = resume ? [...initDomes] : [true, true, true];
    st.spawnTimer = 0.5;
    st.laserTimer = 0;
    st.phase = 'playing';
    setScore(st.score);
    setWave(st.wave);
    setDomesAlive(st.domes.filter(Boolean).length);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục Đợt ${st.wave}` : `✈️ Đợt ${st.wave}! Bảo vệ 3 vòm!`);
    st.bannerTimer = 1.2;
    if (!resume) onSaveCheckpoint?.(null, '');
    syncDomesRef.current();
    renderOnceRef.current();
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready' || st.phase === 'over') return;
    if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
      renderOnceRef.current();
    } else {
      st.phase = 'paused';
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, wave: st.wave, domes: [...st.domes] },
        `Đợt ${st.wave} • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x050814, 0.015);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.55);
      const halfVFov = (48 * Math.PI) / 360;
      const distW = 4.9 / (Math.tan(halfVFov) * aspect);
      const distH = 5.2 / Math.tan(halfVFov);
      camera.position.set(0, 0.1, Math.max(10.8, Math.min(22.0, Math.max(distW, distH))));
      camera.lookAt(0, 0.1, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.2);
    dir.position.set(4, 10, 10);
    scene.add(dir);

    // Ground platform
    const groundGeo = new THREE.BoxGeometry(12, 0.5, 2.2);
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.set(0, DOME_Y - 0.25, 0);
    scene.add(ground);

    // 3 Holographic City Domes
    const domeGeo = new THREE.SphereGeometry(0.95, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const domeMats = DOME_XS.map(
      () =>
        new THREE.MeshStandardMaterial({
          color: 0x00f0ff,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.7,
          transparent: true,
          opacity: 0.85,
          roughness: 0.2,
        })
    );
    const domeMeshes = DOME_XS.map((x, idx) => {
      const m = new THREE.Mesh(domeGeo, domeMats[idx]);
      m.position.set(x, DOME_Y, 0);
      scene.add(m);
      return m;
    });

    const syncDomes = () => {
      stateRef.current.domes.forEach((alive, i) => {
        domeMats[i].color.setHex(alive ? 0x00f0ff : 0x334155);
        domeMats[i].emissive.setHex(alive ? 0x0ea5e9 : 0x0f172a);
        domeMats[i].opacity = alive ? 0.85 : 0.35;
      });
    };
    syncDomesRef.current = syncDomes;
    syncDomes();

    // Central laser turret
    const turretGeo = new THREE.BoxGeometry(0.32, 0.9, 0.32);
    const turretMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.5,
    });
    const turret = new THREE.Mesh(turretGeo, turretMat);
    turret.position.set(0, DOME_Y + 0.95, 0.25);
    scene.add(turret);

    // Laser beam line
    const laserMat = new THREE.LineBasicMaterial({ color: 0x38bdf8 });
    const laserGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, DOME_Y + 0.95, 0.25),
      new THREE.Vector3(0, 2, 0),
    ]);
    const laserLine = new THREE.Line(laserGeo, laserMat);
    laserLine.visible = false;
    scene.add(laserLine);

    const threatGeo = new THREE.OctahedronGeometry(0.34, 0);
    const threatMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.85,
    });
    const blastGeo = new THREE.SphereGeometry(1, 16, 16);

    const threats: Threat[] = [];
    const blasts: Blast[] = [];

    const clearWorld = () => {
      while (threats.length > 0) scene.remove(threats.pop()!.mesh);
      while (blasts.length > 0) {
        const b = blasts.pop()!;
        scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
      }
      laserLine.visible = false;
    };
    clearWorldRef.current = clearWorld;

    const fireAt = (tx: number, ty: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      const cx = Math.max(-4.8, Math.min(4.8, tx));
      const cy = Math.max(DOME_Y + 0.5, Math.min(4.8, ty));

      const originX = 0;
      const originY = DOME_Y + 0.95;
      turret.rotation.z = -Math.atan2(cx - originX, cy - originY);

      const posAttr = laserGeo.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, originX, originY, 0.25);
      posAttr.setXYZ(1, cx, cy, 0.1);
      posAttr.needsUpdate = true;
      laserLine.visible = true;
      st.laserTimer = 0.14;

      const bm = new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.55,
      });
      const blastMesh = new THREE.Mesh(blastGeo, bm);
      blastMesh.position.set(cx, cy, 0);
      blastMesh.scale.setScalar(0.2);
      scene.add(blastMesh);
      blasts.push({ x: cx, y: cy, age: 0, maxAge: 0.36, kills: 0, mesh: blastMesh });
      sfx.shoot();
      triggerHaptic('light');
    };
    fireAtRef.current = fireAt;

    const fireSector = (sector: 'left' | 'mid' | 'right') => {
      const alive = threats.filter((t) => t.alive);
      let candidates = alive;
      if (sector === 'left') candidates = alive.filter((t) => t.x < -1.2);
      else if (sector === 'right') candidates = alive.filter((t) => t.x > 1.2);
      else candidates = alive.filter((t) => t.x >= -1.2 && t.x <= 1.2);

      const pool = candidates.length > 0 ? candidates : alive;
      if (pool.length > 0) {
        const lowest = pool.reduce((best, t) => (t.y < best.y ? t : best), pool[0]);
        fireAt(lowest.x, lowest.y - 0.15);
      } else {
        const fx = sector === 'left' ? -2.8 : sector === 'right' ? 2.8 : 0;
        fireAt(fx, 0.9);
      }
    };
    fireSectorRef.current = fireSector;

    const spawnThreat = () => {
      const st = stateRef.current;
      const intactIdx = st.domes
        .map((ok, i) => (ok ? i : -1))
        .filter((i) => i >= 0);
      if (intactIdx.length === 0) return;
      const targetDome = intactIdx[Math.floor(Math.random() * intactIdx.length)];
      const sx = (Math.random() - 0.5) * 8.4;
      const sy = 4.9;
      const tx = DOME_XS[targetDome];
      const ty = DOME_Y + 0.35;
      const dist = Math.hypot(tx - sx, ty - sy) || 1;
      const speed = Math.min(3.1, 1.3 + st.wave * 0.22);
      const m = new THREE.Mesh(threatGeo, threatMat);
      m.position.set(sx, sy, 0);
      scene.add(m);
      threats.push({
        x: sx,
        y: sy,
        vx: ((tx - sx) / dist) * speed,
        vy: ((ty - sy) / dist) * speed,
        targetDome,
        alive: true,
        mesh: m,
      });
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hitPt = new THREE.Vector3();
    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(zPlane, hitPt)) {
        fireAt(hitPt.x, hitPt.y);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const renderOnce = () => {
      renderer?.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

    let raf = 0;
    let lastTime = performance.now();

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;

      if (st.phase === 'playing') {
        st.clock += dt;
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }
        if (st.laserTimer > 0) {
          st.laserTimer -= dt;
          if (st.laserTimer <= 0) laserLine.visible = false;
        }

        // Dome idle pulse
        domeMeshes.forEach((m, i) => {
          if (st.domes[i]) {
            m.scale.setScalar(1 + Math.sin(st.clock * 3 + i) * 0.025);
          } else {
            m.scale.setScalar(0.85);
          }
        });

        // Spawn meteors
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          st.spawnTimer = Math.max(0.65, 1.5 - st.wave * 0.1);
          spawnThreat();
        }

        // Update blasts & vaporize threats
        for (let i = blasts.length - 1; i >= 0; i--) {
          const b = blasts[i];
          b.age += dt;
          const p = Math.min(1, b.age / b.maxAge);
          const radius = 0.25 + Math.sin(p * Math.PI) * 1.45;
          b.mesh.scale.setScalar(Math.max(0.1, radius));
          (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.65);

          for (const t of threats) {
            if (!t.alive) continue;
            if (Math.hypot(t.x - b.x, t.y - b.y) <= radius + 0.34) {
              t.alive = false;
              scene.remove(t.mesh);
              b.kills += 1;
              st.killsInWave += 1;
              const pts = b.kills >= 2 ? 60 : 35;
              st.score += pts;
              setScore(st.score);
              onLiveScore?.(st.score);
              sfx.explode();
              triggerHaptic('light');
              if (st.killsInWave >= 10) {
                st.killsInWave = 0;
                st.wave += 1;
                st.score += 100;
                setWave(st.wave);
                setScore(st.score);
                onLiveScore?.(st.score);
                showBanner(`🎉 Đợt ${st.wave}! +100đ`, 1.2);
                sfx.win();
              }
            }
          }

          if (b.age >= b.maxAge) {
            scene.remove(b.mesh);
            (b.mesh.material as THREE.Material).dispose();
            blasts.splice(i, 1);
          }
        }

        // Update threats
        for (let i = threats.length - 1; i >= 0; i--) {
          const t = threats[i];
          if (!t.alive) {
            threats.splice(i, 1);
            continue;
          }
          t.x += t.vx * dt;
          t.y += t.vy * dt;
          t.mesh.position.set(t.x, t.y, 0);
          t.mesh.rotation.x += dt * 3;
          t.mesh.rotation.y += dt * 2.5;

          if (t.y <= DOME_Y + 0.65) {
            t.alive = false;
            scene.remove(t.mesh);
            threats.splice(i, 1);
            if (st.domes[t.targetDome]) {
              st.domes[t.targetDome] = false;
              syncDomes();
              const aliveCount = st.domes.filter(Boolean).length;
              setDomesAlive(aliveCount);
              sfx.lose();
              triggerHaptic('medium');
              if (aliveCount === 0) {
                if (inRoom) {
                  st.domes = [true, true, true];
                  syncDomes();
                  setDomesAlive(3);
                  showBanner('🔄 Khôi phục khiên!', 1.0);
                } else {
                  st.phase = 'over';
                  setPhase('over');
                  onSaveCheckpoint?.(null, '', { score: st.score });
                  onSubmitScore?.(st.score);
                }
              } else {
                showBanner(`💥 Mất 1 vòm! Còn ${aliveCount}`, 1.0);
              }
            }
          }
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      fitCamera();
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      clearWorld();
      groundGeo.dispose();
      groundMat.dispose();
      domeGeo.dispose();
      domeMats.forEach((m) => m.dispose());
      turretGeo.dispose();
      turretMat.dispose();
      laserGeo.dispose();
      laserMat.dispose();
      threatGeo.dispose();
      threatMat.dispose();
      blastGeo.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      if (e.key === '1' || e.key === 'a' || e.key === 'A') fireSectorRef.current('left');
      else if (e.key === '2' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        fireSectorRef.current('mid');
      } else if (e.key === '3' || e.key === 'd' || e.key === 'D') fireSectorRef.current('right');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#050814' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-violet-400/35 text-xs font-bold text-violet-200">
            Đợt {wave}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900/90 border border-cyan-500/35 text-xs font-bold text-cyan-300">
            <Shield className="w-3.5 h-3.5" /> {domesAlive}/3
          </div>
          {!inRoom && phase !== 'ready' && phase !== 'over' && (
            <button
              type="button"
              onClick={togglePause}
              aria-label={phase === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}
              className="p-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200"
            >
              {phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* 3D Sky */}
      <div ref={mountRef} className="flex-1 min-h-0 relative touch-none" />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-cyan-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Sector Interceptors */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 grid grid-cols-3 gap-2 relative z-10">
        <button
          type="button"
          aria-label="Bắn khu vực trái"
          onClick={() => fireSectorRef.current('left')}
          className="touch-btn py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-xs font-black text-cyan-200 flex items-center justify-center gap-1"
        >
          <Crosshair className="w-3.5 h-3.5" /> Trái
        </button>
        <button
          type="button"
          aria-label="Bắn khu vực giữa"
          onClick={() => fireSectorRef.current('mid')}
          className="touch-btn py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 text-xs font-black flex items-center justify-center gap-1"
        >
          <Crosshair className="w-3.5 h-3.5" /> Giữa
        </button>
        <button
          type="button"
          aria-label="Bắn khu vực phải"
          onClick={() => fireSectorRef.current('right')}
          className="touch-btn py-3 rounded-xl bg-slate-900 border border-cyan-500/40 text-xs font-black text-cyan-200 flex items-center justify-center gap-1"
        >
          <Crosshair className="w-3.5 h-3.5" /> Phải
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/72 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">✈️</div>
          <h2 className="text-2xl font-black text-white">Phòng Không Laser 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Chạm bầu trời 3D (hoặc bấm nút Trái / Giữa / Phải) phóng sóng xung kích plasma đánh chặn mưa thiên thạch bảo vệ 3 vòm năng lượng!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC ĐỢT ${initWave} (${initScore} đ)`
              : 'KÍCH HOẠT PHÁO LASER'}
          </button>
          {savedCheckpoint && initScore > 0 && (
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chơi lại từ đầu
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Đã tự lưu: Đợt {wave} • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-cyan-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục bảo vệ
          </button>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Chơi lại từ đầu
          </button>
        </div>
      )}

      {/* Game Over Overlay */}
      {phase === 'over' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <Trophy className="w-12 h-12 text-amber-400" />
          <h3 className="text-xl font-black text-white">Thành phố đã thất thủ!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Vượt tới Đợt {wave}
          </div>
          <div className="text-3xl font-black text-cyan-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
