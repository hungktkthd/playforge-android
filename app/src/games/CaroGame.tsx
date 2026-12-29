import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Bot, Box, Camera, Grid2x2, RotateCcw, RotateCw, Trophy, Undo2, Users } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import type { PlayerProfile, RoomFull } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface CaroGameProps {
  profile: PlayerProfile;
  socket: Socket;
  room?: RoomFull | null;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { won?: boolean; score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onRematch?: () => void;
}

const SIZE = 15;
const CELL = 0.72;
const BOARD_SPAN = SIZE * CELL;

function createEmptyBoard(): (string | null)[][] {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function checkWin(board: (string | null)[][], r: number, c: number, sym: string): [number, number][] | null {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (const [dr, dc] of dirs) {
    const line: [number, number][] = [[r, c]];
    for (let s = 1; s < 5; s++) {
      const nr = r + dr * s;
      const nc = c + dc * s;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === sym) line.push([nr, nc]);
      else break;
    }
    for (let s = 1; s < 5; s++) {
      const nr = r - dr * s;
      const nc = c - dc * s;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === sym) line.push([nr, nc]);
      else break;
    }
    if (line.length >= 5) return line;
  }
  return null;
}

function evaluateCell(board: (string | null)[][], r: number, c: number, sym: string): number {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  let total = 0;
  for (const [dr, dc] of dirs) {
    let count = 1;
    let openEnds = 0;
    for (let s = 1; s <= 4; s++) {
      const nr = r + dr * s;
      const nc = c + dc * s;
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) break;
      if (board[nr][nc] === sym) count++;
      else {
        if (board[nr][nc] === null) openEnds++;
        break;
      }
    }
    for (let s = 1; s <= 4; s++) {
      const nr = r - dr * s;
      const nc = c - dc * s;
      if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) break;
      if (board[nr][nc] === sym) count++;
      else {
        if (board[nr][nc] === null) openEnds++;
        break;
      }
    }
    if (count >= 5) total += 100000;
    else if (count === 4) total += openEnds === 2 ? 15000 : openEnds === 1 ? 3000 : 0;
    else if (count === 3) total += openEnds === 2 ? 1800 : openEnds === 1 ? 260 : 0;
    else if (count === 2) total += openEnds === 2 ? 180 : openEnds === 1 ? 35 : 0;
  }
  return total;
}

function pickAiMove(board: (string | null)[][]): [number, number] | null {
  let best: [number, number] | null = null;
  let bestScore = -1;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== null) continue;
      let hasNeighbor = false;
      for (let dr = -2; dr <= 2 && !hasNeighbor; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] !== null) {
            hasNeighbor = true;
            break;
          }
        }
      }
      if (!hasNeighbor) continue;
      const atk = evaluateCell(board, r, c, 'O');
      const def = evaluateCell(board, r, c, 'X');
      const centerBonus = 14 - (Math.abs(r - 7) + Math.abs(c - 7));
      const score = atk * 1.12 + def + centerBonus;
      if (score > bestScore) {
        bestScore = score;
        best = [r, c];
      }
    }
  }
  return best || [7, 7];
}

function cellToWorld(r: number, c: number): [number, number] {
  const half = BOARD_SPAN / 2 - CELL / 2;
  return [c * CELL - half, r * CELL - half];
}

