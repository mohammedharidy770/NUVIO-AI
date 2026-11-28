import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { detectWebGLSupport, prefersReducedMotion } from './webglUtils';

interface HeroAstrolabe3DProps {
  theme: 'dark' | 'light';
  focusRunning?: boolean;
  completionRate?: number;
  size?: number;
  className?: string;
}

const _dummy = new THREE.Object3D();

const CORE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vPos;

  void main() {
    vPos = position;
    float wave = sin(position.x * 5.0 + uTime * 2.2) * cos(position.y * 5.0 - uTime * 1.8) * 0.04;
    vec3 displaced = position + normal * (wave + uPulse * 0.06);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uIsDark;
  uniform float uProgress;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vPos;

  void main() {
    float band = sin(vPos.y * 9.0 - uTime * 3.0) * 0.5 + 0.5;
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.2);

    vec3 deepRed = vec3(0.45, 0.05, 0.08);
    vec3 brightRed = vec3(0.95, 0.25, 0.25);
    vec3 emeraldGlow = vec3(0.12, 0.78, 0.52);
    vec3 amberHot = vec3(0.98, 0.68, 0.18);

    vec3 targetBright = mix(brightRed, emeraldGlow, uProgress * 0.45);
    vec3 col = mix(deepRed, targetBright, band);
    col += mix(amberHot, emeraldGlow, uProgress * 0.5) * fresnel * (1.1 + uPulse * 1.2 + uProgress * 0.35);
    if (uIsDark < 0.5) {
      col *= 0.92;
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uPulse;
  varying vec2 vUv;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float ring = smoothstep(0.62, 0.80, d) * (1.0 - smoothstep(0.84, 1.0, d));
    float alpha = ring * uPulse * 0.8;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(0.94, 0.27, 0.27, alpha);
  }
`;

function createMonolithGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const r = 0.52;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r * 1.12 : r * 0.88;
    const x = Math.cos(a) * rad;
    const y = Math.sin(a) * rad * 1.22;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}

export function HeroAstrolabe3D({
  theme,
  focusRunning = false,
  completionRate = 0,
  size = 188,
  className = '',
}: HeroAstrolabe3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef(theme);
  const focusRef = useRef(focusRunning);
  const progressRef = useRef(completionRate);
  const [fallback, setFallback] = useState(false);

  themeRef.current = theme;
  focusRef.current = focusRunning;
  progressRef.current = completionRate;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const { available, isSoftwareGl } = detectWebGLSupport();
    if (!available || prefersReducedMotion()) {
      setFallback(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    const getDims = () => ({
      w: Math.max(120, mount.clientWidth || size),
      h: Math.max(120, mount.clientHeight || size),
    });
    const initDims = getDims();

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(initDims.w, initDims.h);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, initDims.w / initDims.h, 0.1, 50);
    camera.position.set(0, 0.25, 5.4);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfef2f2, 0x18181b, 0.9);
    const key = new THREE.DirectionalLight(0xffffff, 1.65);
    key.position.set(4, 6, 6);
    const rim = new THREE.PointLight(0xef4444, 2.5, 14);
    rim.position.set(-3, -2, 3);
    scene.add(hemi, key, rim);

    const astrolabe = new THREE.Group();
    scene.add(astrolabe);

    // Part 1: Sculpted Beveled Obsidian Hex Monolith Shell
    const monolithGeo = createMonolithGeometry();
    const monolithMat = new THREE.MeshPhysicalMaterial({
      color: 0x18181b,
      metalness: 0.9,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.88,
    });
    const monolithMesh = new THREE.Mesh(monolithGeo, monolithMat);

    // Part 2: Glowing Inner GLSL Energy Core
    const coreGeo = new THREE.IcosahedronGeometry(0.42, 3);
    const coreUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uIsDark: { value: themeRef.current === 'dark' ? 1.0 : 0.0 },
      uProgress: { value: Math.max(0, Math.min(1, progressRef.current / 100)) },
    };
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: CORE_VERTEX,
      fragmentShader: CORE_FRAGMENT,
      uniforms: coreUniforms,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.z = 0.02;

    // Part 3: Brushed Steel Outer Precision Ring
    const outerRingGeo = new THREE.TorusGeometry(1.56, 0.038, 16, 88);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x3f3f46,
      metalness: 0.92,
      roughness: 0.42,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI * 0.34;

    // Part 4: Crimson Tilted Gyroscopic Ring
    const midRingGeo = new THREE.TorusGeometry(1.24, 0.044, 16, 76, Math.PI * 1.45);
    const midRingMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.72,
      metalness: 0.82,
      roughness: 0.18,
    });
    const midRing = new THREE.Mesh(midRingGeo, midRingMat);
    midRing.rotation.y = Math.PI * 0.28;

    // Part 5: Fine Inner Platinum Arc
    const innerRingGeo = new THREE.TorusGeometry(0.95, 0.022, 12, 64);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      metalness: 0.95,
      roughness: 0.15,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI * 0.3;

    // Part 6: 12 Instanced Chronometer Tick Studs
    const tickGeo = new THREE.BoxGeometry(0.04, 0.11, 0.05);
    const tickMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.55,
      metalness: 0.7,
      roughness: 0.25,
    });
    const ticksMesh = new THREE.InstancedMesh(tickGeo, tickMat, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      _dummy.position.set(Math.cos(a) * 1.56, Math.sin(a) * 1.56, 0);
      _dummy.rotation.set(0, 0, a + Math.PI / 2);
      _dummy.scale.setScalar(i % 3 === 0 ? 1.25 : 0.8);
      _dummy.updateMatrix();
      ticksMesh.setMatrixAt(i, _dummy.matrix);
    }
    ticksMesh.instanceMatrix.needsUpdate = true;
    outerRing.add(ticksMesh);

    // Part 7: 4 Crimson Octahedron Satellites
    const satGeo = new THREE.OctahedronGeometry(0.08, 0);
    const satMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xef4444,
      emissiveIntensity: 1.15,
      metalness: 0.45,
      roughness: 0.2,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const sat = new THREE.Mesh(satGeo, satMat);
      sat.position.set(Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0);
      innerRing.add(sat);
    }

    // Part 8: 28 Instanced Orbiting Sparks
    const sparkCount = 28;
    const sparkGeo = new THREE.OctahedronGeometry(0.036, 0);
    const sparkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xef4444,
      emissiveIntensity: 0.8,
      metalness: 0.6,
      roughness: 0.2,
    });
    const sparks = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    sparks.frustumCulled = false;

    // Part 9: Expanding Pulse Halo
    const haloGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const haloUniforms = { uPulse: { value: 0 } };
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: SHOCKWAVE_VERTEX,
      fragmentShader: SHOCKWAVE_FRAGMENT,
      uniforms: haloUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.z = -0.5;

    astrolabe.add(monolithMesh, coreMesh, outerRing, midRing, innerRing, sparks);
    scene.add(haloMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let rotVelX = 0;
    let rotVelY = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let pulseEnergy = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      pulseEnergy = Math.max(pulseEnergy, 0.85);
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      targetTiltY = nx * 0.55;
      targetTiltX = ny * 0.45;
      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        rotVelY += dx * 0.008;
        rotVelX += dy * 0.008;
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    const onPointerUp = () => {
      dragging = false;
    };
    const onClick = () => {
      pulseEnergy = 1.0;
    };

    mount.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    mount.addEventListener('click', onClick);

    const onResize = () => {
      const dims = getDims();
      camera.aspect = dims.w / dims.h;
      camera.updateProjectionMatrix();
      renderer.setSize(dims.w, dims.h);
    };
    window.addEventListener('resize', onResize);

    let contextLost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setFallback(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);

    let frameId = 0;
    let disposed = false;
    const timer = new THREE.Timer();
    timer.connect(document);
    let speedMul = 1;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    const tick = () => {
      if (disposed || contextLost) return;
      if (document.visibilityState === 'hidden') {
        frameId = window.setTimeout(tick, 300);
        return;
      }

      timer.update();
      const delta = Math.min(0.1, timer.getDelta());
      const elapsed = timer.getElapsed();
      const isDark = themeRef.current === 'dark';

      const progressNorm = Math.max(0, Math.min(1, progressRef.current / 100));
      const targetSpeed = focusRef.current ? 1.9 : 0.95 + progressNorm * 0.45 + pulseEnergy * 1.4;
      speedMul = THREE.MathUtils.damp(speedMul, targetSpeed, 3.2, delta);
      pulseEnergy = THREE.MathUtils.damp(pulseEnergy, focusRef.current ? 0.25 : 0, 2.8, delta);

      coreUniforms.uTime.value = elapsed;
      coreUniforms.uPulse.value = pulseEnergy;
      coreUniforms.uIsDark.value = isDark ? 1.0 : 0.0;
      coreUniforms.uProgress.value = THREE.MathUtils.damp(coreUniforms.uProgress.value, progressNorm, 3.0, delta);
      haloUniforms.uPulse.value = pulseEnergy;
      haloMesh.scale.setScalar(1.0 + (1.0 - pulseEnergy) * 0.25);

      outerRingMat.color.setHex(isDark ? 0x52525b : 0x27272a);
      innerRingMat.color.setHex(isDark ? 0xd4d4d8 : 0x3f3f46);
      satMat.emissiveIntensity = 1.05 + progressNorm * 0.65;

      rotVelX = THREE.MathUtils.damp(rotVelX, 0, 4.5, delta);
      rotVelY = THREE.MathUtils.damp(rotVelY, 0, 4.5, delta);

      astrolabe.rotation.y += delta * 0.28 * speedMul + rotVelY;
      astrolabe.rotation.x = THREE.MathUtils.damp(astrolabe.rotation.x, targetTiltX + rotVelX, 4.5, delta);
      astrolabe.position.y = Math.sin(elapsed * 1.3) * 0.08;

      monolithMesh.rotation.y = Math.sin(elapsed * 0.65) * 0.28 + targetTiltY;
      outerRing.rotation.z += delta * 0.45 * speedMul;
      midRing.rotation.z -= delta * 0.72 * speedMul;
      midRing.rotation.x += delta * 0.25 * speedMul;
      innerRing.rotation.y += delta * 0.88 * speedMul;

      for (let i = 0; i < sparkCount; i++) {
        const a = (i / sparkCount) * Math.PI * 2 + elapsed * (i % 2 === 0 ? 0.65 : -0.55) * speedMul;
        const rad = 1.68 + Math.sin(elapsed * 1.8 + i) * 0.16;
        _dummy.position.set(Math.cos(a) * rad, Math.sin(a * 1.5 + i) * 0.68, Math.sin(a) * rad);
        _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
        _dummy.scale.setScalar(0.65 + 0.35 * Math.sin(elapsed * 3.0 + i));
        _dummy.updateMatrix();
        sparks.setMatrixAt(i, _dummy.matrix);
      }
      sparks.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      timer.dispose();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      mount.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      mount.removeEventListener('click', onClick);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);

      monolithGeo.dispose();
      monolithMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      midRingGeo.dispose();
      midRingMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      tickGeo.dispose();
      tickMat.dispose();
      satGeo.dispose();
      satMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [size]);

  if (fallback) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl border border-[#e5e7eb] dark:border-[#262626] bg-gradient-to-br from-[#ef4444]/15 via-transparent to-[#dc2626]/10 flex items-center justify-center shrink-0 ${className}`}
      >
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#ef4444] to-[#b91c1c] text-white font-extrabold text-xl flex items-center justify-center shadow-lg">
          N
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      style={{ width: size, height: size }}
      className={`shrink-0 cursor-grab active:cursor-grabbing select-none ${className}`}
      aria-label="Nuvio 3D Interactive Chronometer"
    />
  );
}

