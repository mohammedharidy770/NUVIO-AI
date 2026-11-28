import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { detectWebGLSupport, prefersReducedMotion } from './webglUtils';

interface AiNuvioCore3DProps {
  status: 'idle' | 'processing' | 'success' | 'error';
  size?: number;
}

const _dummy = new THREE.Object3D();

const PLASMA_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uProcessing;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  // Compact 3D procedural turbulence
  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  void main() {
    vLocalPos = position;
    float noise = gyroid(position * 3.6 + vec3(uTime * 1.4, -uTime * 1.1, uTime * 0.9));
    float amp = 0.03 + uProcessing * 0.045 + uPulse * 0.09;
    vec3 displaced = position + normal * (noise * amp);

    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PLASMA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uRimColor;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;

  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  void main() {
    vec3 p = vLocalPos * 2.8;
    float f1 = gyroid(p + uTime * 0.9);
    float f2 = gyroid(p * 1.8 - uTime * 1.3 + f1 * 0.6);
    float veins = smoothstep(-0.35, 0.9, abs(f1 + f2) * 0.55);

    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);

    vec3 coreCol = mix(uColorA, uColorB, veins);
    coreCol += uRimColor * fresnel * (1.25 + uPulse * 1.1);
    coreCol += vec3(1.0, 0.92, 0.86) * smoothstep(0.86, 1.0, veins) * 0.45;

    gl_FragColor = vec4(coreCol, 1.0);
  }
`;

const HALO_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const HALO_FRAGMENT = /* glsl */ `
  uniform float uPulse;
  uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    float ring = smoothstep(0.68, 0.85, r) * (1.0 - smoothstep(0.88, 1.0, r));
    float alpha = ring * uPulse * 0.85;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

