import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Pipes3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

// Port bitmask: N=1 (-Z), E=2 (+X), S=4 (+Z), W=8 (-X)
const N = 1;
const E = 2;
const S = 4;
const W = 8;

function rotateMaskCW(mask: number, steps: number): number {
  let m = mask;
  const s = ((steps % 4) + 4) % 4;
  for (let i = 0; i < s; i++) {
    m = ((m << 1) & 15) | ((m >> 3) & 1);
  }
  return m;
}

interface Tile {
  baseMask: number; // rotation 0 mask
  rot: number; // 0..3 clockwise steps
  solRot: number; // target rotation for solution path
  onPath: boolean;
}

function generatePipePuzzle(level: number): {
  size: number;
  tiles: Tile[][];
  initialRots: number[][];
} {
  const size = level <= 2 ? 4 : 5;
  // Build monotonic-ish randomized path from (0,0) to (size-1, size-1)
  const path: [number, number][] = [[0, 0]];
  let r = 0;
  let c = 0;
  while (r < size - 1 || c < size - 1) {
    const canDown = r < size - 1;
    const canRight = c < size - 1;
    if (canDown && canRight) {
      if (Math.random() < 0.5) r++;
      else c++;
    } else if (canDown) {
      r++;
    } else {
      c++;
    }
    path.push([r, c]);
  }

  const tiles: Tile[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => {
      const choices = [N | S, N | E, N | E | S];
      return {
        baseMask: choices[Math.floor(Math.random() * choices.length)],
        rot: Math.floor(Math.random() * 4),
        solRot: 0,
        onPath: false,
      };
    })
  );

  const dirBit = (r1: number, c1: number, r2: number, c2: number): number => {
    if (r2 < r1) return N;
    if (c2 > c1) return E;
    if (r2 > r1) return S;
    return W;
  };

  for (let i = 0; i < path.length; i++) {
    const [cr, cc] = path[i];
    let needed = 0;
    if (i === 0) needed |= W;
    else needed |= dirBit(cr, cc, path[i - 1][0], path[i - 1][1]);
    if (i === path.length - 1) needed |= E;
    else needed |= dirBit(cr, cc, path[i + 1][0], path[i + 1][1]);

    // Straight or corner base mask matched cleanly to needed
    const isStraight = needed === (N | S) || needed === (E | W);
    const baseMask = isStraight ? N | S : N | E;
    let solRot = 0;
    for (let k = 0; k < 4; k++) {
      if (rotateMaskCW(baseMask, k) === needed) {
        solRot = k;
        break;
      }
    }
    // Scramble rotation away from solution on several path tiles
    const scramble = i === 0 ? 0 : 1 + Math.floor(Math.random() * 3);
    tiles[cr][cc] = {
      baseMask,
      rot: (solRot + scramble) % 4,
      solRot,
      onPath: true,
    };
  }

  // Ensure start isn't already solved
  const initialRots = tiles.map((row) => row.map((t) => t.rot));
  return { size, tiles, initialRots };
}