export function OpeningIntroOverlay({
  open,
  theme,
  isAr,
  userName,
  onEnter,
}: {
  open: boolean;
  theme: 'dark' | 'light';
  isAr: boolean;
  userName?: string;
  onEnter: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        onEnter();
      }
    };
    window.addEventListener('keydown', onKey);
    const timer = window.setTimeout(onEnter, 2800);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
    };
  }, [open, onEnter]);

  if (!open) return null;

  const cleanName = (userName || '').trim();

  return (
    <div
      onClick={onEnter}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center p-6 transition-opacity duration-300 cursor-pointer ${
        theme === 'dark' ? 'bg-[#08080a] text-[#f5f5f5]' : 'bg-[#f3f4f6] text-[#111827]'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(circle at 50% 45%, rgba(239, 68, 68, 0.14), transparent 58%)'
              : 'radial-gradient(circle at 50% 45%, rgba(220, 38, 38, 0.08), transparent 58%)',
        }}
      />

      <div
        className="relative z-10 flex flex-col items-center text-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <HeroAstrolabe3D theme={theme} size={280} />

        <div className="space-y-1">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            {cleanName ? cleanName : 'Nuvio'}
          </h1>
          {cleanName && (
            <p className="text-xs font-mono-tabular tracking-widest uppercase text-[#dc2626] dark:text-[#ef4444]">
              Nuvio
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onEnter}
          className="mt-2 px-6 py-2.5 rounded-[10px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] text-white text-sm font-semibold shadow-[0_6px_22px_rgba(220,38,38,0.34)] hover:brightness-110 active:scale-95 transition-all cursor-pointer"
        >
          {isAr ? 'دخول' : 'Enter'}
        </button>
      </div>
    </div>
  );
}
