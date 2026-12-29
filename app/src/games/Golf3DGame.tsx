import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Golf3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

interface ObstacleDef {
  x: number;
  z: number;
  w: number;
  d: number;
  moveAmp?: number;
  moveSpeed?: number;
  phase?: number;
}

interface HoleDef {
  par: number;
  width: number;
  length: number;
  startX: number;
  startZ: number;
  cupX: number;
  cupZ: number;
  obstacles: ObstacleDef[];
}

const HOLES: HoleDef[] = [
  { par: 2, width: 5.4, length: 11.5, startX: 0, startZ: 4.5, cupX: 0, cupZ: -4.2, obstacles: [] },
  {
    par: 2, width: 5.4, length: 12.0, startX: 0, startZ: 4.7, cupX: 1.5, cupZ: -4.3,
    obstacles: [{ x: 0, z: 0.4, w: 2.0, d: 0.7 }],
  },
  {
    par: 3, width: 5.8, length: 12.6, startX: -1.6, startZ: 4.8, cupX: 1.6, cupZ: -4.6,
    obstacles: [
      { x: -1.0, z: 1.0, w: 2.6, d: 0.65 },
      { x: 1.0, z: -1.5, w: 2.6, d: 0.65 },
    ],
  },
  {
    par: 3, width: 5.6, length: 12.6, startX: 0, startZ: 4.8, cupX: 0, cupZ: -4.6,
    obstacles: [{ x: 0, z: 0.2, w: 1.8, d: 0.7, moveAmp: 1.6, moveSpeed: 1.4, phase: 0 }],
  },
  {
    par: 3, width: 6.0, length: 13.0, startX: 1.7, startZ: 5.0, cupX: -1.7, cupZ: -4.8,
    obstacles: [
      { x: 0, z: 2.0, w: 1.3, d: 1.3 },
      { x: 0, z: -1.6, w: 2.2, d: 0.65, moveAmp: 1.5, moveSpeed: 1.7, phase: 1.2 },
    ],
  },
  {
    par: 3, width: 6.0, length: 13.2, startX: 0, startZ: 5.2, cupX: 0, cupZ: -5.0,
    obstacles: [
      { x: -1.6, z: 1.2, w: 1.6, d: 0.65 },
      { x: 1.6, z: 1.2, w: 1.6, d: 0.65 },
      { x: 0, z: -1.8, w: 1.7, d: 0.7, moveAmp: 1.7, moveSpeed: 2.0, phase: 0.6 },
    ],
  },
  {
    par: 4, width: 6.0, length: 13.6, startX: -1.8, startZ: 5.3, cupX: 1.8, cupZ: -5.2,
    obstacles: [
      { x: 0, z: 2.4, w: 1.6, d: 0.65, moveAmp: 1.7, moveSpeed: 1.6, phase: 0 },
      { x: 0, z: -0.2, w: 1.6, d: 0.65, moveAmp: 1.7, moveSpeed: 1.9, phase: Math.PI },
      { x: -1.1, z: -2.8, w: 2.4, d: 0.65 },
    ],
  },
  {
    par: 4, width: 6.0, length: 13.6, startX: 0, startZ: 5.3, cupX: 0, cupZ: -5.2,
    obstacles: [
      { x: -1.5, z: 2.0, w: 1.1, d: 2.2 },
      { x: 1.5, z: 2.0, w: 1.1, d: 2.2 },
      { x: 0, z: -1.4, w: 1.5, d: 0.65, moveAmp: 1.9, moveSpeed: 2.2, phase: 0.4 },
    ],
  },
  {
    par: 4, width: 6.2, length: 14.0, startX: 0, startZ: 5.5, cupX: 0, cupZ: -5.4,
    obstacles: [
      { x: 0, z: 2.8, w: 1.5, d: 0.65, moveAmp: 1.8, moveSpeed: 2.0, phase: 0 },
      { x: -1.7, z: 0.2, w: 1.2, d: 1.2 },
      { x: 1.7, z: 0.2, w: 1.2, d: 1.2 },
      { x: 0, z: -2.6, w: 1.8, d: 0.65, moveAmp: 1.8, moveSpeed: 2.4, phase: Math.PI * 0.7 },
    ],
  },
];

const BALL_RADIUS = 0.27;
const CUP_RADIUS = 0.46;

