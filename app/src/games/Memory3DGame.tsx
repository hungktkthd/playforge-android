import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface Memory3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { completed?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SYMBOLS = ['🚀', '⚡', '💎', '🔥', '👑', '🐉', '🦊', '🎯', '⚽', '🛸'];
const COLORS = [
  '#00F0FF', '#FACC15', '#38BDF8', '#FB7185', '#F59E0B',
  '#22C55E', '#FB923C', '#E879F9', '#4ADE80', '#A855F7',
];

type LevelKey = 'easy' | 'normal' | 'hard';
const LEVELS: Record<LevelKey, { label: string; cols: number; rows: number }> = {
  easy: { label: 'Dễ (3×4)', cols: 3, rows: 4 },
  normal: { label: 'Chuẩn (4×4)', cols: 4, rows: 4 },
  hard: { label: 'Khó (4×5)', cols: 4, rows: 5 },
};

function createTileTexture(symbol: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.fillStyle = `${accent}22`;
  ctx.fillRect(22, 22, 212, 212);
  ctx.font = '128px system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 128, 136);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createBackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1E1B4B');
  grad.addColorStop(1, '#0C4A6E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#00F0FF';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);
  ctx.fillStyle = '#38BDF8';
  ctx.font = '900 112px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 128, 132);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

interface CardData {
  pairId: number;
  symbol: string;
  color: string;
  matched: boolean;
  flipped: boolean;
}

function generateDeck(level: LevelKey): CardData[] {
  const { cols, rows } = LEVELS[level];
  const pairs = (cols * rows) / 2;
  const list: CardData[] = [];
  for (let i = 0; i < pairs; i++) {
    const sym = SYMBOLS[i % SYMBOLS.length];
    const col = COLORS[i % COLORS.length];
    list.push({ pairId: i, symbol: sym, color: col, matched: false, flipped: false });
    list.push({ pairId: i, symbol: sym, color: col, matched: false, flipped: false });
  }
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const Memory3DGame: React.FC<Memory3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasSaved = Boolean(
    !inRoom && savedCheckpoint && Array.isArray(savedCheckpoint.deck) && savedCheckpoint.deck.length >= 12
  );

  const [level, setLevel] = useState<LevelKey>(() =>
    hasSaved && savedCheckpoint.level && LEVELS[savedCheckpoint.level as LevelKey]
      ? savedCheckpoint.level
      : 'normal'
  );
  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score || 0) : 0));
  const [combo, setCombo] = useState(0);
  const [moves, setMoves] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.moves || 0) : 0));
  const [matchedPairs, setMatchedPairs] = useState<number>(() =>
    hasSaved ? savedCheckpoint.deck.filter((c: CardData) => c.matched).length / 2 : 0
  );
  const [started, setStarted] = useState<boolean>(Boolean(inRoom || hasSaved));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [won, setWon] = useState(false);

  const stateRef = useRef({
    level: (hasSaved && savedCheckpoint.level ? savedCheckpoint.level : 'normal') as LevelKey,
    deck: (hasSaved ? savedCheckpoint.deck.map((c: CardData) => ({ ...c, flipped: false })) : generateDeck('normal')) as CardData[],
    score: hasSaved ? Number(savedCheckpoint.score || 0) : 0,
    combo: 0,
    moves: hasSaved ? Number(savedCheckpoint.moves || 0) : 0,
    openIndices: [] as number[],
    locked: false,
    started: Boolean(inRoom || hasSaved),
    paused: hasSaved,
    won: false,
    boardVersion: 0,
  });

  const rebuildRef = useRef<(lvl: LevelKey, useSavedDeck?: CardData[]) => void>(() => {});

  const startGame = (chosenLevel = level) => {
    sfx.click();
    if (!hasSaved || stateRef.current.level !== chosenLevel || !stateRef.current.paused) {
      if (!paused) {
        rebuildRef.current(chosenLevel);
      }
    }
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
    setWon(false);
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (!st.started || st.won || inRoom) return;
    sfx.click();
    const next = !st.paused;
    st.paused = next;
    setPaused(next);
    if (next) {
      const mPairs = st.deck.filter((c) => c.matched).length / 2;
      const totalPairs = st.deck.length / 2;
      onSaveCheckpoint?.(
        { level: st.level, deck: st.deck.map((c) => ({ ...c, flipped: false })), score: st.score, moves: st.moves },
        `Ghép ${mPairs}/${totalPairs} cặp • ${st.score} đ`,
        { score: st.score }
      );
    }
  };

  const restartGame = (lvl = stateRef.current.level) => {
    sfx.click();
    setLevel(lvl);
    setWon(false);
    setPaused(false);
    setStarted(true);
    rebuildRef.current(lvl);
    onSaveCheckpoint?.(null, '');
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x060b18, 1);
    renderer.domElement.style.backgroundColor = '#060B18';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    camera.position.set(0, 0.2, 10.6);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.85));
    const pLight = new THREE.PointLight(0x00f0ff, 12, 24);
    pLight.position.set(3, 4, 7);
    scene.add(pLight);

    const backTex = createBackTexture();
    const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.35 });
    const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.3, metalness: 0.2 });

    const group = new THREE.Group();
    scene.add(group);
    const tileMeshes: THREE.Mesh[] = [];
    const frontTextures: THREE.CanvasTexture[] = [];
    const frontMats: THREE.MeshStandardMaterial[] = [];

    const clearBoardMeshes = () => {
      tileMeshes.forEach((m) => {
        m.geometry.dispose();
        group.remove(m);
      });
      tileMeshes.length = 0;
      frontMats.forEach((m) => m.dispose());
      frontMats.length = 0;
      frontTextures.forEach((t) => t.dispose());
      frontTextures.length = 0;
    };

    const buildMeshes = (lvl: LevelKey, deckOverride?: CardData[]) => {
      clearBoardMeshes();
      const st = stateRef.current;
      st.level = lvl;
      st.deck = deckOverride ? deckOverride.map((c) => ({ ...c, flipped: false })) : generateDeck(lvl);
      st.openIndices = [];
      st.locked = false;
      st.won = false;
      if (!deckOverride) {
        st.score = 0;
        st.combo = 0;
        st.moves = 0;
        setScore(0);
        setCombo(0);
        setMoves(0);
        setMatchedPairs(0);
      }

      const { cols, rows } = LEVELS[lvl];
      const spacing = cols === 4 && rows === 5 ? 1.48 : 1.62;
      const tileSize = spacing * 0.86;
      const startX = -((cols - 1) * spacing) / 2;
      const startY = ((rows - 1) * spacing) / 2;

      const updateCamDist = () => {
        const aspect = Math.max(0.45, camera.aspect || 0.72);
        const vFov = (camera.fov * Math.PI) / 180;
        const gridW = cols * spacing + 0.55;
        const gridH = rows * spacing + 1.0;
        const distH = gridH / (2 * Math.tan(vFov / 2));
        const distW = gridW / (2 * Math.tan(vFov / 2) * aspect);
        camera.position.z = Math.max(9.6, distH, distW) * 1.06;
      };
      updateCamDist();

      st.deck.forEach((card, idx) => {
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const tex = createTileTexture(card.symbol, card.color);
        const fMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.25,
          metalness: 0.2,
          emissive: card.matched ? new THREE.Color(card.color) : new THREE.Color(0x000000),
          emissiveIntensity: card.matched ? 0.35 : 0,
        });
        frontTextures.push(tex);
        frontMats.push(fMat);

        const geo = new THREE.BoxGeometry(tileSize, tileSize, 0.22);
        const mesh = new THREE.Mesh(geo, [sideMat, sideMat, sideMat, sideMat, backMat, fMat]);
        mesh.position.set(startX + c * spacing, startY - r * spacing, 0);
        mesh.rotation.y = card.matched ? Math.PI : 0;
        mesh.userData = { index: idx };
        group.add(mesh);
        tileMeshes.push(mesh);
      });
    };

    rebuildRef.current = buildMeshes;
    buildMeshes(stateRef.current.level, hasSaved ? stateRef.current.deck : undefined);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.won || st.locked) return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(tileMeshes);
      if (hits.length === 0) return;

      const idx = hits[0].object.userData.index as number;
      const card = st.deck[idx];
      if (!card || card.matched || card.flipped) return;

      triggerHaptic('light');
      sfx.move();
      card.flipped = true;
      st.openIndices.push(idx);

      if (st.openIndices.length === 2) {
        st.locked = true;
        st.moves += 1;
        setMoves(st.moves);
        const [i1, i2] = st.openIndices;
        const c1 = st.deck[i1];
        const c2 = st.deck[i2];

        if (c1.pairId === c2.pairId) {
          c1.matched = true;
          c2.matched = true;
          st.combo += 1;
          const pts = 100 + (st.combo - 1) * 40;
          st.score += pts;
          setCombo(st.combo);
          setScore(st.score);
          onLiveScore?.(st.score);
          sfx.score();
          triggerHaptic('medium');

          const m1 = frontMats[i1];
          const m2 = frontMats[i2];
          if (m1) { m1.emissive.set(c1.color); m1.emissiveIntensity = 0.45; }
          if (m2) { m2.emissive.set(c2.color); m2.emissiveIntensity = 0.45; }

          const mPairs = st.deck.filter((c) => c.matched).length / 2;
          setMatchedPairs(mPairs);
          st.openIndices = [];
          st.locked = false;

          if (mPairs >= st.deck.length / 2) {
            const bonus = Math.max(50, 300 - st.moves * 10);
            st.score += bonus;
            st.won = true;
            setScore(st.score);
            setWon(true);
            sfx.win();
            onLiveScore?.(st.score);
            onSaveCheckpoint?.(null, '', { completed: true, score: st.score });
            onSubmitScore?.(st.score);
          } else {
            onSaveCheckpoint?.(
              { level: st.level, deck: st.deck.map((c) => ({ ...c, flipped: false })), score: st.score, moves: st.moves },
              `Ghép ${mPairs}/${st.deck.length / 2} cặp • ${st.score} đ`,
              { score: st.score }
            );
          }
        } else {
          st.combo = 0;
          setCombo(0);
          sfx.lose();
          setTimeout(() => {
            c1.flipped = false;
            c2.flipped = false;
            st.openIndices = [];
            st.locked = false;
          }, 680);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      const { cols, rows } = LEVELS[stateRef.current.level];
      const spacing = cols === 4 && rows === 5 ? 1.48 : 1.62;
      const vFov = (camera.fov * Math.PI) / 180;
      const distH = (rows * spacing + 1.0) / (2 * Math.tan(vFov / 2));
      const distW = (cols * spacing + 0.55) / (2 * Math.tan(vFov / 2) * Math.max(0.45, camera.aspect));
      camera.position.z = Math.max(9.6, distH, distW) * 1.06;
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const st = stateRef.current;

      tileMeshes.forEach((mesh, idx) => {
        const card = st.deck[idx];
        if (!card) return;
        const targetRot = card.flipped || card.matched ? Math.PI : 0;
        mesh.rotation.y += (targetRot - mesh.rotation.y) * 0.22;
        const targetScale = card.matched ? 0.94 : 1;
        mesh.scale.lerp(new THREE.Vector3(targetScale, targetScale, 1), 0.14);
        mesh.position.z = card.flipped && !card.matched ? 0.25 : 0;
      });
      group.rotation.y = Math.sin(t * 0.45) * 0.05;
      group.rotation.x = Math.cos(t * 0.35) * 0.04;

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      clearBoardMeshes();
      backTex.dispose();
      sideMat.dispose();
      backMat.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  const totalPairs = (LEVELS[level].cols * LEVELS[level].rows) / 2;

  return (
    <div className="relative flex flex-col h-full w-full bg-[#060B18] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🧊 {score} đ • {matchedPairs}/{totalPairs} cặp
        </div>
        <div className="flex items-center gap-1.5">
          {combo >= 2 && (
            <span className="px-2 py-1 rounded-xl bg-amber-500/25 border border-amber-400/50 text-amber-300 text-[11px] font-black flex items-center gap-0.5">
              <Flame className="w-3 h-3" /> x{combo}
            </span>
          )}
          <span className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-300">
            {moves} lượt
          </span>
          {!inRoom && started && !won && (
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

      <div ref={mountRef} className="flex-1 w-full bg-[#060B18] touch-none" />

      {/* Bottom Quick Restart */}
      <div className="p-2.5 bg-slate-950/90 border-t border-cyan-500/25 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">Chạm 2 thẻ 3D giống nhau để ghép cặp</span>
        <button
          type="button"
          onClick={() => restartGame(level)}
          className="btn-3d px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-[11px] font-bold text-cyan-200 flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Chơi mới
        </button>
      </div>

      {/* Ready Overlay */}
      {!started && !won && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🧊</div>
          <h2 className="text-xl font-black text-white glow-text-3d">LẬT THẺ TRÍ NHỚ 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Chọn độ khó và ghép các cặp biểu tượng 3D giống nhau! Ghép liên tiếp để nhân Combo!
          </p>
          <div className="flex gap-1.5">
            {(Object.keys(LEVELS) as LevelKey[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setLevel(k);
                  rebuildRef.current(k);
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border ${
                  level === k
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {LEVELS[k].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => startGame(level)}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !won && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU BÀN THẺ 3D</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {matchedPairs}/{totalPairs} cặp • {score} đ
          </p>
          <button
            type="button"
            onClick={() => togglePause()}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Chơi tiếp
          </button>
        </div>
      )}

      {/* Win Overlay */}
      {won && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HOÀN THÀNH XUẤT SẮC!</div>
          <div className="text-base font-black text-cyan-300">
            {score} đ • {moves} lượt lật
          </div>
          <button
            type="button"
            onClick={() => restartGame(level)}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
