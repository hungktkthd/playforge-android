import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Connect4_3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const COLS = 7;
const ROWS = 6;
const CELL_GAP = 1.08;
// board[r][c]: 0 empty, 1 player (Cyan), 2 AI (Rose). r=0 is top, r=ROWS-1 is bottom.
type Board = number[][];

function emptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

function findDropRow(b: Board, col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (b[r][col] === 0) return r;
  }
  return -1;
}

function checkWinCells(b: Board, player: number): [number, number][] | null {
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] !== player) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || b[nr][nc] !== player) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return line;
      }
    }
  }
  return null;
}

function countEmpty(b: Board): number {
  let n = 0;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (b[r][c] === 0) n++;
    }
  }
  return n;
}

function scoreWindow(vals: number[], who: number): number {
  const opp = who === 1 ? 2 : 1;
  let w = 0;
  let o = 0;
  let e = 0;
  for (const v of vals) {
    if (v === who) w++;
    else if (v === opp) o++;
    else e++;
  }
  if (w === 4) return 1000;
  if (w === 3 && e === 1) return 14;
  if (w === 2 && e === 2) return 4;
  if (o === 3 && e === 1) return -18;
  return 0;
}

function evalBoard(b: Board, who: number): number {
  let sc = 0;
  // Center column preference
  const center = Math.floor(COLS / 2);
  for (let r = 0; r < ROWS; r++) {
    if (b[r][center] === who) sc += 5;
  }
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      for (const [dr, dc] of dirs) {
        const er = r + dr * 3;
        const ec = c + dc * 3;
        if (er < 0 || er >= ROWS || ec < 0 || ec >= COLS) continue;
        sc += scoreWindow(
          [b[r][c], b[r + dr][c + dc], b[r + dr * 2][c + dc * 2], b[er][ec]],
          who
        );
      }
    }
  }
  return sc;
}

function pickBestCol(b: Board, who: number): number {
  const opp = who === 1 ? 2 : 1;
  const order = [3, 2, 4, 1, 5, 0, 6];
  const legal = order.filter((c) => findDropRow(b, c) !== -1);
  if (legal.length === 0) return -1;

  // 1. Immediate win
  for (const c of legal) {
    const r = findDropRow(b, c);
    const nb = cloneBoard(b);
    nb[r][c] = who;
    if (checkWinCells(nb, who)) return c;
  }
  // 2. Block opponent immediate win
  for (const c of legal) {
    const r = findDropRow(b, c);
    const nb = cloneBoard(b);
    nb[r][c] = opp;
    if (checkWinCells(nb, opp)) return c;
  }
  // 3. Heuristic score + avoid handing opponent immediate win above
  let bestCol = legal[0];
  let bestVal = -Infinity;
  for (const c of legal) {
    const r = findDropRow(b, c);
    const nb = cloneBoard(b);
    nb[r][c] = who;
    let val = evalBoard(nb, who) + (3 - Math.abs(3 - c)) * 3;
    if (r > 0) {
      const nbOpp = cloneBoard(nb);
      nbOpp[r - 1][c] = opp;
      if (checkWinCells(nbOpp, opp)) val -= 500;
    }
    if (val > bestVal) {
      bestVal = val;
      bestCol = c;
    }
  }
  return bestCol;
}

function isValidBoard(raw: any): raw is Board {
  return (
    Array.isArray(raw) &&
    raw.length === ROWS &&
    raw.every(
      (row) =>
        Array.isArray(row) &&
        row.length === COLS &&
        row.every((v) => v === 0 || v === 1 || v === 2)
    )
  );
}

