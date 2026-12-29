import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Target3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const MATCH_SECONDS = 45;

interface TargetEntity {
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  age: number;
  life: number;
  active: boolean;
}

export const Target3DGame: React.FC<Target3DGameProps> = ({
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
  const [hitsCount, setHitsCount] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.hits || 0) : 0));
  const [shotsCount, setShotsCount] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.shots || 0) : 0));
  const [combo, setCombo] = useState(0);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    timeLeft: hasSaved ? Number(savedCheckpoint.timeLeft || MATCH_SECONDS) : MATCH_SECONDS,
    hits: hasSaved ? Number(savedCheckpoint.hits || 0) : 0,
    shots: hasSaved ? Number(savedCheckpoint.shots || 0) : 0,
    combo: 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
  });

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
        { score: st.score, timeLeft: Math.ceil(st.timeLeft), hits: st.hits, shots: st.shots },
        `Bắn bia • ${st.score} đ (${Math.ceil(st.timeLeft)}s)`,
        { score: st.score }
      );
    }
  };

  // Wall-clock countdown timer (accurate even on slow software WebGL)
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
      const halfSpan = 3.1;
      const dist = halfSpan / (Math.tan((48 * Math.PI) / 360) * aspect);
      const z = Math.max(8.8, Math.min(12.8, dist + 1.5));
      camera.position.set(0, 0.2, z);
      camera.lookAt(0, 0.2, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 10, 9);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 12, 22);
    cyanLight.position.set(-4, 2, 4);
    scene.add(cyanLight);

    // Cyber range depth rings
    const bgRingGeo = new THREE.TorusGeometry(3.2, 0.05, 8, 48);
    const bgRingMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.28 });
    [-2.5, -5.5].forEach((rz, idx) => {
      const r = new THREE.Mesh(bgRingGeo, bgRingMat);
      r.position.set(0, 0.2, rz);
      r.scale.setScalar(1 + idx * 0.25);
      scene.add(r);
    });

    // Shared target geometries/materials
    const outerGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.14, 28);
    const midGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.18, 24);
    const bullGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 20);
    const hitGeo = new THREE.SphereGeometry(1.02, 10, 10);

    const outerMat = new THREE.MeshStandardMaterial({ color: 0x00f0ff, emissive: 0x0284c7, emissiveIntensity: 0.65 });
    const midMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, emissive: 0x7e22ce, emissiveIntensity: 0.7 });
    const bullMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.95 });
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const targets: TargetEntity[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    for (let i = 0; i < 3; i++) {
      const group = new THREE.Group();
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.rotation.x = Math.PI / 2;
      const mid = new THREE.Mesh(midGeo, midMat);
      mid.rotation.x = Math.PI / 2;
      const bull = new THREE.Mesh(bullGeo, bullMat);
      bull.rotation.x = Math.PI / 2;
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      group.add(outer, mid, bull, hitMesh);
      group.visible = false;
      scene.add(group);
      const ent: TargetEntity = { group, hitMesh, x: 0, y: 0, z: 0, age: 0, life: 2.2, active: false };
      hitMesh.userData = { ent };
      targets.push(ent);
      hitMeshes.push(hitMesh);
    }

    // Sparks pool
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const sparkMatGold = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const sparkMatCyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const spawnBurst = (x: number, y: number, z: number, bullseye: boolean) => {
      const mat = bullseye ? sparkMatGold : sparkMatCyan;
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(sparkGeo, mat);
        m.position.set(x, y, z);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 4.5,
          vy: (Math.random() - 0.5) * 4.5,
          vz: (Math.random() - 0.5) * 2.5,
          life: 0.55,
        });
      }
    };

    const flash = (msg: string) => {
      setFeedback(msg);
      setTimeout(() => setFeedback(null), 650);
    };

    const spawnTarget = (t: TargetEntity) => {
      t.x = (Math.random() - 0.5) * 3.8;
      t.y = -1.6 + Math.random() * 3.6;
      t.z = -Math.random() * 1.6;
      t.age = 0;
      const elapsed = MATCH_SECONDS - stateRef.current.timeLeft;
      t.life = Math.max(1.25, 2.5 - elapsed * 0.025);
      t.active = true;
      t.group.position.set(t.x, t.y, t.z);
      t.group.scale.setScalar(0.1);
      t.group.visible = true;
    };

    // Start with 2 visible targets immediately
    spawnTarget(targets[0]);
    spawnTarget(targets[1]);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      st.shots += 1;
      setShotsCount(st.shots);

      const hits = raycaster.intersectObjects(hitMeshes.filter((m) => (m.userData.ent as TargetEntity).active));
      if (hits.length === 0) {
        st.combo = 0;
        setCombo(0);
        sfx.shoot();
        return;
      }

      const ent = hits[0].object.userData.ent as TargetEntity;
      const dist = Math.hypot(hits[0].point.x - ent.x, hits[0].point.y - ent.y);
      const isBull = dist < 0.36;
      st.hits += 1;
      st.combo += 1;
      const gained = (isBull ? 50 : 25) + Math.min(30, (st.combo - 1) * 5);
      st.score += gained;
      setHitsCount(st.hits);
      setCombo(st.combo);
      setScore(st.score);
      onLiveScore?.(st.score);
      spawnBurst(ent.x, ent.y, ent.z, isBull);
      ent.active = false;
      ent.group.visible = false;
      spawnTarget(ent);
      if (isBull) {
        sfx.win();
        flash(`🎯 TÂM VÀNG +${gained}đ!`);
      } else {
        sfx.score();
        flash(`✨ +${gained}đ`);
      }
      triggerHaptic('light');
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    renderOnceRef.current = () => {
      renderer?.render(scene, camera);
    };

    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        timeLeft: MATCH_SECONDS,
        hits: 0,
        shots: 0,
        combo: 0,
        started: true,
        paused: false,
        over: false,
      };
      targets.forEach((t, i) => {
        if (i < 2) spawnTarget(t);
        else {
          t.active = false;
          t.group.visible = false;
        }
      });
      setScore(0);
      setTimeLeft(MATCH_SECONDS);
      setHitsCount(0);
      setShotsCount(0);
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
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.06, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const st = stateRef.current;

      if (st.started && !st.paused && !st.over) {
        const activeCount = targets.filter((t) => t.active).length;
        if (activeCount < 2) {
          const idle = targets.find((t) => !t.active);
          if (idle) spawnTarget(idle);
        } else if (activeCount < 3 && Math.random() < dt * 0.6) {
          const idle = targets.find((t) => !t.active);
          if (idle) spawnTarget(idle);
        }

        for (const t of targets) {
          if (!t.active) continue;
          t.age += dt;
          if (t.age >= t.life) {
            t.active = false;
            t.group.visible = false;
            spawnTarget(t);
          } else {
            const u = t.age / t.life;
            const scale = u < 0.15 ? 0.2 + (u / 0.15) * 0.8 : u > 0.8 ? Math.max(0.1, (1 - u) / 0.2) : 1;
            t.group.scale.setScalar(scale);
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt * 2.2;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sparks.splice(i, 1);
        } else {
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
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
      sparks.forEach((sp) => scene.remove(sp.mesh));
      bgRingGeo.dispose();
      bgRingMat.dispose();
      outerGeo.dispose();
      midGeo.dispose();
      bullGeo.dispose();
      hitGeo.dispose();
      outerMat.dispose();
      midMat.dispose();
      bullMat.dispose();
      hitMat.dispose();
      sparkGeo.dispose();
      sparkMatGold.dispose();
      sparkMatCyan.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  const accuracy = shotsCount > 0 ? Math.round((hitsCount / shotsCount) * 100) : 100;

  return (
    <div className="relative flex flex-col h-full w-full bg-[#070A18] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🎯 {score} đ {combo >= 2 && <span className="text-amber-300 ml-1">🔥x{combo}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-amber-300">
            ⏱ {timeLeft}s
          </div>
          <div className="glass-panel rounded-xl px-2 py-1.5 text-[11px] font-bold text-emerald-300">
            {accuracy}%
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
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/60 text-sm font-black text-amber-300 whitespace-nowrap">
          {feedback}
        </div>
      )}

      <div ref={mountRef} className="flex-1 min-h-0 w-full bg-[#070A18] touch-none" style={{ backgroundColor: '#070A18' }} />

      {/* Legend Strip */}
      <div className="relative z-10 px-3 py-2 bg-slate-950/92 border-t border-cyan-500/25 flex items-center justify-around text-[11px] font-bold">
        <span className="text-amber-300">🟡 Tâm vàng +50đ</span>
        <span className="text-cyan-300">🔵 Vòng ngoài +25đ</span>
        <span className="text-emerald-300">🎯 Trúng: {hitsCount}/{shotsCount}</span>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🎯</div>
          <h2 className="text-xl font-black text-white glow-text-3d">BẮN BIA PHẢN XẠ 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Chạm chuẩn vào tâm vàng của bia 3D để nhận +50đ & tích chuỗi combo! Đo tốc độ phản xạ và độ chính xác của bạn!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-amber-400 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/88 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU TRẬN BẮN</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ • {accuracy}% chính xác
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-amber-400 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục bắn
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/86 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HẾT GIỜ BẮN BIA!</div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> {score} đ • Chính xác {accuracy}%
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-amber-400 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Bắn lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
