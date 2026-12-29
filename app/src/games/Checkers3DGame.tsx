import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Checkers3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SIZE = 8;
const TILE_SIZE = 0.92;
// 0 empty, 1 player man (cyan), 2 player king, -1 AI man (rose), -2 AI king
type Board = number[][];

interface Move {
  fr: number;
  fc: number;
  tr: number;
  tc: number;
  cap?: [number, number];
}

function initCheckersBoard(): Board {
  const b: Board = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r][c] = -1;
        else if (r > 4) b[r][c] = 1;
      }
    }
  }
  return b;
}

function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

function isValidBoard(raw: any): raw is Board {
  return (
    Array.isArray(raw) &&
    raw.length === SIZE &&
    raw.every((row) => Array.isArray(row) && row.length === SIZE)
  );
}

function getMovesForPiece(b: Board, r: number, c: number): Move[] {
  const v = b[r][c];
  if (v === 0) return [];
  const isPlayer = v > 0;
  const isKing = Math.abs(v) === 2;
  const dirs: [number, number][] = [];
  if (isPlayer || isKing) dirs.push([-1, -1], [-1, 1]);
  if (!isPlayer || isKing) dirs.push([1, -1], [1, 1]);

  const jumps: Move[] = [];
  const steps: Move[] = [];

  for (const [dr, dc] of dirs) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) continue;
    if (b[nr][nc] === 0) {
      steps.push({ fr: r, fc: c, tr: nr, tc: nc });
    } else if ((b[nr][nc] > 0) !== isPlayer) {
      const jr = r + dr * 2;
      const jc = c + dc * 2;
      if (jr >= 0 && jr < SIZE && jc >= 0 && jc < SIZE && b[jr][jc] === 0) {
        jumps.push({ fr: r, fc: c, tr: jr, tc: jc, cap: [nr, nc] });
      }
    }
  }
  return jumps.length > 0 ? jumps : steps;
}

function getAllMoves(b: Board, forPlayer: boolean): Move[] {
  const all: Move[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const v = b[r][c];
      if (v === 0 || (v > 0) !== forPlayer) continue;
      all.push(...getMovesForPiece(b, r, c));
    }
  }
  const jumps = all.filter((m) => Boolean(m.cap));
  return jumps.length > 0 ? jumps : all;
}

function applyMove(b: Board, m: Move): { next: Board; promoted: boolean } {
  const next = cloneBoard(b);
  let v = next[m.fr][m.fc];
  next[m.fr][m.fc] = 0;
  if (m.cap) next[m.cap[0]][m.cap[1]] = 0;
  let promoted = false;
  if (v === 1 && m.tr === 0) {
    v = 2;
    promoted = true;
  } else if (v === -1 && m.tr === SIZE - 1) {
    v = -2;
    promoted = true;
  }
  next[m.tr][m.tc] = v;
  return { next, promoted };
}

function countPieces(b: Board): { p: number; a: number } {
  let p = 0;
  let a = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (b[r][c] > 0) p++;
      else if (b[r][c] < 0) a++;
    }
  }
  return { p, a };
}

function scoreMoveHeuristic(b: Board, m: Move, forPlayer: boolean): number {
  let sc = Math.random() * 2;
  if (m.cap) {
    const capVal = Math.abs(b[m.cap[0]][m.cap[1]]);
    sc += capVal === 2 ? 90 : 60;
  }
  const v = b[m.fr][m.fc];
  if (forPlayer && v === 1 && m.tr === 0) sc += 50;
  if (!forPlayer && v === -1 && m.tr === SIZE - 1) sc += 50;
  if (m.tc === 0 || m.tc === SIZE - 1) sc += 6;
  sc += forPlayer ? (SIZE - 1 - m.tr) * 2 : m.tr * 2;
  return sc;
}

