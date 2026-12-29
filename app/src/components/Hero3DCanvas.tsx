import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { get3DPixelRatio } from '../lib/theme';

export const Hero3DCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return;
    }

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 220;
    renderer.setPixelRatio(get3DPixelRatio());
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0d1226, 0.06);

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.1, 80);
    camera.position.set(0, 1.9, 6.2);
    camera.lookAt(0, 0.3, 0);

    const ambient = new THREE.AmbientLight(0x88aaff, 0.9);
    scene.add(ambient);

    const cyanLight = new THREE.PointLight(0x00f0ff, 14, 18);
    cyanLight.position.set(3.2, 2.8, 3.0);
    scene.add(cyanLight);

    const violetLight = new THREE.PointLight(0xa855f7, 14, 18);
    violetLight.position.set(-3.2, 1.4, 2.5);
    scene.add(violetLight);

    // Perspective scrolling cyber grid floor
    const grid = new THREE.GridHelper(32, 32, 0x00f0ff, 0x3b1f7a);
    grid.position.y = -1.7;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.42;
    scene.add(grid);

    // Holographic floating centerpiece
    const centerGroup = new THREE.Group();
    centerGroup.position.set(1.9, 0.35, -0.4);
    scene.add(centerGroup);

    const coreGeo = new THREE.IcosahedronGeometry(0.92, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x0099cc,
      emissiveIntensity: 0.65,
      metalness: 0.7,
      roughness: 0.2,
      flatShading: true,
      transparent: true,
      opacity: 0.85,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    centerGroup.add(core);

    const knotGeo = new THREE.TorusKnotGeometry(1.45, 0.08, 64, 8, 2, 3);
    const knotMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const knot = new THREE.Mesh(knotGeo, knotMat);
    centerGroup.add(knot);

    const ringGeo = new THREE.TorusGeometry(1.85, 0.03, 12, 48);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.65 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.42;
    centerGroup.add(ring);

    // Starfield particles
    const starCount = 160;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPos[i * 3] = (Math.random() - 0.5) * 20;
      starPos[i * 3 + 1] = Math.random() * 8 - 1.2;
      starPos[i * 3 + 2] = -Math.random() * 24 + 4;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x7dd3fc,
      size: 0.08,
      transparent: true,
      opacity: 0.85,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove);

    const ro = new ResizeObserver(() => {
      if (!renderer || !container) return;
      const w = container.clientWidth || 380;
      const h = container.clientHeight || 220;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    let raf = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      grid.position.z = (t * 1.1) % 1;
      core.rotation.x = t * 0.55;
      core.rotation.y = t * 0.8;
      knot.rotation.x = -t * 0.25;
      knot.rotation.z = t * 0.35;
      ring.rotation.z = t * 0.4;
      centerGroup.position.y = 0.35 + Math.sin(t * 1.6) * 0.14;

      // Subtle camera parallax
      camera.position.x += (pointerX * 0.55 - camera.position.x) * 0.06;
      camera.position.y += (1.9 - pointerY * 0.35 - camera.position.y) * 0.06;
      camera.lookAt(0, 0.2, 0);

      // Drift stars toward viewer
      const posAttr = starGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < starCount; i++) {
        let z = posAttr.getZ(i) + 0.06;
        if (z > 5) z = -20;
        posAttr.setZ(i, z);
      }
      posAttr.needsUpdate = true;

      renderer?.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      coreGeo.dispose();
      coreMat.dispose();
      knotGeo.dispose();
      knotMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      grid.geometry.dispose();
      if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
      else grid.material.dispose();
      if (renderer) {
        renderer.domElement.style.display = 'none';
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full pointer-events-none" />;
};
