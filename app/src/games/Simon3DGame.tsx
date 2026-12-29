import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Simon3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const PAD_CONFIG = [
  { id: 0, label: 'Xanh', color: 0x00f0ff, emissive: 0x00b4d8, freq: 329.63, pos: [-1.45, -1.45] as [number, number], btnCls: 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200' },
  { id: 1, label: 'Lục', color: 0x22c55e, emissive: 0x16a34a, freq: 440.0, pos: [1.45, -1.45] as [number, number], btnCls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' },
  { id: 2, label: 'Vàng', color: 0xfacc15, emissive: 0xd97706, freq: 554.37, pos: [-1.45, 1.45] as [number, number], btnCls: 'bg-amber-500/20 border-amber-400/50 text-amber-200' },
  { id: 3, label: 'Hồng', color: 0xf43f5e, emissive: 0xe11d48, freq: 659.25, pos: [1.45, 1.45] as [number, number], btnCls: 'bg-rose-500/20 border-rose-400/50 text-rose-200' },
];

export const Simon3DGame: React.FC<Simon3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<'ready' | 'watch' | 'input' | 'paused' | 'over'>(
    inRoom ? 'watch' : 'ready'
  );
  const [activePad, setActivePad] = useState<number | null>(null);

  const timersRef = useRef<number[]>([]);
  const stateRef = useRef({
    sequence: [] as number[],
    inputIdx: 0,
    score: 0,
    round: 1,
    phase: (inRoom ? 'watch' : 'ready') as 'ready' | 'watch' | 'input' | 'paused' | 'over',
    litPad: -1,
    litTimer: 0,
  });

  const tapPadRef = useRef<(id: number) => void>(() => {});
  const startGameRef = useRef<() => void>(() => {});

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  void savedCheckpoint;

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
  };

  const playSequence = () => {
    clearTimers();
    const st = stateRef.current;
    st.phase = 'watch';
    st.inputIdx = 0;
    setPhase('watch');
    const stepMs = Math.max(420, 650 - st.round * 18);

    st.sequence.forEach((padId, i) => {
      schedule(() => {
        if (stateRef.current.phase !== 'watch') return;
        st.litPad = padId;
        st.litTimer = 0.36;
        setActivePad(padId);
        sfx.tone(PAD_CONFIG[padId].freq, 0.28);
        schedule(() => setActivePad((cur) => (cur === padId ? null : cur)), 320);
      }, 420 + i * stepMs);
    });

    schedule(() => {
      if (stateRef.current.phase !== 'watch') return;
      st.phase = 'input';
      setPhase('input');
    }, 450 + st.sequence.length * stepMs);
  };

  const startFresh = () => {
    clearTimers();
    sfx.click();
    const st = stateRef.current;
    st.score = 0;
    st.round = 1;
    st.sequence = [Math.floor(Math.random() * 4)];
    st.inputIdx = 0;
    setScore(0);
    setRound(1);
    onSaveCheckpoint?.(null, '');
    playSequence();
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready' || st.phase === 'over') return;
    if (st.phase === 'paused') {
      playSequence();
    } else {
      clearTimers();
      st.phase = 'paused';
      setPhase('paused');
    }
  };

  useEffect(() => {
    startGameRef.current = startFresh;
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.025);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 80);
    const boardSpan = 6.2;
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (45 * Math.PI) / 360;
      const distW = (boardSpan * 0.58) / (Math.tan(halfVFov) * aspect);
      const distH = (boardSpan * 0.6) / Math.tan(halfVFov);
      const dist = Math.max(7.6, Math.min(18.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.78, dist * 0.58);
      camera.lookAt(0, 0, 0);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 12, 7);
    scene.add(keyLight);

    // Base Deck
    const baseGeo = new THREE.CylinderGeometry(3.3, 3.6, 0.4, 24);
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.4, roughness: 0.4 });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.set(0, -0.35, 0);
    scene.add(base);

    // Central spinning crystal
    const gemGeo = new THREE.OctahedronGeometry(0.55, 0);
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.7,
      metalness: 0.6,
      roughness: 0.15,
    });
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.position.set(0, 0.85, 0);
    scene.add(gem);

    // 4 Glowing 3D Crystal Pads
    const padGeo = new THREE.BoxGeometry(2.15, 0.55, 2.15);
    const padMeshes: THREE.Mesh[] = [];
    const padMats: THREE.MeshStandardMaterial[] = [];

    PAD_CONFIG.forEach((cfg) => {
      const mat = new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.emissive,
        emissiveIntensity: 0.28,
        metalness: 0.35,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(padGeo, mat);
      mesh.position.set(cfg.pos[0], 0.12, cfg.pos[1]);
      mesh.userData = { padId: cfg.id };
      scene.add(mesh);
      padMeshes.push(mesh);
      padMats.push(mat);
    });

    const handlePadTap = (padId: number) => {
      const st = stateRef.current;
      if (st.phase !== 'input') return;
      st.litPad = padId;
      st.litTimer = 0.28;
      setActivePad(padId);
      schedule(() => setActivePad((cur) => (cur === padId ? null : cur)), 240);
      sfx.tone(PAD_CONFIG[padId].freq, 0.22);
      triggerHaptic('light');

      const expected = st.sequence[st.inputIdx];
      if (padId !== expected) {
        st.phase = 'over';
        setPhase('over');
        sfx.lose();
        triggerHaptic('medium');
        onSaveCheckpoint?.(null, '', { score: st.score });
        if (st.score > 0) onSubmitScore?.(st.score);
        return;
      }

      st.inputIdx += 1;
      if (st.inputIdx >= st.sequence.length) {
        const gained = st.round * 35;
        st.score += gained;
        st.round += 1;
        setScore(st.score);
        setRound(st.round);
        onLiveScore?.(st.score);
        sfx.win();
        onSaveCheckpoint?.(
          { score: st.score, round: st.round },
          `Chuỗi ánh sáng • Vòng ${st.round} • ${st.score} đ`,
          { score: st.score }
        );
        st.sequence.push(Math.floor(Math.random() * 4));
        st.phase = 'watch';
        setPhase('watch');
        schedule(() => playSequence(), 650);
      }
    };
    tapPadRef.current = handlePadTap;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'input') return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(padMeshes);
      if (hits.length > 0) {
        handlePadTap(hits[0].object.userData.padId as number);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 500;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      fitCamera();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    if (inRoom) {
      schedule(() => startFresh(), 350);
    }

    let raf = 0;
    let lastTs = performance.now();
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const st = stateRef.current;

      gem.rotation.y += dt * 1.4;
      gem.position.y = 0.85 + Math.sin(now * 0.003) * 0.14;

      if (st.litTimer > 0) {
        st.litTimer = Math.max(0, st.litTimer - dt);
        if (st.litTimer === 0) st.litPad = -1;
      }

      padMeshes.forEach((m, idx) => {
        const isLit = st.litPad === idx;
        padMats[idx].emissiveIntensity += ((isLit ? 1.85 : 0.28) - padMats[idx].emissiveIntensity) * Math.min(1, dt * 18);
        const targetY = isLit ? 0.36 : 0.12;
        m.position.y += (targetY - m.position.y) * Math.min(1, dt * 18);
      });

      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      clearTimers();
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      baseGeo.dispose();
      baseMat.dispose();
      gemGeo.dispose();
      gemMat.dispose();
      padGeo.dispose();
      padMats.forEach((m) => m.dispose());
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
          ⚡ {score} đ
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
            Vòng {round}
          </div>
          {!inRoom && (phase === 'watch' || phase === 'input' || phase === 'paused') && (
            <button
              type="button"
              onClick={togglePause}
              className="pointer-events-auto glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white flex items-center gap-1"
            >
              {phase === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              {phase === 'paused' ? 'Tiếp' : 'Tạm dừng'}
            </button>
          )}
        </div>
      </div>

      {(phase === 'watch' || phase === 'input') && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-xs font-black text-cyan-200 whitespace-nowrap">
          {phase === 'watch' ? '👀 Ghi nhớ chuỗi ánh sáng...' : '👆 Đến lượt bạn bấm!'}
        </div>
      )}

      <div ref={mountRef} className="flex-1 min-h-0 w-full bg-[#070A18] touch-none" style={{ backgroundColor: '#070A18' }} />

      {/* 4 Quick Color Pads */}
      <div className="relative z-10 grid grid-cols-4 gap-2 p-2.5 bg-slate-950/92 border-t border-cyan-500/25">
        {PAD_CONFIG.map((cfg) => (
          <button
            key={cfg.id}
            type="button"
            disabled={phase !== 'input'}
            onClick={() => tapPadRef.current(cfg.id)}
            className={`btn-3d touch-btn py-3 rounded-xl border text-xs font-black transition ${cfg.btnCls} ${
              activePad === cfg.id ? 'brightness-150 scale-95' : ''
            } disabled:opacity-50`}
          >
            {cfg.label}
          </button>
        ))}
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">⚡</div>
          <h2 className="text-xl font-black text-white glow-text-3d">NHỚ CHUỖI ÁNH SÁNG 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Quan sát thứ tự các tinh thể 3D phát sáng và bấm lặp lại chính xác! Mỗi vòng dài hơn và thưởng cao hơn!
          </p>
          <button
            type="button"
            onClick={() => startGameRef.current()}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-20 bg-slate-950/88 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ TẠM DỪNG</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Vòng {round} • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Xem lại chuỗi
          </button>
        </div>
      )}

      {/* Game Over */}
      {phase === 'over' && (
        <div className="absolute inset-0 z-20 bg-slate-950/86 flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">BẤM NHẦM CHUỖI!</div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> {score} đ • Vòng {round}
          </div>
          <button
            type="button"
            onClick={() => startGameRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
