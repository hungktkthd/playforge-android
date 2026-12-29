import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Pause, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Reversi3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 8;
const CELL = 0.88;
const DIRS: [number, number][] = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const WEIGHTS = [
  [100, -25, 12, 8, 8, 12, -25, 100],
  [-25, -40, -4, -4, -4, -4, -40, -25],
  [12, -4, 4, 2, 2, 4, -4, 12],
  [8, -4, 2, 1, 1, 2, -4, 8],
  [8, -4, 2, 1, 1, 2, -4, 8],
  [12, -4, 4, 2, 2, 4, -4, 12],
  [-25, -40, -4, -4, -4, -4, -40, -25],
  [100, -25, 12, 8, 8, 12, -25, 100],
];

function initialBoard(): number[][] {
  const b = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  b[3][3] = 2;
  b[3][4] = 1;
  b[4][3] = 1;
  b[4][4] = 2;
  return b;
}

function getFlips(board: number[][], r: number, c: number, player: number): [number, number][] {
  if (board[r][c] !== 0) return [];
  const opp = player === 1 ? 2 : 1;
  const allFlips: [number, number][] = [];
  for (const [dr, dc] of DIRS) {
    const line: [number, number][] = [];
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === opp) {
      line.push([nr, nc]);
      nr += dr;
      nc += dc;
    }
    if (line.length > 0 && nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === player) {
      allFlips.push(...line);
    }
  }
  return allFlips;
}

function getValidMoves(board: number[][], player: number): { r: number; c: number; flips: [number, number][] }[] {
  const moves: { r: number; c: number; flips: [number, number][] }[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const flips = getFlips(board, r, c, player);
      if (flips.length > 0) moves.push({ r, c, flips });
    }
  }
  return moves;
}

function countDiscs(board: number[][]): { p1: number; p2: number } {
  let p1 = 0;
  let p2 = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 1) p1++;
      else if (board[r][c] === 2) p2++;
    }
  }
  return { p1, p2 };
}