export function AiNuvioCore3D({ status, size = 76 }: AiNuvioCore3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const statusRef = useRef(status);
  const pulseTriggerRef = useRef<() => void>(() => {});
  const [fallback, setFallback] = useState(false);

  statusRef.current = status;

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

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(size, size);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    camera.position.set(0, 0, 5.1);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xf87171, 0x0a0a0a, 1.0);
    const key = new THREE.DirectionalLight(0xf5f5f5, 1.7);
    key.position.set(3, 4, 5);
    const crimsonAccent = new THREE.PointLight(0xef4444, 2.6, 12);
    crimsonAccent.position.set(-2.2, -1.6, 2.5);
    scene.add(hemi, key, crimsonAccent);

    // 7-Part Holographic Plasma Reactor AI Core
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    // Part 1: Inner Animated GLSL Plasma Sphere
    const plasmaGeo = new THREE.IcosahedronGeometry(0.68, 4);
    const plasmaUniforms = {
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uProcessing: { value: 0 },
      uColorA: { value: new THREE.Color(0x2a0608) },
      uColorB: { value: new THREE.Color(0xef4444) },
      uRimColor: { value: new THREE.Color(0xff7b54) },
    };
    const plasmaMat = new THREE.ShaderMaterial({
      vertexShader: PLASMA_VERTEX,
      fragmentShader: PLASMA_FRAGMENT,
      uniforms: plasmaUniforms,
    });
    const plasmaSphere = new THREE.Mesh(plasmaGeo, plasmaMat);

    // Part 2: Obsidian Geodesic Armor Cage
    const cageGeo = new THREE.IcosahedronGeometry(0.98, 0);
    const cageMat = new THREE.MeshStandardMaterial({
      color: 0xf5f5f5,
      metalness: 0.92,
      roughness: 0.22,
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const armorCage = new THREE.Mesh(cageGeo, cageMat);

    // Part 3: Inner Precision Beveled Energy Ring
    const innerRingGeo = new THREE.TorusGeometry(1.16, 0.036, 16, 72);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: 0x1a1a1a,
      metalness: 0.88,
      roughness: 0.24,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = Math.PI * 0.28;

    // Part 4 & 5: Counter-Rotating Segmented Crimson Energy Arcs
    const arcGeo1 = new THREE.TorusGeometry(1.34, 0.04, 14, 64, Math.PI * 0.85);
    const arcMat1 = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.9,
      metalness: 0.86,
      roughness: 0.16,
    });
    const arc1 = new THREE.Mesh(arcGeo1, arcMat1);
    arc1.rotation.x = Math.PI * 0.38;

    const arcGeo2 = new THREE.TorusGeometry(1.5, 0.026, 12, 64, Math.PI * 0.95);
    const arcMat2 = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0x991b1b,
      emissiveIntensity: 0.7,
      metalness: 0.85,
      roughness: 0.2,
    });
    const arc2 = new THREE.Mesh(arcGeo2, arcMat2);
    arc2.rotation.y = Math.PI * 0.42;

    // Part 6: Outer Precision Steel Gimbal Ring + 4 Beacon Nodes
    const gimbalGeo = new THREE.TorusGeometry(1.68, 0.018, 12, 80);
    const gimbalMat = new THREE.MeshStandardMaterial({
      color: 0x737373,
      metalness: 0.9,
      roughness: 0.35,
      transparent: true,
      opacity: 0.65,
    });
    const gimbalRing = new THREE.Mesh(gimbalGeo, gimbalMat);

    const nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.3,
      metalness: 0.4,
      roughness: 0.18,
    });
    for (let i = 0; i < 4; i++) {
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      const a = (i / 4) * Math.PI * 2;
      node.position.set(Math.cos(a) * 1.68, Math.sin(a) * 1.68, 0);
      gimbalRing.add(node);
    }

    // Part 7: Expanding Additive Shockwave Halo
    const haloGeo = new THREE.PlaneGeometry(3.8, 3.8);
    const haloUniforms = {
      uPulse: { value: 0 },
      uColor: { value: new THREE.Color(0xef4444) },
    };
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: HALO_VERTEX,
      fragmentShader: HALO_FRAGMENT,
      uniforms: haloUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.z = -0.35;

    // 28 Instanced Orbiting Data Satellites
    const orbCount = 28;
    const orbGeo = new THREE.OctahedronGeometry(0.042, 0);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xf5f5f5,
      emissive: 0xef4444,
      emissiveIntensity: 0.85,
      metalness: 0.7,
      roughness: 0.2,
    });
    const orbs = new THREE.InstancedMesh(orbGeo, orbMat, orbCount);
    orbs.frustumCulled = false;

    coreGroup.add(plasmaSphere, armorCage, innerRing, arc1, arc2, gimbalRing, orbs);
    scene.add(haloMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let hoverBoost = 0;
    let pointerTiltX = 0;
    let pointerTiltY = 0;
    let pulseEnergy = 0;

    pulseTriggerRef.current = () => {
      pulseEnergy = 1.0;
    };

    const onEnter = () => {
      hoverBoost = 1;
      pulseEnergy = Math.max(pulseEnergy, 0.45);
    };
    const onLeave = () => {
      hoverBoost = 0;
      pointerTiltX = 0;
      pointerTiltY = 0;
    };
    const onMove = (e: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      pointerTiltY = nx * 0.75;
      pointerTiltX = ny * 0.65;
    };
    const onClick = () => {
      pulseEnergy = 1.0;
    };

    mount.addEventListener('pointerenter', onEnter);
    mount.addEventListener('pointerleave', onLeave);
    mount.addEventListener('pointermove', onMove);
    mount.addEventListener('click', onClick);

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
    let speedFactor = 1;
    let processingMix = 0;

    const targetColA = new THREE.Color();
    const targetColB = new THREE.Color();
    const targetRim = new THREE.Color();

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
      const curStatus = statusRef.current;

      const targetSpeed = curStatus === 'processing' ? 3.4 : hoverBoost ? 1.85 : 1.0;
      speedFactor = THREE.MathUtils.damp(speedFactor, targetSpeed, 4.5, delta);

      const targetProc = curStatus === 'processing' ? 1.0 : 0.0;
      processingMix = THREE.MathUtils.damp(processingMix, targetProc, 4.0, delta);

      pulseEnergy = THREE.MathUtils.damp(pulseEnergy, curStatus === 'processing' ? 0.35 : 0, 3.2, delta);

      if (curStatus === 'success') {
        targetColA.setHex(0x06291c);
        targetColB.setHex(0x10b981);
        targetRim.setHex(0x34d399);
        arcMat1.emissive.setHex(0x10b981);
        haloUniforms.uColor.value.setHex(0x10b981);
      } else if (curStatus === 'processing') {
        targetColA.setHex(0x2d0708);
        targetColB.setHex(0xef4444);
        targetRim.setHex(0xf59e0b);
        arcMat1.emissive.setHex(0xef4444);
        haloUniforms.uColor.value.setHex(0xf59e0b);
      } else {
        targetColA.setHex(0x220406);
        targetColB.setHex(0xdc2626);
        targetRim.setHex(0xf87171);
        arcMat1.emissive.setHex(0xdc2626);
        haloUniforms.uColor.value.setHex(0xef4444);
      }

      plasmaUniforms.uTime.value = elapsed;
      plasmaUniforms.uPulse.value = pulseEnergy;
      plasmaUniforms.uProcessing.value = processingMix;
      plasmaUniforms.uColorA.value.lerp(targetColA, Math.min(1, delta * 6));
      plasmaUniforms.uColorB.value.lerp(targetColB, Math.min(1, delta * 6));
      plasmaUniforms.uRimColor.value.lerp(targetRim, Math.min(1, delta * 6));

      haloUniforms.uPulse.value = pulseEnergy;
      const haloScale = 1.0 + (1.0 - pulseEnergy) * 0.25;
      haloMesh.scale.setScalar(haloScale);

      // Smooth pointer tilt on reactor group
      coreGroup.rotation.x = THREE.MathUtils.damp(coreGroup.rotation.x, pointerTiltX, 5, delta);
      coreGroup.rotation.y = THREE.MathUtils.damp(coreGroup.rotation.y, pointerTiltY, 5, delta);

      plasmaSphere.rotation.y += delta * 0.65 * speedFactor;
      armorCage.rotation.y -= delta * 0.48 * speedFactor;
      armorCage.rotation.x += delta * 0.22 * speedFactor;
      innerRing.rotation.z += delta * 0.72 * speedFactor;
      arc1.rotation.z += delta * 1.15 * speedFactor;
      arc1.rotation.y += delta * 0.32 * speedFactor;
      arc2.rotation.x -= delta * 0.92 * speedFactor;
      gimbalRing.rotation.y -= delta * 0.55 * speedFactor;
      gimbalRing.rotation.x = Math.sin(elapsed * 0.8) * 0.28;

      const orbitRadius = 1.56 + processingMix * 0.22 + pulseEnergy * 0.14;
      for (let i = 0; i < orbCount; i++) {
        const strand = i % 2 === 0 ? 1 : -1;
        const angle = (i / orbCount) * Math.PI * 2 + elapsed * 0.9 * speedFactor * strand;
        const tilt = ((i % 4) - 1.5) * 0.38;
        _dummy.position.set(
          Math.cos(angle) * orbitRadius,
          Math.sin(angle * 1.4 + tilt) * 0.72,
          Math.sin(angle) * orbitRadius
        );
        _dummy.rotation.set(elapsed * 1.2 + i, elapsed * 0.9, 0);
        _dummy.scale.setScalar(0.68 + 0.36 * Math.sin(elapsed * 3.4 + i));
        _dummy.updateMatrix();
        orbs.setMatrixAt(i, _dummy.matrix);
      }
      orbs.instanceMatrix.needsUpdate = true;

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
      mount.removeEventListener('pointerenter', onEnter);
      mount.removeEventListener('pointerleave', onLeave);
      mount.removeEventListener('pointermove', onMove);
      mount.removeEventListener('click', onClick);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);

      plasmaGeo.dispose();
      plasmaMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      arcGeo1.dispose();
      arcMat1.dispose();
      arcGeo2.dispose();
      arcMat2.dispose();
      gimbalGeo.dispose();
      gimbalMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [size]);

  useEffect(() => {
    if (status === 'processing' || status === 'success') {
      pulseTriggerRef.current();
    }
  }, [status]);

  if (fallback) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`rounded-2xl border flex items-center justify-center shrink-0 transition-colors ${
          status === 'processing'
            ? 'border-[#ef4444]/60 bg-[#ef4444]/15'
            : status === 'success'
              ? 'border-[#10b981]/50 bg-[#10b981]/15'
              : 'border-[#ef4444]/35 bg-gradient-to-br from-[#ef4444]/20 via-[#141414] to-[#991b1b]/20'
        }`}
      >
        <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#ef4444] to-[#b91c1c] text-white font-extrabold flex items-center justify-center shadow-md">
          N
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      style={{ width: size, height: size }}
      className="shrink-0 cursor-pointer select-none"
      aria-label="AI Nuvio 3D Core"
    />
  );
}
