import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, Rocket, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Pinball3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const HALF_W = 3.2;
const HALF_L = 5.4;
const BALL_R = 0.25;
const GRAVITY = 10.6;
const MAX_SPEED = 17.5;
const DRAIN_Z = 5.75;

const BUMPER_DEFS = [
  { x: -1.3, z: -2.15, r: 0.52, color: '#00f0ff' },
  { x: 1.3, z: -2.15, r: 0.52, color: '#f43f5e' },
  { x: 0, z: -0.75, r: 0.56, color: '#facc15' },
  { x: 0, z: -3.55, r: 0.44, color: '#a855f7' },
];

const TARGET_XS = [-1.6, 0, 1.6];
const TARGET_Z = -4.55;
const TARGET_R = 0.36;

// Flipper pivots and lengths
const FLIP_Z = 3.95;
const FLIP_PIVOT_X = 1.68;
const FLIP_LEN = 1.36;
const FLIP_R = 0.16;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function closestPointOnSeg(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
): { x: number; z: number; t: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz;
  if (len2 < 0.00001) return { x: ax, z: az, t: 0 };
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / len2, 0, 1);
  return { x: ax + abx * t, z: az + abz * t, t };
}

export const Pinball3DGame: React.FC<Pinball3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initBalls =
    !inRoom && typeof savedCheckpoint?.ballsLeft === 'number'
      ? Math.max(1, Math.min(3, savedCheckpoint.ballsLeft))
      : 3;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [ballsLeft, setBallsLeft] = useState(initBalls);
  const [combo, setCombo] = useState(0);
  const [waitingLaunch, setWaitingLaunch] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    ballsLeft: initBalls,
    lastSavedMilestone: Math.floor(initScore / 200),
    combo: 0,
    comboTimer: 0,
    waitingLaunch: true,
    bx: 2.65,
    bz: 3.1,
    bvx: 0,
    bvz: 0,
    leftPressed: false,
    rightPressed: false,
    leftAngle: 0.42, // rad: resting points slightly down toward center
    rightAngle: Math.PI - 0.42,
    leftAngVel: 0,
    rightAngVel: 0,
    bumperFlash: [0, 0, 0, 0],
    targetsHit: [false, false, false],
    drainTimer: 0,
    bannerTimer: 0,
    clock: 0,
  });

  const renderSyncRef = useRef<() => void>(() => {});

  const launchBall = () => {
    const st = stateRef.current;
    if (st.phase !== 'playing' || !st.waitingLaunch) return;
    st.waitingLaunch = false;
    st.bx = 2.62;
    st.bz = 3.0;
    st.bvx = -2.1 - Math.random() * 1.4;
    st.bvz = -14.8 - Math.random() * 1.6;
    setWaitingLaunch(false);
    sfx.score();
    triggerHaptic('light');
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.ballsLeft = resume ? initBalls : 3;
    st.lastSavedMilestone = Math.floor(st.score / 200);
    st.combo = 0;
    st.comboTimer = 0;
    st.waitingLaunch = true;
    st.drainTimer = 0;
    st.targetsHit = [false, false, false];
    st.bumperFlash = [0, 0, 0, 0];
    st.bx = 2.65;
    st.bz = 3.1;
    st.bvx = 0;
    st.bvz = 0;
    st.leftPressed = false;
    st.rightPressed = false;
    st.phase = 'playing';

    setScore(st.score);
    setBallsLeft(st.ballsLeft);
    setCombo(0);
    setWaitingLaunch(true);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục • ${st.ballsLeft} bi` : '🚀 Bấm BẮN BI để khai cuộc!');
    st.bannerTimer = 1.4;
    if (!resume) onSaveCheckpoint?.(null, '');
    renderSyncRef.current();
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

  const setLeft = (on: boolean) => {
    stateRef.current.leftPressed = on;
    if (on) sfx.click();
  };
  const setRight = (on: boolean) => {
    stateRef.current.rightPressed = on;
    if (on) sfx.click();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || k === 'a' || k === 'z') {
        stateRef.current.leftPressed = true;
      } else if (e.key === 'ArrowRight' || k === 'd' || k === '/') {
        stateRef.current.rightPressed = true;
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (stateRef.current.waitingLaunch && stateRef.current.phase === 'playing') {
          e.preventDefault();
          launchBall();
        }
      } else if (k === 'p') {
        togglePause();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || k === 'a' || k === 'z') {
        stateRef.current.leftPressed = false;
      } else if (e.key === 'ArrowRight' || k === 'd' || k === '/') {
        stateRef.current.rightPressed = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b18');
    scene.fog = new THREE.Fog('#070b18', 15, 34);

    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 80);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor('#070b18', 1);
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    mount.appendChild(renderer.domElement);

    const fitCamera = () => {
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      const aspect = w / h;
      renderer.setSize(w, h, false);
      camera.aspect = aspect;
      const dist = aspect < 0.85 ? Math.min(18.5, 10.6 / aspect) : 11.8;
      camera.position.set(0, dist * 0.78, dist * 0.72);
      camera.lookAt(0, 0, 0.35);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    // Lighting
    scene.add(new THREE.AmbientLight('#cbd5e1', 0.65));
    const dir = new THREE.DirectionalLight('#f8fafc', 1.2);
    dir.position.set(4, 12, 8);
    scene.add(dir);
    const lCyan = new THREE.PointLight('#00f0ff', 1.8, 16);
    lCyan.position.set(-2.5, 3, -1);
    const lRose = new THREE.PointLight('#f43f5e', 1.8, 16);
    lRose.position.set(2.5, 3, -2.5);
    scene.add(lCyan, lRose);

    // Table base & glossy deck
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2, 0.36, HALF_L * 2),
      new THREE.MeshStandardMaterial({
        color: '#0e172a',
        emissive: '#081229',
        emissiveIntensity: 0.6,
        metalness: 0.5,
        roughness: 0.24,
      })
    );
    deck.position.y = -0.18;
    scene.add(deck);

    // Subtle playfield neon lines
    const ringMat = new THREE.MeshBasicMaterial({ color: '#00f0ff', transparent: true, opacity: 0.25, side: THREE.DoubleSide });
    const centerDecor = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.62, 40), ringMat);
    centerDecor.rotation.x = -Math.PI / 2;
    centerDecor.position.set(0, 0.008, 0.4);
    scene.add(centerDecor);

    // Side & top rails
    const railMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#0284c7',
      emissiveIntensity: 0.42,
      metalness: 0.65,
      roughness: 0.22,
    });
    const sideGeo = new THREE.BoxGeometry(0.28, 0.58, HALF_L * 2 + 0.56);
    const lRail = new THREE.Mesh(sideGeo, railMat);
    lRail.position.set(-HALF_W - 0.14, 0.24, 0);
    const rRail = new THREE.Mesh(sideGeo, railMat);
    rRail.position.set(HALF_W + 0.14, 0.24, 0);
    const tRail = new THREE.Mesh(new THREE.BoxGeometry(HALF_W * 2 + 0.56, 0.58, 0.28), railMat);
    tRail.position.set(0, 0.24, -HALF_L - 0.14);
    scene.add(lRail, rRail, tRail);

    // Funnel guides leading to flippers
    const funnelMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      emissive: '#a855f7',
      emissiveIntensity: 0.5,
      metalness: 0.6,
      roughness: 0.25,
    });
    const makeSegMesh = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const ang = Math.atan2(bx - ax, bz - az);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, len), funnelMat);
      m.position.set((ax + bx) / 2, 0.18, (az + bz) / 2);
      m.rotation.y = ang;
      scene.add(m);
    };
    const FUNNELS: [number, number, number, number][] = [
      [-HALF_W, 2.75, -FLIP_PIVOT_X, FLIP_Z],
      [HALF_W, 2.75, FLIP_PIVOT_X, FLIP_Z],
      [-HALF_W, -3.55, -2.2, -HALF_L],
      [HALF_W, -3.55, 2.2, -HALF_L],
    ];
    FUNNELS.forEach(([ax, az, bx, bz]) => makeSegMesh(ax, az, bx, bz));

    // Bumpers
    const bumperMeshes: THREE.Mesh[] = [];
    const bumperMats: THREE.MeshStandardMaterial[] = [];
    BUMPER_DEFS.forEach((b) => {
      const mat = new THREE.MeshStandardMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 0.72,
        metalness: 0.35,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(b.r, b.r * 1.08, 0.42, 24), mat);
      mesh.position.set(b.x, 0.21, b.z);
      const cap = new THREE.Mesh(
        new THREE.TorusGeometry(b.r * 0.78, 0.05, 8, 22),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 })
      );
      cap.rotation.x = Math.PI / 2;
      cap.position.y = 0.22;
      mesh.add(cap);
      scene.add(mesh);
      bumperMeshes.push(mesh);
      bumperMats.push(mat);
    });

    // Upper drop targets
    const targetMeshes: THREE.Mesh[] = [];
    const targetMats: THREE.MeshStandardMaterial[] = [];
    TARGET_XS.forEach((tx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: '#4ade80',
        emissive: '#22c55e',
        emissiveIntensity: 0.85,
        metalness: 0.35,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.24), mat);
      mesh.position.set(tx, 0.22, TARGET_Z);
      scene.add(mesh);
      targetMeshes.push(mesh);
      targetMats.push(mat);
    });

    // Flippers
    const makeFlipper = (isLeft: boolean) => {
      const grp = new THREE.Group();
      const geo = new THREE.BoxGeometry(FLIP_LEN, 0.34, FLIP_R * 2);
      const mat = new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#00f0ff',
        emissiveIntensity: 0.78,
        metalness: 0.5,
        roughness: 0.2,
      });
      const bar = new THREE.Mesh(geo, mat);
      bar.position.x = FLIP_LEN / 2;
      const pivotCap = new THREE.Mesh(new THREE.CylinderGeometry(FLIP_R * 1.15, FLIP_R * 1.15, 0.38, 16), mat);
      grp.add(bar, pivotCap);
      grp.position.set(isLeft ? -FLIP_PIVOT_X : FLIP_PIVOT_X, 0.18, FLIP_Z);
      scene.add(grp);
      return grp;
    };
    const leftFlipper = makeFlipper(true);
    const rightFlipper = makeFlipper(false);

    // Ball & halo
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 24, 24),
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#38bdf8',
        emissiveIntensity: 0.65,
        metalness: 0.85,
        roughness: 0.12,
      })
    );
    ball.position.set(2.65, BALL_R, 3.1);
    scene.add(ball);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(BALL_R * 1.1, BALL_R * 1.65, 24),
      new THREE.MeshBasicMaterial({ color: '#00f0ff', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(2.65, 0.014, 3.1);
    scene.add(halo);

    const syncMeshes = () => {
      const st = stateRef.current;
      ball.position.set(st.bx, BALL_R, st.bz);
      halo.position.set(st.bx, 0.014, st.bz);
      leftFlipper.rotation.y = -st.leftAngle;
      rightFlipper.rotation.y = -st.rightAngle;
      bumperMeshes.forEach((m, i) => {
        const f = st.bumperFlash[i];
        m.scale.setScalar(1 + f * 0.28);
        bumperMats[i].emissiveIntensity = 0.7 + f * 1.4;
      });
      targetMeshes.forEach((m, i) => {
        const hit = st.targetsHit[i];
        m.position.y = hit ? 0.05 : 0.22;
        targetMats[i].emissiveIntensity = hit ? 0.15 : 0.9;
        targetMats[i].color.set(hit ? '#334155' : '#4ade80');
      });
    };
    renderSyncRef.current = syncMeshes;
    syncMeshes();

    const addPoints = (pts: number, label?: string) => {
      const st = stateRef.current;
      st.score += pts;
      setScore(st.score);
      onLiveScore?.(st.score);
      if (label) {
        setBanner(label);
        st.bannerTimer = 0.95;
      }
      const milestone = Math.floor(st.score / 200);
      if (!inRoom && milestone > st.lastSavedMilestone) {
        st.lastSavedMilestone = milestone;
        onSaveCheckpoint?.(
          { score: st.score, ballsLeft: st.ballsLeft },
          `${st.score} đ • ${st.ballsLeft} bi`,
          { score: st.score }
        );
      }
    };

    const collideSegment = (ax: number, az: number, bx: number, bz: number, boost = 0, extraZ = 0) => {
      const st = stateRef.current;
      const cp = closestPointOnSeg(st.bx, st.bz, ax, az, bx, bz);
      const dx = st.bx - cp.x;
      const dz = st.bz - cp.z;
      const dist = Math.hypot(dx, dz);
      const minD = BALL_R + FLIP_R * 0.85;
      if (dist > 0.0001 && dist < minD) {
        const nx = dx / dist;
        const nz = dz / dist;
        st.bx = cp.x + nx * (minD + 0.01);
        st.bz = cp.z + nz * (minD + 0.01);
        const vn = st.bvx * nx + st.bvz * nz;
        if (vn < 0) {
          st.bvx -= 1.82 * vn * nx;
          st.bvz -= 1.82 * vn * nz;
        }
        if (boost > 0) {
          st.bvx += nx * boost * (0.4 + cp.t * 0.8);
          st.bvz += Math.min(nz * boost, -boost * 0.72) + extraZ;
        }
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

      if (st.bannerTimer > 0) {
        st.bannerTimer -= dt;
        if (st.bannerTimer <= 0 && st.phase !== 'over') setBanner(null);
      }

      if (st.phase === 'playing') {
        if (st.comboTimer > 0) {
          st.comboTimer -= dt;
          if (st.comboTimer <= 0) {
            st.combo = 0;
            setCombo(0);
          }
        }
        st.bumperFlash = st.bumperFlash.map((f) => Math.max(0, f - dt * 5));

        // Flipper angle spring
        const prevL = st.leftAngle;
        const prevR = st.rightAngle;
        const targetL = st.leftPressed ? -0.58 : 0.42;
        const targetR = st.rightPressed ? Math.PI + 0.58 : Math.PI - 0.42;
        st.leftAngle += (targetL - st.leftAngle) * Math.min(1, dt * 24);
        st.rightAngle += (targetR - st.rightAngle) * Math.min(1, dt * 24);
        st.leftAngVel = (st.leftAngle - prevL) / Math.max(0.001, dt);
        st.rightAngVel = (st.rightAngle - prevR) / Math.max(0.001, dt);

        if (st.drainTimer > 0) {
          st.drainTimer -= dt;
          if (st.drainTimer <= 0) {
            st.waitingLaunch = true;
            st.bx = 2.65;
            st.bz = 3.1;
            st.bvx = 0;
            st.bvz = 0;
            setWaitingLaunch(true);
            setBanner(`🚀 Bấm BẮN BI (${st.ballsLeft} bi còn lại)`);
            st.bannerTimer = 1.4;
          }
        } else if (!st.waitingLaunch) {
          const subDt = dt / 3;
          for (let s = 0; s < 3; s++) {
            st.bvz += GRAVITY * subDt;
            st.bx += st.bvx * subDt;
            st.bz += st.bvz * subDt;

            // Speed cap
            const spd = Math.hypot(st.bvx, st.bvz);
            if (spd > MAX_SPEED) {
              st.bvx = (st.bvx / spd) * MAX_SPEED;
              st.bvz = (st.bvz / spd) * MAX_SPEED;
            }

            // Walls
            if (st.bx < -HALF_W + BALL_R) {
              st.bx = -HALF_W + BALL_R;
              st.bvx = Math.abs(st.bvx) * 0.85;
            } else if (st.bx > HALF_W - BALL_R) {
              st.bx = HALF_W - BALL_R;
              st.bvx = -Math.abs(st.bvx) * 0.85;
            }
            if (st.bz < -HALF_L + BALL_R) {
              st.bz = -HALF_L + BALL_R;
              st.bvz = Math.abs(st.bvz) * 0.85;
            }

            // Funnel segments
            FUNNELS.forEach(([ax, az, bx, bz]) => collideSegment(ax, az, bx, bz));

            // Flippers
            const lTipX = -FLIP_PIVOT_X + Math.cos(st.leftAngle) * FLIP_LEN;
            const lTipZ = FLIP_Z + Math.sin(st.leftAngle) * FLIP_LEN;
            collideSegment(
              -FLIP_PIVOT_X,
              FLIP_Z,
              lTipX,
              lTipZ,
              st.leftAngVel < -1.2 ? 9.5 : 0,
              st.leftAngVel < -1.2 ? -4.2 : 0
            );
            const rTipX = FLIP_PIVOT_X + Math.cos(st.rightAngle) * FLIP_LEN;
            const rTipZ = FLIP_Z + Math.sin(st.rightAngle) * FLIP_LEN;
            collideSegment(
              FLIP_PIVOT_X,
              FLIP_Z,
              rTipX,
              rTipZ,
              st.rightAngVel > 1.2 ? 9.5 : 0,
              st.rightAngVel > 1.2 ? -4.2 : 0
            );

            // Bumpers
            BUMPER_DEFS.forEach((b, i) => {
              const dx = st.bx - b.x;
              const dz = st.bz - b.z;
              const dist = Math.hypot(dx, dz);
              const minD = BALL_R + b.r;
              if (dist > 0.0001 && dist < minD) {
                const nx = dx / dist;
                const nz = dz / dist;
                st.bx = b.x + nx * (minD + 0.02);
                st.bz = b.z + nz * (minD + 0.02);
                st.bvx = nx * 10.2 + (Math.random() - 0.5) * 1.4;
                st.bvz = nz * 10.2;
                st.bumperFlash[i] = 1;
                st.combo += 1;
                st.comboTimer = 2.6;
                setCombo(st.combo);
                const pts = 30 + Math.min(50, (st.combo - 1) * 10);
                addPoints(pts, st.combo >= 3 ? `🔥 Combo x${st.combo}! +${pts}đ` : undefined);
                sfx.click();
                triggerHaptic('light');
              }
            });

            // Upper drop targets
            TARGET_XS.forEach((tx, i) => {
              if (st.targetsHit[i]) return;
              const dx = st.bx - tx;
              const dz = st.bz - TARGET_Z;
              if (Math.hypot(dx, dz) < BALL_R + TARGET_R) {
                st.targetsHit[i] = true;
                st.bvz = Math.abs(st.bvz) * 0.9 + 3.0;
                sfx.score();
                triggerHaptic('medium');
                if (st.targetsHit.every(Boolean)) {
                  addPoints(200, '✨ DỌN 3 BIA! +200đ');
                  st.targetsHit = [false, false, false];
                } else {
                  addPoints(50, '🎯 Trúng bia! +50đ');
                }
              }
            });

            // Drain guard
            if (st.bz > DRAIN_Z) {
              st.drainTimer = 0.85;
              st.bvx = 0;
              st.bvz = 0;
              sfx.lose();
              triggerHaptic('medium');
              if (inRoom) {
                setBanner('🔄 Mất bi! Bắn bi mới đua tiếp!');
                st.bannerTimer = 0.9;
              } else {
                st.ballsLeft -= 1;
                setBallsLeft(st.ballsLeft);
                if (st.ballsLeft <= 0) {
                  st.phase = 'over';
                  setPhase('over');
                  setBanner('🏁 Hết bi! Kết thúc trận.');
                  onSaveCheckpoint?.(null, '');
                  onSubmitScore?.(st.score);
                } else {
                  onSaveCheckpoint?.(
                    { score: st.score, ballsLeft: st.ballsLeft },
                    `${st.score} đ • ${st.ballsLeft} bi`,
                    { score: st.score }
                  );
                }
              }
              break;
            }
          }
        }
      }

      halo.scale.setScalar(1 + Math.sin(st.clock * 5) * 0.14);
      syncMeshes();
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
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 font-black">
            {inRoom ? '∞ Bi' : `⚪ ×${ballsLeft}`}
          </span>
          {combo >= 2 && phase === 'playing' && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black text-[10px]">
              x{combo}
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
          onPointerDown={(e) => {
            if (stateRef.current.phase !== 'playing') return;
            if (stateRef.current.waitingLaunch) return;
            const rect = e.currentTarget.getBoundingClientRect();
            if (e.clientX - rect.left < rect.width / 2) setLeft(true);
            else setRight(true);
          }}
          onPointerUp={() => {
            setLeft(false);
            setRight(false);
          }}
          onPointerCancel={() => {
            setLeft(false);
            setRight(false);
          }}
        />

        {banner && phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-200 font-black text-xs whitespace-nowrap shadow-xl">
            {banner}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">🕹️</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Pinball Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Điều khiển 2 cần gạt hất bi đánh trúng 4 trụ phát sáng & dọn sạch 3 bia xanh phía trên để nổ +200đ!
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
            <h3 className="text-xl font-black text-white">HẾT BI — KẾT THÚC</h3>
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
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 grid grid-cols-3 gap-2 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          aria-label="Cần gạt trái"
          onPointerDown={() => setLeft(true)}
          onPointerUp={() => setLeft(false)}
          onPointerLeave={() => setLeft(false)}
          onPointerCancel={() => setLeft(false)}
          className="touch-btn py-2.5 rounded-xl bg-slate-900 border border-cyan-500/45 text-cyan-200 font-black text-xs active:bg-cyan-500/30"
        >
          ◀️ TRÁI
        </button>
        <button
          type="button"
          disabled={phase !== 'playing' || !waitingLaunch}
          onClick={launchBall}
          className="touch-btn py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1"
        >
          <Rocket className="w-3.5 h-3.5" /> BẮN BI
        </button>
        <button
          type="button"
          aria-label="Cần gạt phải"
          onPointerDown={() => setRight(true)}
          onPointerUp={() => setRight(false)}
          onPointerLeave={() => setRight(false)}
          onPointerCancel={() => setRight(false)}
          className="touch-btn py-2.5 rounded-xl bg-slate-900 border border-cyan-500/45 text-cyan-200 font-black text-xs active:bg-cyan-500/30"
        >
          PHẢI ▶️
        </button>
      </div>
    </div>
  );
};
