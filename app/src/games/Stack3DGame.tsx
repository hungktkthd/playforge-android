import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Pause, Play, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerProfile } from '../types';
import { triggerHaptic } from '../lib/config';
import { sfx } from '../lib/sfx';

interface Stack3DGameProps {
  profile: PlayerProfile;
  savedCheckpoint?: any;
  onSaveCheckpoint?: (checkpoint: any, label: string, meta?: { score?: number }) => void;
  onSubmitScore?: (score: number) => void;
  onLiveScore?: (score: number) => void;
  inRoom?: boolean;
}

const SLAB_H = 0.55;
const BASE_SIZE = 3.2;

export const Stack3DGame: React.FC<Stack3DGameProps> = ({
  profile,
  savedCheckpoint,
  onSaveCheckpoint,
  onSubmitScore,
  onLiveScore,
  inRoom,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const startHeight = !inRoom && savedCheckpoint?.layers ? Math.min(40, Number(savedCheckpoint.layers)) : 0;
  const startScore = !inRoom && savedCheckpoint?.score ? Number(savedCheckpoint.score) : 0;

  const [layers, setLayers] = useState(startHeight);
  const [score, setScore] = useState(startScore);
  const [combo, setCombo] = useState(0);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [perfectFlash, setPerfectFlash] = useState(false);

  const dropRef = useRef<() => void>(() => {});
  const resetRef = useRef<() => void>(() => {});
  const togglePauseRef = useRef<() => void>(() => {});

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        dropRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x090b18, 1);
    renderer.domElement.style.backgroundColor = '#090B18';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090b18, 0.025);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(7.5, 8.5, 7.5);
    camera.lookAt(0, 1, 0);

    scene.add(new THREE.AmbientLight(0xe2e8f0, 0.72));
    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(10, 20, 8);
    scene.add(dir);
    const rim = new THREE.PointLight(0x00f0ff, 12, 30);
    rim.position.set(-6, 6, -6);
    scene.add(rim);

    const stackGroup = new THREE.Group();
    scene.add(stackGroup);
    const debris: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; rz: number }[] = [];
    const ripples: { mesh: THREE.Mesh; life: number }[] = [];

    const makeMat = (levelIdx: number) =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color().setHSL(((levelIdx * 16) % 360) / 360, 0.85, 0.56),
        roughness: 0.25,
        metalness: 0.3,
      });

    let activeMesh: THREE.Mesh | null = null;
    let curW = BASE_SIZE;
    let curD = BASE_SIZE;
    let curX = 0;
    let curZ = 0;
    let layerCount = 0;
    let curScore = 0;
    let curCombo = 0;
    let axis: 'x' | 'z' = 'x';
    let dirSign = 1;
    let running = false;
    let isPaused = false;
    let over = false;
    let lastDropAt = 0;
    let targetCamY = 8.5;

    const addBox = (x: number, y: number, z: number, bw: number, bd: number, lvl: number) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, SLAB_H, bd), makeMat(lvl));
      mesh.position.set(x, y, z);
      stackGroup.add(mesh);
      return mesh;
    };

    const spawnMoving = () => {
      axis = layerCount % 2 === 0 ? 'x' : 'z';
      dirSign = 1;
      const sx = axis === 'x' ? -5.0 : curX;
      const sz = axis === 'z' ? -5.0 : curZ;
      activeMesh = addBox(sx, layerCount * SLAB_H, sz, curW, curD, layerCount);
    };

    const buildTower = (presetLayers: number, presetScore: number) => {
      while (stackGroup.children.length > 0) {
        const ch = stackGroup.children[0] as THREE.Mesh;
        ch.geometry?.dispose();
        (ch.material as THREE.Material)?.dispose();
        stackGroup.remove(ch);
      }
      debris.forEach((d) => {
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        scene.remove(d.mesh);
      });
      debris.length = 0;
      ripples.forEach((r) => {
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        scene.remove(r.mesh);
      });
      ripples.length = 0;

      curW = BASE_SIZE;
      curD = BASE_SIZE;
      curX = 0;
      curZ = 0;
      layerCount = 0;
      curScore = presetScore;
      curCombo = 0;
      over = false;

      // Pedestal base
      const base = new THREE.Mesh(new THREE.BoxGeometry(BASE_SIZE, 2.2, BASE_SIZE), makeMat(0));
      base.position.set(0, -1.1 - SLAB_H / 2, 0);
      stackGroup.add(base);

      // Rebuild saved height
      const rebuild = Math.max(0, presetLayers);
      for (let i = 0; i < rebuild; i++) {
        addBox(0, i * SLAB_H, 0, curW, curD, i);
      }
      layerCount = Math.max(1, rebuild);
      if (rebuild === 0) addBox(0, 0, 0, curW, curD, 0);

      targetCamY = 8.5 + layerCount * SLAB_H;
      camera.position.set(7.5, targetCamY, 7.5);
      camera.lookAt(0, layerCount * SLAB_H - 0.5, 0);
      spawnMoving();
      setLayers(rebuild);
      setScore(presetScore);
      setCombo(0);
      setGameOver(false);
    };

    const spawnRipple = (x: number, y: number, z: number, bw: number, bd: number) => {
      const geo = new THREE.RingGeometry(Math.max(bw, bd) * 0.45, Math.max(bw, bd) * 0.58, 24);
      const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y - SLAB_H / 2 + 0.02, z);
      scene.add(mesh);
      ripples.push({ mesh, life: 1 });
    };

    const dropBlock = () => {
      const nowMs = performance.now();
      if (nowMs - lastDropAt < 160) return;
      lastDropAt = nowMs;

      if (over) {
        resetRef.current();
        return;
      }
      if (isPaused) return;
      if (!running) {
        running = true;
        setStarted(true);
        sfx.click();
        return;
      }
      if (!activeMesh) return;

      const pos = axis === 'x' ? activeMesh.position.x : activeMesh.position.z;
      const prev = axis === 'x' ? curX : curZ;
      const size = axis === 'x' ? curW : curD;
      const delta = pos - prev;
      const absDelta = Math.abs(delta);

      if (absDelta >= size) {
        // Missed completely
        running = false;
        over = true;
        debris.push({
          mesh: activeMesh,
          vx: axis === 'x' ? delta * 0.04 : 0,
          vy: 0,
          vz: axis === 'z' ? delta * 0.04 : 0,
          rx: 0.05,
          rz: 0.05,
        });
        activeMesh = null;
        setGameOver(true);
        sfx.lose();
        triggerHaptic('medium');
        onSaveCheckpoint?.(null, '', { score: curScore });
        if (curScore > 0) onSubmitScore?.(curScore);
        return;
      }

      const isPerfect = absDelta < 0.14;
      let nextW = curW;
      let nextD = curD;
      let nextX = curX;
      let nextZ = curZ;

      if (isPerfect) {
        curCombo += 1;
        setCombo(curCombo);
        setPerfectFlash(true);
        setTimeout(() => setPerfectFlash(false), 320);
        if (curCombo >= 3) {
          if (axis === 'x') nextW = Math.min(BASE_SIZE, curW + 0.2);
          else nextD = Math.min(BASE_SIZE, curD + 0.2);
        }
        spawnRipple(curX, layerCount * SLAB_H, curZ, nextW, nextD);
      } else {
        curCombo = 0;
        setCombo(0);
        const remain = size - absDelta;
        const cutSize = absDelta;
        const newCenter = prev + delta / 2;
        const cutCenter = newCenter + (delta > 0 ? remain / 2 + cutSize / 2 : -(remain / 2 + cutSize / 2));

        if (axis === 'x') {
          nextW = remain;
          nextX = newCenter;
          const cutMesh = new THREE.Mesh(new THREE.BoxGeometry(cutSize, SLAB_H, curD), makeMat(layerCount));
          cutMesh.position.set(cutCenter, layerCount * SLAB_H, curZ);
          scene.add(cutMesh);
          debris.push({ mesh: cutMesh, vx: delta > 0 ? 0.06 : -0.06, vy: 0.02, vz: 0, rx: 0, rz: delta > 0 ? -0.08 : 0.08 });
        } else {
          nextD = remain;
          nextZ = newCenter;
          const cutMesh = new THREE.Mesh(new THREE.BoxGeometry(curW, SLAB_H, cutSize), makeMat(layerCount));
          cutMesh.position.set(curX, layerCount * SLAB_H, cutCenter);
          scene.add(cutMesh);
          debris.push({ mesh: cutMesh, vx: 0, vy: 0.02, vz: delta > 0 ? 0.06 : -0.06, rx: delta > 0 ? 0.08 : -0.08, rz: 0 });
        }
      }

      // Replace activeMesh with snapped solid block
      activeMesh.geometry.dispose();
      (activeMesh.material as THREE.Material).dispose();
      stackGroup.remove(activeMesh);
      addBox(nextX, layerCount * SLAB_H, nextZ, nextW, nextD, layerCount);

      curW = nextW;
      curD = nextD;
      curX = nextX;
      curZ = nextZ;
      layerCount += 1;
      curScore += isPerfect ? 25 + curCombo * 5 : 15;
      sfx.stack(curCombo || 1);
      triggerHaptic(isPerfect ? 'medium' : 'light');

      setLayers(layerCount);
      setScore(curScore);
      onLiveScore?.(curScore);

      if (layerCount % 3 === 0) {
        onSaveCheckpoint?.(
          { layers: layerCount, score: curScore },
          `Tháp cao ${layerCount} tầng • ${curScore} đ`,
          { score: curScore }
        );
      }

      targetCamY = 8.5 + layerCount * SLAB_H;
      spawnMoving();
    };

    dropRef.current = dropBlock;
    togglePauseRef.current = () => {
      if (!running || over || inRoom) return;
      sfx.click();
      isPaused = !isPaused;
      setPaused(isPaused);
      if (isPaused) {
        const placed = Math.max(0, layerCount - 1);
        onSaveCheckpoint?.(
          { layers: placed, score: curScore },
          placed > 0 ? `Tháp cao ${placed} tầng • ${curScore} đ` : `Đang chuẩn bị xếp • ${curScore} đ`,
          { score: curScore }
        );
      }
    };
    resetRef.current = () => {
      sfx.click();
      buildTower(0, 0);
      running = true;
      isPaused = false;
      setPaused(false);
      setStarted(true);
      onSaveCheckpoint?.(null, '');
    };

    buildTower(startHeight, startScore);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const nw = container.clientWidth || 380;
      const nh = container.clientHeight || 520;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const animate = () => {
      raf = requestAnimationFrame(animate);

      if (running && !isPaused && activeMesh && !over) {
        const spd = Math.min(0.16, 0.068 + layerCount * 0.0022);
        if (axis === 'x') {
          activeMesh.position.x += spd * dirSign;
          if (activeMesh.position.x > 4.6) dirSign = -1;
          if (activeMesh.position.x < -4.6) dirSign = 1;
        } else {
          activeMesh.position.z += spd * dirSign;
          if (activeMesh.position.z > 4.6) dirSign = -1;
          if (activeMesh.position.z < -4.6) dirSign = 1;
        }
      }

      camera.position.y += (targetCamY - camera.position.y) * 0.08;
      camera.lookAt(0, camera.position.y - 7.8, 0);

      for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.vy -= 0.015;
        d.mesh.position.x += d.vx;
        d.mesh.position.y += d.vy;
        d.mesh.position.z += d.vz;
        d.mesh.rotation.x += d.rx;
        d.mesh.rotation.z += d.rz;
        if (d.mesh.position.y < camera.position.y - 26) {
          d.mesh.geometry.dispose();
          (d.mesh.material as THREE.Material).dispose();
          scene.remove(d.mesh);
          debris.splice(i, 1);
        }
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.life -= 0.05;
        if (r.life <= 0) {
          r.mesh.geometry.dispose();
          (r.mesh.material as THREE.Material).dispose();
          scene.remove(r.mesh);
          ripples.splice(i, 1);
        } else {
          const s = 1 + (1 - r.life) * 0.65;
          r.mesh.scale.set(s, s, 1);
          (r.mesh.material as THREE.MeshBasicMaterial).opacity = r.life;
        }
      }

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      while (stackGroup.children.length > 0) {
        const ch = stackGroup.children[0] as THREE.Mesh;
        ch.geometry?.dispose();
        if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
        else (ch.material as THREE.Material)?.dispose();
        stackGroup.remove(ch);
      }
      debris.forEach((d) => {
        d.mesh.geometry?.dispose();
        (d.mesh.material as THREE.Material)?.dispose();
        scene.remove(d.mesh);
      });
      ripples.forEach((r) => {
        r.mesh.geometry?.dispose();
        (r.mesh.material as THREE.Material)?.dispose();
        scene.remove(r.mesh);
      });
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, []);

  return (
    <div
      className="relative flex flex-col h-full w-full bg-[#090B18] select-none touch-none"
      onPointerDown={() => dropRef.current()}
    >
      {/* HUD */}
      <div className="absolute top-3 inset-x-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
        <div className="glass-panel rounded-xl px-3.5 py-1.5 text-sm font-black text-white">
          🧱 Tầng {layers} • <span className="text-cyan-300">{score} đ</span>
        </div>
        <div className="flex items-center gap-1.5">
          {combo >= 2 && (
            <div className="px-2.5 py-1 rounded-xl bg-amber-500/25 border border-amber-400/50 text-amber-300 text-xs font-black flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> x{combo}
            </div>
          )}
          {!inRoom && started && !gameOver && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                togglePauseRef.current();
              }}
              className="pointer-events-auto glass-panel rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-white flex items-center gap-1"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? 'Tiếp' : 'Tạm dừng'}
            </button>
          )}
        </div>
      </div>

      {paused && !gameOver && (
        <div
          className="absolute inset-0 z-20 bg-slate-950/75 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-6 text-center"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="text-xl font-black text-cyan-300">☁️ ĐÃ LƯU THÁP 3D</div>
          <div className="text-xs text-slate-300">
            Tầng {layers} • {score} đ
          </div>
          <button
            type="button"
            onClick={() => togglePauseRef.current()}
            className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" /> Xếp tiếp
          </button>
        </div>
      )}

      {perfectFlash && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-10 pointer-events-none text-lg font-black text-cyan-300 glow-text-3d animate-bounce">
          ✨ HOÀN HẢO!
        </div>
      )}

      <div ref={mountRef} className="flex-1 w-full bg-[#090B18]" />

      {!started && !gameOver && (
        <div className="absolute bottom-8 inset-x-0 z-10 flex flex-col items-center gap-2 pointer-events-none">
          <div className="px-5 py-2.5 rounded-2xl bg-cyan-500/20 border border-cyan-400/50 text-cyan-200 font-black text-sm backdrop-blur-md">
            {startHeight > 0 ? `☁️ Chạm để tiếp tục từ tầng ${startHeight}` : '👆 Chạm màn hình để bắt đầu xếp tháp 3D'}
          </div>
        </div>
      )}

      {gameOver && (
        <div
          className="absolute inset-0 z-20 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center gap-3 p-6 text-center"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <Trophy className="w-12 h-12 text-amber-400" />
          <div className="text-2xl font-black text-white">THÁP ĐỔ RỒI!</div>
          <div className="text-sm text-slate-300">
            {profile.avatar} {profile.name} xây được <b className="text-cyan-300">{layers} tầng</b> ({score} đ)
          </div>
          <button
            type="button"
            onClick={() => resetRef.current()}
            className="btn-3d mt-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black flex items-center gap-2"
          >
            <RotateCcw className="w-4 h-4" /> Xếp lại tháp mới
          </button>
        </div>
      )}
    </div>
  );
};
