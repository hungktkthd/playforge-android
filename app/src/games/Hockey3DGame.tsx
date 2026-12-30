import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Hockey3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const HALF_W = 3.6;
const HALF_L = 5.6;
const GOAL_HALF_W = 1.18;
const R_PUCK = 0.34;
const R_MALLET = 0.5;
const MAX_PUCK_SPEED = 16;
const SET_WIN_GOALS = 5;

export const Hockey3DGame: React.FC<Hockey3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initSet =
    !inRoom && typeof savedCheckpoint?.set === 'number' ? Math.max(1, savedCheckpoint.set) : 1;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [setNo, setSetNo] = useState(initSet);
  const [pGoals, setPGoals] = useState(0);
  const [aGoals, setAGoals] = useState(0);
  const [rally, setRally] = useState(0);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    set: initSet,
    pGoals: 0,
    aGoals: 0,
    rally: 0,
    px: 0,
    pz: 0,
    pvx: 0,
    pvz: 3.4,
    mx: 0,
    mz: 3.8,
    mvx: 0,
    mvz: 0,
    ax: 0,
    az: -3.9,
    avx: 0,
    avz: 0,
    targetX: null as number | null,
    targetZ: null as number | null,
    keys: { left: false, right: false, up: false, down: false },
    goalFreezeTimer: 0,
    bannerTimer: 0,
    hitCooldown: 0,
    clock: 0,
  });

  const resetPositionsRef = useRef<(serveToPlayer: boolean) => void>(() => {});
  const syncMeshesRef = useRef<() => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.set = resume ? initSet : 1;
    st.pGoals = 0;
    st.aGoals = 0;
    st.rally = 0;
    st.goalFreezeTimer = 0;
    st.hitCooldown = 0;
    st.phase = 'playing';
    resetPositionsRef.current(Math.random() > 0.5);
    setScore(st.score);
    setSetNo(st.set);
    setPGoals(0);
    setAGoals(0);
    setRally(0);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục Set ${st.set}` : `🏒 Set ${st.set}! Ghi 5 bàn thắng Set!`);
    st.bannerTimer = 1.2;
    if (!resume) onSaveCheckpoint?.(null, '');
    syncMeshesRef.current();
    renderOnceRef.current();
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

  const nudge = (dx: number, dz: number) => {
    const st = stateRef.current;
    if (st.phase !== 'playing') return;
    st.targetX = null;
    st.targetZ = null;
    const prevX = st.mx;
    const prevZ = st.mz;
    st.mx = Math.max(-HALF_W + R_MALLET, Math.min(HALF_W - R_MALLET, st.mx + dx));
    st.mz = Math.max(R_MALLET + 0.15, Math.min(HALF_L - R_MALLET - 0.1, st.mz + dz));
    st.mvx = (st.mx - prevX) * 14;
    st.mvz = (st.mz - prevZ) * 14;
    syncMeshesRef.current();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const st = stateRef.current;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        st.keys.left = true;
        st.targetX = null;
        st.targetZ = null;
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        st.keys.right = true;
        st.targetX = null;
        st.targetZ = null;
      } else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        st.keys.up = true;
        st.targetX = null;
        st.targetZ = null;
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        st.keys.down = true;
        st.targetX = null;
        st.targetZ = null;
      } else if (e.key.toLowerCase() === 'p') {
        togglePause();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const st = stateRef.current;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') st.keys.left = false;
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') st.keys.right = false;
      else if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') st.keys.up = false;
      else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') st.keys.down = false;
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
      const dist = aspect < 0.85 ? Math.min(18.5, 11.4 / aspect) : 12.6;
      camera.position.set(0, dist * 0.82, dist * 0.68);
      camera.lookAt(0, 0, 0.35);
      camera.updateProjectionMatrix();
    };
    fitCamera();

    // Lighting
    scene.add(new THREE.AmbientLight('#c7d2fe', 0.62));
    const keyLight = new THREE.DirectionalLight('#e0f2fe', 1.15);
    keyLight.position.set(4, 12, 8);
    scene.add(keyLight);
    const pLight = new THREE.PointLight('#00f0ff', 1.8, 16);
    pLight.position.set(0, 3.2, 4.2);
    scene.add(pLight);
    const aLight = new THREE.PointLight('#f43f5e', 1.6, 16);
    aLight.position.set(0, 3.2, -4.2);
    scene.add(aLight);

    // Table surface
    const tableBase = new THREE.Mesh(
      new THREE.BoxGeometry(HALF_W * 2 + 0.5, 0.55, HALF_L * 2 + 0.5),
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.4, roughness: 0.35 })
    );
    tableBase.position.y = -0.32;
    scene.add(tableBase);

    const ice = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_W * 2, HALF_L * 2),
      new THREE.MeshStandardMaterial({
        color: '#0c1c36',
        emissive: '#07142b',
        emissiveIntensity: 0.5,
        metalness: 0.55,
        roughness: 0.14,
      })
    );
    ice.rotation.x = -Math.PI / 2;
    ice.position.y = -0.02;
    scene.add(ice);

    // Subtle ice markings
    const lineMatCyan = new THREE.MeshBasicMaterial({ color: '#00f0ff', transparent: true, opacity: 0.45 });
    const lineMatRose = new THREE.MeshBasicMaterial({ color: '#f43f5e', transparent: true, opacity: 0.45 });

    const midLine = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2 - 0.1, 0.1), lineMatCyan);
    midLine.rotation.x = -Math.PI / 2;
    midLine.position.y = 0.005;
    scene.add(midLine);

    const centerRing = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.16, 40), lineMatCyan);
    centerRing.rotation.x = -Math.PI / 2;
    centerRing.position.y = 0.006;
    scene.add(centerRing);

    const pCrease = new THREE.Mesh(new THREE.RingGeometry(GOAL_HALF_W + 0.05, GOAL_HALF_W + 0.16, 28, 1, 0, Math.PI), lineMatCyan);
    pCrease.rotation.x = -Math.PI / 2;
    pCrease.rotation.z = Math.PI;
    pCrease.position.set(0, 0.006, HALF_L);
    scene.add(pCrease);

    const aCrease = new THREE.Mesh(new THREE.RingGeometry(GOAL_HALF_W + 0.05, GOAL_HALF_W + 0.16, 28, 1, 0, Math.PI), lineMatRose);
    aCrease.rotation.x = -Math.PI / 2;
    aCrease.position.set(0, 0.006, -HALF_L);
    scene.add(aCrease);

    // Rails
    const railMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      emissive: '#0284c7',
      emissiveIntensity: 0.35,
      metalness: 0.6,
      roughness: 0.25,
    });
    const sideRailGeo = new THREE.BoxGeometry(0.28, 0.56, HALF_L * 2 + 0.56);
    const leftRail = new THREE.Mesh(sideRailGeo, railMat);
    leftRail.position.set(-HALF_W - 0.14, 0.22, 0);
    const rightRail = new THREE.Mesh(sideRailGeo, railMat);
    rightRail.position.set(HALF_W + 0.14, 0.22, 0);
    scene.add(leftRail, rightRail);

    const endSegW = HALF_W - GOAL_HALF_W;
    const endGeo = new THREE.BoxGeometry(endSegW, 0.56, 0.28);
    const endMatP = new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#00f0ff', emissiveIntensity: 0.55 });
    const endMatA = new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#f43f5e', emissiveIntensity: 0.55 });
    const pL = new THREE.Mesh(endGeo, endMatP);
    pL.position.set(-(GOAL_HALF_W + endSegW / 2), 0.22, HALF_L + 0.14);
    const pR = new THREE.Mesh(endGeo, endMatP);
    pR.position.set(GOAL_HALF_W + endSegW / 2, 0.22, HALF_L + 0.14);
    const aL = new THREE.Mesh(endGeo, endMatA);
    aL.position.set(-(GOAL_HALF_W + endSegW / 2), 0.22, -HALF_L - 0.14);
    const aR = new THREE.Mesh(endGeo, endMatA);
    aR.position.set(GOAL_HALF_W + endSegW / 2, 0.22, -HALF_L - 0.14);
    scene.add(pL, pR, aL, aR);

    // Goal glow bars
    const pGoalBar = new THREE.Mesh(
      new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.18),
      new THREE.MeshBasicMaterial({ color: '#00f0ff' })
    );
    pGoalBar.position.set(0, 0.04, HALF_L + 0.18);
    const aGoalBar = new THREE.Mesh(
      new THREE.BoxGeometry(GOAL_HALF_W * 2, 0.14, 0.18),
      new THREE.MeshBasicMaterial({ color: '#f43f5e' })
    );
    aGoalBar.position.set(0, 0.04, -HALF_L - 0.18);
    scene.add(pGoalBar, aGoalBar);

    // Mallet builder
    const makeMallet = (bodyHex: string, glowHex: string) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(R_MALLET, R_MALLET * 1.04, 0.22, 28),
        new THREE.MeshStandardMaterial({
          color: bodyHex,
          emissive: glowHex,
          emissiveIntensity: 0.75,
          metalness: 0.45,
          roughness: 0.2,
        })
      );
      base.position.y = 0.11;
      const knob = new THREE.Mesh(
        new THREE.CylinderGeometry(R_MALLET * 0.42, R_MALLET * 0.52, 0.24, 22),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: glowHex, emissiveIntensity: 0.35 })
      );
      knob.position.y = 0.28;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(R_MALLET * 0.76, 0.04, 10, 28),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22;
      grp.add(base, knob, ring);
      return grp;
    };

    const playerMallet = makeMallet('#06b6d4', '#00f0ff');
    const aiMallet = makeMallet('#e11d48', '#f43f5e');
    scene.add(playerMallet, aiMallet);

    // Puck
    const puckMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.18,
    });
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(R_PUCK, R_PUCK, 0.16, 28), puckMat);
    puck.position.y = 0.09;
    scene.add(puck);

    const puckHalo = new THREE.Mesh(
      new THREE.RingGeometry(R_PUCK * 1.05, R_PUCK * 1.55, 28),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    puckHalo.rotation.x = -Math.PI / 2;
    puckHalo.position.y = 0.012;
    scene.add(puckHalo);

    const syncMeshes = () => {
      const st = stateRef.current;
      playerMallet.position.set(st.mx, 0, st.mz);
      aiMallet.position.set(st.ax, 0, st.az);
      puck.position.set(st.px, 0.09, st.pz);
      puckHalo.position.set(st.px, 0.012, st.pz);
    };
    syncMeshesRef.current = syncMeshes;

    const resetPositions = (serveToPlayer: boolean) => {
      const st = stateRef.current;
      st.px = 0;
      st.pz = serveToPlayer ? 0.55 : -0.55;
      const vx = (Math.random() - 0.5) * 3.8;
      st.pvx = vx;
      st.pvz = serveToPlayer ? 3.2 : -3.2;
      st.mx = 0;
      st.mz = 3.8;
      st.mvx = 0;
      st.mvz = 0;
      st.ax = 0;
      st.az = -3.9;
      st.avx = 0;
      st.avz = 0;
      st.rally = 0;
      st.targetX = null;
      st.targetZ = null;
      syncMeshes();
    };
    resetPositionsRef.current = resetPositions;
    syncMeshes();

    const renderOnce = () => renderer.render(scene, camera);
    renderOnceRef.current = renderOnce;

    // Pointer drag raycaster
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();
    let dragging = false;

    const updateTargetFromEvent = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(plane, hitPt)) {
        const st = stateRef.current;
        st.targetX = Math.max(-HALF_W + R_MALLET, Math.min(HALF_W - R_MALLET, hitPt.x));
        st.targetZ = Math.max(R_MALLET + 0.15, Math.min(HALF_L - R_MALLET - 0.1, hitPt.z));
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      dragging = true;
      updateTargetFromEvent(e.clientX, e.clientY);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      if (!dragging && e.pointerType === 'touch') return;
      if (dragging || e.pointerType === 'mouse') {
        updateTargetFromEvent(e.clientX, e.clientY);
      }
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resolveMalletHit = (
      mx: number,
      mz: number,
      mvx: number,
      mvz: number,
      isPlayer: boolean
    ) => {
      const st = stateRef.current;
      const dx = st.px - mx;
      const dz = st.pz - mz;
      const dist = Math.hypot(dx, dz);
      const minDist = R_MALLET + R_PUCK;
      if (dist > 0.0001 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        // Separate explicitly so puck never sticks inside mallet
        st.px = mx + nx * (minDist + 0.01);
        st.pz = mz + nz * (minDist + 0.01);

        const rvx = st.pvx - mvx;
        const rvz = st.pvz - mvz;
        const vn = rvx * nx + rvz * nz;
        if (vn < 0) {
          const impulse = -1.85 * vn;
          st.pvx += impulse * nx + mvx * 0.35;
          st.pvz += impulse * nz + mvz * 0.35;
        } else {
          st.pvx += nx * 4.5 + mvx * 0.35;
          st.pvz += nz * 4.5 + mvz * 0.35;
        }

        const speed = Math.hypot(st.pvx, st.pvz);
        const clamped = Math.max(4.5, Math.min(MAX_PUCK_SPEED, speed));
        if (speed > 0.001) {
          st.pvx = (st.pvx / speed) * clamped;
          st.pvz = (st.pvz / speed) * clamped;
        }

        if (st.hitCooldown <= 0) {
          st.hitCooldown = 0.1;
          sfx.click();
          if (isPlayer) {
            triggerHaptic('light');
            st.rally += 1;
            setRally(st.rally);
          }
        }
      }
    };

    const onGoal = (playerScored: boolean) => {
      const st = stateRef.current;
      st.goalFreezeTimer = 0.95;
      st.pvx = 0;
      st.pvz = 0;

      if (playerScored) {
        const rallyBonus = st.rally >= 3 ? 20 : 0;
        const gained = 120 + rallyBonus;
        st.pGoals += 1;
        st.score += gained;
        setPGoals(st.pGoals);
        setScore(st.score);
        onLiveScore?.(st.score);
        sfx.score();
        triggerHaptic('medium');

        if (st.pGoals >= SET_WIN_GOALS) {
          st.score += 200;
          st.set += 1;
          st.pGoals = 0;
          st.aGoals = 0;
          setScore(st.score);
          setSetNo(st.set);
          setPGoals(0);
          setAGoals(0);
          onLiveScore?.(st.score);
          setBanner(`🏆 THẮNG SET! +200đ → Set ${st.set}`);
          st.bannerTimer = 1.4;
          if (!inRoom) {
            onSaveCheckpoint?.(
              { score: st.score, set: st.set },
              `Set ${st.set} • ${st.score} đ`,
              { score: st.score }
            );
          }
        } else {
          setBanner(rallyBonus > 0 ? `🔥 VÀO! +${gained}đ (Rally x${st.rally})` : `🏒 VÀO! +${gained}đ`);
          st.bannerTimer = 1.1;
        }
      } else {
        st.aGoals += 1;
        setAGoals(st.aGoals);
        sfx.lose();
        triggerHaptic('medium');
        if (st.aGoals >= SET_WIN_GOALS) {
          if (inRoom) {
            st.pGoals = 0;
            st.aGoals = 0;
            setPGoals(0);
            setAGoals(0);
            setBanner('🔄 Bàn thua Set! Reset nhanh đua điểm!');
            st.bannerTimer = 1.1;
          } else {
            st.phase = 'over';
            setPhase('over');
            setBanner('💥 Đối thủ thắng Set! Kết thúc trận.');
            onSaveCheckpoint?.(null, '');
            onSubmitScore?.(st.score);
          }
        } else {
          setBanner('💥 Đối thủ ghi bàn!');
          st.bannerTimer = 1.0;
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
        if (st.hitCooldown > 0) st.hitCooldown -= dt;

        if (st.goalFreezeTimer > 0) {
          st.goalFreezeTimer -= dt;
          if (st.goalFreezeTimer <= 0) {
            resetPositions(st.pz < 0);
          }
        } else {
          // Player mallet movement
          const prevMx = st.mx;
          const prevMz = st.mz;
          if (st.targetX !== null && st.targetZ !== null) {
            const lerp = Math.min(1, dt * 16);
            st.mx += (st.targetX - st.mx) * lerp;
            st.mz += (st.targetZ - st.mz) * lerp;
          } else {
            const kbSpeed = 8.4;
            if (st.keys.left) st.mx -= kbSpeed * dt;
            if (st.keys.right) st.mx += kbSpeed * dt;
            if (st.keys.up) st.mz -= kbSpeed * dt;
            if (st.keys.down) st.mz += kbSpeed * dt;
          }
          st.mx = Math.max(-HALF_W + R_MALLET, Math.min(HALF_W - R_MALLET, st.mx));
          st.mz = Math.max(R_MALLET + 0.15, Math.min(HALF_L - R_MALLET - 0.1, st.mz));
          st.mvx = (st.mx - prevMx) / Math.max(0.001, dt);
          st.mvz = (st.mz - prevMz) / Math.max(0.001, dt);

          // AI mallet movement
          const prevAx = st.ax;
          const prevAz = st.az;
          const aiSpeed = Math.min(9.5, 4.4 + (st.set - 1) * 0.55);
          const aiGoalX = st.pz < 0.8 ? st.px : st.px * 0.55;
          let aiGoalZ = -4.05;
          if (st.pz < -0.25 && st.pvz < 2.2) {
            aiGoalZ = Math.min(-0.85, st.pz - 0.12);
          }
          const adx = aiGoalX - st.ax;
          const adz = aiGoalZ - st.az;
          const aDist = Math.hypot(adx, adz);
          if (aDist > 0.04) {
            const step = Math.min(aDist, aiSpeed * dt);
            st.ax += (adx / aDist) * step;
            st.az += (adz / aDist) * step;
          }
          st.ax = Math.max(-HALF_W + R_MALLET, Math.min(HALF_W - R_MALLET, st.ax));
          st.az = Math.max(-HALF_L + R_MALLET + 0.1, Math.min(-R_MALLET - 0.2, st.az));
          st.avx = (st.ax - prevAx) / Math.max(0.001, dt);
          st.avz = (st.az - prevAz) / Math.max(0.001, dt);

          // 2 sub-steps for crisp collision without tunneling
          const subDt = dt / 2;
          for (let s = 0; s < 2; s++) {
            st.px += st.pvx * subDt;
            st.pz += st.pvz * subDt;

            // Slight ice drag
            const drag = Math.pow(0.965, subDt * 60);
            st.pvx *= drag;
            st.pvz *= drag;

            // Anti-stall gentle nudge
            const spd = Math.hypot(st.pvx, st.pvz);
            if (spd < 0.85 && Math.abs(st.pz) > 3.6) {
              st.pvz += st.pz < 0 ? 1.8 : -1.8;
              st.pvx += (st.px < 0 ? 1 : -1) * 0.9;
            }

            // Side walls
            if (st.px < -HALF_W + R_PUCK) {
              st.px = -HALF_W + R_PUCK;
              st.pvx = Math.abs(st.pvx) * 0.92;
            } else if (st.px > HALF_W - R_PUCK) {
              st.px = HALF_W - R_PUCK;
              st.pvx = -Math.abs(st.pvx) * 0.92;
            }

            // End walls or Goals
            const inGoalMouth = Math.abs(st.px) < GOAL_HALF_W - R_PUCK * 0.25;
            if (st.pz < -HALF_L + R_PUCK) {
              if (inGoalMouth) {
                onGoal(true);
                break;
              }
              st.pz = -HALF_L + R_PUCK;
              st.pvz = Math.abs(st.pvz) * 0.92;
            } else if (st.pz > HALF_L - R_PUCK) {
              if (inGoalMouth) {
                onGoal(false);
                break;
              }
              st.pz = HALF_L - R_PUCK;
              st.pvz = -Math.abs(st.pvz) * 0.92;
            }

            resolveMalletHit(st.mx, st.mz, st.mvx, st.mvz, true);
            resolveMalletHit(st.ax, st.az, st.avx, st.avz, false);
          }
        }
      } else if (st.phase === 'ready') {
        // Gentle idle preview orbit motion of puck halo
        puckHalo.scale.setScalar(1 + Math.sin(st.clock * 4) * 0.14);
      }

      if (st.phase === 'playing') {
        puckHalo.scale.setScalar(1 + Math.min(0.45, Math.hypot(st.pvx, st.pvz) * 0.03));
      }
      syncMeshes();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposeRendererSafely(renderer);
    };
  }, [inRoom]);

  const hasSaved = !inRoom && Boolean(savedCheckpoint && (initScore > 0 || initSet > 1));

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#070b18] select-none">
      {/* HUD */}
      <div className="px-3 py-2 bg-slate-950/90 border-b border-cyan-500/30 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="px-2 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-black">
            🔵 {pGoals}
          </span>
          <span className="text-slate-400 font-black">-</span>
          <span className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 font-black">
            🔴 {aGoals}
          </span>
          <span className="px-2 py-1 rounded-lg bg-slate-900 border border-slate-700 text-amber-300 font-black">
            Set {setNo}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {rally >= 2 && phase === 'playing' && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black text-[10px]">
              x{rally}
            </span>
          )}
          <span className="font-black text-cyan-300 flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-400" /> {score} đ
          </span>
          {phase === 'playing' || phase === 'paused' ? (
            <button
              type="button"
              onClick={togglePause}
              aria-label={phase === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}
              className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-200"
            >
              {phase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          ) : null}
        </div>
      </div>

      {/* 3D Canvas */}
      <div className={`relative flex-1 w-full overflow-hidden bg-[#070b18] ${inRoom ? 'min-h-[220px]' : 'min-h-[300px]'}`}>
        <div ref={mountRef} className="w-full h-full bg-[#070b18]" />

        {banner && phase === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/50 text-cyan-200 font-black text-xs whitespace-nowrap shadow-xl">
            {banner}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 bg-slate-950/38 backdrop-blur-[1px] flex flex-col items-center justify-center p-5 text-center gap-3">
            <div className="text-4xl drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">🏒</div>
            <h3 className="text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">Khúc Côn Cầu Neon 3D</h3>
            <p className="text-xs text-slate-100 max-w-xs leading-relaxed drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
              Kéo tay cầm xanh hoặc dùng phím mũi tên / nút điều khiển để đánh đĩa vào gôn đỏ! Ghi 5 bàn thắng Set (+200đ)!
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
                  Tiếp tục Set {initSet}
                </button>
              )}
            </div>
            <div className="text-[11px] text-slate-400">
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
            <h3 className="text-xl font-black text-white">KẾT THÚC TRẬN ĐẤU</h3>
            <div className="text-2xl font-black text-cyan-300">{score} đ</div>
            <div className="text-xs text-slate-300">Đạt tới Set {setNo}</div>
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

      {/* Compact Mobile Nudge Controls */}
      <div className={`px-3 bg-slate-950/95 border-t border-slate-800 flex items-center justify-center gap-2 ${inRoom ? 'py-1.5' : 'py-2'}`}>
        <button
          type="button"
          aria-label="Di chuyển trái"
          onClick={() => nudge(-0.75, 0)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Di chuyển lên"
          onClick={() => nudge(0, -0.75)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Di chuyển xuống"
          onClick={() => nudge(0, 0.75)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Di chuyển phải"
          onClick={() => nudge(0.75, 0)}
          className="touch-btn p-2.5 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 active:scale-90"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
