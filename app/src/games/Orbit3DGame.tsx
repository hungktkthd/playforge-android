import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Shield, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Orbit3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const INNER_R = 1.65;
const OUTER_R = 2.85;

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

interface OrbitObj {
  lane: 0 | 1;
  angle: number;
  kind: 'mine' | 'star' | 'shield';
  mesh: THREE.Mesh;
}

export const Orbit3DGame: React.FC<Orbit3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [shieldOn, setShieldOn] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    lastSavedMilestone: Math.floor(initScore / 150),
    lane: 1 as 0 | 1,
    radius: OUTER_R,
    angle: 0,
    shield: false,
    invulnTimer: 1.3,
    survAccum: 0,
    bannerTimer: 0,
    clock: 0,
  });

  const resetItemsRef = useRef<() => void>(() => {});

  const flipOrbit = () => {
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    sfx.click();
    triggerHaptic('light');
    st.lane = st.lane === 0 ? 1 : 0;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.lastSavedMilestone = Math.floor(st.score / 150);
    st.lane = 1;
    st.radius = OUTER_R;
    st.angle = 0;
    st.shield = false;
    st.invulnTimer = 1.3;
    st.survAccum = 0;
    st.phase = 'playing';
    resetItemsRef.current();
    setScore(st.score);
    setShieldOn(false);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục (${st.score} đ)` : '🪐 Chạm để đổi vòng quỹ đạo!');
    st.bannerTimer = 1.2;
    if (!resume) onSaveCheckpoint?.(null, '');
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (st.phase === 'playing') {
      st.phase = 'paused';
      setPhase('paused');
    } else if (st.phase === 'paused') {
      st.phase = 'playing';
      setPhase('playing');
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        if (stateRef.current.phase === 'playing') {
          e.preventDefault();
          flipOrbit();
        }
      } else if (e.key.toLowerCase() === 'p') {
        togglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b18');
    scene.fog = new THREE.Fog('#070b18', 24, 56);

    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 80);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setClearColor('#070b18', 1);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'manipulation';
    mount.appendChild(renderer.domElement);

    const fitCamera = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      const aspect = w / h;
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      const dist = aspect < 0.85 ? Math.min(13.8, 6.2 / aspect) : 9.4;
      camera.position.set(0, 0, dist);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.7));
    const lStar = new THREE.PointLight('#facc15', 2.2, 16);
    scene.add(lStar);

    // Central plasma star
    const starCore = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.76, 1),
      new THREE.MeshStandardMaterial({
        color: '#fde047',
        emissive: '#f59e0b',
        emissiveIntensity: 1.15,
        metalness: 0.3,
        roughness: 0.18,
      })
    );
    scene.add(starCore);

    // Twin orbital rings
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(INNER_R, 0.045, 10, 64),
      new THREE.MeshBasicMaterial({ color: '#00f0ff', transparent: true, opacity: 0.55 })
    );
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(OUTER_R, 0.045, 10, 64),
      new THREE.MeshBasicMaterial({ color: '#a855f7', transparent: true, opacity: 0.55 })
    );
    scene.add(innerRing, outerRing);

    // Satellite player
    const sat = new THREE.Group();
    const satBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 18, 16),
      new THREE.MeshStandardMaterial({ color: '#00f0ff', emissive: '#00f0ff', emissiveIntensity: 1.0 })
    );
    const shieldSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 14, 12),
      new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.35, wireframe: true })
    );
    shieldSphere.visible = false;
    sat.add(satBody, shieldSphere);
    scene.add(sat);

    const mineGeo = new THREE.OctahedronGeometry(0.28, 0);
    const gemGeo = new THREE.TetrahedronGeometry(0.26, 0);
    const shGeo = new THREE.IcosahedronGeometry(0.26, 0);
    const mineMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#e11d48', emissiveIntensity: 1.0 });
    const gemMat = new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#f59e0b', emissiveIntensity: 1.1 });
    const shMat = new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.0 });

    const itemsGroup = new THREE.Group();
    scene.add(itemsGroup);
    let items: OrbitObj[] = [];

    const posItem = (it: OrbitObj) => {
      const r = it.lane === 0 ? INNER_R : OUTER_R;
      it.mesh.position.set(Math.cos(it.angle) * r, Math.sin(it.angle) * r, 0);
    };

    const seedItems = () => {
      itemsGroup.clear();
      items = [];
      const defs: { lane: 0 | 1; angle: number; kind: 'mine' | 'star' | 'shield' }[] = [
        { lane: 0, angle: 1.1, kind: 'mine' },
        { lane: 1, angle: 2.3, kind: 'mine' },
        { lane: 0, angle: 3.9, kind: 'mine' },
        { lane: 1, angle: 5.0, kind: 'mine' },
        { lane: 0, angle: 2.8, kind: 'star' },
        { lane: 1, angle: 0.9, kind: 'star' },
      ];
      defs.forEach((d) => {
        const mesh = new THREE.Mesh(
          d.kind === 'mine' ? mineGeo : d.kind === 'star' ? gemGeo : shGeo,
          d.kind === 'mine' ? mineMat : d.kind === 'star' ? gemMat : shMat
        );
        const obj: OrbitObj = { ...d, mesh };
        posItem(obj);
        itemsGroup.add(mesh);
        items.push(obj);
      });
    };
    resetItemsRef.current = seedItems;
    seedItems();

    const addPoints = (pts: number) => {
      const st = stateRef.current;
      st.score += pts;
      setScore(st.score);
      onLiveScore?.(st.score);
      const ms = Math.floor(st.score / 150);
      if (!inRoom && ms > st.lastSavedMilestone) {
        st.lastSavedMilestone = ms;
        onSaveCheckpoint?.({ score: st.score }, `${st.score} đ`, { score: st.score });
      }
    };

    const handleMineHit = () => {
      const st = stateRef.current;
      if (st.invulnTimer > 0) return;
      if (st.shield) {
        st.shield = false;
        st.invulnTimer = 1.1;
        setShieldOn(false);
        setBanner('🛡️ Khiên đã đỡ 1 mìn đỏ!');
        st.bannerTimer = 1.0;
        sfx.click();
        triggerHaptic('medium');
        return;
      }
      sfx.lose();
      triggerHaptic('medium');
      if (inRoom) {
        st.invulnTimer = 1.1;
        st.score = Math.max(0, st.score - 40);
        setScore(st.score);
        onLiveScore?.(st.score);
        setBanner('💥 Trúng mìn! -40đ');
        st.bannerTimer = 0.85;
      } else {
        st.phase = 'over';
        setPhase('over');
        setBanner('💥 Vệ tinh nổ tung!');
        onSaveCheckpoint?.(null, '');
        onSubmitScore?.(st.score);
      }
    };

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.04, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;
      st.clock += dt;

      starCore.rotation.x += dt * 0.6;
      starCore.rotation.y += dt * 0.9;
      shieldSphere.visible = st.shield;

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0 && st.phase !== 'over') setBanner(null);
      }

      if (st.phase === 'ready') {
        st.angle += 0.9 * dt;
        sat.position.set(Math.cos(st.angle) * OUTER_R, Math.sin(st.angle) * OUTER_R, 0);
      } else if (st.phase === 'playing') {
        if (st.invulnTimer > 0) st.invulnTimer -= dt;
        const speed = 1.65 + Math.min(1.2, st.score / 1200);
        st.angle = (st.angle + speed * dt) % (Math.PI * 2);
        const targetR = st.lane === 0 ? INNER_R : OUTER_R;
        st.radius += (targetR - st.radius) * Math.min(1, dt * 16);
        sat.position.set(Math.cos(st.angle) * st.radius, Math.sin(st.angle) * st.radius, 0);
        satBody.visible = st.invulnTimer <= 0 || Math.floor(st.clock * 14) % 2 === 0;

        st.survAccum += dt;
        if (st.survAccum >= 0.5) {
          st.survAccum -= 0.5;
          addPoints(5);
        }

        items.forEach((it) => {
          it.mesh.rotation.x += dt * 2.4;
          it.mesh.rotation.y += dt * 2.0;
          const r = it.lane === 0 ? INNER_R : OUTER_R;
          if (Math.abs(st.radius - r) < 0.45 && angleDiff(st.angle, it.angle) < 0.24) {
            if (it.kind === 'mine') {
              handleMineHit();
              it.angle = (st.angle + Math.PI + (Math.random() - 0.5) * 1.2) % (Math.PI * 2);
              it.lane = Math.random() < 0.5 ? 0 : 1;
              posItem(it);
            } else if (it.kind === 'star') {
              addPoints(40);
              sfx.score();
              triggerHaptic('light');
              setBanner('⭐ Sao năng lượng +40đ!');
              st.bannerTimer = 0.7;
              it.angle = (st.angle + Math.PI * 0.8 + Math.random() * 1.4) % (Math.PI * 2);
              it.lane = Math.random() < 0.5 ? 0 : 1;
              if (!st.shield && Math.random() < 0.25) {
                it.kind = 'shield';
                it.mesh.geometry = shGeo;
                it.mesh.material = shMat;
              }
              posItem(it);
            } else {
              st.shield = true;
              setShieldOn(true);
              sfx.score();
              triggerHaptic('medium');
              setBanner('🛡️ Nhận Khiên Năng Lượng!');
              st.bannerTimer = 1.0;
              it.kind = 'star';
              it.mesh.geometry = gemGeo;
              it.mesh.material = gemMat;
              it.angle = (st.angle + Math.PI + Math.random()) % (Math.PI * 2);
              posItem(it);
            }
          }
        });
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      disposeRendererSafely(renderer);
    };
  }, [inRoom]);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && initScore > 0);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-violet-200 font-black">
            🪐 Quỹ đạo
          </span>
          {shieldOn && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-black text-[10px] flex items-center gap-1">
              <Shield className="w-3 h-3" /> Khiên
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-black text-cyan-300 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
          </span>
          {(phase === 'playing' || phase === 'paused') && (
            <button
              type="button"
              onClick={togglePause}
              aria-label={phase === 'paused' ? 'Tiếp tục từ thanh trên' : 'Tạm dừng'}
              className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-200"
            >
              {phase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[210px]' : 'min-h-[290px]'}`}>
        <div
          ref={mountRef}
          className="w-full h-full bg-[#070b18]"
          onPointerDown={() => {
            if (stateRef.current.phase === 'playing') flipOrbit();
          }}
        />

        {banner && phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-200 font-black text-xs whitespace-nowrap shadow-xl">
            {banner}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🪐</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Vòng Quỹ Đạo Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chạm để chuyển vệ tinh giữa 2 vòng quỹ đạo! Né mìn đỏ, ăn Sao vàng (+40đ) & Khiên xanh bảo vệ!
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => startFresh(false)}
                className="touch-btn btn-3d px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Bắt đầu chơi
              </button>
              {hasSaved && (
                <button
                  type="button"
                  onClick={() => startFresh(true)}
                  className="touch-btn btn-3d px-4 py-2.5 rounded-2xl bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 font-black text-xs"
                >
                  Tiếp tục ({initScore} đ)
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'paused' && (
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-3">
            <div className="text-lg font-black text-white">Đang tạm dừng</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={togglePause}
                className="px-5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Tiếp tục
              </button>
              <button
                type="button"
                onClick={() => startFresh(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-white font-bold text-xs flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Chơi lại
              </button>
            </div>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-xl font-black text-white">VỆ TINH NỔ TUNG</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="touch-btn btn-3d mt-1 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Bay lại
            </button>
          </div>
        )}
      </div>

      {/* Flip Orbit Button */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'playing'}
          onClick={flipOrbit}
          className="touch-btn w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 disabled:opacity-40 text-slate-950 font-black text-sm"
        >
          🪐 ĐỔI QUỸ ĐẠO
        </button>
      </div>
    </div>
  );
};