export const Reversi3DGame: React.FC<Reversi3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const validSaved =
    !inRoom &&
    savedCheckpoint &&
    Array.isArray(savedCheckpoint.board) &&
    savedCheckpoint.board.length === SIZE;

  const initBoard = validSaved
    ? savedCheckpoint.board.map((row: number[]) => [...row])
    : initialBoard();
  const initScore = validSaved && typeof savedCheckpoint.score === 'number' ? savedCheckpoint.score : 0;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [counts, setCounts] = useState(() => countDiscs(initBoard));
  const [turn, setTurn] = useState<1 | 2>(1);
  const [canUndo, setCanUndo] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const botTimerRef = useRef<number | null>(null);
  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    board: initBoard as number[][],
    score: initScore,
    turn: 1 as 1 | 2,
    history: [] as { board: number[][]; score: number }[],
    bannerTimer: 0,
  });

  const syncVisualsRef = useRef<() => void>(() => {});
  const hintPlayRef = useRef<() => void>(() => {});
  const undoRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const clearBotTimer = () => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  };

  const showBanner = (msg: string, dur = 1.5) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    clearBotTimer();
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.board = resume ? initBoard.map((row: number[]) => [...row]) : initialBoard();
    st.score = resume ? initScore : 0;
    st.turn = 1;
    st.history = [];
    st.phase = 'playing';
    setScore(st.score);
    setCounts(countDiscs(st.board));
    setTurn(1);
    setCanUndo(false);
    setPhase('playing');
    setBanner(resume ? '☁️ Tiếp tục ván cờ' : 'Chạm ô vàng để đặt quân Xanh!');
    st.bannerTimer = 1.4;
    if (!resume) onSaveCheckpoint?.(null, '');
    syncVisualsRef.current();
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
      clearBotTimer();
      st.phase = 'paused';
      setPhase('paused');
      const c = countDiscs(st.board);
      onSaveCheckpoint?.(
        { board: st.board.map((r) => [...r]), score: st.score },
        `Xanh ${c.p1}–${c.p2} Đỏ • ${st.score} đ`,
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
    const h = container.clientHeight || 480;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060b16, 0.02);

    const boardSpan = SIZE * CELL + 0.5;
    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (44 * Math.PI) / 360;
      const distW = (boardSpan * 0.62) / (Math.tan(halfVFov) * aspect);
      const distH = (boardSpan * 0.62) / Math.tan(halfVFov);
      const dist = Math.max(10.0, Math.min(22.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.88, dist * 0.48);
      camera.lookAt(0, 0, 0.1);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.94));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(4, 14, 7);
    scene.add(dir);

    const boardGeo = new THREE.BoxGeometry(boardSpan, 0.3, boardSpan);
    const boardMat = new THREE.MeshStandardMaterial({
      color: 0x064e3b,
      emissive: 0x042f2e,
      emissiveIntensity: 0.3,
      roughness: 0.6,
    });
    const boardMesh = new THREE.Mesh(boardGeo, boardMat);
    boardMesh.position.y = -0.16;
    scene.add(boardMesh);

    const gridLineMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.38 });
    const hLineGeo = new THREE.BoxGeometry(SIZE * CELL, 0.02, 0.03);
    const vLineGeo = new THREE.BoxGeometry(0.03, 0.02, SIZE * CELL);
    for (let i = 0; i <= SIZE; i++) {
      const off = -((SIZE * CELL) / 2) + i * CELL;
      const hl = new THREE.Mesh(hLineGeo, gridLineMat);
      hl.position.set(0, 0.01, off);
      const vl = new THREE.Mesh(vLineGeo, gridLineMat);
      vl.position.set(off, 0.01, 0);
      scene.add(hl, vl);
    }

    const discGeo = new THREE.CylinderGeometry(CELL * 0.39, CELL * 0.39, 0.16, 20);
    const p1Mat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    const p2Mat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.5,
      roughness: 0.2,
    });
    const hintGeo = new THREE.RingGeometry(0.14, 0.23, 18);
    const hintMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
    const hitGeo = new THREE.BoxGeometry(CELL * 0.96, 0.3, CELL * 0.96);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    const hitMeshes: THREE.Mesh[] = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const start = -((SIZE - 1) * CELL) / 2;
        const hm = new THREE.Mesh(hitGeo, hitMat);
        hm.position.set(start + c * CELL, 0.08, start + r * CELL);
        hm.userData = { r, c };
        scene.add(hm);
        hitMeshes.push(hm);
      }
    }

    const cellPos = (r: number, c: number) => {
      const start = -((SIZE - 1) * CELL) / 2;
      return [start + c * CELL, start + r * CELL] as [number, number];
    };

    const syncVisuals = () => {
      while (dynamicGroup.children.length > 0) dynamicGroup.remove(dynamicGroup.children[0]);
      const st = stateRef.current;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const val = st.board[r][c];
          if (val === 0) continue;
          const [x, z] = cellPos(r, c);
          const dm = new THREE.Mesh(discGeo, val === 1 ? p1Mat : p2Mat);
          dm.position.set(x, 0.1, z);
          dynamicGroup.add(dm);
        }
      }
      if (st.phase === 'playing' && st.turn === 1) {
        getValidMoves(st.board, 1).forEach((m) => {
          const [x, z] = cellPos(m.r, m.c);
          const hm = new THREE.Mesh(hintGeo, hintMat);
          hm.rotation.x = -Math.PI / 2;
          hm.position.set(x, 0.03, z);
          dynamicGroup.add(hm);
        });
      }
      setCounts(countDiscs(st.board));
    };
    syncVisualsRef.current = syncVisuals;
    syncVisuals();

    const finishGame = () => {
      const st = stateRef.current;
      const c = countDiscs(st.board);
      if (c.p1 > c.p2) {
        st.score += 200;
        showBanner(`🏆 Bạn thắng ${c.p1}–${c.p2}! +200đ`, 2.0);
        sfx.win();
      } else if (c.p1 === c.p2) {
        st.score += 100;
        showBanner(`🤝 Hòa ${c.p1}–${c.p2}! +100đ`, 2.0);
        sfx.score();
      } else {
        showBanner(`Bot thắng ${c.p2}–${c.p1}!`, 2.0);
        sfx.lose();
      }
      setScore(st.score);
      onLiveScore?.(st.score);
      if (!inRoom) {
        st.phase = 'over';
        setPhase('over');
        onSaveCheckpoint?.(null, '', { score: st.score });
        onSubmitScore?.(st.score);
      } else {
        st.board = initialBoard();
        st.turn = 1;
        syncVisuals();
      }
    };

    const runBotTurn = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.turn !== 2) return;
      const botMoves = getValidMoves(st.board, 2);
      if (botMoves.length === 0) {
        const p1Moves = getValidMoves(st.board, 1);
        if (p1Moves.length === 0) {
          finishGame();
        } else {
          st.turn = 1;
          setTurn(1);
          showBanner('Bot hết nước — Lượt bạn!', 1.3);
          syncVisuals();
        }
        return;
      }

      // Tactical weighted pick
      botMoves.sort(
        (a, b) =>
          WEIGHTS[b.r][b.c] + b.flips.length * 2 - (WEIGHTS[a.r][a.c] + a.flips.length * 2)
      );
      const best = botMoves[0];
      st.board[best.r][best.c] = 2;
      best.flips.forEach(([fr, fc]) => {
        st.board[fr][fc] = 2;
      });
      sfx.move();

      const p1Moves = getValidMoves(st.board, 1);
      if (p1Moves.length === 0) {
        const botAgain = getValidMoves(st.board, 2);
        if (botAgain.length === 0) {
          syncVisuals();
          finishGame();
        } else {
          showBanner('Bạn hết nước — Lượt Bot!', 1.2);
          syncVisuals();
          botTimerRef.current = window.setTimeout(runBotTurn, 420);
        }
      } else {
        st.turn = 1;
        setTurn(1);
        syncVisuals();
      }
    };

    const applyPlayerMove = (r: number, c: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.turn !== 1) return;
      const flips = getFlips(st.board, r, c, 1);
      if (flips.length === 0) return;

      st.history.push({ board: st.board.map((row) => [...row]), score: st.score });
      if (st.history.length > 20) st.history.shift();
      setCanUndo(true);

      st.board[r][c] = 1;
      flips.forEach(([fr, fc]) => {
        st.board[fr][fc] = 1;
      });
      const pts = flips.length * 15;
      st.score += pts;
      setScore(st.score);
      onLiveScore?.(st.score);
      sfx.stack(Math.min(6, flips.length));
      triggerHaptic('light');

      st.turn = 2;
      setTurn(2);
      syncVisuals();

      clearBotTimer();
      botTimerRef.current = window.setTimeout(runBotTurn, 380);
    };

    hintPlayRef.current = () => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.turn !== 1) return;
      const moves = getValidMoves(st.board, 1);
      if (moves.length === 0) return;
      moves.sort(
        (a, b) =>
          WEIGHTS[b.r][b.c] + b.flips.length * 2 - (WEIGHTS[a.r][a.c] + a.flips.length * 2)
      );
      applyPlayerMove(moves[0].r, moves[0].c);
    };

    undoRef.current = () => {
      clearBotTimer();
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.history.length === 0) return;
      const prev = st.history.pop()!;
      st.board = prev.board;
      st.score = prev.score;
      st.turn = 1;
      setScore(st.score);
      setTurn(1);
      setCanUndo(st.history.length > 0);
      sfx.click();
      syncVisuals();
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing' || stateRef.current.turn !== 1) return;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes);
      if (hits.length > 0) {
        const { r, c } = hits[0].object.userData as { r: number; c: number };
        applyPlayerMove(r, c);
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
      if (stateRef.current.bannerTimer > 0) {
        stateRef.current.bannerTimer -= dt;
        if (stateRef.current.bannerTimer <= 0) setBanner(null);
      }
      renderer?.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container || !renderer) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 480;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      fitCamera();
    });
    ro.observe(container);

    return () => {
      clearBotTimer();
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      boardGeo.dispose();
      boardMat.dispose();
      hLineGeo.dispose();
      vLineGeo.dispose();
      gridLineMat.dispose();
      discGeo.dispose();
      p1Mat.dispose();
      p2Mat.dispose();
      hintGeo.dispose();
      hintMat.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#060b16' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            🔵 {counts.p1}
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-rose-400/35 text-xs font-black text-rose-300">
            🔴 {counts.p2}
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-amber-400/35 text-xs font-bold text-amber-300">
            {score} đ
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-300">
            {turn === 1 ? 'Lượt bạn' : 'Bot...'}
          </span>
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

      {/* 3D Board */}
      <div ref={mountRef} className="flex-1 min-h-0 relative touch-none" />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-slate-900/95 border border-amber-400/50 text-amber-200 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Action Footer */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-center gap-2 relative z-10">
        <button
          type="button"
          onClick={() => hintPlayRef.current()}
          className="touch-btn px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-black flex items-center gap-1.5"
        >
          <Lightbulb className="w-4 h-4" /> Gợi ý
        </button>
        <button
          type="button"
          disabled={!canUndo}
          onClick={() => undoRef.current()}
          className="touch-btn px-4 py-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 disabled:opacity-40 text-cyan-200 text-xs font-bold flex items-center gap-1"
        >
          <Undo2 className="w-4 h-4" /> Đi lại
        </button>
        <button
          type="button"
          onClick={() => startFresh(false)}
          className="touch-btn px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Mới
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">⚫</div>
          <h2 className="text-2xl font-black text-white">Cờ Lật Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Chạm ô sáng vàng để kẹp và lật quân Bot AI Đỏ thành quân Xanh! Chiến thắng cộng +200đ thưởng!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(validSaved && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm shadow-xl"
          >
            {validSaved && initScore > 0
              ? `TIẾP TỤC (${initScore} đ)`
              : 'BẮT ĐẦU ĐẤU AI'}
          </button>
          {validSaved && initScore > 0 && (
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chơi ván mới
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Xanh {counts.p1}–{counts.p2} Đỏ • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-cyan-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục đấu
          </button>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="px-5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold text-slate-200 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Chơi ván mới
          </button>
        </div>
      )}

      {/* Game Over Overlay */}
      {phase === 'over' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <Trophy className="w-12 h-12 text-amber-400" />
          <h3 className="text-xl font-black text-white">Kết thúc ván cờ!</h3>
          <div className="text-xs text-slate-300">
            🔵 Xanh {counts.p1} — {counts.p2} Đỏ 🔴
          </div>
          <div className="text-3xl font-black text-cyan-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