export const Golf3DGame: React.FC<Golf3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initialHole =
    !inRoom && typeof savedCheckpoint?.hole === 'number'
      ? Math.max(0, Math.min(HOLES.length - 1, savedCheckpoint.hole))
      : 0;
  const initialScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;

  const [phase, setPhase] = useState<'ready' | 'aim' | 'rolling' | 'paused' | 'over'>(
    inRoom ? 'aim' : 'ready'
  );
  const [holeIdx, setHoleIdx] = useState(initialHole);
  const [strokes, setStrokes] = useState(0);
  const [score, setScore] = useState(initialScore);
  const [powerPct, setPowerPct] = useState(68);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'aim' : 'ready') as 'ready' | 'aim' | 'rolling' | 'paused' | 'over',
    holeIdx: initialHole,
    strokes: 0,
    score: initialScore,
    angle: 0, // 0 = straight toward -Z
    powerDir: 1,
    power: 0.68, // 0.35 .. 1.0
    ballX: HOLES[initialHole].startX,
    ballZ: HOLES[initialHole].startZ,
    vx: 0,
    vz: 0,
    sunkTimer: 0,
    clock: 0,
    bannerTimer: 0,
    obstaclePos: [] as { x: number; z: number; w: number; d: number }[],
  });

  const buildHoleRef = useRef<(idx: number) => void>(() => {});
  const shootRef = useRef<() => void>(() => {});
  const rotateAimRef = useRef<(delta: number) => void>(() => {});
  const draggingRef = useRef<{ active: boolean; lastX: number }>({ active: false, lastX: 0 });
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, duration = 1.6) => {
    setBanner(msg);
    stateRef.current.bannerTimer = duration;
  };

  const resetAll = (fromHole = 0, keepScore = 0) => {
    const st = stateRef.current;
    st.holeIdx = fromHole;
    st.strokes = 0;
    st.score = keepScore;
    st.angle = 0;
    st.power = 0.68;
    st.powerDir = 1;
    st.vx = 0;
    st.vz = 0;
    st.sunkTimer = 0;
    st.phase = 'aim';
    setHoleIdx(fromHole);
    setStrokes(0);
    setScore(keepScore);
    setPowerPct(68);
    setPhase('aim');
    setBanner(null);
    buildHoleRef.current(fromHole);
    renderOnceRef.current();
  };

  const handleStart = () => {
    sfx.click();
    triggerHaptic('light');
    if (savedCheckpoint && !inRoom && initialScore > 0) {
      resetAll(initialHole, initialScore);
      showBanner(`☁️ Tiếp tục Hố ${initialHole + 1}`, 1.4);
    } else {
      onSaveCheckpoint?.(null, '');
      resetAll(0, 0);
    }
  };

  const handleRestart = () => {
    sfx.click();
    triggerHaptic('light');
    onSaveCheckpoint?.(null, '');
    resetAll(0, 0);
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (inRoom || st.phase === 'ready' || st.phase === 'over') return;
    if (st.phase === 'paused') {
      st.phase = st.vx !== 0 || st.vz !== 0 ? 'rolling' : 'aim';
      setPhase(st.phase);
      renderOnceRef.current();
    } else {
      st.phase = 'paused';
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, hole: st.holeIdx },
        `Hố ${st.holeIdx + 1}/9 • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x060b18, 0.022);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const hole = HOLES[stateRef.current.holeIdx] || HOLES[0];
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (48 * Math.PI) / 360;
      const distW = (hole.width * 0.72) / (Math.tan(halfVFov) * aspect);
      const distH = (hole.length * 0.74) / Math.tan(halfVFov);
      const dist = Math.max(10.5, Math.min(24.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.84, dist * 0.72);
      camera.lookAt(0, 0, -0.35);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.92));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(6, 16, 10);
    scene.add(dir);
    const rim = new THREE.PointLight(0x00f0ff, 12, 28);
    rim.position.set(-4, 5, -5);
    scene.add(rim);

    // Subtle grid backdrop
    const grid = new THREE.GridHelper(34, 17, 0x1e293b, 0x0f172a);
    grid.position.y = -0.35;
    scene.add(grid);

    const courseGroup = new THREE.Group();
    scene.add(courseGroup);

    const ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 20, 20);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.15,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    scene.add(ball);

    // Aim arrow group
    const aimGroup = new THREE.Group();
    const arrowDots: THREE.Mesh[] = [];
    const dotGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(dotGeo, dotMat);
      m.scale.setScalar(1 - i * 0.1);
      aimGroup.add(m);
      arrowDots.push(m);
    }
    scene.add(aimGroup);

    let obstacleMeshes: THREE.Mesh[] = [];
    let flagMesh: THREE.Mesh | null = null;
    const dynamicGeos: THREE.BufferGeometry[] = [];
    const dynamicMats: THREE.Material[] = [];

    const clearCourse = () => {
      while (courseGroup.children.length > 0) {
        courseGroup.remove(courseGroup.children[0]);
      }
      dynamicGeos.forEach((g) => g.dispose());
      dynamicMats.forEach((m) => m.dispose());
      dynamicGeos.length = 0;
      dynamicMats.length = 0;
      obstacleMeshes = [];
      flagMesh = null;
    };

    const buildHole = (idx: number) => {
      clearCourse();
      const hole = HOLES[idx];
      const hw = hole.width;
      const hl = hole.length;

      // Fairway
      const floorGeo = new THREE.BoxGeometry(hw, 0.3, hl);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x064e3b,
        emissive: 0x042f2e,
        emissiveIntensity: 0.35,
        roughness: 0.65,
      });
      dynamicGeos.push(floorGeo);
      dynamicMats.push(floorMat);
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.position.y = -0.15;
      courseGroup.add(floor);

      // Neon stripes
      const stripeMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 });
      dynamicMats.push(stripeMat);
      for (let z = -hl / 2 + 1.2; z < hl / 2 - 0.8; z += 2.2) {
        const sg = new THREE.PlaneGeometry(hw - 0.3, 0.9);
        dynamicGeos.push(sg);
        const s = new THREE.Mesh(sg, stripeMat);
        s.rotation.x = -Math.PI / 2;
        s.position.set(0, 0.008, z);
        courseGroup.add(s);
      }

      // Walls
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.35,
        metalness: 0.5,
        roughness: 0.3,
      });
      dynamicMats.push(wallMat);
      const wt = 0.28;
      const wh = 0.55;
      const lrGeo = new THREE.BoxGeometry(wt, wh, hl + wt * 2);
      const tbGeo = new THREE.BoxGeometry(hw + wt * 2, wh, wt);
      dynamicGeos.push(lrGeo, tbGeo);

      const leftW = new THREE.Mesh(lrGeo, wallMat);
      leftW.position.set(-hw / 2 - wt / 2, wh / 2 - 0.05, 0);
      const rightW = new THREE.Mesh(lrGeo, wallMat);
      rightW.position.set(hw / 2 + wt / 2, wh / 2 - 0.05, 0);
      const topW = new THREE.Mesh(tbGeo, wallMat);
      topW.position.set(0, wh / 2 - 0.05, -hl / 2 - wt / 2);
      const botW = new THREE.Mesh(tbGeo, wallMat);
      botW.position.set(0, wh / 2 - 0.05, hl / 2 + wt / 2);
      courseGroup.add(leftW, rightW, topW, botW);

      // Cup & Flag
      const cupGeo = new THREE.CylinderGeometry(CUP_RADIUS, CUP_RADIUS, 0.04, 24);
      const cupMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
      const ringGeo = new THREE.RingGeometry(CUP_RADIUS * 0.9, CUP_RADIUS * 1.18, 28);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide });
      dynamicGeos.push(cupGeo, ringGeo);
      dynamicMats.push(cupMat, ringMat);

      const cup = new THREE.Mesh(cupGeo, cupMat);
      cup.position.set(hole.cupX, 0.005, hole.cupZ);
      courseGroup.add(cup);

      const cupRing = new THREE.Mesh(ringGeo, ringMat);
      cupRing.rotation.x = -Math.PI / 2;
      cupRing.position.set(hole.cupX, 0.015, hole.cupZ);
      courseGroup.add(cupRing);

      const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8);
      const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x38bdf8, emissiveIntensity: 0.4 });
      const flagGeo = new THREE.BoxGeometry(0.95, 0.55, 0.05);
      const flagMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.7 });
      dynamicGeos.push(poleGeo, flagGeo);
      dynamicMats.push(poleMat, flagMat);

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(hole.cupX, 1.1, hole.cupZ);
      courseGroup.add(pole);

      flagMesh = new THREE.Mesh(flagGeo, flagMat);
      flagMesh.position.set(hole.cupX + 0.48, 1.88, hole.cupZ);
      courseGroup.add(flagMesh);

      // Obstacles
      const st = stateRef.current;
      st.obstaclePos = hole.obstacles.map((o) => ({ x: o.x, z: o.z, w: o.w, d: o.d }));
      hole.obstacles.forEach((o) => {
        const og = new THREE.BoxGeometry(o.w, 0.55, o.d);
        const om = new THREE.MeshStandardMaterial({
          color: o.moveAmp ? 0xf59e0b : 0xa855f7,
          emissive: o.moveAmp ? 0xd97706 : 0x7c3aed,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.35,
        });
        dynamicGeos.push(og);
        dynamicMats.push(om);
        const m = new THREE.Mesh(og, om);
        m.position.set(o.x, 0.25, o.z);
        courseGroup.add(m);
        obstacleMeshes.push(m);
      });

      st.ballX = hole.startX;
      st.ballZ = hole.startZ;
      st.vx = 0;
      st.vz = 0;
      st.angle = 0;
      ball.position.set(st.ballX, BALL_RADIUS, st.ballZ);
      ball.scale.setScalar(1);
      fitCamera();
    };

    buildHoleRef.current = buildHole;
    buildHole(initialHole);

    const rotateAim = (delta: number) => {
      const st = stateRef.current;
      if (st.phase !== 'aim') return;
      st.angle = Math.max(-1.25, Math.min(1.25, st.angle + delta));
    };
    rotateAimRef.current = rotateAim;

    const shoot = () => {
      const st = stateRef.current;
      if (st.phase !== 'aim') return;
      const speed = 6.0 + st.power * 10.5;
      st.vx = Math.sin(st.angle) * speed;
      st.vz = -Math.cos(st.angle) * speed;
      st.strokes += 1;
      st.phase = 'rolling';
      setStrokes(st.strokes);
      setPhase('rolling');
      triggerHaptic('medium');
      sfx.shoot();
    };
    shootRef.current = shoot;

    const renderOnce = () => {
      renderer?.render(scene, camera);
    };
    renderOnceRef.current = renderOnce;

    let raf = 0;
    let lastTime = performance.now();
    let uiTick = 0;

    const animate = () => {
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const st = stateRef.current;
      const hole = HOLES[st.holeIdx];

      if (st.phase !== 'paused') {
        st.clock += dt;

        // Moving bumpers
        hole.obstacles.forEach((o, i) => {
          const mesh = obstacleMeshes[i];
          if (!mesh) return;
          let ox = o.x;
          if (o.moveAmp && o.moveSpeed) {
            ox = o.x + Math.sin(st.clock * o.moveSpeed + (o.phase || 0)) * o.moveAmp;
            const maxX = hole.width / 2 - o.w / 2 - 0.1;
            ox = Math.max(-maxX, Math.min(maxX, ox));
          }
          mesh.position.x = ox;
          st.obstaclePos[i].x = ox;
        });

        if (flagMesh) {
          flagMesh.rotation.y = Math.sin(st.clock * 4) * 0.18;
        }

        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }

        if (st.phase === 'aim') {
          st.power += st.powerDir * dt * 0.62;
          if (st.power >= 1.0) {
            st.power = 1.0;
            st.powerDir = -1;
          } else if (st.power <= 0.35) {
            st.power = 0.35;
            st.powerDir = 1;
          }
          uiTick += dt;
          if (uiTick > 0.06) {
            uiTick = 0;
            setPowerPct(Math.round(st.power * 100));
          }

          aimGroup.visible = true;
          aimGroup.position.set(st.ballX, BALL_RADIUS * 0.85, st.ballZ);
          const dirX = Math.sin(st.angle);
          const dirZ = -Math.cos(st.angle);
          const spread = 0.55 + st.power * 0.55;
          arrowDots.forEach((d, idx) => {
            const dist = (idx + 1) * spread;
            d.position.set(dirX * dist, 0.05, dirZ * dist);
          });
        } else {
          aimGroup.visible = false;
        }

        if (st.phase === 'rolling') {
          if (st.sunkTimer === 0) {
          const steps = 3;
          const sdt = dt / steps;
          for (let s = 0; s < steps; s++) {
            st.ballX += st.vx * sdt;
            st.ballZ += st.vz * sdt;

            // Walls
            const minX = -hole.width / 2 + BALL_RADIUS;
            const maxX = hole.width / 2 - BALL_RADIUS;
            const minZ = -hole.length / 2 + BALL_RADIUS;
            const maxZ = hole.length / 2 - BALL_RADIUS;
            if (st.ballX < minX) {
              st.ballX = minX;
              st.vx = Math.abs(st.vx) * 0.84;
              sfx.move();
            } else if (st.ballX > maxX) {
              st.ballX = maxX;
              st.vx = -Math.abs(st.vx) * 0.84;
              sfx.move();
            }
            if (st.ballZ < minZ) {
              st.ballZ = minZ;
              st.vz = Math.abs(st.vz) * 0.84;
              sfx.move();
            } else if (st.ballZ > maxZ) {
              st.ballZ = maxZ;
              st.vz = -Math.abs(st.vz) * 0.84;
              sfx.move();
            }

            // Obstacles AABB bounce
            for (const o of st.obstaclePos) {
              const halfW = o.w / 2;
              const halfD = o.d / 2;
              const closestX = Math.max(o.x - halfW, Math.min(st.ballX, o.x + halfW));
              const closestZ = Math.max(o.z - halfD, Math.min(st.ballZ, o.z + halfD));
              const dx = st.ballX - closestX;
              const dz = st.ballZ - closestZ;
              const dSq = dx * dx + dz * dz;
              if (dSq < BALL_RADIUS * BALL_RADIUS) {
                const dist = Math.sqrt(dSq) || 0.001;
                const nx = dx / dist;
                const nz = dz / dist;
                const overlap = BALL_RADIUS - dist + 0.01;
                st.ballX += nx * overlap;
                st.ballZ += nz * overlap;
                const dot = st.vx * nx + st.vz * nz;
                if (dot < 0) {
                  st.vx = (st.vx - 2 * dot * nx) * 0.86;
                  st.vz = (st.vz - 2 * dot * nz) * 0.86;
                  sfx.move();
                }
              }
            }

            // Cup capture check (only once while not already sinking!)
            const cd = Math.hypot(st.ballX - hole.cupX, st.ballZ - hole.cupZ);
            const speed = Math.hypot(st.vx, st.vz);
            if (st.sunkTimer === 0 && cd < CUP_RADIUS * 0.92 && speed < 11.5) {
              st.ballX = hole.cupX;
              st.ballZ = hole.cupZ;
              st.vx = 0;
              st.vz = 0;
              st.sunkTimer = 0.85;
              const diff = st.strokes - hole.par;
              let pts = 50;
              let label = `Ghi điểm +${pts}đ`;
              if (st.strokes === 1) {
                pts = 200;
                label = '🏆 HOLE IN ONE! +200đ';
              } else if (diff <= -2) {
                pts = 150;
                label = '🦅 EAGLE! +150đ';
              } else if (diff === -1) {
                pts = 120;
                label = '🐦 BIRDIE! +120đ';
              } else if (diff === 0) {
                pts = 90;
                label = '⛳ PAR! +90đ';
              }
              st.score += pts;
              setScore(st.score);
              onLiveScore?.(st.score);
              showBanner(label, 1.4);
              triggerHaptic('medium');
              sfx.win();
              break;
            }
          }

          // Friction
          if (st.sunkTimer === 0) {
            const drag = Math.pow(0.24, dt);
            st.vx *= drag;
            st.vz *= drag;
            if (Math.hypot(st.vx, st.vz) < 0.25) {
              st.vx = 0;
              st.vz = 0;
              if (st.strokes >= hole.par + 4) {
                // Auto advance after max strokes
                st.score += 20;
                setScore(st.score);
                onLiveScore?.(st.score);
                showBanner('Quá gậy! +20đ • Sang hố tiếp', 1.2);
                st.sunkTimer = 0.85;
              } else {
                st.phase = 'aim';
                setPhase('aim');
              }
            }
          }
          }

          // Sink animation & next hole
          if (st.sunkTimer > 0) {
            st.sunkTimer -= dt;
            const shrink = Math.max(0.15, st.sunkTimer / 0.85);
            ball.scale.setScalar(shrink);
            ball.position.y = BALL_RADIUS * shrink - (1 - shrink) * 0.2;
            if (st.sunkTimer <= 0) {
              st.sunkTimer = 0;
              if (st.holeIdx + 1 >= HOLES.length) {
                if (inRoom) {
                  resetAll(0, st.score);
                  showBanner('🔄 Vòng mới! Tiếp tục ghi điểm!', 1.2);
                } else {
                  st.phase = 'over';
                  setPhase('over');
                  onSaveCheckpoint?.(null, '', { score: st.score });
                  onSubmitScore?.(st.score);
                }
              } else {
                st.holeIdx += 1;
                st.strokes = 0;
                st.phase = 'aim';
                setHoleIdx(st.holeIdx);
                setStrokes(0);
                setPhase('aim');
                buildHole(st.holeIdx);
                if (!inRoom) {
                  onSaveCheckpoint?.(
                    { score: st.score, hole: st.holeIdx },
                    `Hố ${st.holeIdx + 1}/9 • ${st.score} đ`,
                    { score: st.score }
                  );
                }
              }
            }
          }
        }

        if (st.sunkTimer === 0) {
          ball.position.set(st.ballX, BALL_RADIUS, st.ballZ);
          ball.scale.setScalar(1);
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
      clearCourse();
      ballGeo.dispose();
      ballMat.dispose();
      dotGeo.dispose();
      dotMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = stateRef.current;
      if (st.phase !== 'aim') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        rotateAimRef.current(-0.12);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        rotateAimRef.current(0.12);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        shootRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const currentHole = HOLES[holeIdx] || HOLES[0];

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#060b18' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-emerald-400/35 text-xs font-black text-emerald-300">
            ⛳ Hố {holeIdx + 1}/{HOLES.length}
          </div>
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-700 text-xs font-bold text-slate-200">
            Gậy {strokes}/{currentHole.par}
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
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

      {/* 3D Canvas */}
      <div
        ref={mountRef}
        className="flex-1 min-h-0 relative touch-none"
        onPointerDown={(e) => {
          draggingRef.current = { active: true, lastX: e.clientX };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current.active) return;
          const dx = e.clientX - draggingRef.current.lastX;
          draggingRef.current.lastX = e.clientX;
          rotateAimRef.current(dx * 0.0085);
        }}
        onPointerUp={() => {
          draggingRef.current.active = false;
        }}
        onPointerCancel={() => {
          draggingRef.current.active = false;
        }}
      />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-emerald-500/95 text-slate-950 font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Controls */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 space-y-2 relative z-10">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black text-amber-300 w-16 shrink-0">Lực {powerPct}%</span>
          <div className="flex-1 h-2.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
              style={{ width: `${powerPct}%` }}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-label="Xoay trái"
            disabled={phase !== 'aim'}
            onClick={() => rotateAimRef.current(-0.14)}
            className="touch-btn py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-black text-slate-100 flex items-center justify-center gap-1 disabled:opacity-45"
          >
            <ChevronLeft className="w-4 h-4" /> Xoay
          </button>
          <button
            type="button"
            disabled={phase !== 'aim'}
            onClick={() => shootRef.current()}
            className="touch-btn py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 text-xs font-black shadow-lg disabled:opacity-45"
          >
            ⛳ ĐÁNH BÓNG!
          </button>
          <button
            type="button"
            aria-label="Xoay phải"
            disabled={phase !== 'aim'}
            onClick={() => rotateAimRef.current(0.14)}
            className="touch-btn py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs font-black text-slate-100 flex items-center justify-center gap-1 disabled:opacity-45"
          >
            Xoay <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/88 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">⛳</div>
          <h2 className="text-2xl font-black text-white">Mini Golf Neon 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Chạm kéo ngang hoặc nhấn Xoay để ngắm hướng, canh thanh lực & đánh bóng vượt qua 9 hố neon có chướng ngại vật di chuyển!
          </p>
          <button
            type="button"
            onClick={handleStart}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initialScore > 0
              ? `TIẾP TỤC HỐ ${initialHole + 1} (${initialScore} đ)`
              : 'BẮT ĐẦU 9 HỐ'}
          </button>
          {savedCheckpoint && initialScore > 0 && (
            <button
              type="button"
              onClick={handleRestart}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chơi lại từ Hố 1
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-emerald-300 font-bold">
            Đã tự động lưu tại Hố {holeIdx + 1}/9 ({score} đ)
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-emerald-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục chơi
          </button>
          <button
            type="button"
            onClick={handleRestart}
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
          <h3 className="text-xl font-black text-white">Hoàn thành 9 hố!</h3>
          <div className="text-xs text-slate-300">{profile.avatar} {profile.name}</div>
          <div className="text-3xl font-black text-emerald-300">{score} đ</div>
          <button
            type="button"
            onClick={handleRestart}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};