import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';
import { get3DPixelRatio } from '../lib/theme';

interface Whack3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

type BotKind = 'none' | 'normal' | 'gold' | 'bomb';

interface SlotEntity {
  index: number;
  botGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  hitMesh: THREE.Mesh;
  kind: BotKind;
  y: number;
  targetY: number;
  ttl: number;
}

const MATCH_SECONDS = 45;
const SPACING = 2.35;

export const Whack3DGame: React.FC<Whack3DGameProps> = ({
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
      Number(savedCheckpoint.timeLeft || 0) > 2 &&
      Number(savedCheckpoint.score || 0) > 0
  );

  const [score, setScore] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.score) : 0));
  const [timeLeft, setTimeLeft] = useState<number>(() =>
    hasSaved ? Number(savedCheckpoint.timeLeft || MATCH_SECONDS) : MATCH_SECONDS
  );
  const [lives, setLives] = useState<number>(() => (hasSaved ? Number(savedCheckpoint.lives || 3) : 3));
  const [combo, setCombo] = useState(0);
  const [started, setStarted] = useState<boolean>(Boolean(inRoom));
  const [paused, setPaused] = useState<boolean>(hasSaved);
  const [gameOver, setGameOver] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const stateRef = useRef({
    score: hasSaved ? Number(savedCheckpoint.score) : 0,
    timeLeft: hasSaved ? Number(savedCheckpoint.timeLeft || MATCH_SECONDS) : MATCH_SECONDS,
    lives: hasSaved ? Number(savedCheckpoint.lives || 3) : 3,
    combo: 0,
    started: Boolean(inRoom),
    paused: hasSaved,
    over: false,
  });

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
        { score: st.score, timeLeft: Math.ceil(st.timeLeft), lives: st.lives },
        `Đập Robot • ${st.score} đ (${Math.ceil(st.timeLeft)}s)`,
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
    scene.fog = new THREE.FogExp2(0x070a18, 0.032);

    const camera = new THREE.PerspectiveCamera(46, w / h, 0.1, 80);
    const fitCamera = () => {
      const aspect = Math.max(0.42, camera.aspect || 0.72);
      const boardSpan = SPACING * 3 + 1.5;
      const dist = boardSpan / (2 * Math.tan((46 * Math.PI) / 360) * aspect);
      const z = Math.max(8.2, Math.min(13.8, dist * 0.92));
      const y = Math.max(7.2, z * 0.85);
      camera.position.set(0, y, z * 0.82);
      camera.lookAt(0, 0, 0.25);
    };
    fitCamera();

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.9));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(5, 14, 7);
    scene.add(keyLight);
    const cyanLight = new THREE.PointLight(0x00f0ff, 12, 20);
    cyanLight.position.set(-4, 4, 2);
    scene.add(cyanLight);
    const pinkLight = new THREE.PointLight(0xf43f5e, 10, 20);
    pinkLight.position.set(4, 4, -2);
    scene.add(pinkLight);

    // Arena Base Deck
    const deckGeo = new THREE.BoxGeometry(8.2, 0.5, 8.2);
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.45,
      roughness: 0.35,
    });
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, -0.35, 0);
    scene.add(deck);

    const gridHelper = new THREE.GridHelper(8.2, 12, 0x00f0ff, 0x1e293b);
    gridHelper.position.y = -0.09;
    scene.add(gridHelper);

    // Shared geometries/materials (Zero-GC!)
    const padGeo = new THREE.CylinderGeometry(0.86, 0.96, 0.24, 20);
    const padMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x0ea5e9, emissiveIntensity: 0.2 });
    const holeGeo = new THREE.CylinderGeometry(0.68, 0.68, 0.26, 18);
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x030712 });

    const bodyGeo = new THREE.CylinderGeometry(0.48, 0.56, 1.05, 16);
    const visorGeo = new THREE.BoxGeometry(0.68, 0.22, 0.28);
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x020617 });
    const ringGeo = new THREE.TorusGeometry(0.64, 0.06, 8, 22);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const hitGeo = new THREE.CylinderGeometry(0.96, 0.96, 1.8, 12);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    const normalMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
      metalness: 0.4,
      roughness: 0.25,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.8,
      metalness: 0.65,
      roughness: 0.15,
    });
    const bombMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.85,
      metalness: 0.3,
      roughness: 0.3,
    });

    const slots: SlotEntity[] = [];
    const hitMeshes: THREE.Mesh[] = [];

    for (let idx = 0; idx < 9; idx++) {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = (col - 1) * SPACING;
      const z = (row - 1) * SPACING;

      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(x, 0.02, z);
      scene.add(pad);

      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(x, 0.03, z);
      scene.add(hole);

      const botGroup = new THREE.Group();
      const bodyMesh = new THREE.Mesh(bodyGeo, normalMat);
      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.position.set(0, 0.22, 0.42);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.set(0, 0.56, 0);
      ringMesh.visible = false;
      botGroup.add(bodyMesh, visor, ringMesh);
      botGroup.position.set(x, -0.85, z);
      botGroup.visible = false;
      scene.add(botGroup);

      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(x, 0.65, z);
      hitMesh.userData = { slotIndex: idx };
      scene.add(hitMesh);
      hitMeshes.push(hitMesh);

      slots.push({
        index: idx,
        botGroup,
        bodyMesh,
        ringMesh,
        hitMesh,
        kind: 'none',
        y: -0.85,
        targetY: -0.85,
        ttl: 0,
      });
    }

    // Spark particles
    const sparkGeo = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    const sparkMatCyan = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const sparkMatGold = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const sparkMatRed = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const sparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];

    const spawnSparks = (x: number, y: number, z: number, kind: BotKind) => {
      const mat = kind === 'gold' ? sparkMatGold : kind === 'bomb' ? sparkMatRed : sparkMatCyan;
      for (let i = 0; i < 12; i++) {
        const m = new THREE.Mesh(sparkGeo, mat);
        m.position.set(x, y, z);
        scene.add(m);
        sparks.push({
          mesh: m,
          vx: (Math.random() - 0.5) * 0.28,
          vy: 0.12 + Math.random() * 0.22,
          vz: (Math.random() - 0.5) * 0.28,
          life: 1,
        });
      }
    };

    const showFeedback = (txt: string) => {
      setFeedback(txt);
      setTimeout(() => setFeedback(null), 700);
    };

    const finishGame = () => {
      const st = stateRef.current;
      if (st.over) return;
      st.over = true;
      setGameOver(true);
      onSaveCheckpoint?.(null, '', { score: st.score });
      if (st.score > 0) onSubmitScore?.(st.score);
    };

    const spawnRandomBot = () => {
      const idle = slots.filter((s) => s.kind === 'none');
      if (idle.length === 0) return;
      const slot = idle[Math.floor(Math.random() * idle.length)];
      const r = Math.random();
      const kind: BotKind = r < 0.2 ? 'bomb' : r < 0.4 ? 'gold' : 'normal';
      const elapsed = MATCH_SECONDS - stateRef.current.timeLeft;
      const baseLife = Math.max(0.68, 1.45 - elapsed * 0.015);

      slot.kind = kind;
      slot.bodyMesh.material = kind === 'gold' ? goldMat : kind === 'bomb' ? bombMat : normalMat;
      slot.ringMesh.visible = kind === 'gold';
      slot.botGroup.visible = true;
      slot.targetY = 0.62;
      slot.ttl = kind === 'gold' ? baseLife * 0.8 : baseLife;
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st.started || st.paused || st.over) return;
      const rect = renderer!.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes);
      if (hits.length === 0) return;

      const idx = hits[0].object.userData.slotIndex as number;
      const slot = slots[idx];
      if (!slot || slot.kind === 'none' || slot.y < -0.1) return;

      const hitKind = slot.kind;
      const bx = slot.botGroup.position.x;
      const bz = slot.botGroup.position.z;
      slot.kind = 'none';
      slot.targetY = -0.85;
      slot.ttl = 0;
      spawnSparks(bx, 0.9, bz, hitKind);

      if (hitKind === 'bomb') {
        st.combo = 0;
        st.lives -= 1;
        setCombo(0);
        setLives(st.lives);
        sfx.lose();
        triggerHaptic('medium');
        showFeedback('💣 BOM! -1 ❤️');
        if (st.lives <= 0) finishGame();
      } else {
        st.combo += 1;
        const gained = hitKind === 'gold' ? 60 : 20 + Math.min(35, (st.combo - 1) * 5);
        st.score += gained;
        setCombo(st.combo);
        setScore(st.score);
        onLiveScore?.(st.score);
        sfx.win();
        triggerHaptic('light');
        showFeedback(hitKind === 'gold' ? `🌟 SIÊU BOT +${gained}đ!` : `⚡ +${gained}đ`);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    resetFnRef.current = () => {
      sfx.click();
      stateRef.current = {
        score: 0,
        timeLeft: MATCH_SECONDS,
        lives: 3,
        combo: 0,
        started: true,
        paused: false,
        over: false,
      };
      slots.forEach((s) => {
        s.kind = 'none';
        s.y = -0.85;
        s.targetY = -0.85;
        s.ttl = 0;
        s.botGroup.visible = false;
      });
      setScore(0);
      setTimeLeft(MATCH_SECONDS);
      setLives(3);
      setCombo(0);
      setStarted(true);
      setPaused(false);
      setGameOver(false);
      onSaveCheckpoint?.(null, '');
    };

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
    let spawnCooldown = 0.25;
    let uiSecTick = 0;
    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;

      if (st.started && !st.paused && !st.over) {
        st.timeLeft = Math.max(0, st.timeLeft - dt);
        uiSecTick += dt;
        if (uiSecTick >= 0.2) {
          uiSecTick = 0;
          setTimeLeft(Math.ceil(st.timeLeft));
        }
        if (st.timeLeft <= 0) finishGame();

        spawnCooldown -= dt;
        if (spawnCooldown <= 0) {
          spawnRandomBot();
          const elapsed = MATCH_SECONDS - st.timeLeft;
          spawnCooldown = Math.max(0.36, 0.85 - elapsed * 0.011);
        }

        for (const s of slots) {
          if (s.kind !== 'none') {
            s.ttl -= dt;
            if (s.kind === 'gold') s.ringMesh.rotation.z += dt * 4.5;
            if (s.ttl <= 0) {
              s.kind = 'none';
              s.targetY = -0.85;
            }
          }
          s.y += (s.targetY - s.y) * Math.min(1, dt * 16);
          s.botGroup.position.y = s.y;
          if (s.y < -0.78 && s.kind === 'none') {
            s.botGroup.visible = false;
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt * 2.4;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          sparks.splice(i, 1);
        } else {
          sp.vy -= dt * 0.9;
          sp.mesh.position.x += sp.vx;
          sp.mesh.position.y += sp.vy;
          sp.mesh.position.z += sp.vz;
          sp.mesh.scale.setScalar(Math.max(0.05, sp.life));
        }
      }

      renderer?.render(scene, camera);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer?.domElement.removeEventListener('pointerdown', onPointerDown);
      sparks.forEach((sp) => scene.remove(sp.mesh));
      deckGeo.dispose();
      deckMat.dispose();
      padGeo.dispose();
      padMat.dispose();
      holeGeo.dispose();
      holeMat.dispose();
      bodyGeo.dispose();
      visorGeo.dispose();
      visorMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      hitGeo.dispose();
      hitMat.dispose();
      normalMat.dispose();
      goldMat.dispose();
      bombMat.dispose();
      sparkGeo.dispose();
      sparkMatCyan.dispose();
      sparkMatGold.dispose();
      sparkMatRed.dispose();
      gridHelper.geometry.dispose();
      if (Array.isArray(gridHelper.material)) gridHelper.material.forEach((m) => m.dispose());
      else gridHelper.material.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.domElement.remove();
        renderer.dispose();
      }
    };
  }, []);

  return (
    <div className="relative flex flex-col h-full w-full bg-[#070A18] select-none">
      {/* HUD */}
      <div className="absolute top-2.5 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3 py-1.5 text-xs font-black text-cyan-300">
          🤖 {score} đ {combo >= 2 && <span className="text-amber-300 ml-1">🔥x{combo}</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-black text-amber-300">
            ⏱ {timeLeft}s
          </div>
          <div className="glass-panel rounded-xl px-2 py-1.5 text-xs font-bold">
            {'❤️'.repeat(Math.max(0, lives))}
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

      {feedback && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-4 py-1.5 rounded-full bg-slate-950/90 border border-cyan-400/60 text-sm font-black text-white whitespace-nowrap">
          {feedback}
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#070A18] touch-none" />

      {/* Legend Strip */}
      <div className="px-3 py-2 bg-slate-950/92 border-t border-cyan-500/25 flex items-center justify-around text-[11px] font-bold">
        <span className="text-cyan-300">🟦 Bot xanh +20đ</span>
        <span className="text-amber-300">🟨 Siêu Bot +60đ</span>
        <span className="text-rose-400">🟥 Bom né! -1❤️</span>
      </div>

      {/* Ready Overlay */}
      {!started && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-4xl">🤖</div>
          <h2 className="text-xl font-black text-white glow-text-3d">ĐẬP ROBOT NEON 3D</h2>
          <p className="text-xs text-slate-300 max-w-xs">
            Chạm nhanh các Robot xanh & vàng trồi lên từ bệ 3D để tích combo! Cẩn thận đừng chạm nhầm Bom đỏ nhé!
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-7 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 font-black text-sm flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> BẮT ĐẦU
          </button>
        </div>
      )}

      {/* Pause Overlay */}
      {started && paused && !gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/78 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU TRẬN ĐẤU</div>
          <p className="text-xs text-slate-300">
            {profile.avatar} {profile.name} • {score} đ • còn {timeLeft}s
          </p>
          <button
            type="button"
            onClick={startOrResume}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Tiếp tục đập
          </button>
        </div>
      )}

      {/* Game Over */}
      {gameOver && (
        <div className="absolute inset-0 z-20 bg-slate-950/82 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center">
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">HẾT GIỜ!</div>
          <div className="text-base font-black text-cyan-300 flex items-center gap-1">
            <Flame className="w-4 h-4 text-amber-400" /> Tổng điểm: {score} đ
          </div>
          <button
            type="button"
            onClick={() => resetFnRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-fuchsia-500 text-slate-950 font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Chơi lại ngay
          </button>
        </div>
      )}
    </div>
  );
};
