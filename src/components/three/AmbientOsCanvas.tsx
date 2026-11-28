import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AppSection } from '../../types/nuvio';
import { detectWebGLSupport, getAdaptiveQualityTier, prefersReducedMotion } from './webglUtils';

interface AmbientOsCanvasProps {
  theme: 'dark' | 'light';
  focusRunning?: boolean;
  activeSection?: AppSection;
  userName?: string;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

const TERRAIN_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform vec2 uPointer;
  varying float vElevation;
  varying vec2 vGridUv;
  varying float vFade;

  void main() {
    vec3 pos = position;
    vec2 p = pos.xy;

    // Multi-wave neural horizon field
    float wave1 = sin(p.x * 0.34 + uTime * 0.55 * uSpeed) * cos(p.y * 0.28 - uTime * 0.38 * uSpeed) * 0.65;
    float wave2 = sin((p.x + p.y) * 0.22 - uTime * 0.42 * uSpeed) * 0.42;

    // Interactive pointer ripple
    float distToPtr = length(p - uPointer * vec2(12.0, 8.0));
    float ripple = sin(distToPtr * 1.4 - uTime * 3.0) * exp(-distToPtr * 0.22) * 0.58;

    float elevation = wave1 + wave2 + ripple;
    pos.z += elevation;

    vElevation = elevation;
    vGridUv = uv * vec2(32.0, 24.0);

    float radial = length(uv - 0.5) * 2.0;
    vFade = 1.0 - smoothstep(0.35, 1.0, radial);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const TERRAIN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIsDark;
  uniform float uIntensity;
  varying float vElevation;
  varying vec2 vGridUv;
  varying float vFade;

  void main() {
    // Anti-aliased procedural coordinate grid
    vec2 coord = vGridUv;
    vec2 grid = abs(fract(coord - 0.5) - 0.5) / max(fwidth(coord), vec2(0.0001));
    float line = 1.0 - min(min(grid.x, grid.y), 1.0);

    // Subtle elevation crest glow
    float crest = smoothstep(-0.2, 1.1, vElevation);

    vec3 crimsonDark = vec3(0.937, 0.267, 0.267); // #ef4444
    vec3 emberDeep   = vec3(0.54,  0.09,  0.11);  // #8a171c
    vec3 warmGold    = vec3(0.96,  0.62,  0.04);  // #f59e0b

    vec3 wireColor = mix(emberDeep, crimsonDark, crest);
    wireColor = mix(wireColor, warmGold, smoothstep(0.75, 1.35, vElevation) * 0.35);

    float baseAlpha = uIsDark > 0.5 ? 0.30 : 0.13;
    float alpha = line * vFade * (baseAlpha + crest * 0.20) * uIntensity;

    // Soft glowing intersection nodes
    vec2 dotCell = fract(coord) - 0.5;
    float dotDist = length(dotCell);
    float nodeGlow = smoothstep(0.08, 0.0, dotDist) * crest * vFade * (uIsDark > 0.5 ? 0.42 : 0.16);

    vec3 finalCol = wireColor;
    float finalAlpha = clamp(alpha + nodeGlow, 0.0, 0.72);
    if (finalAlpha < 0.005) discard;

    gl_FragColor = vec4(finalCol, finalAlpha);
  }
`;

function drawNameplateCanvas(canvas: HTMLCanvasElement, rawName: string, isDark: boolean) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const label = (rawName || '').trim() || 'Nuvio';

  // Subtle metallic obsidian / crisp alabaster glass sheen backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  if (isDark) {
    bgGrad.addColorStop(0, 'rgba(20, 20, 20, 0.82)');
    bgGrad.addColorStop(0.5, 'rgba(32, 14, 16, 0.88)');
    bgGrad.addColorStop(1, 'rgba(16, 16, 16, 0.82)');
  } else {
    bgGrad.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
    bgGrad.addColorStop(0.5, 'rgba(249, 250, 251, 0.96)');
    bgGrad.addColorStop(1, 'rgba(243, 244, 246, 0.94)');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle crimson corner brackets inside nameplate
  ctx.strokeStyle = isDark ? 'rgba(239, 68, 68, 0.75)' : 'rgba(220, 38, 38, 0.72)';
  ctx.lineWidth = 4;
  const pad = 22;
  const len = 46;
  ctx.beginPath();
  ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
  ctx.moveTo(w - pad - len, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + len);
  ctx.moveTo(pad, h - pad - len); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + len, h - pad);
  ctx.moveTo(w - pad - len, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - len);
  ctx.stroke();

  // Dynamic font sizing to fit cleanly inside nameplate
  const baseFontSize = label.length > 14 ? 72 : label.length > 9 ? 88 : 108;
  ctx.font = `800 ${baseFontSize}px "Alexandria", "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Soft crimson glow behind text
  ctx.shadowColor = isDark ? 'rgba(239, 68, 68, 0.65)' : 'rgba(220, 38, 38, 0.22)';
  ctx.shadowBlur = isDark ? 24 : 12;

  const txtGrad = ctx.createLinearGradient(w * 0.2, 0, w * 0.8, 0);
  if (isDark) {
    txtGrad.addColorStop(0, '#f5f5f5');
    txtGrad.addColorStop(0.5, '#ffffff');
    txtGrad.addColorStop(1, '#fca5a5');
  } else {
    txtGrad.addColorStop(0, '#111827');
    txtGrad.addColorStop(0.5, '#1f2937');
    txtGrad.addColorStop(1, '#dc2626');
  }
  ctx.fillStyle = txtGrad;
  ctx.fillText(label, w / 2, h / 2 - 12, w - 120);

  // Subtle engraved subtitle bar
  ctx.shadowBlur = 0;
  ctx.font = '600 22px "JetBrains Mono", "Plus Jakarta Sans", monospace';
  ctx.fillStyle = isDark ? 'rgba(248, 113, 113, 0.85)' : 'rgba(220, 38, 38, 0.8)';
  ctx.fillText('NUVIO', w / 2, h - 46);
}

export function AmbientOsCanvas({
  theme,
  focusRunning = false,
  activeSection = 'dashboard',
  userName = 'Nuvio',
}: AmbientOsCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef(theme);
  const focusRef = useRef(focusRunning);
  const sectionRef = useRef(activeSection);
  const userNameRef = useRef(userName);
  const redrawNameplateRef = useRef<(() => void) | null>(null);
  const [fallback, setFallback] = useState(false);

  themeRef.current = theme;
  focusRef.current = focusRunning;
  sectionRef.current = activeSection;
  userNameRef.current = userName;

  useEffect(() => {
    redrawNameplateRef.current?.();
  }, [userName, theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const { available, isSoftwareGl } = detectWebGLSupport();
    const reduced = prefersReducedMotion();
    if (!available || reduced) {
      setFallback(true);
      return;
    }

    const tier = getAdaptiveQualityTier();
    const particleCount = tier === 'high' ? 88 : tier === 'medium' ? 50 : 26;
    const terrainSegX = tier === 'high' ? 84 : tier === 'medium' ? 54 : 36;
    const terrainSegY = tier === 'high' ? 60 : tier === 'medium' ? 38 : 26;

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
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, tier === 'low' ? 1.25 : 1.75));
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      100
    );
    camera.position.set(0, 1.4, 14.5);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmrem.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmrem.dispose();