export const CaroGame: React.FC<CaroGameProps> = ({
  profile,
  socket,
  room,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onRematch,
}) => {
  const isOnline = Boolean(room && room.gameState?.type === 'caro');
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [cameraTilt, setCameraTilt] = useState<'angled' | 'top'>('angled');
  const [camYaw, setCamYaw] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);

  const hasValidCheckpoint = Boolean(
    !isOnline &&
      savedCheckpoint &&
      Array.isArray(savedCheckpoint.board) &&
      savedCheckpoint.board.length === SIZE
  );
  const [localBoard, setLocalBoard] = useState<(string | null)[][]>(() =>
    hasValidCheckpoint
      ? savedCheckpoint.board.map((row: (string | null)[]) => [...row])
      : createEmptyBoard()
  );
  const [localTurn, setLocalTurn] = useState<'X' | 'O'>('X');
  const [localLastMove, setLocalLastMove] = useState<[number, number] | null>(() =>
    hasValidCheckpoint ? savedCheckpoint.lastMove || null : null
  );
  const [localWinner, setLocalWinner] = useState<'X' | 'O' | 'DRAW' | null>(null);
  const [localWinCells, setLocalWinCells] = useState<[number, number][]>([]);
  const [localMoves, setLocalMoves] = useState<number>(() =>
    hasValidCheckpoint ? Number(savedCheckpoint.moves || 0) : 0
  );
  const [undoStack, setUndoStack] = useState<
    { board: (string | null)[][]; lastMove: [number, number] | null; moves: number }[]
  >([]);
  const [restoredNotice, setRestoredNotice] = useState(hasValidCheckpoint);

  const onlineState = isOnline ? room!.gameState : null;
  const board: (string | null)[][] = isOnline ? onlineState.board : localBoard;
  const lastMove: [number, number] | null = isOnline ? onlineState.lastMove : localLastMove;
  const winCells: [number, number][] = isOnline ? onlineState.winCells || [] : localWinCells;

  const winSet = useMemo(() => {
    const s = new Set<string>();
    for (const [r, c] of winCells) s.add(`${r},${c}`);
    return s;
  }, [winCells]);

  const mySymbol = isOnline ? onlineState.symbols?.[socket.id || ''] : 'X';
  const isMyTurn = isOnline
    ? onlineState.turn === socket.id && !onlineState.winnerId && !onlineState.isDraw
    : localTurn === 'X' && !localWinner;

  const handleCellTapRef = useRef<(r: number, c: number) => void>(() => {});

  const resetSolo = () => {
    sfx.click();
    setLocalBoard(createEmptyBoard());
    setLocalTurn('X');
    setLocalLastMove(null);
    setLocalWinner(null);
    setLocalWinCells([]);
    setLocalMoves(0);
    setUndoStack([]);
    setRestoredNotice(false);
    onSaveCheckpoint?.(null, '');
  };

  const handleUndo = () => {
    if (isOnline || localWinner || localTurn !== 'X' || undoStack.length === 0) return;
    sfx.click();
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setLocalBoard(prev.board);
    setLocalLastMove(prev.lastMove);
    setLocalMoves(prev.moves);
    setLocalTurn('X');
    onSaveCheckpoint?.(
      prev.moves > 0 ? { board: prev.board, lastMove: prev.lastMove, moves: prev.moves } : null,
      prev.moves > 0 ? `Đang đánh ${prev.moves} nước (vs AI)` : ''
    );
  };

  const handleCellTap = (r: number, c: number) => {
    if (board[r][c] !== null || !isMyTurn) return;
    triggerHaptic('light');
    sfx.move();
    setRestoredNotice(false);

    if (isOnline) {
      socket.emit('caro:move', { r, c });
      return;
    }

    setUndoStack((stack) => [
      ...stack.slice(-10),
      { board: localBoard.map((row) => [...row]), lastMove: localLastMove, moves: localMoves },
    ]);

    const next = localBoard.map((row) => [...row]);
    next[r][c] = 'X';
    const movesNow = localMoves + 1;
    setLocalBoard(next);
    setLocalLastMove([r, c]);
    setLocalMoves(movesNow);

    const win = checkWin(next, r, c, 'X');
    if (win) {
      setLocalWinner('X');
      setLocalWinCells(win);
      triggerHaptic('medium');
      sfx.win();
      const finalScore = Math.max(300, 1200 - movesNow * 15);
      onSaveCheckpoint?.(null, '', { won: true, score: finalScore });
      onSubmitScore?.(finalScore);
      return;
    }

    setLocalTurn('O');
    setTimeout(() => {
      const aiMove = pickAiMove(next);
      if (!aiMove) {
        setLocalWinner('DRAW');
        onSaveCheckpoint?.(null, '');
        return;
      }
      const [ar, ac] = aiMove;
      const afterAi = next.map((row) => [...row]);
      afterAi[ar][ac] = 'O';
      const totalMoves = movesNow + 1;
      setLocalBoard(afterAi);
      setLocalLastMove([ar, ac]);
      setLocalMoves(totalMoves);
      const aiWin = checkWin(afterAi, ar, ac, 'O');
      if (aiWin) {
        setLocalWinner('O');
        setLocalWinCells(aiWin);
        sfx.lose();
        onSaveCheckpoint?.(null, '', { won: false, score: 0 });
      } else {
        setLocalTurn('X');
        onSaveCheckpoint?.(
          { board: afterAi, lastMove: [ar, ac], moves: totalMoves },
          `Đang đánh ${totalMoves} nước (vs AI)`
        );
      }
    }, 280);
  };
  handleCellTapRef.current = handleCellTap;

  // Refs for Three.js scene updates
  const mount3DRef = useRef<HTMLDivElement | null>(null);
  const sceneSyncRef = useRef<{
    syncBoard: (b: (string | null)[][], last: [number, number] | null, win: [number, number][]) => void;
    setTilt: (tilt: 'angled' | 'top', yaw: number) => void;
  } | null>(null);

  useEffect(() => {
    if (viewMode !== '3d' || webglFailed) return;
    const container = mount3DRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      setViewMode('2d');
      return;
    }

    const w = container.clientWidth || 360;
    const h = container.clientHeight || 360;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060a16, 0.028);

    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
    let desiredCam = new THREE.Vector3(0, 12.6, 10.6);
    camera.position.copy(desiredCam);
    camera.lookAt(0, 0, 0.2);

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.9));
    const keyLight = new THREE.DirectionalLight(0x00f0ff, 1.4);
    keyLight.position.set(8, 16, 10);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xe879f9, 1.1);
    rimLight.position.set(-10, 10, -8);
    scene.add(rimLight);

    // Pedestal board
    const baseGeo = new THREE.BoxGeometry(BOARD_SPAN + 0.9, 0.5, BOARD_SPAN + 0.9);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.65,
      roughness: 0.35,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.32;
    scene.add(base);

    const borderGeo = new THREE.EdgesGeometry(baseGeo);
    const borderMat = new THREE.LineBasicMaterial({ color: 0x00f0ff });
    const border = new THREE.LineSegments(borderGeo, borderMat);
    base.add(border);

    // Alternating subtle tiles
    const tileGeo = new THREE.PlaneGeometry(CELL - 0.05, CELL - 0.05);
    const tileMatA = new THREE.MeshStandardMaterial({ color: 0x111a33, roughness: 0.5, metalness: 0.3 });
    const tileMatB = new THREE.MeshStandardMaterial({ color: 0x162244, roughness: 0.5, metalness: 0.3 });
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const [x, z] = cellToWorld(r, c);
        const tile = new THREE.Mesh(tileGeo, (r + c) % 2 === 0 ? tileMatA : tileMatB);
        tile.rotation.x = -Math.PI / 2;
        tile.position.set(x, -0.05, z);
        scene.add(tile);
      }
    }

    // Invisible raycast plane
    const planeGeo = new THREE.PlaneGeometry(BOARD_SPAN, BOARD_SPAN);
    const planeMat = new THREE.MeshBasicMaterial({ visible: false });
    const rayPlane = new THREE.Mesh(planeGeo, planeMat);
    rayPlane.rotation.x = -Math.PI / 2;
    rayPlane.position.y = 0;
    scene.add(rayPlane);

    // Last move highlight ring
    const lastRingGeo = new THREE.RingGeometry(CELL * 0.36, CELL * 0.46, 24);
    const lastRingMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const lastRing = new THREE.Mesh(lastRingGeo, lastRingMat);
    lastRing.rotation.x = -Math.PI / 2;
    lastRing.position.y = 0.01;
    lastRing.visible = false;
    scene.add(lastRing);

    // Piece geometries & materials shared for performance
    const xBarGeo = new THREE.BoxGeometry(CELL * 0.68, 0.14, 0.13);
    const xMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00b4d8,
      emissiveIntensity: 0.75,
      metalness: 0.4,
      roughness: 0.2,
    });
    const oGeo = new THREE.TorusGeometry(CELL * 0.25, 0.075, 12, 24);
    const oMat = new THREE.MeshStandardMaterial({
      color: 0xe879f9,
      emissive: 0xc026d3,
      emissiveIntensity: 0.75,
      metalness: 0.4,
      roughness: 0.2,
    });
    const winBeamMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);
    const pieceMap = new Map<string, { obj: THREE.Object3D; spawnAt: number }>();
    let winBeam: THREE.Mesh | null = null;
    let winBeamGeo: THREE.CylinderGeometry | null = null;

    const createPiece = (sym: string): THREE.Object3D => {
      if (sym === 'X') {
        const g = new THREE.Group();
        const b1 = new THREE.Mesh(xBarGeo, xMat);
        b1.rotation.y = Math.PI / 4;
        const b2 = new THREE.Mesh(xBarGeo, xMat);
        b2.rotation.y = -Math.PI / 4;
        g.add(b1, b2);
        return g;
      }
      const mesh = new THREE.Mesh(oGeo, oMat);
      mesh.rotation.x = Math.PI / 2;
      return mesh;
    };

    const syncBoard = (b: (string | null)[][], last: [number, number] | null, win: [number, number][]) => {
      const present = new Set<string>();
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const sym = b[r]?.[c];
          if (!sym) continue;
          const key = `${r},${c}:${sym}`;
          present.add(key);
          if (!pieceMap.has(key)) {
            const obj = createPiece(sym);
            const [x, z] = cellToWorld(r, c);
            obj.position.set(x, 1.4, z);
            piecesGroup.add(obj);
            pieceMap.set(key, { obj, spawnAt: performance.now() });
          }
        }
      }
      for (const [key, item] of pieceMap.entries()) {
        if (!present.has(key)) {
          piecesGroup.remove(item.obj);
          pieceMap.delete(key);
        }
      }

      if (last) {
        const [lx, lz] = cellToWorld(last[0], last[1]);
        lastRing.position.set(lx, 0.015, lz);
        lastRing.visible = true;
      } else {
        lastRing.visible = false;
      }

      if (winBeam) {
        scene.remove(winBeam);
        winBeamGeo?.dispose();
        winBeam = null;
        winBeamGeo = null;
      }
      if (win.length >= 5) {
        const sorted = [...win].sort((a, b2) => a[0] - b2[0] || a[1] - b2[1]);
        const [x1, z1] = cellToWorld(sorted[0][0], sorted[0][1]);
        const [x2, z2] = cellToWorld(sorted[sorted.length - 1][0], sorted[sorted.length - 1][1]);
        const p1 = new THREE.Vector3(x1, 0.22, z1);
        const p2 = new THREE.Vector3(x2, 0.22, z2);
        const dist = p1.distanceTo(p2);
        winBeamGeo = new THREE.CylinderGeometry(0.06, 0.06, dist + 0.5, 10);
        winBeam = new THREE.Mesh(winBeamGeo, winBeamMat);
        winBeam.position.copy(p1).add(p2).multiplyScalar(0.5);
        winBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
        scene.add(winBeam);
      }
    };

    // Hover aim square outline
    const aimGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(CELL * 0.94, 0.04, CELL * 0.94));
    const aimMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
    const aimBox = new THREE.LineSegments(aimGeo, aimMat);
    aimBox.position.y = 0.02;
    aimBox.visible = false;
    scene.add(aimBox);

    const setTilt = (tilt: 'angled' | 'top', yaw: number) => {
      const aspectZoom = camera.aspect < 1 ? Math.min(1.45, 1 / Math.max(0.68, camera.aspect)) : 1;
      if (tilt === 'top') {
        desiredCam = new THREE.Vector3(0, 17.5 * aspectZoom, 0.01);
      } else {
        const radius = 11.4 * aspectZoom;
        desiredCam = new THREE.Vector3(Math.sin(yaw) * radius, 13.4 * aspectZoom, Math.cos(yaw) * radius);
      }
    };

    sceneSyncRef.current = { syncBoard, setTilt };
    setTilt(cameraTilt, camYaw);
    syncBoard(board, lastMove, winCells);

    // Raycast tap + hover aim handling
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPt: { x: number; y: number } | null = null;

    const getHitCell = (clientX: number, clientY: number): [number, number] | null => {
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(rayPlane);
      if (hits.length === 0) return null;
      const pt = hits[0].point;
      const c = Math.floor((pt.x + BOARD_SPAN / 2) / CELL);
      const r = Math.floor((pt.z + BOARD_SPAN / 2) / CELL);
      if (r >= 0 && r < SIZE && c >= 0 && c < SIZE) return [r, c];
      return null;
    };

    const onDown = (e: PointerEvent) => {
      downPt = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: PointerEvent) => {
      const cell = getHitCell(e.clientX, e.clientY);
      if (cell) {
        const [ax, az] = cellToWorld(cell[0], cell[1]);
        aimBox.position.set(ax, 0.02, az);
        aimBox.visible = true;
      } else {
        aimBox.visible = false;
      }
    };
    const onLeave = () => {
      aimBox.visible = false;
    };
    const onUp = (e: PointerEvent) => {
      if (!downPt) return;
      const dist = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
      downPt = null;
      if (dist > 14) return;
      const cell = getHitCell(e.clientX, e.clientY);
      if (cell) handleCellTapRef.current(cell[0], cell[1]);
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', onLeave);
    renderer.domElement.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 360;
      const nh = container.clientHeight || 360;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();

      camera.position.lerp(desiredCam, 0.08);
      camera.lookAt(0, 0, 0.15);

      for (const item of pieceMap.values()) {
        const age = (now - item.spawnAt) / 220;
        if (age < 1) {
          const bounce = 1 - Math.abs(Math.cos(age * Math.PI * 1.5)) * (1 - age);
          item.obj.position.y = 0.09 + (1 - bounce) * 1.25;
        } else {
          item.obj.position.y = 0.09;
        }
      }

      if (lastRing.visible) {
        const pulse = 1 + Math.sin(now * 0.008) * 0.1;
        lastRing.scale.set(pulse, pulse, 1);
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      sceneSyncRef.current = null;
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (renderer) {
        renderer.domElement.removeEventListener('pointerdown', onDown);
        renderer.domElement.removeEventListener('pointermove', onMove);
        renderer.domElement.removeEventListener('pointerleave', onLeave);
        renderer.domElement.removeEventListener('pointerup', onUp);
      }
      aimGeo.dispose();
      aimMat.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      borderGeo.dispose();
      borderMat.dispose();
      tileGeo.dispose();
      tileMatA.dispose();
      tileMatB.dispose();
      planeGeo.dispose();
      planeMat.dispose();
      lastRingGeo.dispose();
      lastRingMat.dispose();
      xBarGeo.dispose();
      xMat.dispose();
      oGeo.dispose();
      oMat.dispose();
      winBeamMat.dispose();
      winBeamGeo?.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [viewMode, webglFailed]);

  useEffect(() => {
    sceneSyncRef.current?.syncBoard(board, lastMove, winCells);
  }, [board, lastMove, winCells]);

  useEffect(() => {
    sceneSyncRef.current?.setTilt(cameraTilt, camYaw);
  }, [cameraTilt, camYaw]);

  const onlineWinnerPlayer =
    isOnline && onlineState.winnerId
      ? room!.players.find((p) => p.id === onlineState.winnerId)
      : null;
  const onlineTurnPlayer =
    isOnline && onlineState.turn
      ? room!.players.find((p) => p.id === onlineState.turn)
      : null;

  return (
    <div className="flex flex-col h-full w-full items-center justify-start gap-2.5 px-2.5 py-2.5">
      {/* Players Status Bar */}
      <div className="w-full max-w-[460px] glass-panel rounded-2xl p-2.5 flex items-center justify-between gap-2">
        {isOnline ? (
          room!.players.slice(0, 2).map((p) => {
            const sym = onlineState.symbols?.[p.id] || '?';
            const active = onlineState.turn === p.id && !onlineState.winnerId;
            return (
              <div
                key={p.id}
                className={`flex-1 flex items-center gap-2 rounded-xl px-2.5 py-1.5 border transition ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-400/60 shadow-[0_0_16px_rgba(0,240,255,0.2)]'
                    : 'bg-slate-900/50 border-slate-800'
                }`}
              >
                <span className="text-xl">{p.avatar}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold truncate text-slate-100">{p.name}</div>
                  <div className="text-[11px] font-semibold text-slate-400">
                    Quân <span className={sym === 'X' ? 'text-cyan-400' : 'text-fuchsia-400'}>{sym}</span>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <>
            <div
              className={`flex-1 flex items-center gap-2 rounded-xl px-2.5 py-1.5 border ${
                localTurn === 'X' && !localWinner
                  ? 'bg-cyan-500/15 border-cyan-400/60'
                  : 'bg-slate-900/50 border-slate-800'
              }`}
            >
              <span className="text-xl">{profile.avatar}</span>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{profile.name}</div>
                <div className="text-[11px] text-cyan-400 font-bold">Quân X (Bạn)</div>
              </div>
            </div>
            <div
              className={`flex-1 flex items-center gap-2 rounded-xl px-2.5 py-1.5 border ${
                localTurn === 'O' && !localWinner
                  ? 'bg-fuchsia-500/15 border-fuchsia-400/60'
                  : 'bg-slate-900/50 border-slate-800'
              }`}
            >
              <Bot className="w-5 h-5 text-fuchsia-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">AI Caro Pro</div>
                <div className="text-[11px] text-fuchsia-400 font-bold">Quân O (Bot)</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Turn / View Controls */}
      <div className="w-full max-w-[460px] flex items-center justify-between gap-2 px-1">
        <div className="text-[11px] font-bold truncate">
          {isOnline ? (
            onlineWinnerPlayer ? (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Trophy className="w-3.5 h-3.5" /> {onlineWinnerPlayer.name} chiến thắng!
              </span>
            ) : onlineState.isDraw ? (
              <span className="text-slate-200">Hòa cờ!</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-cyan-300">
                <Users className="w-3.5 h-3.5" />
                {isMyTurn ? `Lượt của bạn (${mySymbol})` : `Chờ ${onlineTurnPlayer?.name || 'đối thủ'}...`}
              </span>
            )
          ) : localWinner ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Trophy className="w-3.5 h-3.5" />
              {localWinner === 'X' ? 'Bạn đã thắng AI!' : localWinner === 'O' ? 'Bot AI đã thắng!' : 'Hòa cờ!'}
            </span>
          ) : (
            <span className="text-slate-300">
              {restoredNotice
                ? `☁️ Khôi phục (${localMoves} nước) — Tới lượt bạn!`
                : localTurn === 'X'
                ? 'Chạm ô trên bàn 3D để đánh X'
                : 'Bot AI đang suy nghĩ...'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {viewMode === '3d' && (
            <>
              {cameraTilt === 'angled' && (
                <>
                  <button
                    type="button"
                    title="Xoay trái"
                    onClick={() => setCamYaw((y) => y - Math.PI / 6)}
                    className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-300"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Xoay phải"
                    onClick={() => setCamYaw((y) => y + Math.PI / 6)}
                    className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-300"
                  >
                    <RotateCw className="w-3 h-3" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setCameraTilt((t) => (t === 'angled' ? 'top' : 'angled'))}
                className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1"
              >
                <Camera className="w-3 h-3 text-cyan-300" />
                {cameraTilt === 'angled' ? 'Góc 3D' : 'Thẳng'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              sfx.click();
              setViewMode((m) => (m === '3d' ? '2d' : '3d'));
            }}
            className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-[10px] font-black text-cyan-200 flex items-center gap-1"
          >
            {viewMode === '3d' ? <Grid2x2 className="w-3 h-3" /> : <Box className="w-3 h-3" />}
            {viewMode === '3d' ? '2D' : '3D'}
          </button>
        </div>
      </div>

      {/* Board Area */}
      {viewMode === '3d' && !webglFailed ? (
        <div
          ref={mount3DRef}
          className="w-full max-w-[460px] flex-1 min-h-[300px] max-h-[460px] rounded-2xl overflow-hidden border border-cyan-500/40 bg-[#060A16] shadow-[0_0_32px_rgba(0,240,255,0.16)] touch-none"
        />
      ) : (
        <div className="w-full max-w-[460px] aspect-square bg-[#0D1326] border border-cyan-500/30 rounded-2xl p-1.5 shadow-[0_0_32px_rgba(0,240,255,0.08)]">
          <div
            className="grid w-full h-full gap-[1px] bg-slate-800/80 rounded-xl overflow-hidden"
            style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}
          >
            {board.map((row, r) =>
              row.map((cell, c) => {
                const isLast = lastMove && lastMove[0] === r && lastMove[1] === c;
                const isWin = winSet.has(`${r},${c}`);
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleCellTap(r, c)}
                    className={`touch-btn relative flex items-center justify-center text-[11px] sm:text-sm font-black transition-colors ${
                      isWin
                        ? 'bg-amber-500/35'
                        : isLast
                        ? 'bg-cyan-500/20'
                        : 'bg-[#0F162C] active:bg-slate-800'
                    }`}
                  >
                    {cell === 'X' && <span className="text-cyan-400 leading-none">✕</span>}
                    {cell === 'O' && <span className="text-fuchsia-400 leading-none">◯</span>}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Footer Actions */}
      <div className="w-full max-w-[460px] flex items-center justify-center gap-2">
        {!isOnline ? (
          <>
            <button
              type="button"
              disabled={undoStack.length === 0 || Boolean(localWinner) || localTurn !== 'X'}
              onClick={handleUndo}
              className="btn-3d flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 disabled:opacity-40 text-xs font-bold text-cyan-200 border border-slate-700"
            >
              <Undo2 className="w-4 h-4" /> Đi lại
            </button>
            <button
              type="button"
              onClick={resetSolo}
              className="btn-3d flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-100 border border-slate-600"
            >
              <RotateCcw className="w-4 h-4" /> Ván mới AI
            </button>
          </>
        ) : (
          (onlineWinnerPlayer || onlineState.isDraw) &&
          room!.hostId === socket.id && (
            <button
              type="button"
              onClick={onRematch}
              className="btn-3d flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 text-sm font-extrabold text-white"
            >
              <RotateCcw className="w-4 h-4" /> Chơi lại ván mới
            </button>
          )
        )}
      </div>
    </div>
  );
};