export const Checkers3DGame: React.FC<Checkers3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasSave = !inRoom && isValidBoard(savedCheckpoint?.board);
  const initBoard = hasSave ? cloneBoard(savedCheckpoint.board) : initCheckersBoard();
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initRound =
    !inRoom && typeof savedCheckpoint?.round === 'number' ? Math.max(1, savedCheckpoint.round) : 1;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'round_win' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [round, setRound] = useState(initRound);
  const [counts, setCounts] = useState(() => countPieces(initBoard));
  const [aiThinking, setAiThinking] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Chạm quân Xanh để chọn nước đi!');

  const phaseRef = useRef<'ready' | 'playing' | 'round_win' | 'over'>(inRoom ? 'playing' : 'ready');
  const boardRef = useRef<Board>(initBoard);
  const scoreRef = useRef(initScore);
  const roundRef = useRef(initRound);
  const selectedRef = useRef<[number, number] | null>(null);
  const legalTargetsRef = useRef<Move[]>([]);
  const hintMoveRef = useRef<Move | null>(null);
  const aiThinkingRef = useRef(false);
  const historyRef = useRef<{ board: Board; score: number }[]>([]);
  const aiTimerRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);

  const onSquareTapRef = useRef<(r: number, c: number) => void>(() => {});

  const clearTimers = () => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
  };
  useEffect(() => () => clearTimers(), []);

  const persist = (b: Board, sc: number, rd: number) => {
    if (inRoom) return;
    onSaveCheckpoint?.({ board: b, score: sc, round: rd }, `Ván ${rd} • ${sc} đ`, { score: sc });
  };

  const resetRound = (nextRound: number, keepScore: boolean) => {
    clearTimers();
    const nb = initCheckersBoard();
    boardRef.current = nb;
    roundRef.current = nextRound;
    if (!keepScore) scoreRef.current = 0;
    selectedRef.current = null;
    legalTargetsRef.current = [];
    hintMoveRef.current = null;
    aiThinkingRef.current = false;
    historyRef.current = [];
    setRound(nextRound);
    setScore(scoreRef.current);
    setCounts(countPieces(nb));
    setAiThinking(false);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg('Lượt của bạn (Xanh)');
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (resume && hasSave) {
      clearTimers();
      aiThinkingRef.current = false;
      selectedRef.current = null;
      legalTargetsRef.current = [];
      hintMoveRef.current = null;
      setAiThinking(false);
      setPhase('playing');
      phaseRef.current = 'playing';
      setStatusMsg('☁️ Tiếp tục ván cờ đã lưu!');
    } else {
      onSaveCheckpoint?.(null, '');
      resetRound(1, false);
    }
  };

  const runAiTurn = () => {
    aiThinkingRef.current = true;
    setAiThinking(true);
    setStatusMsg('🤖 Bot AI đang tính nước...');
    aiTimerRef.current = window.setTimeout(() => {
      if (phaseRef.current !== 'playing') {
        aiThinkingRef.current = false;
        setAiThinking(false);
        return;
      }
      const moves = getAllMoves(boardRef.current, false);
      if (moves.length === 0) {
        aiThinkingRef.current = false;
        setAiThinking(false);
        scoreRef.current += 280;
        setScore(scoreRef.current);
        onLiveScore?.(scoreRef.current);
        sfx.score();
        if (inRoom) {
          setStatusMsg('🎉 Thắng ván! +280đ');
          resetTimerRef.current = window.setTimeout(() => resetRound(roundRef.current + 1, true), 1000);
        } else {
          phaseRef.current = 'round_win';
          setPhase('round_win');
          setStatusMsg('🎉 Bạn thắng ván! +280đ');
          persist(initCheckersBoard(), scoreRef.current, roundRef.current + 1);
        }
        return;
      }

      moves.sort((a, b) => scoreMoveHeuristic(boardRef.current, b, false) - scoreMoveHeuristic(boardRef.current, a, false));
      const { next } = applyMove(boardRef.current, moves[0]);
      boardRef.current = next;
      const cnt = countPieces(next);
      setCounts(cnt);
      aiThinkingRef.current = false;
      setAiThinking(false);
      sfx.click();

      const playerMovesLeft = getAllMoves(next, true);
      if (cnt.p === 0 || playerMovesLeft.length === 0) {
        sfx.lose();
        triggerHaptic('medium');
        if (inRoom) {
          setStatusMsg('🤖 AI thắng ván! Reset đua tiếp!');
          resetTimerRef.current = window.setTimeout(() => resetRound(roundRef.current + 1, true), 1100);
        } else {
          phaseRef.current = 'over';
          setPhase('over');
          setStatusMsg('💥 Bot AI thắng trận!');
          onSaveCheckpoint?.(null, '');
          onSubmitScore?.(scoreRef.current);
        }
        return;
      }

      setStatusMsg('Lượt của bạn (Xanh)');
      persist(next, scoreRef.current, roundRef.current);
    }, 380);
  };

  const onSquareTap = (r: number, c: number) => {
    if (phaseRef.current !== 'playing' || aiThinkingRef.current) return;
    const b = boardRef.current;

    // Check if tapping a legal target move
    const matched = legalTargetsRef.current.find((m) => m.tr === r && m.tc === c);
    if (matched) {
      historyRef.current.push({ board: cloneBoard(b), score: scoreRef.current });
      if (historyRef.current.length > 20) historyRef.current.shift();
      setCanUndo(true);

      const { next, promoted } = applyMove(b, matched);
      boardRef.current = next;
      const gained = (matched.cap ? 45 : 10) + (promoted ? 80 : 0);
      scoreRef.current += gained;
      setScore(scoreRef.current);
      setCounts(countPieces(next));
      onLiveScore?.(scoreRef.current);
      selectedRef.current = null;
      legalTargetsRef.current = [];
      hintMoveRef.current = null;
      sfx.click();
      triggerHaptic(matched.cap || promoted ? 'medium' : 'light');

      const cnt = countPieces(next);
      if (cnt.a === 0 || getAllMoves(next, false).length === 0) {
        scoreRef.current += 280;
        setScore(scoreRef.current);
        onLiveScore?.(scoreRef.current);
        sfx.score();
        if (inRoom) {
          setStatusMsg('🎉 Thắng ván! +280đ');
          resetTimerRef.current = window.setTimeout(() => resetRound(roundRef.current + 1, true), 1000);
        } else {
          phaseRef.current = 'round_win';
          setPhase('round_win');
          setStatusMsg(`🎉 BẠN THẮNG VÁN ${roundRef.current}! +${280 + gained}đ`);
          persist(initCheckersBoard(), scoreRef.current, roundRef.current + 1);
        }
        return;
      }

      runAiTurn();
      return;
    }

    // Otherwise select player piece
    if (b[r][c] > 0) {
      const allForced = getAllMoves(b, true);
      const pieceMoves = allForced.filter((m) => m.fr === r && m.fc === c);
      if (pieceMoves.length === 0) {
        setStatusMsg(
          allForced.some((m) => m.cap)
            ? '⚠️ Phải đi quân có thể ăn!'
            : 'Quân này chưa có nước đi!'
        );
        return;
      }
      sfx.click();
      selectedRef.current = [r, c];
      legalTargetsRef.current = pieceMoves;
      hintMoveRef.current = null;
      setStatusMsg(`Đã chọn (${r + 1},${c + 1}) — chạm ô xanh để đi!`);
    }
  };
  onSquareTapRef.current = onSquareTap;

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || aiThinkingRef.current) return;
    const moves = getAllMoves(boardRef.current, true);
    if (moves.length === 0) return;
    moves.sort((a, b) => scoreMoveHeuristic(boardRef.current, b, true) - scoreMoveHeuristic(boardRef.current, a, true));
    const best = moves[0];
    sfx.click();
    hintMoveRef.current = best;
    selectedRef.current = [best.fr, best.fc];
    legalTargetsRef.current = moves.filter((m) => m.fr === best.fr && m.fc === best.fc);
    setStatusMsg(`💡 Gợi ý: (${best.fr + 1},${best.fc + 1}) → (${best.tr + 1},${best.tc + 1})`);
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || aiThinkingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    boardRef.current = prev.board;
    scoreRef.current = prev.score;
    selectedRef.current = null;
    legalTargetsRef.current = [];
    hintMoveRef.current = null;
    setScore(prev.score);
    setCounts(countPieces(prev.board));
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác — Lượt của bạn');
    persist(prev.board, prev.score, roundRef.current);
  };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b18');
    scene.fog = new THREE.Fog('#070b18', 24, 56);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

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
      const dist = aspect < 0.85 ? Math.min(18.0, 11.4 / aspect) : 11.6;
      camera.position.set(0, dist * 0.78, dist * 0.65);
      camera.lookAt(0, 0, 0.15);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.68));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(4, 12, 8);
    scene.add(dir);
    const lC = new THREE.PointLight('#00f0ff', 1.6, 18);
    lC.position.set(-4, 5, 4);
    const lR = new THREE.PointLight('#f43f5e', 1.6, 18);
    lR.position.set(4, 5, -4);
    scene.add(lC, lR);

    const coordX = (c: number) => (c - (SIZE - 1) / 2) * TILE_SIZE;
    const coordZ = (r: number) => (r - (SIZE - 1) / 2) * TILE_SIZE;

    const tileGeo = new THREE.BoxGeometry(TILE_SIZE * 0.96, 0.24, TILE_SIZE * 0.96);
    const tileMeshes: THREE.Mesh[][] = [];
    const tileMats: THREE.MeshStandardMaterial[][] = [];
    const hitMeshes: THREE.Mesh[] = [];

    for (let r = 0; r < SIZE; r++) {
      tileMeshes[r] = [];
      tileMats[r] = [];
      for (let c = 0; c < SIZE; c++) {
        const dark = (r + c) % 2 === 1;
        const mat = new THREE.MeshStandardMaterial({
          color: dark ? '#172554' : '#0f172a',
          emissive: dark ? '#0c4a6e' : '#020617',
          emissiveIntensity: dark ? 0.35 : 0.1,
          metalness: 0.4,
          roughness: 0.35,
        });
        const m = new THREE.Mesh(tileGeo, mat);
        m.position.set(coordX(c), 0, coordZ(r));
        m.userData = { r, c };
        scene.add(m);
        tileMeshes[r][c] = m;
        tileMats[r][c] = mat;
        hitMeshes.push(m);
      }
    }

    const discGeo = new THREE.CylinderGeometry(0.34, 0.37, 0.22, 24);
    const crownGeo = new THREE.TorusGeometry(0.22, 0.05, 8, 22);
    const matP = new THREE.MeshStandardMaterial({ color: '#06b6d4', emissive: '#00f0ff', emissiveIntensity: 0.78 });
    const matA = new THREE.MeshStandardMaterial({ color: '#e11d48', emissive: '#f43f5e', emissiveIntensity: 0.8 });
    const matCrown = new THREE.MeshBasicMaterial({ color: '#facc15' });
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.37, 0.46, 26),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.visible = false;
    scene.add(selRing);

    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);

    const sync3D = () => {
      piecesGroup.clear();
      const b = boardRef.current;
      const legalSet = new Set(legalTargetsRef.current.map((m) => `${m.tr}:${m.tc}`));
      const hint = hintMoveRef.current;

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const dark = (r + c) % 2 === 1;
          const isTarget = legalSet.has(`${r}:${c}`);
          const isHintDest = hint && hint.tr === r && hint.tc === c;
          const mat = tileMats[r][c];
          if (isHintDest) {
            mat.color.set('#eab308');
            mat.emissive.set('#facc15');
            mat.emissiveIntensity = 0.85;
          } else if (isTarget) {
            mat.color.set('#10b981');
            mat.emissive.set('#34d399');
            mat.emissiveIntensity = 0.72;
          } else {
            mat.color.set(dark ? '#172554' : '#0f172a');
            mat.emissive.set(dark ? '#0c4a6e' : '#020617');
            mat.emissiveIntensity = dark ? 0.35 : 0.1;
          }

          const val = b[r][c];
          if (val !== 0) {
            const grp = new THREE.Group();
            const disc = new THREE.Mesh(discGeo, val > 0 ? matP : matA);
            disc.userData = { r, c };
            grp.add(disc);
            if (Math.abs(val) === 2) {
              const crown = new THREE.Mesh(crownGeo, matCrown);
              crown.rotation.x = Math.PI / 2;
              crown.position.y = 0.14;
              grp.add(crown);
            }
            const isSel = selectedRef.current && selectedRef.current[0] === r && selectedRef.current[1] === c;
            grp.position.set(coordX(c), isSel ? 0.34 : 0.22, coordZ(r));
            piecesGroup.add(grp);
          }
        }
      }

      if (selectedRef.current) {
        const [sr, sc] = selectedRef.current;
        selRing.visible = true;
        selRing.position.set(coordX(sc), 0.16, coordZ(sr));
      } else {
        selRing.visible = false;
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...hitMeshes, ...piecesGroup.children.flatMap((g) => g.children)], false);
      if (hits.length > 0) {
        const { r, c } = hits[0].object.userData;
        if (typeof r === 'number' && typeof c === 'number') {
          onSquareTapRef.current(r, c);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      sync3D();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      disposeRendererSafely(renderer);
    };
  }, []);

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 font-black shrink-0">
            🔵 {counts.p}
          </span>
          <span className="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-black shrink-0">
            🔴 {counts.a}
          </span>
          <span className="text-[11px] font-bold text-slate-300 truncate">{statusMsg}</span>
        </div>
        <span className="font-black text-cyan-300 flex items-center gap-1 shrink-0">
          <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
        </span>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[210px]' : 'min-h-[290px]'}`}>
        <div ref={mountRef} className="w-full h-full bg-[#070b18]" />

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">♟️</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Cờ Đam Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chạm quân Xanh rồi chạm ô xanh lá để di chuyển hoặc nhảy ăn quân Đỏ! Lên hàng cuối phong Vua!
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-1">
              <button
                type="button"
                onClick={() => startFresh(false)}
                className="touch-btn btn-3d px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
              >
                <Play className="w-4 h-4 fill-current" /> Bắt đầu chơi
              </button>
              {hasSave && (
                <button
                  type="button"
                  onClick={() => startFresh(true)}
                  className="touch-btn btn-3d px-4 py-2.5 rounded-2xl bg-emerald-500/30 border border-emerald-400/50 text-emerald-100 font-black text-xs"
                >
                  Tiếp tục Ván {initRound}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'round_win' && (
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl">🎉</div>
            <h3 className="text-xl font-black text-white">{statusMsg}</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <button
              type="button"
              onClick={() => resetRound(round + 1, true)}
              className="touch-btn btn-3d px-6 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 font-black text-sm flex items-center gap-1.5"
            >
              <Play className="w-4 h-4 fill-current" /> Ván tiếp theo ({round + 1})
            </button>
          </div>
        )}

        {phase === 'over' && (
          <div className="absolute inset-0 bg-slate-950/84 backdrop-blur-sm flex flex-col items-center justify-center p-5 text-center gap-3">
            <Trophy className="w-12 h-12 text-amber-400" />
            <h3 className="text-xl font-black text-white">BOT AI CHIẾN THẮNG</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="touch-btn btn-3d mt-1 px-6 py-2.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-600 text-slate-950 font-black text-sm flex items-center gap-1.5"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 flex items-center justify-center gap-2 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'playing' || aiThinking}
          onClick={handleHint}
          className="touch-btn px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 disabled:opacity-40 text-amber-200 text-xs font-black flex items-center gap-1"
        >
          <Lightbulb className="w-3.5 h-3.5" /> Gợi ý
        </button>
        <button
          type="button"
          disabled={phase !== 'playing' || aiThinking || !canUndo}
          onClick={handleUndo}
          className="touch-btn px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 disabled:opacity-40 text-slate-200 text-xs font-black flex items-center gap-1"
        >
          <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
        </button>
        <button
          type="button"
          onClick={() => startFresh(false)}
          className="touch-btn px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Ván mới
        </button>
      </div>
    </div>
  );
};
