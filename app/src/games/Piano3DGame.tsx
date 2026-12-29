import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Heart, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Piano3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const LANES = [
  { id: 0, keyLabel: '1 • D', color: 0x00f0ff, x: -2.25, cls: 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200' },
  { id: 1, keyLabel: '2 • F', color: 0xa855f7, x: -0.75, cls: 'bg-violet-500/20 border-violet-400/60 text-violet-200' },
  { id: 2, keyLabel: '3 • J', color: 0x22c55e, x: 0.75, cls: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200' },
  { id: 3, keyLabel: '4 • K', color: 0xf59e0b, x: 2.25, cls: 'bg-amber-500/20 border-amber-400/60 text-amber-200' },
];

// Recognizable upbeat synthwave melody (Ode to Joy + Cyber arpeggio)
const MELODY_FREQS = [
  329.63, 329.63, 349.23, 392.0, 392.0, 349.23, 329.63, 293.66,
  261.63, 261.63, 293.66, 329.63, 329.63, 293.66, 293.66,
  329.63, 329.63, 349.23, 392.0, 392.0, 349.23, 329.63, 293.66,
  261.63, 261.63, 293.66, 329.63, 293.66, 261.63, 261.63,
  293.66, 293.66, 329.63, 261.63, 293.66, 349.23, 329.63, 261.63,
  293.66, 349.23, 329.63, 293.66, 261.63, 293.66, 196.0,
];

const STRIKE_Z = 3.2;
const SPAWN_Z = -11.5;

interface NoteEntity {
  lane: number;
  z: number;
  freq: number;
  hit: boolean;
  mesh: THREE.Mesh;
}

export const Piano3DGame: React.FC<Piano3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const startScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const startHits = !inRoom && typeof savedCheckpoint?.notesHit === 'number' ? savedCheckpoint.notesHit : 0;
  const startLives =
    !inRoom && typeof savedCheckpoint?.lives === 'number'
      ? Math.max(1, Math.min(5, savedCheckpoint.lives))
      : 5;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(inRoom ? 'playing' : 'ready');
  const [score, setScore] = useState(startScore);
  const [combo, setCombo] = useState(0);
  const [notesHit, setNotesHit] = useState(startHits);
  const [lives, setLives] = useState(startLives);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [litLane, setLitLane] = useState<number | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: startScore,
    combo: 0,
    notesHit: startHits,
    lives: startLives,
    melodyIdx: 0,
    spawnTimer: 0.45,
    feedbackTimer: 0,
    litTimers: [0, 0, 0, 0],
  });

  const hitLaneRef = useRef<(lane: number) => void>(() => {});
  const clearNotesRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const showFeedback = (text: string) => {
    setFeedback(text);
    stateRef.current.feedbackTimer = 0.65;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    clearNotesRef.current();
    const st = stateRef.current;
    st.score = resume ? startScore : 0;
    st.notesHit = resume ? startHits : 0;
    st.lives = resume ? startLives : 5;
    st.combo = 0;
    st.spawnTimer = 0.3;
    st.phase = 'playing';
    setScore(st.score);
    setNotesHit(st.notesHit);
    setLives(st.lives);
    setCombo(0);
    setPhase('playing');
    setFeedback(null);
    if (!resume) onSaveCheckpoint?.(null, '');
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
        { score: st.score, notesHit: st.notesHit, lives: st.lives },
        `${st.notesHit} nốt • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.048);

    const camera = new THREE.PerspectiveCamera(52, w / h, 0.1, 60);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.55);
      const halfVFov = (52 * Math.PI) / 360;
      const distW = 4.2 / (Math.tan(halfVFov) * aspect);
      camera.position.set(0, 5.1, Math.max(7.6, Math.min(11.8, distW)));
      camera.lookAt(0, 0.1, -1.6);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.2);
    key.position.set(4, 10, 8);
    scene.add(key);

    // Highway deck
    const deckGeo = new THREE.BoxGeometry(6.4, 0.25, 17);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.4 });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, -0.15, -3.5);
    scene.add(deck);

    // Lane dividers
    const divGeo = new THREE.BoxGeometry(0.06, 0.06, 17);
    const divMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    [-3.0, -1.5, 0, 1.5, 3.0].forEach((x) => {
      const m = new THREE.Mesh(divGeo, divMat);
      m.position.set(x, 0.01, -3.5);
      scene.add(m);
    });

    // Strike bar
    const strikeGeo = new THREE.BoxGeometry(6.1, 0.09, 0.22);
    const strikeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    const strikeBar = new THREE.Mesh(strikeGeo, strikeMat);
    strikeBar.position.set(0, 0.03, STRIKE_Z);
    scene.add(strikeBar);

    // Lane receptors
    const receptorGeo = new THREE.BoxGeometry(1.24, 0.18, 0.9);
    const receptorMats = LANES.map(
      (l) =>
        new THREE.MeshStandardMaterial({
          color: l.color,
          emissive: l.color,
          emissiveIntensity: 0.25,
          transparent: true,
          opacity: 0.65,
        })
    );
    const receptors = LANES.map((l, idx) => {
      const m = new THREE.Mesh(receptorGeo, receptorMats[idx]);
      m.position.set(l.x, 0.08, STRIKE_Z);
      scene.add(m);
      return m;
    });

    // Raycast hit planes for direct lane tapping
    const noteGeo = new THREE.BoxGeometry(1.18, 0.34, 0.95);
    const notes: NoteEntity[] = [];

    const clearNotes = () => {
      while (notes.length > 0) {
        const n = notes.pop()!;
        scene.remove(n.mesh);
        (n.mesh.material as THREE.Material).dispose();
      }
    };
    clearNotesRef.current = clearNotes;

    const spawnNote = () => {
      const st = stateRef.current;
      const lane = Math.floor(Math.random() * 4);
      const freq = MELODY_FREQS[st.melodyIdx % MELODY_FREQS.length];
      st.melodyIdx += 1;
      const mat = new THREE.MeshStandardMaterial({
        color: LANES[lane].color,
        emissive: LANES[lane].color,
        emissiveIntensity: 0.75,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(noteGeo, mat);
      mesh.position.set(LANES[lane].x, 0.2, SPAWN_Z);
      scene.add(mesh);
      notes.push({ lane, z: SPAWN_Z, freq, hit: false, mesh });
    };

    const hitLane = (lane: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing') return;
      st.litTimers[lane] = 0.22;
      setLitLane(lane);
      window.setTimeout(() => setLitLane((cur) => (cur === lane ? null : cur)), 200);

      // Find closest note in this lane within forgiving window
      let bestIdx = -1;
      let bestDist = Infinity;
      notes.forEach((n, idx) => {
        if (n.lane !== lane || n.hit) return;
        const d = Math.abs(n.z - STRIKE_Z);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });

      if (bestIdx !== -1 && bestDist <= 1.85) {
        const n = notes[bestIdx];
        n.hit = true;
        scene.remove(n.mesh);
        (n.mesh.material as THREE.Material).dispose();
        notes.splice(bestIdx, 1);

        const isPerfect = bestDist <= 0.85;
        st.combo += 1;
        st.notesHit += 1;
        const bonus = Math.min(25, Math.floor(st.combo / 5) * 5);
        const pts = (isPerfect ? 30 : 15) + bonus;
        st.score += pts;
        setScore(st.score);
        setCombo(st.combo);
        setNotesHit(st.notesHit);
        onLiveScore?.(st.score);
        showFeedback(isPerfect ? `✨ PERFECT +${pts}` : `👍 GOOD +${pts}`);
        triggerHaptic('light');
        sfx.tone(n.freq, 0.24);
      } else {
        st.combo = 0;
        setCombo(0);
        sfx.move();
      }
    };
    hitLaneRef.current = hitLane;

    // Pointer tap inside canvas maps X coordinate to lane 0..3
    const onCanvasPointer = (e: PointerEvent) => {
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = (e.clientX - rect.left) / rect.width;
      const lane = Math.max(0, Math.min(3, Math.floor(ratio * 4)));
      hitLane(lane);
    };
    renderer.domElement.addEventListener('pointerdown', onCanvasPointer);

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

      // Update receptor glow
      receptors.forEach((m, i) => {
        if (st.litTimers[i] > 0) {
          st.litTimers[i] = Math.max(0, st.litTimers[i] - dt);
          receptorMats[i].emissiveIntensity = 1.4;
          m.scale.y = 1.7;
        } else {
          receptorMats[i].emissiveIntensity = 0.25;
          m.scale.y = 1.0;
        }
      });

      if (st.phase === 'playing') {
        if (st.feedbackTimer > 0) {
          st.feedbackTimer -= dt;
          if (st.feedbackTimer <= 0) setFeedback(null);
        }

        const speed = Math.min(11.0, 5.4 + st.notesHit * 0.065);
        const spawnGap = Math.max(0.42, 0.78 - st.notesHit * 0.004);
        st.spawnTimer -= dt;
        if (st.spawnTimer <= 0) {
          st.spawnTimer = spawnGap;
          spawnNote();
        }

        for (let i = notes.length - 1; i >= 0; i--) {
          const n = notes[i];
          n.z += speed * dt;
          n.mesh.position.z = n.z;
          if (n.z > STRIKE_Z + 1.85) {
            scene.remove(n.mesh);
            (n.mesh.material as THREE.Material).dispose();
            notes.splice(i, 1);

            st.combo = 0;
            st.lives = Math.max(0, st.lives - 1);
            setCombo(0);
            setLives(st.lives);
            showFeedback('❌ Trượt nốt!');
            triggerHaptic('medium');
            sfx.lose();

            if (st.lives <= 0) {
              if (inRoom) {
                st.lives = 5;
                setLives(5);
                showFeedback('🔄 Hồi sinh! Đua tiếp!');
              } else {
                st.phase = 'over';
                setPhase('over');
                clearNotes();
                onSaveCheckpoint?.(null, '', { score: st.score });
                onSubmitScore?.(st.score);
              }
              break;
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
      renderer?.domElement.removeEventListener('pointerdown', onCanvasPointer);
      clearNotes();
      deckGeo.dispose();
      deckMat.dispose();
      divGeo.dispose();
      divMat.dispose();
      strikeGeo.dispose();
      strikeMat.dispose();
      receptorGeo.dispose();
      receptorMats.forEach((m) => m.dispose());
      noteGeo.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'd' || k === '1') hitLaneRef.current(0);
      else if (k === 'f' || k === '2') hitLaneRef.current(1);
      else if (k === 'j' || k === '3') hitLaneRef.current(2);
      else if (k === 'k' || k === '4') hitLaneRef.current(3);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#070a18' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          {combo >= 2 && (
            <div className="px-2 py-1 rounded-xl bg-amber-500/20 border border-amber-400/45 text-[11px] font-black text-amber-300">
              🔥 x{combo}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 px-2 py-1 rounded-xl bg-slate-900/90 border border-rose-500/35">
            {Array.from({ length: 5 }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${i < lives ? 'text-rose-400 fill-rose-400' : 'text-slate-700'}`}
              />
            ))}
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

      {/* 3D Highway */}
      <div ref={mountRef} className="flex-1 min-h-0 relative touch-none" />

      {feedback && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1 rounded-full bg-slate-900/95 border border-cyan-400/50 text-xs font-black text-cyan-200 shadow-lg whitespace-nowrap">
          {feedback}
        </div>
      )}

      {/* 4 Synth Keys */}
      <div className="px-2.5 pb-3 pt-2 bg-slate-950/95 border-t border-slate-800/90 grid grid-cols-4 gap-2 relative z-10">
        {LANES.map((l) => (
          <button
            key={l.id}
            type="button"
            onPointerDown={() => hitLaneRef.current(l.id)}
            className={`touch-btn h-16 rounded-2xl border-2 font-black text-xs flex flex-col items-center justify-center transition ${l.cls} ${
              litLane === l.id ? 'scale-95 brightness-150 ring-2 ring-white/90 shadow-[0_0_20px_rgba(255,255,255,0.45)]' : ''
            }`}
          >
            <span className="text-base">🎹</span>
            <span>{l.keyLabel}</span>
          </button>
        ))}
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/88 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🎹</div>
          <h2 className="text-2xl font-black text-white">Đàn Phím Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Bấm đúng 4 phím (hoặc chạm trực tiếp lên làn 3D / D-F-J-K) khi khối nhạc rơi xuống vạch trắng để chơi bản giao hưởng neon!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && startScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && startScore > 0
              ? `TIẾP TỤC (${startScore} đ)`
              : 'BẮT ĐẦU CHƠI NHẠC'}
          </button>
          {savedCheckpoint && startScore > 0 && (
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
            Đã lưu: {notesHit} nốt • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-cyan-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục chơi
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
          <h3 className="text-xl font-black text-white">Kết thúc màn diễn!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {notesHit} nốt chính xác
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