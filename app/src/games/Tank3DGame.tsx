import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { disposeRendererSafely, get3DPixelRatio } from '../lib/theme';

interface Tank3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const ARENA = 12;
const HALF = ARENA / 2;
const TANK_R = 0.56;
const PILLARS = [
  { x: -2.8, z: -2.6, w: 1.5, d: 1.5 },
  { x: 2.8, z: -2.6, w: 1.5, d: 1.5 },
  { x: -2.8, z: 2.6, w: 1.5, d: 1.5 },
  { x: 2.8, z: 2.6, w: 1.5, d: 1.5 },
];

interface EnemyTank {
  x: number;
  z: number;
  dirAngle: number;
  turnTimer: number;
  fireTimer: number;
  mesh: THREE.Group;
}

interface Bullet {
  x: number;
  z: number;
  vx: number;
  vz: number;
  fromPlayer: boolean;
  life: number;
  mesh: THREE.Mesh;
}

interface Pickup {
  x: number;
  z: number;
  kind: 'star' | 'heal';
  mesh: THREE.Mesh;
}

function hitsPillar(x: number, z: number, r: number): boolean {
  for (const p of PILLARS) {
    const hw = p.w / 2;
    const hd = p.d / 2;
    const cx = Math.max(p.x - hw, Math.min(x, p.x + hw));
    const cz = Math.max(p.z - hd, Math.min(z, p.z + hd));
    const dx = x - cx;
    const dz = z - cz;
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}

export const Tank3DGame: React.FC<Tank3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const initScore = !inRoom && typeof savedCheckpoint?.score === 'number' ? savedCheckpoint.score : 0;
  const initWave =
    !inRoom && typeof savedCheckpoint?.wave === 'number' ? Math.max(1, savedCheckpoint.wave) : 1;
  const initLives =
    !inRoom && typeof savedCheckpoint?.lives === 'number'
      ? Math.max(1, Math.min(3, savedCheckpoint.lives))
      : 3;

  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'over'>(
    inRoom ? 'playing' : 'ready'
  );
  const [score, setScore] = useState(initScore);
  const [wave, setWave] = useState(initWave);
  const [lives, setLives] = useState(initLives);
  const [enemiesLeft, setEnemiesLeft] = useState(2);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    phase: (inRoom ? 'playing' : 'ready') as 'ready' | 'playing' | 'paused' | 'over',
    score: initScore,
    wave: initWave,
    lives: initLives,
    px: 0,
    pz: 4.5,
    hullAngle: 0,
    aimAngle: 0,
    moveX: 0,
    moveZ: 0,
    fireCooldown: 0,
    invuln: 0,
    waveClearTimer: 0,
    bannerTimer: 0,
  });

  const keysRef = useRef({ u: false, d: false, l: false, r: false });
  const btnDirRef = useRef({ x: 0, z: 0 });
  const startWaveRef = useRef<(w: number) => void>(() => {});
  const firePlayerRef = useRef<(targetX?: number, targetZ?: number) => void>(() => {});
  const renderOnceRef = useRef<() => void>(() => {});

  const showBanner = (msg: string, dur = 1.2) => {
    setBanner(msg);
    stateRef.current.bannerTimer = dur;
  };

  const startFresh = (resume = false) => {
    sfx.click();
    triggerHaptic('light');
    const st = stateRef.current;
    st.score = resume ? initScore : 0;
    st.wave = resume ? initWave : 1;
    st.lives = resume ? initLives : 3;
    st.px = 0;
    st.pz = 4.5;
    st.hullAngle = 0;
    st.aimAngle = 0;
    st.fireCooldown = 0;
    st.invuln = 1.6;
    st.waveClearTimer = 0;
    st.phase = 'playing';
    setScore(st.score);
    setWave(st.wave);
    setLives(st.lives);
    setPhase('playing');
    setBanner(resume ? `☁️ Tiếp tục Đợt ${st.wave}` : `🛡️ Đợt ${st.wave} bắt đầu!`);
    st.bannerTimer = 1.1;
    if (!resume) onSaveCheckpoint?.(null, '');
    startWaveRef.current(st.wave);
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
      btnDirRef.current = { x: 0, z: 0 };
      setPhase('paused');
      onSaveCheckpoint?.(
        { score: st.score, wave: st.wave, lives: st.lives },
        `Đợt ${st.wave} • ${st.score} đ`,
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
    scene.fog = new THREE.FogExp2(0x060a16, 0.018);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 90);
    const fitCamera = () => {
      const aspect = Math.max(0.4, camera.aspect || 0.55);
      const halfVFov = (46 * Math.PI) / 360;
      const distW = ((ARENA + 1.4) * 0.58) / (Math.tan(halfVFov) * aspect);
      const distH = ((ARENA + 1.4) * 0.58) / Math.tan(halfVFov);
      const dist = Math.max(13.5, Math.min(28.0, Math.max(distW, distH)));
      camera.position.set(0, dist * 0.88, dist * 0.54);
      camera.lookAt(0, 0, 0.2);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(6, 18, 10);
    scene.add(dir);

    // Arena floor & grid
    const floorGeo = new THREE.BoxGeometry(ARENA, 0.3, ARENA);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0b1224,
      roughness: 0.72,
      metalness: 0.28,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.15;
    scene.add(floor);

    const grid = new THREE.GridHelper(ARENA, 12, 0x1e293b, 0x111827);
    grid.position.y = 0.01;
    scene.add(grid);

    // Walls
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.42,
      roughness: 0.3,
    });
    const hWallGeo = new THREE.BoxGeometry(ARENA + 0.5, 0.7, 0.35);
    const vWallGeo = new THREE.BoxGeometry(0.35, 0.7, ARENA + 0.5);
    const wN = new THREE.Mesh(hWallGeo, wallMat);
    wN.position.set(0, 0.35, -HALF - 0.15);
    const wS = new THREE.Mesh(hWallGeo, wallMat);
    wS.position.set(0, 0.35, HALF + 0.15);
    const wW = new THREE.Mesh(vWallGeo, wallMat);
    wW.position.set(-HALF - 0.15, 0.35, 0);
    const wE = new THREE.Mesh(vWallGeo, wallMat);
    wE.position.set(HALF + 0.15, 0.35, 0);
    scene.add(wN, wS, wW, wE);

    // Tactical cover pillars
    const pilGeo = new THREE.BoxGeometry(1.5, 1.0, 1.5);
    const pilMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      emissive: 0x6366f1,
      emissiveIntensity: 0.28,
      metalness: 0.45,
      roughness: 0.35,
    });
    PILLARS.forEach((p) => {
      const m = new THREE.Mesh(pilGeo, pilMat);
      m.position.set(p.x, 0.5, p.z);
      scene.add(m);
    });

    // Shared tank geometry
    const hullGeo = new THREE.BoxGeometry(0.92, 0.42, 1.08);
    const turretGeo = new THREE.BoxGeometry(0.56, 0.32, 0.56);
    const barrelGeo = new THREE.BoxGeometry(0.16, 0.16, 0.78);
    const bulletGeo = new THREE.SphereGeometry(0.19, 10, 10);
    const starGeo = new THREE.OctahedronGeometry(0.32, 0);
    const healGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);

    const pHullMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x00f0ff,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const pTurretMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
    });
    const eHullMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.5,
    });
    const eTurretMat = new THREE.MeshStandardMaterial({
      color: 0xfecdd3,
      emissive: 0xfb7185,
      emissiveIntensity: 0.4,
    });
    const pBulletMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const eBulletMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const starMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.9 });
    const healMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.85 });

    // Build player tank
    const playerGroup = new THREE.Group();
    const pHull = new THREE.Mesh(hullGeo, pHullMat);
    pHull.position.y = 0.24;
    playerGroup.add(pHull);
    const playerTurret = new THREE.Group();
    playerTurret.position.y = 0.56;
    const pTur = new THREE.Mesh(turretGeo, pTurretMat);
    const pBar = new THREE.Mesh(barrelGeo, pTurretMat);
    pBar.position.set(0, 0, -0.5);
    playerTurret.add(pTur, pBar);
    playerGroup.add(playerTurret);
    playerGroup.position.set(0, 0, 4.5);
    scene.add(playerGroup);

    const enemies: EnemyTank[] = [];
    const bullets: Bullet[] = [];
    const pickups: Pickup[] = [];

    const clearDynamic = () => {
      while (enemies.length > 0) scene.remove(enemies.pop()!.mesh);
      while (bullets.length > 0) scene.remove(bullets.pop()!.mesh);
      while (pickups.length > 0) scene.remove(pickups.pop()!.mesh);
    };

    const spawnWave = (waveNum: number) => {
      clearDynamic();
      const count = Math.min(5, 1 + waveNum);
      const spawnPts = [
        [-4.6, -4.6],
        [4.6, -4.6],
        [0, -4.8],
        [-4.8, 0],
        [4.8, 0],
      ];
      for (let i = 0; i < count; i++) {
        const [sx, sz] = spawnPts[i % spawnPts.length];
        const g = new THREE.Group();
        const eh = new THREE.Mesh(hullGeo, eHullMat);
        eh.position.y = 0.24;
        const et = new THREE.Mesh(turretGeo, eTurretMat);
        et.position.y = 0.56;
        const eb = new THREE.Mesh(barrelGeo, eTurretMat);
        eb.position.set(0, 0.56, -0.5);
        g.add(eh, et, eb);
        g.position.set(sx, 0, sz);
        scene.add(g);
        enemies.push({
          x: sx,
          z: sz,
          dirAngle: Math.PI,
          turnTimer: 1.0 + Math.random() * 1.4,
          fireTimer: 2.4 + Math.random() * 1.6,
          mesh: g,
        });
      }
      setEnemiesLeft(enemies.length);
    };
    startWaveRef.current = spawnWave;
    spawnWave(initWave);

    const fireBullet = (x: number, z: number, angle: number, fromPlayer: boolean) => {
      const speed = fromPlayer ? 12.2 : 6.4;
      const vx = -Math.sin(angle) * speed;
      const vz = -Math.cos(angle) * speed;
      const m = new THREE.Mesh(bulletGeo, fromPlayer ? pBulletMat : eBulletMat);
      m.position.set(x - Math.sin(angle) * 0.72, 0.52, z - Math.cos(angle) * 0.72);
      scene.add(m);
      bullets.push({ x: m.position.x, z: m.position.z, vx, vz, fromPlayer, life: 2.2, mesh: m });
    };

    const firePlayer = (targetX?: number, targetZ?: number) => {
      const st = stateRef.current;
      if (st.phase !== 'playing' || st.fireCooldown > 0) return;
      if (targetX !== undefined && targetZ !== undefined) {
        st.aimAngle = Math.atan2(-(targetX - st.px), -(targetZ - st.pz));
      } else if (enemies.length > 0) {
        // Gentle auto-aim toward closest enemy tank
        let nearest = enemies[0];
        let bestD = Infinity;
        for (const e of enemies) {
          const d = Math.hypot(e.x - st.px, e.z - st.pz);
          if (d < bestD) {
            bestD = d;
            nearest = e;
          }
        }
        st.aimAngle = Math.atan2(-(nearest.x - st.px), -(nearest.z - st.pz));
      }
      st.fireCooldown = 0.28;
      fireBullet(st.px, st.pz, st.aimAngle, true);
      sfx.shoot();
      triggerHaptic('light');
    };
    firePlayerRef.current = firePlayer;

    // Direct raycast click on arena floor to aim & shoot
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();
    const onCanvasPointer = (e: PointerEvent) => {
      if (stateRef.current.phase !== 'playing') return;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (raycaster.ray.intersectPlane(groundPlane, hitPt)) {
        firePlayer(hitPt.x, hitPt.z);
      }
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

      if (st.phase === 'playing') {
        if (st.bannerTimer > 0) {
          st.bannerTimer -= dt;
          if (st.bannerTimer <= 0) setBanner(null);
        }
        if (st.fireCooldown > 0) st.fireCooldown = Math.max(0, st.fireCooldown - dt);
        if (st.invuln > 0) {
          st.invuln = Math.max(0, st.invuln - dt);
          playerGroup.visible = Math.floor(st.invuln * 14) % 2 === 0;
        } else {
          playerGroup.visible = true;
        }

        // Player movement
        const ix =
          btnDirRef.current.x !== 0
            ? btnDirRef.current.x
            : (keysRef.current.r ? 1 : 0) - (keysRef.current.l ? 1 : 0);
        const iz =
          btnDirRef.current.z !== 0
            ? btnDirRef.current.z
            : (keysRef.current.d ? 1 : 0) - (keysRef.current.u ? 1 : 0);

        if (ix !== 0 || iz !== 0) {
          const len = Math.hypot(ix, iz) || 1;
          const speed = 4.5;
          const nx = Math.max(-HALF + TANK_R, Math.min(HALF - TANK_R, st.px + (ix / len) * speed * dt));
          const nz = Math.max(-HALF + TANK_R, Math.min(HALF - TANK_R, st.pz + (iz / len) * speed * dt));
          if (!hitsPillar(nx, st.pz, TANK_R)) st.px = nx;
          if (!hitsPillar(st.px, nz, TANK_R)) st.pz = nz;
          st.hullAngle = Math.atan2(-ix, -iz);
          if (enemies.length === 0) st.aimAngle = st.hullAngle;
        }
        playerGroup.position.set(st.px, 0, st.pz);
        pHull.rotation.y = st.hullAngle;
        playerTurret.rotation.y = st.aimAngle;

        // Wave clear delay
        if (st.waveClearTimer > 0) {
          st.waveClearTimer -= dt;
          if (st.waveClearTimer <= 0) {
            st.wave += 1;
            setWave(st.wave);
            spawnWave(st.wave);
            if (!inRoom) {
              onSaveCheckpoint?.(
                { score: st.score, wave: st.wave, lives: st.lives },
                `Đợt ${st.wave} • ${st.score} đ`,
                { score: st.score }
              );
            }
          }
        }

        // Enemies patrol & fire
        for (const e of enemies) {
          e.turnTimer -= dt;
          if (e.turnTimer <= 0) {
            e.turnTimer = 1.2 + Math.random() * 1.6;
            e.dirAngle = Math.atan2(-(st.px - e.x), -(st.pz - e.z)) + (Math.random() - 0.5) * 0.9;
          }
          const espeed = 1.85 + Math.min(1.2, st.wave * 0.18);
          const nx = e.x - Math.sin(e.dirAngle) * espeed * dt;
          const nz = e.z - Math.cos(e.dirAngle) * espeed * dt;
          if (
            nx > -HALF + TANK_R &&
            nx < HALF - TANK_R &&
            nz > -HALF + TANK_R &&
            nz < HALF - TANK_R &&
            !hitsPillar(nx, nz, TANK_R)
          ) {
            e.x = nx;
            e.z = nz;
          } else {
            e.dirAngle += Math.PI * 0.65;
          }
          e.mesh.position.set(e.x, 0, e.z);
          e.mesh.rotation.y = e.dirAngle;

          e.fireTimer -= dt;
          if (e.fireTimer <= 0) {
            e.fireTimer = Math.max(1.3, 2.7 - st.wave * 0.15) + Math.random() * 1.1;
            const aim = Math.atan2(-(st.px - e.x), -(st.pz - e.z));
            fireBullet(e.x, e.z, aim, false);
          }
        }

        // Bullets update
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.life -= dt;
          b.x += b.vx * dt;
          b.z += b.vz * dt;
          b.mesh.position.set(b.x, 0.52, b.z);

          if (b.life <= 0 || Math.abs(b.x) > HALF || Math.abs(b.z) > HALF || hitsPillar(b.x, b.z, 0.18)) {
            scene.remove(b.mesh);
            bullets.splice(i, 1);
            continue;
          }

          if (b.fromPlayer) {
            let hit = false;
            for (let j = enemies.length - 1; j >= 0; j--) {
              const e = enemies[j];
              if (Math.hypot(b.x - e.x, b.z - e.z) < 0.72) {
                hit = true;
                scene.remove(e.mesh);
                enemies.splice(j, 1);
                setEnemiesLeft(enemies.length);
                st.score += 40;
                setScore(st.score);
                onLiveScore?.(st.score);
                sfx.explode();
                triggerHaptic('medium');

                if (Math.random() < 0.35) {
                  const kind = Math.random() < 0.6 ? 'star' : 'heal';
                  const pm = new THREE.Mesh(kind === 'star' ? starGeo : healGeo, kind === 'star' ? starMat : healMat);
                  pm.position.set(e.x, 0.4, e.z);
                  scene.add(pm);
                  pickups.push({ x: e.x, z: e.z, kind, mesh: pm });
                }

                if (enemies.length === 0 && st.waveClearTimer === 0) {
                  st.score += 120;
                  setScore(st.score);
                  onLiveScore?.(st.score);
                  st.waveClearTimer = 1.0;
                  showBanner(`🎉 Sạch Đợt ${st.wave}! +120đ`, 1.2);
                  sfx.win();
                }
                break;
              }
            }
            if (hit) {
              scene.remove(b.mesh);
              bullets.splice(i, 1);
            }
          } else if (st.invuln <= 0 && Math.hypot(b.x - st.px, b.z - st.pz) < 0.62) {
            scene.remove(b.mesh);
            bullets.splice(i, 1);
            st.lives = Math.max(0, st.lives - 1);
            st.invuln = 1.1;
            setLives(st.lives);
            triggerHaptic('medium');
            sfx.lose();
            if (st.lives <= 0) {
              if (inRoom) {
                st.lives = 3;
                setLives(3);
                showBanner('🔄 Hồi sinh!', 1.0);
              } else {
                st.phase = 'over';
                setPhase('over');
                onSaveCheckpoint?.(null, '', { score: st.score });
                onSubmitScore?.(st.score);
              }
            } else {
              showBanner(`Trúng đạn! Còn ${st.lives} tim`, 0.9);
            }
          }
        }

        // Pickups
        for (let i = pickups.length - 1; i >= 0; i--) {
          const p = pickups[i];
          p.mesh.rotation.y += dt * 3;
          if (Math.hypot(p.x - st.px, p.z - st.pz) < 0.85) {
            scene.remove(p.mesh);
            pickups.splice(i, 1);
            if (p.kind === 'star') {
              st.score += 50;
              setScore(st.score);
              onLiveScore?.(st.score);
              showBanner('⭐ +50đ!', 0.8);
            } else {
              st.lives = Math.min(3, st.lives + 1);
              setLives(st.lives);
              showBanner('💚 +1 Tim!', 0.8);
            }
            sfx.eat();
          }
        }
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
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onCanvasPointer);
      clearDynamic();
      floorGeo.dispose();
      floorMat.dispose();
      wallMat.dispose();
      hWallGeo.dispose();
      vWallGeo.dispose();
      pilGeo.dispose();
      pilMat.dispose();
      hullGeo.dispose();
      turretGeo.dispose();
      barrelGeo.dispose();
      bulletGeo.dispose();
      starGeo.dispose();
      healGeo.dispose();
      pHullMat.dispose();
      pTurretMat.dispose();
      eHullMat.dispose();
      eTurretMat.dispose();
      pBulletMat.dispose();
      eBulletMat.dispose();
      starMat.dispose();
      healMat.dispose();
      disposeRendererSafely(renderer);
    };
  }, []);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.u = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.d = true;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.l = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.r = true;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        firePlayerRef.current();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.u = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.d = false;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.l = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.r = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  const setDir = (x: number, z: number) => {
    btnDirRef.current = { x, z };
  };

  return (
    <div
      className="relative w-full h-full flex flex-col select-none overflow-hidden"
      style={{ backgroundColor: '#060a16' }}
    >
      {/* HUD */}
      <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 z-10">
        <div className="flex items-center gap-1.5">
          <div className="px-2.5 py-1 rounded-xl bg-slate-900/90 border border-cyan-400/35 text-xs font-black text-cyan-300">
            {score} đ
          </div>
          <div className="px-2 py-1 rounded-xl bg-slate-900/90 border border-rose-400/35 text-xs font-bold text-rose-200">
            Đợt {wave} • {enemiesLeft} địch
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 px-2 py-1 rounded-xl bg-slate-900/90 border border-rose-500/35">
            {Array.from({ length: 3 }).map((_, i) => (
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

      {/* 3D Arena */}
      <div ref={mountRef} className="flex-1 min-h-0 relative touch-none" />

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-full bg-rose-500/95 text-white font-black text-xs shadow-lg whitespace-nowrap">
          {banner}
        </div>
      )}

      {/* Controls */}
      <div className="px-3 pb-3 pt-2 bg-slate-950/90 border-t border-slate-800/80 flex items-center justify-between gap-2 relative z-10">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Đi trái"
            onPointerDown={() => setDir(-1, 0)}
            onPointerUp={() => setDir(0, 0)}
            onPointerLeave={() => setDir(0, 0)}
            onPointerCancel={() => setDir(0, 0)}
            className="touch-btn w-11 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              aria-label="Đi lên"
              onPointerDown={() => setDir(0, -1)}
              onPointerUp={() => setDir(0, 0)}
              onPointerLeave={() => setDir(0, 0)}
              onPointerCancel={() => setDir(0, 0)}
              className="touch-btn w-11 h-10 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Đi xuống"
              onPointerDown={() => setDir(0, 1)}
              onPointerUp={() => setDir(0, 0)}
              onPointerLeave={() => setDir(0, 0)}
              onPointerCancel={() => setDir(0, 0)}
              className="touch-btn w-11 h-10 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            aria-label="Đi phải"
            onPointerDown={() => setDir(1, 0)}
            onPointerUp={() => setDir(0, 0)}
            onPointerLeave={() => setDir(0, 0)}
            onPointerCancel={() => setDir(0, 0)}
            className="touch-btn w-11 h-11 rounded-xl bg-slate-900 border border-cyan-500/35 text-cyan-200 flex items-center justify-center"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => firePlayerRef.current()}
          className="touch-btn flex-1 max-w-[155px] h-14 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 text-white font-black text-sm flex items-center justify-center gap-1.5 shadow-lg active:scale-95"
        >
          <Crosshair className="w-5 h-5" /> 🔥 BẮN!
        </button>
      </div>

      {/* Ready Overlay */}
      {phase === 'ready' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <div className="text-5xl">🛡️</div>
          <h2 className="text-2xl font-black text-white">Đấu Trường Xe Tăng 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
            Di chuyển né đạn sau 4 trụ chắn & nhấn <b>BẮN!</b> (hoặc chạm thẳng lên sân đấu 3D) để hạ xe tăng đỏ qua từng đợt!
          </p>
          <button
            type="button"
            onClick={() => startFresh(Boolean(savedCheckpoint && initScore > 0))}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-rose-500 text-white font-black text-sm shadow-xl"
          >
            {savedCheckpoint && initScore > 0
              ? `TIẾP TỤC ĐỢT ${initWave} (${initScore} đ)`
              : 'RA TRẬN NGAY'}
          </button>
          {savedCheckpoint && initScore > 0 && (
            <button
              type="button"
              onClick={() => startFresh(false)}
              className="text-xs font-bold text-slate-400 underline"
            >
              Chơi lại từ Đợt 1
            </button>
          )}
        </div>
      )}

      {/* Paused Overlay */}
      {phase === 'paused' && (
        <div className="absolute inset-0 z-30 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center gap-3">
          <h3 className="text-xl font-black text-white">⏸ Tạm dừng</h3>
          <p className="text-xs text-cyan-300 font-bold">
            Đã tự lưu: Đợt {wave} • {score} đ
          </p>
          <button
            type="button"
            onClick={togglePause}
            className="touch-btn px-7 py-3 rounded-2xl bg-cyan-400 text-slate-950 font-black text-sm"
          >
            Tiếp tục chiến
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
          <h3 className="text-xl font-black text-white">Xe tăng đã hỏng!</h3>
          <div className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Vượt tới Đợt {wave}
          </div>
          <div className="text-3xl font-black text-cyan-300">{score} đ</div>
          <button
            type="button"
            onClick={() => startFresh(false)}
            className="touch-btn mt-1 px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-rose-500 text-white font-black text-sm"
          >
            Chơi lại
          </button>
        </div>
      )}
    </div>
  );
};
