import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronLeft, ChevronRight, Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Bowling3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const TOTAL_FRAMES = 10;
const LANE_HALF_W = 2.25;
const PIN_SLOTS: [number, number][] = [
  [0, -5.4],
  [-0.58, -6.25],
  [0.58, -6.25],
  [-1.16, -7.1],
  [0, -7.1],
  [1.16, -7.1],
  [-1.74, -7.95],
  [-0.58, -7.95],
  [0.58, -7.95],
  [1.74, -7.95],
];

interface PinEntity {
  group: THREE.Group;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  rotX: number;
  rotZ: number;
  vRotX: number;
  vRotZ: number;
  standing: boolean;
  knockedThisRoll: boolean;
  removed: boolean;
}

export const Bowling3DGame: React.FC<Bowling3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hasSaved = Boolean(
    !inRoom &&
      savedCheckpoint &&
      Number(savedCheckpoint.frame || 1) <= TOTAL_FRAMES &&
      Number(savedCheckpoint.score || 0) > 0
  );

  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score) : 0));
  const [frame, setFrame] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.frame || 1) : 1));
  const [rollInFrame, setRollInFrame] = useState<number>(1);
  const [pinsLeft, setPinsLeft] = useState<number>(10);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [powerPct, setPowerPct] = useState(85);
  const [banner, setBanner] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    frame: hasSaved ? Number(savedCheckpoint.frame || 1) : 1,
    rollInFrame: 1,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
    rolling: false,
    settling: false,
    settleTimer: 0,
    aimX: 0,
    powerVal: 0.85,
    powerDir: 1,
    ballX: 0,
    ballZ: 4.5,
    ballVx: 0,
    ballVz: 0,
  });

  const throwFnRef = useRef<() => void>(() => {});
  const aimDeltaRef = useRef<(dx: number) => void>(() => {});
  const resetFnRef = useRef<() => void>(() => {});

  const startOrResume = () => {
    sfx.click();
    stateRef.current.started = true;
    stateRef.current.paused = false;
    setStarted(true);
    setPaused(false);
  };

  const togglePause = () => {
    const st = stateRef.current;
    if (!st.started || st.over || inRoom) return;
    sfx.click();
    const next = !st.paused;
    st.paused = next;
    setPaused(next);
    if (next) {
      onSaveCheckpoint?.(
        { score: st.score, frame: st.frame },
        `Bowling • Lượt ${st.frame}/${TOTAL_FRAMES} • ${st.score} đ`,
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
    const h = container.clientHeight || 520;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x060a18, 0.028);

    const camera = new THREE.PerspectiveCamera(48, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.72);
      const halfSpan = LANE_HALF_W + 1.0;
      const dist = halfSpan / (Math.tan((48 * Math.PI) / 360) * aspect);
      const z = Math.max(8.4, Math.min(12.2, dist + 2.4));
      camera.position.set(0, 3.6 + (aspect < 0.65 ? 0.6 : 0), z);
      camera.lookAt(0, 0.4, -3.6);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(4, 12, 8);
    scene.add(keyLight);
    const pinSpot = new THREE.PointLight(0x00f0ff, 14, 22);
    pinSpot.position.set(0, 4.2, -5.8);
    scene.add(pinSpot);
    const backGlow = new THREE.PointLight(0xa855f7, 12, 18);
    backGlow.position.set(0, 3.2, -9.2);
    scene.add(backGlow);

    // Bowling lane deck
    const laneGeo = new THREE.BoxGeometry(LANE_HALF_W * 2, 0.3, 17);
    const laneMat = new THREE.MeshStandardMaterial({
      color: 0x161f3d,
      metalness: 0.35,
      roughness: 0.28,
    });
    const lane = new THREE.Mesh(laneGeo, laneMat);
    lane.position.set(0, -0.15, -1.5);
    scene.add(lane);

    // Glowing side gutters
    const railGeo = new THREE.BoxGeometry(0.18, 0.36, 17.2);
    const railMatL = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00d9ff,
      emissiveIntensity: 0.9,
    });
    const railMatR = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 0.9,
    });
    const leftRail = new THREE.Mesh(railGeo, railMatL);
    leftRail.position.set(-LANE_HALF_W - 0.14, 0.04, -1.5);
    const rightRail = new THREE.Mesh(railGeo, railMatR);
    rightRail.position.set(LANE_HALF_W + 0.14, 0.04, -1.5);
    scene.add(leftRail, rightRail);

    // Lane center guide stripes
    const stripeGeo = new THREE.BoxGeometry(0.06, 0.02, 11.5);
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.38 });
    [-0.9, 0, 0.9].forEach((sx) => {
      const s = new THREE.Mesh(stripeGeo, stripeMat);
      s.position.set(sx, 0.01, -0.5);
      scene.add(s);
    });

    // Back neon arch
    const archGeo = new THREE.BoxGeometry(LANE_HALF_W * 2 + 0.8, 0.28, 0.35);
    const archMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.7 });
    const archTop = new THREE.Mesh(archGeo, archMat);
    archTop.position.set(0, 3.0, -9.4);
    scene.add(archTop);

    const wallGeo = new THREE.BoxGeometry(LANE_HALF_W * 2 + 0.8, 3.2, 0.3);
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x0b1124, roughness: 0.8 });
    const backWall = new THREE.Mesh(wallGeo, wallMat);
    backWall.position.set(0, 1.5, -9.6);
    scene.add(backWall);

    // Aim guide line
    const aimGeo = new THREE.ConeGeometry(0.24, 1.8, 4);
    const aimMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85 });
    const aimArrow = new THREE.Mesh(aimGeo, aimMat);
    aimArrow.rotation.x = -Math.PI / 2;
    aimArrow.position.set(0, 0.16, 2.3);
    scene.add(aimArrow);

    // Bowling ball
    const ballGeo = new THREE.SphereGeometry(0.46, 24, 24);
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      metalness: 0.6,
      roughness: 0.18,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.position.set(0, 0.46, 4.5);
    scene.add(ball);

    // 10 Bowling Pins
    const pinBodyGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.05, 14);
    const pinNeckGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.28, 12);
    const pinHeadGeo = new THREE.SphereGeometry(0.15, 12, 12);
    const pinStripeGeo = new THREE.CylinderGeometry(0.152, 0.17, 0.13, 14);
    const pinWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.1 });
    const pinRedMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.45 });

    const pins: PinEntity[] = PIN_SLOTS.map(([px, pz]) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(pinBodyGeo, pinWhiteMat);
      body.position.y = 0.52;
      const stripe = new THREE.Mesh(pinStripeGeo, pinRedMat);
      stripe.position.y = 0.86;
      const neck = new THREE.Mesh(pinNeckGeo, pinWhiteMat);
      neck.position.y = 1.12;
      const head = new THREE.Mesh(pinHeadGeo, pinWhiteMat);
      head.position.y = 1.32;
      g.add(body, stripe, neck, head);
      g.position.set(px, 0, pz);
      scene.add(g);
      return {
        group: g,
        homeX: px,
        homeZ: pz,
        x: px,
        z: pz,
        vx: 0,
        vz: 0,
        rotX: 0,
        rotZ: 0,
        vRotX: 0,
        vRotZ: 0,
        standing: true,
        knockedThisRoll: false,
        removed: false,
      };
    });

    // Reusable confetti spark burst pool
    const sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const spawnBurst = (x: number, y: number, z: number, count = 18) => {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(sparkGeo, sparkMat);
        m.position.set(x, y, z);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.34,
          vy: 0.1 + Math.random() * 0.25,
          vz: (Math.random() - 0.5) * 0.28,
          life: 1,
        });
      }
    };

    const flashBanner = (msg: string) => {
      setBanner(msg);
      setTimeout(() => setBanner(null), 1300);
    };

    const resetRack = (fullReset: boolean) => {
      pins.forEach((p) => {
        if (fullReset || !p.standing) {
          if (fullReset) {
            p.standing = true;
            p.removed = false;
            p.knockedThisRoll = false;
            p.x = p.homeX;
            p.z = p.homeZ;
            p.vx = 0;
            p.vz = 0;
            p.rotX = 0;
            p.rotZ = 0;
            p.vRotX = 0;
            p.vRotZ = 0;
            p.group.visible = true;
            p.group.position.set(p.homeX, 0, p.homeZ);
            p.group.rotation.set(0, 0, 0);
          } else {
            p.removed = true;
            p.group.visible = false;
          }
        }
      });
      setPinsLeft(pins.filter((p) => p.standing).length);
    };

    const resetBall = () => {
      const st = stateRef.current;
      st.ballX = st.aimX;
      st.ballZ = 4.5;
      st.ballVx = 0;
      st.ballVz = 0;
      ball.position.set(st.ballX, 0.46, 4.5);
      aimArrow.visible = true;
    };

    const launchThrow = () => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over || st.rolling || st.settling) return;
      st.rolling = true;
      st.ballX = st.aimX;
      st.ballZ = 4.5;
      // Slight inward curve toward center for gratifying feel while keeping aim meaningful
      st.ballVx = -st.aimX * 0.015;
      st.ballVz = -(0.27 + st.powerVal * 0.14);
      aimArrow.visible = false;
      sfx.shoot();
      triggerHaptic('light');
    };

    const shiftAim = (dx: number) => {
      const st = stateRef.current;
      if (st.rolling || st.settling) return;
      st.aimX = Math.max(-LANE_HALF_W + 0.55, Math.min(LANE_HALF_W - 0.55, st.aimX + dx));
      ball.position.x = st.aimX;
      aimArrow.position.x = st.aimX;
    };

    throwFnRef.current = launchThrow;
    aimDeltaRef.current = shiftAim;
    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        frame: 1,
        rollInFrame: 1,
        started: true,
        paused: false,
        over: false,
        rolling: false,
        settling: false,
        settleTimer: 0,
        aimX: 0,
        powerVal: 0.85,
        powerDir: 1,
        ballX: 0,
        ballZ: 4.5,
        ballVx: 0,
        ballVz: 0,
      };
      setScore(0);
      setFrame(1);
      setRollInFrame(1);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      resetRack(true);
      resetBall();
      onSaveCheckpoint?.(null, '');
    };

    let dragStartX: number | null = null;
    let dragStartY: number | null = null;
    let dragMoved = false;
    const onPointerDown = (e: PointerEvent) => {
      if (!stateRef.current.started || stateRef.current.paused || stateRef.current.over) return;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragMoved = false;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (dragStartX === null || dragStartY === null) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (Math.abs(dx) > 4) {
        dragMoved = true;
        shiftAim(dx * 0.014);
        dragStartX = e.clientX;
      }
      if (dy < -48) {
        dragStartX = null;
        dragStartY = null;
        launchThrow();
      }
    };
    const onPointerUp = () => {
      if (dragStartX !== null && !dragMoved) {
        launchThrow();
      }
      dragStartX = null;
      dragStartY = null;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') shiftAim(-0.28);
      else if (e.key === 'ArrowRight' || e.key === 'd') shiftAim(0.28);
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowUp') launchThrow();
    };
    window.addEventListener('keydown', onKeyDown);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      fitCamera();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    let lastTs = performance.now();
    let powerTick = 0;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.06, Math.max(0.008, (now - lastTs) / 1000));
      lastTs = now;
      const frameScale = dt * 60;
      const st = stateRef.current;

      if (st.started && !st.paused && !st.over && !st.rolling && !st.settling) {
        st.powerVal += st.powerDir * dt * 0.95;
        if (st.powerVal >= 1) {
          st.powerVal = 1;
          st.powerDir = -1;
        } else if (st.powerVal <= 0.45) {
          st.powerVal = 0.45;
          st.powerDir = 1;
        }
        powerTick++;
        if (powerTick % 4 === 0) setPowerPct(Math.round(st.powerVal * 100));
        aimArrow.position.set(st.aimX, 0.16, 2.3);
        aimArrow.scale.setScalar(0.85 + Math.sin(now * 0.009) * 0.12);
      }

      if (st.rolling) {
        st.ballX += st.ballVx * frameScale;
        st.ballZ += st.ballVz * frameScale;
        ball.position.set(st.ballX, 0.46, st.ballZ);
        ball.rotation.x += st.ballVz * frameScale * 0.85;
        ball.rotation.z -= st.ballVx * frameScale * 0.4;

        // Check ball -> pin collisions
        let anyNewKnock = false;
        for (const p of pins) {
          if (p.removed) continue;
          const dx = p.x - st.ballX;
          const dz = p.z - st.ballZ;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.72) {
            if (p.standing) {
              p.standing = false;
              p.knockedThisRoll = true;
              anyNewKnock = true;
              sfx.click();
              triggerHaptic('light');
            }
            const nx = dist > 0.01 ? dx / dist : (Math.random() - 0.5);
            const nz = dist > 0.01 ? dz / dist : -1;
            p.vx += nx * 0.24 + st.ballVx * 0.5;
            p.vz += nz * 0.28 + st.ballVz * 0.65;
            p.vRotX = -0.22;
            p.vRotZ = (nx > 0 ? -1 : 1) * 0.2;
          }
        }
        if (anyNewKnock) {
          setPinsLeft(pins.filter((p) => p.standing).length);
        }

        if (st.ballZ < -9.2) {
          st.rolling = false;
          st.settling = true;
          st.settleTimer = 0.75;
        }
      }

      // Pin physics & chain knock
      if (st.rolling || st.settling) {
        for (let i = 0; i < pins.length; i++) {
          const p = pins[i];
          if (p.removed) continue;
          if (!p.standing) {
            p.x += p.vx * frameScale;
            p.z += p.vz * frameScale;
            p.vx *= Math.pow(0.94, frameScale);
            p.vz *= Math.pow(0.94, frameScale);
            p.rotX = Math.max(-1.45, Math.min(1.45, p.rotX + p.vRotX * frameScale));
            p.rotZ = Math.max(-1.45, Math.min(1.45, p.rotZ + p.vRotZ * frameScale));
            p.group.position.set(p.x, Math.max(0.08, Math.abs(Math.sin(p.rotX)) * 0.2), p.z);
            p.group.rotation.set(p.rotX, 0, p.rotZ);

            // Chain collision with standing pins
            for (let j = 0; j < pins.length; j++) {
              if (i === j) continue;
              const o = pins[j];
              if (o.removed || !o.standing) continue;
              const dist = Math.hypot(o.x - p.x, o.z - p.z);
              if (dist < 0.72) {
                o.standing = false;
                o.knockedThisRoll = true;
                o.vx = p.vx * 0.75 + ((o.x - p.x) * 0.14);
                o.vz = p.vz * 0.75 + ((o.z - p.z) * 0.14);
                o.vRotX = -0.2;
                o.vRotZ = (o.x >= p.x ? -1 : 1) * 0.18;
                setPinsLeft(pins.filter((p) => p.standing).length);
              }
            }
          }
        }
      }

      if (st.settling) {
        st.settleTimer -= dt;
        if (st.settleTimer <= 0) {
          st.settling = false;
          const knockedNow = pins.filter((p) => p.knockedThisRoll).length;
          pins.forEach((p) => (p.knockedThisRoll = false));
          const remaining = pins.filter((p) => p.standing).length;
          let bonus = 0;

          if (remaining === 0 && st.rollInFrame === 1) {
            bonus = 150;
            sfx.win();
            triggerHaptic('medium');
            spawnBurst(0, 1.4, -6.2, 24);
            flashBanner(`⚡ STRIKE! +${knockedNow * 20 + bonus}đ`);
          } else if (remaining === 0 && st.rollInFrame === 2) {
            bonus = 60;
            sfx.win();
            triggerHaptic('medium');
            spawnBurst(0, 1.2, -6.2, 16);
            flashBanner(`✨ SPARE! +${knockedNow * 20 + bonus}đ`);
          } else if (knockedNow > 0) {
            flashBanner(`🎳 Đổ ${knockedNow} pin! +${knockedNow * 20}đ`);
          } else {
            sfx.lose();
            flashBanner('Hụt mất rồi! Thử ngắm lại nhé');
          }

          st.score += knockedNow * 20 + bonus;
          setScore(st.score);
          onLiveScore?.(st.score);

          const frameFinished = remaining === 0 || st.rollInFrame >= 2;
          if (frameFinished) {
            if (st.frame >= TOTAL_FRAMES) {
              st.over = true;
              setGameOver(true);
              onSaveCheckpoint?.(null, '', { score: st.score });
              if (st.score > 0) onSubmitScore?.(st.score);
            } else {
              st.frame += 1;
              st.rollInFrame = 1;
              setFrame(st.frame);
              setRollInFrame(1);
              resetRack(true);
              resetBall();
              onSaveCheckpoint?.(
                { score: st.score, frame: st.frame },
                `Bowling • Lượt ${st.frame}/${TOTAL_FRAMES} • ${st.score} đ`,
                { score: st.score }
              );
            }
          } else {
            st.rollInFrame = 2;
            setRollInFrame(2);
            resetRack(false);
            resetBall();
          }
        }
      }

      // Sparks update
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= 0.032;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sparks.splice(i, 1);
        } else {
          sp.vy -= 0.01;
          sp.mesh.position.x += sp.vx;
          sp.mesh.position.y += sp.vy;
          sp.mesh.position.z += sp.vz;
          sp.mesh.scale.setScalar(sp.life);
        }
      }

      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer?.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      sparks.forEach((sp) => scene.remove(sp.mesh));
      laneGeo.dispose();
      laneMat.dispose();
      railGeo.dispose();
      railMatL.dispose();
      railMatR.dispose();
      stripeGeo.dispose();
      stripeMat.dispose();
      archGeo.dispose();
      archMat.dispose();
      wallGeo.dispose();
      wallMat.dispose();
      aimGeo.dispose();
      aimMat.dispose();
      ballGeo.dispose();
      ballMat.dispose();
      pinBodyGeo.dispose();
      pinNeckGeo.dispose();
      pinHeadGeo.dispose();
      pinStripeGeo.dispose();
      pinWhiteMat.dispose();
      pinRedMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#060A18] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🎳 {score} đ
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-200">
            Lượt {frame}/{TOTAL_FRAMES} • Bóng {rollInFrame} ({pinsLeft} pin)
          </div>
          {!inRoom && started && !gameOver && (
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

      {banner && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-amber-400/60 text-sm font-black text-amber-300 whitespace-nowrap">
          {banner}
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#060A18] touch-none" />

      {/* Power & Controls */}
      <div className="p-2.5 bg-slate-950/92 border-t border-cyan-500/25 space-y-2">
        <div className="flex items-center gap-2 text-[10px] font-bold text-slate-300">
          <span>LỰC NÉM</span>
          <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-rose-500 transition-all duration-75"
              style={{ width: `${powerPct}%` }}
            />
          </div>
          <span className="text-amber-300 w-8 text-right">{powerPct}%</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => aimDeltaRef.current(-0.35)}
            className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-cyan-500/35 text-cyan-200 font-black text-xs flex items-center justify-center gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Trái
          </button>
          <button
            type="button"
            onClick={() => throwFnRef.current()}
            className="btn-3d touch-btn col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm"
          >
            🎳 NÉM BÓNG!
          </button>
          <button
            type="button"
            onClick={() => aimDeltaRef.current(0.35)}
            className="btn-3d touch-btn py-2.5 rounded-xl bg-slate-800 border border-cyan-500/35 text-cyan-200 font-black text-xs flex items-center justify-center gap-1"
          >
            Phải <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🎳</div>
          <h2 className="text-xl font-black text-white glow-text-3d">BOWLING NEON 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Kéo ngang hoặc bấm Trái/Phải để ngắm hướng, vuốt lên hoặc chạm NÉM BÓNG để hạ gục 10 pin 3D! Strike +150đ!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU LƯỢT ĐẤU</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • Lượt {frame}/{TOTAL_FRAMES} • {score} đ
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục ném
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">KẾT THÚC 10 LƯỢT!</div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-violet-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