export const Connect4_3DGame: React.FC<Connect4_3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initBoard = !inRoom && isValidBoard(savedCheckpoint?.board) ? cloneBoard(savedCheckpoint.board) : emptyBoard();
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initRound =
    !inRoom && typeof savedCheckpoint?.round === 'number' ? Math.max(1, savedCheckpoint.round) : 1;
  const initStreak =
    !inRoom && typeof savedCheckpoint?.streak === 'number' ? Math.max(0, savedCheckpoint.streak) : 0;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'round_win' | 'draw' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [board, setBoard] = useState<Board>(initBoard);
  const [score, setScore] = useState(initScore);
  const [round, setRound] = useState(initRound);
  const [streak, setStreak] = useState(initStreak);
  const [hintCol, setHintCol] = useState<number | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string>('Lượt của bạn (Xanh)');

  const boardRef = useRef<Board>(initBoard);
  const phaseRef = useRef<'ready' | 'playing' | 'round_win' | 'draw' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const scoreRef = useRef(initScore);
  const roundRef = useRef(initRound);
  const streakRef = useRef(initStreak);
  const hintColRef = useRef<number | null>(null);
  const winCellsRef = useRef<[number, number][]>([]);
  const historyRef = useRef<{ board: Board; score: number }[]>([]);
  const aiThinkingRef = useRef(false);
  const animatingRef = useRef(false);
  const aiTimerRef = useRef<number | null>(null);
  const roomResetTimerRef = useRef<number | null>(null);

  const dropDiscAnimRef = useRef<(r: number, c: number, who: number, onDone: () => void) => void>(() => {});
  const syncBoard3DRef = useRef<() => void>(() => {});
  const handlePlayerDropRef = useRef<(col: number) => void>(() => {});

  const clearTimers = () => {
    if (aiTimerRef.current) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
    if (roomResetTimerRef.current) {
      window.clearTimeout(roomResetTimerRef.current);
      roomResetTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const persist = (b: Board, sc: number, rd: number, st: number) => {
    if (inRoom) return;
    onSaveCheckpoint?.(
      { board: b, score: sc, round: rd, streak: st },
      `Ván ${rd} • ${sc} đ`,
      { score: sc }
    );
  };

  const resetRound = (nextRound: number, keepScore: boolean, nextStreak: number) => {
    clearTimers();
    const nb = emptyBoard();
    boardRef.current = nb;
    winCellsRef.current = [];
    historyRef.current = [];
    aiThinkingRef.current = false;
    animatingRef.current = false;
    hintColRef.current = null;
    roundRef.current = nextRound;
    streakRef.current = nextStreak;
    if (!keepScore) scoreRef.current = 0;

    setBoard(nb);
    setRound(nextRound);
    setStreak(nextStreak);
    setScore(scoreRef.current);
    setHintCol(null);
    setAiThinking(false);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg('Lượt của bạn (Xanh)');
    syncBoard3DRef.current();
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (resume) {
      clearTimers();
      aiThinkingRef.current = false;
      animatingRef.current = false;
      hintColRef.current = null;
      setHintCol(null);
      setAiThinking(false);
      setPhase('playing');
      phaseRef.current = 'playing';
      setStatusMsg('☁️ Tiếp tục ván đấu — Lượt của bạn!');
      syncBoard3DRef.current();
    } else {
      onSaveCheckpoint?.(null, '');
      resetRound(1, false, 0);
    }
  };

  const handlePlayerDrop = (col: number) => {
    if (phaseRef.current !== 'playing' || aiThinkingRef.current || animatingRef.current) return;
    const b = boardRef.current;
    const row = findDropRow(b, col);
    if (row === -1) return;

    sfx.click();
    triggerHaptic('light');
    hintColRef.current = null;
    setHintCol(null);

    historyRef.current.push({ board: cloneBoard(b), score: scoreRef.current });
    setCanUndo(true);

    const nb = cloneBoard(b);
    nb[row][col] = 1;
    boardRef.current = nb;
    setBoard(nb);
    scoreRef.current += 15;
    setScore(scoreRef.current);
    onLiveScore?.(scoreRef.current);
    animatingRef.current = true;
    setStatusMsg('Đang thả quân...');

    dropDiscAnimRef.current(row, col, 1, () => {
      animatingRef.current = false;
      const winLine = checkWinCells(nb, 1);
      if (winLine) {
        winCellsRef.current = winLine;
        const bonus = 250 + countEmpty(nb) * 5;
        scoreRef.current += bonus;
        streakRef.current += 1;
        setScore(scoreRef.current);
        setStreak(streakRef.current);
        onLiveScore?.(scoreRef.current);
        sfx.score();
        triggerHaptic('medium');
        syncBoard3DRef.current();

        if (inRoom) {
          setStatusMsg(`🎉 NỐI 4! +${bonus}đ`);
          roomResetTimerRef.current = window.setTimeout(() => {
            resetRound(roundRef.current + 1, true, streakRef.current);
          }, 1100);
        } else {
          phaseRef.current = 'round_win';
          setPhase('round_win');
          setStatusMsg(`🎉 BẠN THẮNG VÁN ${roundRef.current}! +${bonus}đ`);
          persist(emptyBoard(), scoreRef.current, roundRef.current + 1, streakRef.current);
        }
        return;
      }

      if (countEmpty(nb) === 0) {
        scoreRef.current += 80;
        setScore(scoreRef.current);
        onLiveScore?.(scoreRef.current);
        if (inRoom) {
          setStatusMsg('🤝 Hòa! +80đ');
          roomResetTimerRef.current = window.setTimeout(() => {
            resetRound(roundRef.current + 1, true, streakRef.current);
          }, 1000);
        } else {
          phaseRef.current = 'draw';
          setPhase('draw');
          setStatusMsg('🤝 Bàn cờ hòa! +80đ');
          persist(emptyBoard(), scoreRef.current, roundRef.current + 1, streakRef.current);
        }
        return;
      }

      // AI turn
      aiThinkingRef.current = true;
      setAiThinking(true);
      setStatusMsg('🤖 Bot AI đang tính nước...');
      aiTimerRef.current = window.setTimeout(() => {
        if (phaseRef.current !== 'playing') {
          aiThinkingRef.current = false;
          setAiThinking(false);
          return;
        }
        const aiCol = pickBestCol(boardRef.current, 2);
        const aiRow = aiCol >= 0 ? findDropRow(boardRef.current, aiCol) : -1;
        if (aiCol < 0 || aiRow < 0) {
          aiThinkingRef.current = false;
          setAiThinking(false);
          return;
        }
        const ab = cloneBoard(boardRef.current);
        ab[aiRow][aiCol] = 2;
        boardRef.current = ab;
        setBoard(ab);
        animatingRef.current = true;

        dropDiscAnimRef.current(aiRow, aiCol, 2, () => {
          animatingRef.current = false;
          aiThinkingRef.current = false;
          setAiThinking(false);
          sfx.click();

          const aiWin = checkWinCells(ab, 2);
          if (aiWin) {
            winCellsRef.current = aiWin;
            sfx.lose();
            triggerHaptic('medium');
            syncBoard3DRef.current();
            if (inRoom) {
              setStatusMsg('🤖 AI nối 4! Đổi ván nhanh...');
              roomResetTimerRef.current = window.setTimeout(() => {
                resetRound(roundRef.current + 1, true, 0);
              }, 1150);
            } else {
              phaseRef.current = 'over';
              setPhase('over');
              setStatusMsg('💥 Bot AI đã nối 4 quân!');
              onSaveCheckpoint?.(null, '');
              onSubmitScore?.(scoreRef.current);
            }
            return;
          }

          if (countEmpty(ab) === 0) {
            scoreRef.current += 80;
            setScore(scoreRef.current);
            onLiveScore?.(scoreRef.current);
            if (inRoom) {
              setStatusMsg('🤝 Hòa! +80đ');
              roomResetTimerRef.current = window.setTimeout(() => {
                resetRound(roundRef.current + 1, true, streakRef.current);
              }, 1000);
            } else {
              phaseRef.current = 'draw';
              setPhase('draw');
              setStatusMsg('🤝 Bàn cờ hòa! +80đ');
              persist(emptyBoard(), scoreRef.current, roundRef.current + 1, streakRef.current);
            }
            return;
          }

          setStatusMsg('Lượt của bạn (Xanh)');
          persist(ab, scoreRef.current, roundRef.current, streakRef.current);
        });
      }, 380);
    });
  };
  handlePlayerDropRef.current = handlePlayerDrop;

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || aiThinkingRef.current || animatingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    triggerHaptic('light');
    boardRef.current = prev.board;
    scoreRef.current = prev.score;
    winCellsRef.current = [];
    hintColRef.current = null;
    setBoard(prev.board);
    setScore(prev.score);
    setHintCol(null);
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác — Lượt của bạn');
    syncBoard3DRef.current();
    persist(prev.board, prev.score, roundRef.current, streakRef.current);
  };

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || aiThinkingRef.current || animatingRef.current) return;
    const col = pickBestCol(boardRef.current, 1);
    if (col < 0) return;
    sfx.click();
    hintColRef.current = col;
    setHintCol(col);
    setStatusMsg(`💡 Gợi ý: Thả vào cột ${col + 1}`);
    syncBoard3DRef.current();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '7') {
        handlePlayerDropRef.current(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === 'z') {
        handleUndo();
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
    scene.fog = new THREE.Fog('#070b18', 16, 36);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor('#070b18', 1);
    renderer.setPixelRatio(get3DPixelRatio());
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
      const dist = aspect < 0.85 ? Math.min(18.5, 11.2 / aspect) : 11.8;
      camera.position.set(0, 1.35, dist);
      camera.lookAt(0, 0.1, 0);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    // Lighting
    scene.add(new THREE.AmbientLight('#cbd5e1', 0.65));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(5, 9, 10);
    scene.add(dir);
    const lCyan = new THREE.PointLight('#00f0ff', 1.8, 16);
    lCyan.position.set(-4, 2, 5);
    const lRose = new THREE.PointLight('#f43f5e', 1.5, 16);
    lRose.position.set(4, 2, 5);
    scene.add(lCyan, lRose);

    const colToX = (c: number) => (c - (COLS - 1) / 2) * CELL_GAP;
    const rowToY = (r: number) => ((ROWS - 1) / 2 - r) * CELL_GAP + 0.15;

    const boardW = COLS * CELL_GAP + 0.45;
    const boardH = ROWS * CELL_GAP + 0.45;

    // Pedestal
    const pedestal = new THREE.Mesh(
      new THREE.BoxGeometry(boardW + 0.9, 0.42, 1.8),
      new THREE.MeshStandardMaterial({
        color: '#0f172a',
        emissive: '#0284c7',
        emissiveIntensity: 0.3,
        metalness: 0.6,
        roughness: 0.25,
      })
    );
    pedestal.position.set(0, -boardH / 2 - 0.15, 0);
    scene.add(pedestal);

    // Translucent neon frame
    const frameBack = new THREE.Mesh(
      new THREE.BoxGeometry(boardW, boardH, 0.16),
      new THREE.MeshStandardMaterial({
        color: '#0f2347',
        emissive: '#0c4a6e',
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.72,
        metalness: 0.5,
        roughness: 0.2,
      })
    );
    frameBack.position.set(0, 0.15, -0.22);
    scene.add(frameBack);

    // Side pillars
    const pillarGeo = new THREE.BoxGeometry(0.24, boardH + 0.2, 0.72);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#00f0ff',
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.22,
    });
    const lp = new THREE.Mesh(pillarGeo, pillarMat);
    lp.position.set(-boardW / 2 - 0.08, 0.15, 0);
    const rp = new THREE.Mesh(pillarGeo, pillarMat);
    rp.position.set(boardW / 2 + 0.08, 0.15, 0);
    scene.add(lp, rp);

    // 42 glowing slot rings
    const ringGeo = new THREE.TorusGeometry(0.41, 0.045, 10, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.55 });
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(colToX(c), rowToY(r), 0.18);
        scene.add(ring);
      }
    }

    // Column beacons & hit planes
    const beacons: THREE.Mesh[] = [];
    const hitPlanes: THREE.Mesh[] = [];
    for (let c = 0; c < COLS; c++) {
      const beacon = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.36, 4),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.45 })
      );
      beacon.rotation.x = Math.PI;
      beacon.position.set(colToX(c), boardH / 2 + 0.65, 0.05);
      scene.add(beacon);
      beacons.push(beacon);

      const hp = new THREE.Mesh(
        new THREE.PlaneGeometry(CELL_GAP * 0.96, boardH + 0.8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hp.position.set(colToX(c), 0.25, 0.35);
      hp.userData = { col: c };
      scene.add(hp);
      hitPlanes.push(hp);
    }

    // Disc pool
    const discGeo = new THREE.CylinderGeometry(0.39, 0.39, 0.34, 28);
    discGeo.rotateX(Math.PI / 2);
    const matP = new THREE.MeshStandardMaterial({
      color: '#06b6d4',
      emissive: '#00f0ff',
      emissiveIntensity: 0.72,
      metalness: 0.35,
      roughness: 0.2,
    });
    const matA = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#f43f5e',
      emissiveIntensity: 0.75,
      metalness: 0.35,
      roughness: 0.2,
    });
    const matWin = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.2,
      metalness: 0.45,
      roughness: 0.15,
    });

    const discMeshes: (THREE.Mesh | null)[][] = Array.from({ length: ROWS }, () =>
      Array(COLS).fill(null)
    );
    const discsGroup = new THREE.Group();
    scene.add(discsGroup);

    let fallingAnim: {
      mesh: THREE.Mesh;
      targetY: number;
      vy: number;
      onDone: () => void;
    } | null = null;

    const syncBoard3D = () => {
      const b = boardRef.current;
      const winSet = new Set(winCellsRef.current.map(([r, c]) => `${r}:${c}`));

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const val = b[r][c];
          const existing = discMeshes[r][c];
          if (val === 0) {
            if (existing) {
              discsGroup.remove(existing);
              discMeshes[r][c] = null;
            }
          } else {
            const isWin = winSet.has(`${r}:${c}`);
            const targetMat = isWin ? matWin : val === 1 ? matP : matA;
            if (!existing) {
              const m = new THREE.Mesh(discGeo, targetMat);
              m.position.set(colToX(c), rowToY(r), 0.02);
              discsGroup.add(m);
              discMeshes[r][c] = m;
            } else {
              existing.material = targetMat;
              if (!fallingAnim || fallingAnim.mesh !== existing) {
                existing.position.set(colToX(c), rowToY(r), 0.02);
              }
            }
          }
        }
      }

      beacons.forEach((bn, c) => {
        const mat = bn.material as THREE.MeshBasicMaterial;
        if (hintColRef.current === c) {
          mat.color.set('#facc15');
          mat.opacity = 1;
          bn.scale.setScalar(1.3);
        } else {
          mat.color.set('#38bdf8');
          mat.opacity = 0.4;
          bn.scale.setScalar(1);
        }
      });
    };
    syncBoard3DRef.current = syncBoard3D;
    syncBoard3D();

    dropDiscAnimRef.current = (r: number, c: number, who: number, onDone: () => void) => {
      const m = new THREE.Mesh(discGeo, who === 1 ? matP : matA);
      m.position.set(colToX(c), boardH / 2 + 1.0, 0.02);
      discsGroup.add(m);
      discMeshes[r][c] = m;
      fallingAnim = { mesh: m, targetY: rowToY(r), vy: 0, onDone };
    };

    // Raycast click on 3D columns
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitPlanes, false);
      if (hits.length > 0) {
        const col = hits[0].object.userData.col;
        if (typeof col === 'number') handlePlayerDropRef.current(col);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    let clock = 0;
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      clock += dt;

      if (fallingAnim) {
        fallingAnim.vy += 30 * dt;
        fallingAnim.mesh.position.y -= fallingAnim.vy * dt;
        if (fallingAnim.mesh.position.y <= fallingAnim.targetY) {
          fallingAnim.mesh.position.y = fallingAnim.targetY;
          const done = fallingAnim.onDone;
          fallingAnim = null;
          done();
        }
      }

      // Pulse hint beacon & winning discs
      beacons.forEach((bn, c) => {
        if (hintColRef.current === c) {
          bn.position.y = boardH / 2 + 0.65 + Math.sin(clock * 8) * 0.14;
        } else {
          bn.position.y = boardH / 2 + 0.62;
        }
      });

      if (winCellsRef.current.length > 0) {
        const pulse = 1 + Math.sin(clock * 9) * 0.1;
        for (const [r, c] of winCellsRef.current) {
          const m = discMeshes[r]?.[c];
          if (m) m.scale.setScalar(pulse);
        }
      }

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

  const hasSaved =
    !inRoom &&
    Boolean(
      savedCheckpoint &&
        (initScore > 0 || initRound > 1 || initBoard.some((row) => row.some((v) => v !== 0)))
    );

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-2 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-black shrink-0">
            Ván {round}
          </span>
          {streak > 0 && (
            <span className="px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-black shrink-0">
              🔥 {streak}
            </span>
          )}
          <span className="text-[11px] font-bold text-slate-200 truncate">{statusMsg}</span>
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
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">🔴</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Cờ Nối 4 Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Thả quân Xanh nối 4 hàng ngang, dọc hoặc chéo trước Bot AI! Hỗ trợ Gợi ý & Hoàn tác thông minh.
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
                  className="touch-btn btn-3d px-4 py-2.5 rounded-2xl bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 font-black text-xs"
                >
                  Tiếp tục Ván {initRound}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-400">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {(phase === 'round_win' || phase === 'draw') && (
          <div className="absolute inset-0 bg-slate-950/72 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl">{phase === 'round_win' ? '🎉' : '🤝'}</div>
            <h3 className="text-xl font-black text-white">{statusMsg}</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <button
              type="button"
              onClick={() => resetRound(round + 1, true, streak)}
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
            <div className="text-xs text-slate-300">Đạt tới Ván {round}</div>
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

      {/* Column Drop Buttons + Undo / Hint */}
      <div className={`px-2.5 bg-slate-950/95 border-t border-slate-800 ${inRoom ? 'py-1.5 space-y-1.5' : 'py-2 space-y-2'}`}>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: COLS }, (_, c) => {
            const full = findDropRow(board, c) === -1;
            const isHint = hintCol === c;
            return (
              <button
                key={c}
                type="button"
                disabled={phase !== 'playing' || aiThinking || full}
                aria-label={`Thả cột ${c + 1}`}
                onClick={() => handlePlayerDrop(c)}
                className={`touch-btn py-2 rounded-xl text-xs font-black border transition ${
                  isHint
                    ? 'bg-amber-400 border-amber-200 text-slate-950 scale-105'
                    : full
                    ? 'bg-slate-900/50 border-slate-800 text-slate-600'
                    : 'bg-slate-900 border-cyan-500/40 text-cyan-200 hover:bg-cyan-500/20'
                }`}
              >
                {c + 1}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-center gap-2">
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
    </div>
  );
};