    // Crimson & Obsidian Cinematic Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xf87171, 0x0a0a0a, 0.72);
    const keyLight = new THREE.DirectionalLight(0xf5f5f5, 1.35);
    keyLight.position.set(6, 9, 10);
    const crimsonRim = new THREE.PointLight(0xef4444, 2.1, 28);
    crimsonRim.position.set(-5, 2.5, 4);
    const emberFill = new THREE.PointLight(0xf59e0b, 0.85, 22);
    emberFill.position.set(6, -3, 3);
    scene.add(hemiLight, keyLight, crimsonRim, emberFill);

    // 1. Custom GLSL Topological Neural Wave Grid (Horizon Plane)
    const terrainGeo = new THREE.PlaneGeometry(38, 26, terrainSegX, terrainSegY);
    const terrainUniforms = {
      uTime: { value: 0 },
      uSpeed: { value: 1.0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uIsDark: { value: themeRef.current === 'dark' ? 1.0 : 0.0 },
      uIntensity: { value: 1.0 },
    };
    const terrainMat = new THREE.ShaderMaterial({
      vertexShader: TERRAIN_VERTEX,
      fragmentShader: TERRAIN_FRAGMENT,
      uniforms: terrainUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.rotation.x = -Math.PI * 0.37;
    terrainMesh.position.set(0, -3.4, -5.5);
    scene.add(terrainMesh);

    // 2. Multi-Part Precision Obsidian & Crimson Gyroscape + Personalized 3D User Nameplate
    const gyroAssembly = new THREE.Group();
    gyroAssembly.position.set(3.2, 0.7, -4.2);
    scene.add(gyroAssembly);

    // Procedural CanvasTexture for User's Name in 3D
    const nameCanvas = document.createElement('canvas');
    nameCanvas.width = 1024;
    nameCanvas.height = 320;
    drawNameplateCanvas(nameCanvas, userNameRef.current, themeRef.current === 'dark');

    const nameTexture = new THREE.CanvasTexture(nameCanvas);
    nameTexture.colorSpace = THREE.SRGBColorSpace;
    nameTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    redrawNameplateRef.current = () => {
      drawNameplateCanvas(nameCanvas, userNameRef.current, themeRef.current === 'dark');
      nameTexture.needsUpdate = true;
    };

    const nameplateGroup = new THREE.Group();

    // Brushed obsidian chassis plaque
    const plaqueGeo = new THREE.BoxGeometry(3.2, 1.02, 0.1);
    const plaqueMat = new THREE.MeshPhysicalMaterial({
      color: 0x121212,
      metalness: 0.86,
      roughness: 0.22,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.85,
    });
    const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);

    // Front glowing etched face displaying the user's name
    const faceGeo = new THREE.PlaneGeometry(3.04, 0.9);
    const faceMat = new THREE.MeshStandardMaterial({
      map: nameTexture,
      emissiveMap: nameTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.58,
      metalness: 0.25,
      roughness: 0.2,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.z = 0.056;

    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.position.z = -0.056;
    backFace.rotation.y = Math.PI;

    // Crimson metallic trim rails top & bottom of the 3D nameplate
    const railGeo = new THREE.BoxGeometry(3.26, 0.036, 0.13);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.72,
      metalness: 0.85,
      roughness: 0.2,
      transparent: true,
      opacity: 0.78,
    });
    const topRail = new THREE.Mesh(railGeo, railMat);
    topRail.position.y = 0.525;
    const bottomRail = new THREE.Mesh(railGeo, railMat);
    bottomRail.position.y = -0.525;

    nameplateGroup.add(plaqueMesh, frontFace, backFace, topRail, bottomRail);

    // Precision outer gimbal torus orbiting around the nameplate
    const outerRingGeo = new THREE.TorusGeometry(3.3, 0.026, 16, 110);
    const outerRingMat = new THREE.MeshStandardMaterial({
      color: 0x404040,
      metalness: 0.9,
      roughness: 0.26,
      transparent: true,
      opacity: 0.34,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = Math.PI * 0.38;
    outerRing.rotation.y = Math.PI * 0.15;

    // Glowing segmented crimson arc 1
    const arcGeo1 = new THREE.TorusGeometry(2.52, 0.034, 14, 72, Math.PI * 0.88);
    const arcMat1 = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.65,
      metalness: 0.84,
      roughness: 0.2,
      transparent: true,
      opacity: 0.44,
    });
    const arc1 = new THREE.Mesh(arcGeo1, arcMat1);
    arc1.rotation.x = -Math.PI * 0.32;
    arc1.rotation.z = Math.PI * 0.22;

    // Glowing segmented silver arc 2
    const arcGeo2 = new THREE.TorusGeometry(2.05, 0.022, 12, 64, Math.PI * 1.15);
    const arcMat2 = new THREE.MeshStandardMaterial({
      color: 0xa3a3a3,
      metalness: 0.92,
      roughness: 0.18,
      transparent: true,
      opacity: 0.28,
    });
    const arc2 = new THREE.Mesh(arcGeo2, arcMat2);
    arc2.rotation.y = Math.PI * 0.34;

    // 4 Equator beacon satellites on the outer ring
    const beaconGeo = new THREE.OctahedronGeometry(0.085, 0);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.1,
      metalness: 0.5,
      roughness: 0.2,
    });
    const beaconGroup = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(beaconGeo, beaconMat);
      const a = (i / 4) * Math.PI * 2;
      b.position.set(Math.cos(a) * 3.3, Math.sin(a) * 3.3, 0);
      beaconGroup.add(b);
    }
    outerRing.add(beaconGroup);

    gyroAssembly.add(nameplateGroup, outerRing, arc1, arc2);

    // 3. Instanced Volumetric Crimson & Amber Telemetry Motes
    const moteGeo = new THREE.OctahedronGeometry(0.048, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xef4444,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.22,
      transparent: true,
      opacity: 0.50,
    });
    const instancedMotes = new THREE.InstancedMesh(moteGeo, moteMat, particleCount);
    instancedMotes.frustumCulled = false;

    const seeds = Array.from({ length: particleCount }, () => ({
      x: (Math.random() - 0.5) * 20,
      y: (Math.random() - 0.5) * 11,
      z: (Math.random() - 0.5) * 7 - 2.5,
      speed: 0.14 + Math.random() * 0.34,
      phase: Math.random() * Math.PI * 2,
      scale: 0.5 + Math.random() * 0.95,
    }));

    for (let i = 0; i < particleCount; i++) {
      _color.setHex(i % 9 === 0 ? 0xf59e0b : i % 4 === 0 ? 0xf5f5f5 : 0xef4444);
      instancedMotes.setColorAt(i, _color);
    }
    if (instancedMotes.instanceColor) instancedMotes.instanceColor.needsUpdate = true;
    scene.add(instancedMotes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let targetPtrX = 0;
    let targetPtrY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetPtrX = nx * 1.1;
      targetPtrY = ny * 0.7;
      terrainUniforms.uPointer.value.set(nx * 2, -ny * 2);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setFallback(true);
    };
    const onContextRestored = () => {
      contextLost = false;
      setFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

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
      const curSec = sectionRef.current;

      const targetSpeed = focusRef.current ? 1.65 : curSec === 'ai' ? 1.25 : 1.0;
      speedMul = THREE.MathUtils.damp(speedMul, targetSpeed, 2.5, delta);

      terrainUniforms.uTime.value = elapsed;
      terrainUniforms.uSpeed.value = speedMul;
      terrainUniforms.uIsDark.value = isDark ? 1.0 : 0.0;
      terrainUniforms.uIntensity.value = curSec === 'ai' ? 0.6 : focusRef.current ? 1.2 : 1.0;

      // Adapt gyro & user 3D nameplate framing cleanly per section
      const targetGyroX = curSec === 'focus' ? 0 : curSec === 'dashboard' ? 3.2 : 4.0;
      const targetGyroY = curSec === 'focus' ? 0.35 : 0.85;
      const targetGyroScale = curSec === 'ai' ? 0.65 : curSec === 'focus' ? 1.08 : 1.0;

      gyroAssembly.position.x = THREE.MathUtils.damp(gyroAssembly.position.x, targetGyroX, 2.2, delta);
      gyroAssembly.position.y = THREE.MathUtils.damp(gyroAssembly.position.y, targetGyroY, 2.2, delta);
      const nextScale = THREE.MathUtils.damp(gyroAssembly.scale.x, targetGyroScale, 2.5, delta);
      gyroAssembly.scale.setScalar(nextScale);

      // Material visibility balancing for Dark vs Light mode
      const visMul = isDark ? 1.0 : 0.65;
      outerRingMat.color.setHex(isDark ? 0x404040 : 0x374151);
      outerRingMat.opacity = 0.34 * visMul;
      arcMat1.opacity = (focusRef.current ? 0.6 : 0.44) * visMul;
      arcMat2.color.setHex(isDark ? 0xa3a3a3 : 0x4b5563);
      arcMat2.opacity = 0.28 * visMul;
      moteMat.opacity = 0.50 * visMul;
      plaqueMat.color.setHex(isDark ? 0x121212 : 0xe5e7eb);
      plaqueMat.opacity = isDark ? 0.84 : 0.92;
      faceMat.emissiveIntensity = isDark ? 0.62 : 0.28;

      // Gentle holographic float + pointer tilt for the User's 3D Nameplate
      nameplateGroup.position.y = Math.sin(elapsed * 1.15) * 0.14;
      nameplateGroup.rotation.y = THREE.MathUtils.damp(
        nameplateGroup.rotation.y,
        Math.sin(elapsed * 0.55) * 0.22 + targetPtrX * 0.35,
        2.8,
        delta
      );
      nameplateGroup.rotation.x = THREE.MathUtils.damp(
        nameplateGroup.rotation.x,
        Math.cos(elapsed * 0.45) * 0.08 + targetPtrY * 0.22,
        2.8,
        delta
      );

      outerRing.rotation.z += delta * 0.12 * speedMul;
      arc1.rotation.z -= delta * 0.24 * speedMul;
      arc1.rotation.y += delta * 0.09 * speedMul;
      arc2.rotation.x += delta * 0.18 * speedMul;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPtrX, 2.4, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.4 - targetPtrY, 2.4, delta);
      camera.lookAt(0, -0.4, -3.5);

      for (let i = 0; i < particleCount; i++) {
        const s = seeds[i];
        const driftY = ((s.y + elapsed * s.speed * 0.65 + 5.5) % 11) - 5.5;
        _dummy.position.set(
          s.x + Math.sin(elapsed * s.speed + s.phase) * 0.42,
          driftY,
          s.z
        );
        _dummy.rotation.set(elapsed * 0.3 + s.phase, elapsed * 0.22, 0);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        instancedMotes.setMatrixAt(i, _dummy.matrix);
      }
      instancedMotes.instanceMatrix.needsUpdate = true;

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
      redrawNameplateRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      terrainGeo.dispose();
      terrainMat.dispose();
      plaqueGeo.dispose();
      plaqueMat.dispose();
      faceGeo.dispose();
      faceMat.dispose();
      nameTexture.dispose();
      railGeo.dispose();
      railMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      arcGeo1.dispose();
      arcMat1.dispose();
      arcGeo2.dispose();
      arcMat2.dispose();
      beaconGeo.dispose();
      beaconMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (fallback) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{
          background:
            theme === 'dark'
              ? 'radial-gradient(ellipse 60% 42% at 50% 0%, rgba(239, 68, 68, 0.08), transparent 70%), radial-gradient(ellipse 40% 35% at 85% 90%, rgba(185, 28, 28, 0.06), transparent 70%)'
              : 'radial-gradient(ellipse 60% 42% at 50% 0%, rgba(220, 38, 38, 0.045), transparent 70%)',
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden opacity-95"
    />
  );
}