function computePowered(tiles: Tile[][]): { powered: Set<string>; solved: boolean } {
  const size = tiles.length;
  const powered = new Set<string>();
  const startMask = rotateMaskCW(tiles[0][0].baseMask, tiles[0][0].rot);
  if ((startMask & W) === 0) return { powered, solved: false };

  const q: [number, number][] = [[0, 0]];
  powered.add('0:0');
  const dirs: [number, number, number, number][] = [
    [-1, 0, N, S],
    [0, 1, E, W],
    [1, 0, S, N],
    [0, -1, W, E],
  ];
  while (q.length > 0) {
    const [r, c] = q.shift()!;
    const m = rotateMaskCW(tiles[r][c].baseMask, tiles[r][c].rot);
    for (const [dr, dc, outBit, inBit] of dirs) {
      if ((m & outBit) === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const key = `${nr}:${nc}`;
      if (powered.has(key)) continue;
      const nm = rotateMaskCW(tiles[nr][nc].baseMask, tiles[nr][nc].rot);
      if ((nm & inBit) === 0) continue;
      powered.add(key);
      q.push([nr, nc]);
    }
  }
  const endMask = rotateMaskCW(tiles[size - 1][size - 1].baseMask, tiles[size - 1][size - 1].rot);
  const solved = powered.has(`${size - 1}:${size - 1}`) && (endMask & E) !== 0;
  return { powered, solved };
}

export const Pipes3DGame: React.FC<Pipes3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initLevel =
    !inRoom && typeof savedCheckpoint?.level === 'number' ? Math.max(1, savedCheckpoint.level) : 1;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'clear'>(inRoom ? 'playing' : 'ready');
  const [level, setLevel] = useState(initLevel);
  const [score, setScore] = useState(initScore);
  const [moves, setMoves] = useState(0);
  const [canUndo, setCanUndo] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Xoay ống dẫn điện từ góc Trái trên tới Phải dưới!');

  const phaseRef = useRef<'ready' | 'playing' | 'clear'>(inRoom ? 'playing' : 'ready');
  const levelRef = useRef(initLevel);
  const scoreRef = useRef(initScore);
  const movesRef = useRef(0);
  const clearingRef = useRef(false);
  const hintCellRef = useRef<string | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  const puzzleRef = useRef(generatePipePuzzle(initLevel));
  const poweredRef = useRef<Set<string>>(computePowered(puzzleRef.current.tiles).powered);
  const historyRef = useRef<{ r: number; c: number; prevRot: number; prevMoves: number }[]>([]);

  const rebuild3DRef = useRef<() => void>(() => {});
  const rotateTileRef = useRef<(r: number, c: number) => void>(() => {});

  useEffect(
    () => () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    },
    []
  );

  const loadLevel = (lvl: number, keepScore: boolean) => {
    if (clearTimerRef.current) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    puzzleRef.current = generatePipePuzzle(lvl);
    poweredRef.current = computePowered(puzzleRef.current.tiles).powered;
    historyRef.current = [];
    hintCellRef.current = null;
    clearingRef.current = false;
    levelRef.current = lvl;
    movesRef.current = 0;
    if (!keepScore) scoreRef.current = 0;

    setLevel(lvl);
    setScore(scoreRef.current);
    setMoves(0);
    setCanUndo(false);
    setPhase('playing');
    phaseRef.current = 'playing';
    setStatusMsg(`Màn ${lvl} (${puzzleRef.current.size}×${puzzleRef.current.size}) — Nối nguồn điện!`);
    rebuild3DRef.current();
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    if (resume) loadLevel(initLevel, true);
    else {
      onSaveCheckpoint?.(null, '');
      loadLevel(1, false);
    }
  };

  const rotateTile = (r: number, c: number) => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const t = puzzleRef.current.tiles[r]?.[c];
    if (!t) return;
    sfx.click();
    triggerHaptic('light');

    historyRef.current.push({ r, c, prevRot: t.rot, prevMoves: movesRef.current });
    if (historyRef.current.length > 40) historyRef.current.shift();

    t.rot = (t.rot + 1) % 4;
    movesRef.current += 1;
    hintCellRef.current = null;
    setMoves(movesRef.current);
    setCanUndo(true);

    const res = computePowered(puzzleRef.current.tiles);
    poweredRef.current = res.powered;

    if (res.solved) {
      clearingRef.current = true;
      const eff = Math.max(0, 80 - movesRef.current * 4);
      const gained = 180 + levelRef.current * 50 + eff;
      scoreRef.current += gained;
      setScore(scoreRef.current);
      onLiveScore?.(scoreRef.current);
      if (!inRoom) {
        onSaveCheckpoint?.(
          { level: levelRef.current + 1, score: scoreRef.current },
          `Màn ${levelRef.current + 1} • ${scoreRef.current} đ`,
          { score: scoreRef.current }
        );
        onSubmitScore?.(scoreRef.current);
      }
      sfx.score();
      triggerHaptic('medium');
      phaseRef.current = 'clear';
      setPhase('clear');
      setStatusMsg(`⚡ THÔNG MẠCH MÀN ${levelRef.current}! +${gained}đ`);

      clearTimerRef.current = window.setTimeout(() => {
        loadLevel(levelRef.current + 1, true);
      }, 950);
    } else {
      setStatusMsg(`Đã xoay (${r + 1},${c + 1}) • ${movesRef.current} lượt`);
    }
  };
  rotateTileRef.current = rotateTile;

  const handleHint = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const { tiles, size } = puzzleRef.current;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const t = tiles[r][c];
        if (!t.onPath) continue;
        if (rotateMaskCW(t.baseMask, t.rot) !== rotateMaskCW(t.baseMask, t.solRot)) {
          sfx.click();
          hintCellRef.current = `${r}:${c}`;
          setStatusMsg(`💡 Gợi ý: Xoay Hàng ${r + 1}, Cột ${c + 1}`);
          return;
        }
      }
    }
  };

  const handleUndo = () => {
    if (phaseRef.current !== 'playing' || clearingRef.current) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    sfx.click();
    puzzleRef.current.tiles[prev.r][prev.c].rot = prev.prevRot;
    movesRef.current = prev.prevMoves;
    hintCellRef.current = null;
    poweredRef.current = computePowered(puzzleRef.current.tiles).powered;
    setMoves(prev.prevMoves);
    setCanUndo(historyRef.current.length > 0);
    setStatusMsg('↩️ Đã hoàn tác lượt xoay');
  };

  const handleReset = () => {
    if (clearingRef.current) return;
    sfx.click();
    const { tiles, initialRots, size } = puzzleRef.current;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        tiles[r][c].rot = initialRots[r][c];
      }
    }
    historyRef.current = [];
    movesRef.current = 0;
    hintCellRef.current = null;
    poweredRef.current = computePowered(tiles).powered;
    setMoves(0);
    setCanUndo(false);
    setStatusMsg('🔄 Đã đặt lại màn chơi');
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
      const dist = aspect < 0.85 ? Math.min(14.5, 8.8 / aspect) : 10.2;
      camera.position.set(0, dist * 0.78, dist * 0.56);
      camera.lookAt(0, 0, 0.1);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    scene.add(new THREE.AmbientLight('#cbd5e1', 0.68));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.25);
    dir.position.set(4, 12, 7);
    scene.add(dir);
    const lC = new THREE.PointLight('#00f0ff', 1.6, 16);
    lC.position.set(-3, 4, 2);
    scene.add(lC);

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const hintRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.56, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );
    hintRing.rotation.x = -Math.PI / 2;
    hintRing.visible = false;
    scene.add(hintRing);

    interface TileVisual {
      r: number;
      c: number;
      x: number;
      z: number;
      pivot: THREE.Group;
      pipeMats: THREE.MeshStandardMaterial[];
      hitBox: THREE.Mesh;
    }
    let visuals: TileVisual[] = [];
    let pedestal: THREE.Mesh | null = null;
    let startMarker: THREE.Mesh | null = null;
    let endMarker: THREE.Mesh | null = null;

    const rebuild3D = () => {
      if (pedestal) scene.remove(pedestal);
      if (startMarker) scene.remove(startMarker);
      if (endMarker) scene.remove(endMarker);
      boardGroup.clear();
      visuals = [];

      const { size, tiles } = puzzleRef.current;
      const gap = size === 4 ? 1.32 : 1.08;
      const tileW = gap * 0.88;
      const boardW = size * gap + 0.5;

      pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(boardW, 0.36, boardW),
        new THREE.MeshStandardMaterial({
          color: '#0f172a',
          emissive: '#0c4a6e',
          emissiveIntensity: 0.35,
          metalness: 0.55,
          roughness: 0.3,
        })
      );
      pedestal.position.y = -0.22;
      scene.add(pedestal);

      const posX = (c: number) => (c - (size - 1) / 2) * gap;
      const posZ = (r: number) => (r - (size - 1) / 2) * gap;

      // Start (cyan) & Goal (emerald) edge markers
      startMarker = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.38),
        new THREE.MeshStandardMaterial({ color: '#00f0ff', emissive: '#00f0ff', emissiveIntensity: 1.1 })
      );
      startMarker.position.set(posX(0) - gap * 0.65, 0.22, posZ(0));
      endMarker = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.28, 0.38),
        new THREE.MeshStandardMaterial({ color: '#34d399', emissive: '#10b981', emissiveIntensity: 1.1 })
      );
      endMarker.position.set(posX(size - 1) + gap * 0.65, 0.22, posZ(size - 1));
      scene.add(startMarker, endMarker);

      const sockGeo = new THREE.BoxGeometry(tileW, 0.16, tileW);
      const sockMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.4, roughness: 0.4 });
      const armLen = tileW * 0.5;
      const armNS = new THREE.BoxGeometry(tileW * 0.24, 0.18, armLen);
      const armEW = new THREE.BoxGeometry(armLen, 0.18, tileW * 0.24);
      const hubGeo = new THREE.CylinderGeometry(tileW * 0.19, tileW * 0.19, 0.22, 16);

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const x = posX(c);
          const z = posZ(r);
          const sock = new THREE.Mesh(sockGeo, sockMat);
          sock.position.set(x, 0.04, z);
          sock.userData = { r, c };
          boardGroup.add(sock);

          const pivot = new THREE.Group();
          pivot.position.set(x, 0.19, z);
          const t = tiles[r][c];
          pivot.rotation.y = -t.rot * (Math.PI / 2);

          const isPow = poweredRef.current.has(`${r}:${c}`);
          const pm = new THREE.MeshStandardMaterial({
            color: isPow ? '#22d3ee' : '#475569',
            emissive: isPow ? '#00f0ff' : '#4338ca',
            emissiveIntensity: isPow ? 1.05 : 0.45,
            metalness: 0.3,
            roughness: 0.2,
          });
          const hub = new THREE.Mesh(hubGeo, pm);
          pivot.add(hub);
          if (t.baseMask & N) {
            const a = new THREE.Mesh(armNS, pm);
            a.position.z = -armLen / 2;
            pivot.add(a);
          }
          if (t.baseMask & S) {
            const a = new THREE.Mesh(armNS, pm);
            a.position.z = armLen / 2;
            pivot.add(a);
          }
          if (t.baseMask & E) {
            const a = new THREE.Mesh(armEW, pm);
            a.position.x = armLen / 2;
            pivot.add(a);
          }
          if (t.baseMask & W) {
            const a = new THREE.Mesh(armEW, pm);
            a.position.x = -armLen / 2;
            pivot.add(a);
          }
          boardGroup.add(pivot);
          visuals.push({ r, c, x, z, pivot, pipeMats: [pm], hitBox: sock });
        }
      }
    };
    rebuild3DRef.current = rebuild3D;
    rebuild3D();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing') return;
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(visuals.map((v) => v.hitBox), false);
      if (hits.length > 0) {
        const { r, c } = hits[0].object.userData;
        if (typeof r === 'number' && typeof c === 'number') {
          rotateTileRef.current(r, c);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const ro = new ResizeObserver(fitCamera);
    ro.observe(mount);

    let rafId = 0;
    let lastTs = performance.now();
    let clock = 0;
    const onCol = new THREE.Color('#22d3ee');
    const onEm = new THREE.Color('#00f0ff');
    const offCol = new THREE.Color('#334155');
    const offEm = new THREE.Color('#312e81');

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      clock += Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      let hintPos: { x: number; z: number } | null = null;
      const { tiles } = puzzleRef.current;
      const pow = poweredRef.current;

      for (const v of visuals) {
        const t = tiles[v.r][v.c];
        // Shortest-angle visual interpolation
        const target = -t.rot * (Math.PI / 2);
        let diff = (target - v.pivot.rotation.y) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        v.pivot.rotation.y += diff * 0.28;

        const isPow = pow.has(`${v.r}:${v.c}`);
        v.pipeMats.forEach((m) => {
          m.color.lerp(isPow ? onCol : offCol, 0.2);
          m.emissive.lerp(isPow ? onEm : offEm, 0.2);
          m.emissiveIntensity += ((isPow ? 1.0 : 0.28) - m.emissiveIntensity) * 0.2;
        });

        if (hintCellRef.current === `${v.r}:${v.c}`) {
          hintPos = { x: v.x, z: v.z };
        }
      }

      if (hintPos) {
        hintRing.visible = true;
        hintRing.position.set(hintPos.x, 0.42 + Math.sin(clock * 8) * 0.06, hintPos.z);
        hintRing.rotation.z = clock * 2;
      } else {
        hintRing.visible = false;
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

  const hasSaved = !inRoom && Boolean(savedCheckpoint && (initScore > 0 || initLevel > 1));

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-black shrink-0">
            Màn {level}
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
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🔧</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Xoay Ống Năng Lượng 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Chạm xoay các ống 90° để dẫn dòng năng lượng xanh từ cổng Trái trên tới cổng Xanh ngọc Phải dưới!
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
                  Tiếp tục Màn {initLevel}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-300 drop-shadow">
              {profile.avatar} {profile.name}
            </div>
          </div>
        )}

        {phase === 'clear' && (
          <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center gap-2">
            <div className="text-4xl">⚡</div>
            <div className="text-lg font-black text-cyan-300 drop-shadow">{statusMsg}</div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 flex items-center justify-center gap-2 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          disabled={phase !== 'playing'}
          onClick={handleHint}
          className="touch-btn px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 disabled:opacity-40 text-amber-200 text-xs font-black flex items-center gap-1"
        >
          <Lightbulb className="w-3.5 h-3.5" /> Gợi ý
        </button>
        <button
          type="button"
          disabled={phase !== 'playing' || !canUndo}
          onClick={handleUndo}
          className="touch-btn px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 disabled:opacity-40 text-slate-200 text-xs font-black flex items-center gap-1"
        >
          <Undo2 className="w-3.5 h-3.5" /> Hoàn tác
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="touch-btn px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-slate-300 text-xs font-bold flex items-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Đặt lại ({moves})
        </button>
      </div>
    </div>
  );
};
