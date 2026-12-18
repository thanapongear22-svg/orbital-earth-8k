import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EARTH_SLIDES } from '../data/planets';
import {
  planetVertexShader,
  planetFragmentShader,
  cloudVertexShader,
  cloudFragmentShader,
  atmosphereVertexShader,
  atmosphereFragmentShader,
  sunFlareVertexShader,
  sunFlareFragmentShader,
} from '../shaders/planetShaders';

function latLonToVector3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function latLonToTargetRotation(lat, lon) {
  const v = latLonToVector3(lat, lon, 1);
  return {
    rotY: -Math.atan2(v.x, v.z),
    rotX: lat * (Math.PI / 180),
  };
}

function shortestAngleDiff(from, to) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function sunAngleToVector(angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  // 0 deg = full daylight (+Z), 60 deg = upper-left twilight (-X, +Y, +Z), 180 deg = full nightside (-Z)
  const x = -Math.sin(rad) * 1.0;
  const y = 0.28 + Math.sin(rad) * 0.34;
  const z = Math.cos(rad) * 1.0;
  return new THREE.Vector3(x, y, z).normalize();
}

function ProceduralStarfield() {
  const pointsRef = useRef();

  const { positions, colors } = useMemo(() => {
    const count = 3200;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const r = 30 + Math.random() * 95;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);

      const tint = Math.random();
      if (tint < 0.25) c.set('#8FE8FF');
      else if (tint < 0.85) c.set('#E6F1FF');
      else c.set('#FFD8B8');
      const brightness = 0.45 + Math.random() * 0.55;
      col[i * 3] = c.r * brightness;
      col[i * 3 + 1] = c.g * brightness;
      col[i * 3 + 2] = c.b * brightness;
    }
    return { positions: pos, colors: col };
  }, []);

  useFrame((_, delta) => {
    if (pointsRef.current) {
      pointsRef.current.rotation.y += delta * 0.004;
    }
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" count={positions.length / 3} array={positions} itemSize={3} />
        <bufferAttribute attach="attributes-color" count={colors.length / 3} array={colors} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial size={0.14} vertexColors transparent opacity={0.88} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function HorizonSunFlare({ radius, color, sunDirRef }) {
  const meshRef = useRef();
  const matRef = useRef();

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1.0 },
    }),
    []
  );

  useFrame(({ clock, camera }) => {
    const s = sunDirRef.current;
    if (matRef.current) {
      matRef.current.uniforms.uTime.value = clock.getElapsedTime();
      // Peak flare when the sun grazes the horizon (twilight / side-lit), fade in pure frontal day or deep night
      const limbVisibility = Math.exp(-Math.pow((s.z - 0.32) * 2.1, 2.0)) * Math.min(1.0, Math.hypot(s.x, s.y) * 1.25);
      matRef.current.uniforms.uOpacity.value = limbVisibility;
    }
    if (meshRef.current) {
      const xyLen = Math.hypot(s.x, s.y) + 1e-4;
      const nx = (s.x / xyLen) * radius * 0.99;
      const ny = (s.y / xyLen) * radius * 0.99;
      meshRef.current.position.set(nx, ny, radius * 0.12);
      meshRef.current.quaternion.copy(camera.quaternion);
    }
  });

  return (
    <mesh ref={meshRef}>
      <planeGeometry args={[radius * 1.38, radius * 1.38]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={sunFlareVertexShader}
        fragmentShader={sunFlareFragmentShader}
        uniforms={uniforms}
        transparent
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

function ThailandTargetBeacon({ radius, active }) {
  const pulse1Ref = useRef();
  const pulse2Ref = useRef();
  const pulse3Ref = useRef();
  const groupRef = useRef();

  // Bangkok / Central Thailand: 13.75°N, 100.50°E
  const position = useMemo(() => latLonToVector3(13.75, 100.5, radius * 1.006), [radius]);
  const quaternion = useMemo(() => {
    const normal = position.clone().normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  }, [position]);

  const fadeRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const targetFade = active ? 1 : 0;
    fadeRef.current += (targetFade - fadeRef.current) * (1 - Math.exp(-delta * 5));
    const f = fadeRef.current;

    if (groupRef.current) {
      groupRef.current.visible = f > 0.01;
    }
    if (f <= 0.01) return;

    const t = clock.getElapsedTime();
    const rings = [pulse1Ref.current, pulse2Ref.current, pulse3Ref.current];
    rings.forEach((ring, i) => {
      if (!ring) return;
      const cycle = (t * 0.65 + i * 0.333) % 1;
      const scale = 0.4 + cycle * 2.8;
      ring.scale.setScalar(scale);
      ring.material.opacity = (1 - cycle) * 0.85 * f;
    });
  });

  return (
    <group ref={groupRef} position={position} quaternion={quaternion}>
      {/* Delicate pinpoint core over Bangkok */}
      <mesh>
        <sphereGeometry args={[0.005, 12, 12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* Crisp thin inner lock ring */}
      <mesh>
        <ringGeometry args={[0.009, 0.0115, 32]} />
        <meshBasicMaterial color="#53E5FF" transparent opacity={0.95} side={THREE.DoubleSide} />
      </mesh>
      {/* 3 concentric expanding radar sonar waves */}
      <mesh ref={pulse1Ref}>
        <ringGeometry args={[0.011, 0.0128, 40]} />
        <meshBasicMaterial color="#53E5FF" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={pulse2Ref}>
        <ringGeometry args={[0.011, 0.0128, 40]} />
        <meshBasicMaterial color="#53E5FF" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh ref={pulse3Ref}>
        <ringGeometry args={[0.011, 0.0128, 40]} />
        <meshBasicMaterial color="#9BF0FF" transparent opacity={0.8} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {/* Delicate vertical orbital laser beam */}
      <mesh position={[0, 0, 0.025]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0008, 0.0018, 0.05, 8]} />
        <meshBasicMaterial color="#53E5FF" transparent opacity={0.55} depthWrite={false} />
      </mesh>
    </group>
  );
}

function SurfaceMarker({ marker, radius, isSelected, showOverlays, onSelect }) {
  const [hovered, setHovered] = useState(false);
  const ringRef = useRef();

  const position = useMemo(
    () => latLonToVector3(marker.lat, marker.lon, radius * 1.015),
    [marker.lat, marker.lon, radius]
  );

  const quaternion = useMemo(() => {
    const normal = position.clone().normalize();
    return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  }, [position]);

  useFrame(({ clock }) => {
    if (ringRef.current) {
      const pulse = 1 + Math.sin(clock.getElapsedTime() * 3.2) * 0.22;
      ringRef.current.scale.setScalar(isSelected ? pulse * 1.3 : pulse);
    }
  });

  if (!showOverlays && !isSelected) return null;

  return (
    <group position={position} quaternion={quaternion}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect(marker);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
      >
        <sphereGeometry args={[isSelected ? 0.022 : 0.017, 12, 12]} />
        <meshBasicMaterial color={isSelected || hovered ? '#ffffff' : '#53E5FF'} />
      </mesh>
      <mesh ref={ringRef}>
        <ringGeometry args={[0.034, 0.046, 24]} />
        <meshBasicMaterial
          color={isSelected ? '#ffffff' : '#53E5FF'}
          transparent
          opacity={isSelected || hovered ? 0.92 : 0.62}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0, isSelected ? 0.045 : 0.025]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.0025, 0.0025, isSelected ? 0.09 : 0.05, 6]} />
        <meshBasicMaterial color={isSelected ? '#ffffff' : '#53E5FF'} transparent opacity={0.65} />
      </mesh>
    </group>
  );
}

function EarthRig({
  earth,
  selectedMarker,
  onSelectMarker,
  showAtmosphere,
  showOverlays,
  zoomLevel,
  sunAngle,
  activeSlideIndex,
}) {
  const planetGroupRef = useRef();
  const cloudsRef = useRef();
  const planetMatRef = useRef();
  const cloudMatRef = useRef();
  const atmoMatRef = useRef();

  const initialRot = useMemo(() => latLonToTargetRotation(EARTH_SLIDES[0].lat, EARTH_SLIDES[0].lon), []);

  const dragState = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    velX: 0,
    velY: 0,
    rotY: initialRot.rotY,
    rotX: initialRot.rotX,
    userOffsetY: 0,
    userOffsetX: 0,
  });

  const sunDirRef = useRef(sunAngleToVector(sunAngle));
  const targetSunDir = useMemo(() => new THREE.Vector3(), []);

  const { camera, gl } = useThree();

  const [dayMap, nightMap, specMap, normalMap, cloudMap] = useLoader(THREE.TextureLoader, [
    '/textures/earth_day_8k.jpg',
    '/textures/earth_night_8k.jpg',
    '/textures/earth_specular.jpg',
    '/textures/earth_normal.jpg',
    '/textures/earth_clouds_8k.jpg',
  ]);

  useEffect(() => {
    const maxAniso = Math.min(16, gl.capabilities.getMaxAnisotropy());
    [dayMap, nightMap, specMap, normalMap, cloudMap].forEach((tex) => {
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
    });
  }, [dayMap, nightMap, specMap, normalMap, cloudMap, gl]);

  // Reset user drag offset cleanly whenever the active slide changes so regional zoom locks accurately
  useEffect(() => {
    dragState.current.userOffsetX = 0;
    dragState.current.userOffsetY = 0;
    dragState.current.velX = 0;
    dragState.current.velY = 0;
  }, [activeSlideIndex]);

  const planetUniforms = useMemo(
    () => ({
      uSunDir: { value: sunDirRef.current.clone() },
      uAtmoColor: { value: new THREE.Color(earth.atmosphereColor) },
      uShowAtmosphere: { value: showAtmosphere ? 1.0 : 0.0 },
      uDayMap: { value: dayMap },
      uNightMap: { value: nightMap },
      uSpecMap: { value: specMap },
      uNormalMap: { value: normalMap },
      uCloudMap: { value: cloudMap },
    }),
    [dayMap, nightMap, specMap, normalMap, cloudMap]
  );

  const cloudUniforms = useMemo(
    () => ({
      uSunDir: { value: sunDirRef.current.clone() },
      uOpacity: { value: earth.cloudOpacity },
      uTint: { value: new THREE.Color('#EBF7FF') },
      uCloudMap: { value: cloudMap },
    }),
    [cloudMap]
  );

  const atmoRadius = earth.radius * 1.12;

  const atmoUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color(earth.atmosphereColor) },
      uSunDir: { value: sunDirRef.current.clone() },
      uIntensity: { value: 1.05 },
      uPlanetRadius: { value: earth.radius },
      uAtmoRadius: { value: atmoRadius },
    }),
    [earth.radius, atmoRadius]
  );

  useEffect(() => {
    if (planetMatRef.current) {
      planetMatRef.current.uniforms.uShowAtmosphere.value = showAtmosphere ? 1.0 : 0.0;
    }
  }, [showAtmosphere]);

  // Pointer drag-to-rotate directly on the WebGL canvas
  useEffect(() => {
    const dom = gl.domElement;

    const onDown = (e) => {
      dragState.current.dragging = true;
      dragState.current.lastX = e.clientX;
      dragState.current.lastY = e.clientY;
    };

    const onMove = (e) => {
      if (!dragState.current.dragging) return;
      const dx = e.clientX - dragState.current.lastX;
      const dy = e.clientY - dragState.current.lastY;
      dragState.current.lastX = e.clientX;
      dragState.current.lastY = e.clientY;
      dragState.current.velY = dx * 0.0052;
      dragState.current.velX = dy * 0.0038;
    };

    const onUp = () => {
      dragState.current.dragging = false;
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    return () => {
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [gl]);

  const targetCamPos = useMemo(() => new THREE.Vector3(), []);
  const targetLookAt = useMemo(() => new THREE.Vector3(), []);
  const currentLookAt = useMemo(() => new THREE.Vector3(0, 0, 0), []);

  useFrame(({ pointer }, delta) => {
    const smooth = 1 - Math.exp(-delta * 3.8);

    // 1. Smoothly interpolate solar direction for Day / Twilight / Nightside transitions
    targetSunDir.copy(sunAngleToVector(sunAngle));
    sunDirRef.current.lerp(targetSunDir, 1 - Math.exp(-delta * 6.0)).normalize();

    if (planetMatRef.current) {
      planetMatRef.current.uniforms.uSunDir.value.copy(sunDirRef.current);
      planetMatRef.current.uniforms.uShowAtmosphere.value = showAtmosphere ? 1.0 : 0.0;
    }
    if (cloudMatRef.current) {
      cloudMatRef.current.uniforms.uSunDir.value.copy(sunDirRef.current);
    }
    if (atmoMatRef.current) {
      atmoMatRef.current.uniforms.uSunDir.value.copy(sunDirRef.current);
    }

    // 2. Slide-driven Earth regional focus + interactive user drag offset
    const slide = EARTH_SLIDES[activeSlideIndex] || EARTH_SLIDES[0];
    const targetRot = latLonToTargetRotation(slide.lat, slide.lon);
    const d = dragState.current;

    if (activeSlideIndex === 0 && !d.dragging) {
      d.userOffsetY += delta * 0.045;
    }
    d.userOffsetY += d.velY;
    d.userOffsetX = THREE.MathUtils.clamp(d.userOffsetX + d.velX, -0.7, 0.7);
    d.velX *= 0.9;
    d.velY *= 0.9;

    const desiredY = targetRot.rotY + d.userOffsetY;
    const desiredX = THREE.MathUtils.clamp(targetRot.rotX + d.userOffsetX, -1.15, 1.15);

    d.rotY += shortestAngleDiff(d.rotY, desiredY) * smooth;
    d.rotX += (desiredX - d.rotX) * smooth;

    if (planetGroupRef.current) {
      planetGroupRef.current.rotation.order = 'XYZ';
      planetGroupRef.current.rotation.y = d.rotY;
      planetGroupRef.current.rotation.x = d.rotX;
    }

    if (cloudsRef.current) {
      cloudsRef.current.rotation.y += delta * 0.012;
    }

    // 3. Smoothly zoom camera into the active Earth region slide + cinematic orbital swoop & FOV dive for Thailand
    const dist = slide.cameraDistance / zoomLevel;
    const isThailand = Boolean(slide.isThailandFocus);
    const parallaxX = pointer.x * (activeSlideIndex === 0 ? 0.2 : 0.06);
    const parallaxY = pointer.y * (activeSlideIndex === 0 ? 0.14 : 0.05);

    // Subtle orbital swoop arc during approach to Thailand
    const distGap = Math.max(0, camera.position.z - dist);
    const swoopX = isThailand ? Math.sin(Math.min(distGap * 0.7, Math.PI)) * 0.42 : 0;
    const swoopY = isThailand ? Math.sin(Math.min(distGap * 0.7, Math.PI)) * 0.22 : 0;

    targetCamPos.set(slide.cameraOffsetX + parallaxX + swoopX, slide.cameraOffsetY + parallaxY + swoopY, dist);
    targetLookAt.set(slide.cameraOffsetX * 0.72, slide.cameraOffsetY * 0.65, 0);

    const camSmooth = 1 - Math.exp(-delta * (isThailand ? 2.8 : 3.8));
    camera.position.lerp(targetCamPos, camSmooth);
    currentLookAt.lerp(targetLookAt, camSmooth);
    camera.lookAt(currentLookAt);

    // Smooth telephoto FOV transition (42° -> 34° when diving into Thailand)
    const targetFov = slide.fov || 42;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * camSmooth;
      camera.updateProjectionMatrix();
    }
  });

  return (
    <group>
      <directionalLight position={[-6, 4, 5]} intensity={2.0} color="#EAF6FF" />
      <ambientLight intensity={0.2} color="#34567A" />

      <ProceduralStarfield />

      <group>
        <group ref={planetGroupRef}>
          {/* 8K Earth sphere */}
          <mesh>
            <sphereGeometry args={[earth.radius, 128, 128]} />
            <shaderMaterial
              ref={planetMatRef}
              vertexShader={planetVertexShader}
              fragmentShader={planetFragmentShader}
              uniforms={planetUniforms}
            />
          </mesh>

          {/* Slowly rotating 8K cloud layer */}
          <mesh ref={cloudsRef}>
            <sphereGeometry args={[earth.radius * 1.014, 96, 96]} />
            <shaderMaterial
              ref={cloudMatRef}
              vertexShader={cloudVertexShader}
              fragmentShader={cloudFragmentShader}
              uniforms={cloudUniforms}
              transparent
              depthWrite={false}
            />
          </mesh>

          {/* Thailand Orbital Zoom Target Radar Beacon */}
          <ThailandTargetBeacon radius={earth.radius} active={Boolean(EARTH_SLIDES[activeSlideIndex]?.isThailandFocus)} />

          {/* Interactive surface markers */}
          {earth.markers.map((m) => (
            <SurfaceMarker
              key={m.id}
              marker={m}
              radius={earth.radius}
              isSelected={selectedMarker?.id === m.id}
              showOverlays={showOverlays}
              onSelect={onSelectMarker}
            />
          ))}
        </group>

        {/* Physical optical-depth Rayleigh atmosphere shell */}
        {showAtmosphere && (
          <mesh>
            <sphereGeometry args={[atmoRadius, 128, 128]} />
            <shaderMaterial
              ref={atmoMatRef}
              vertexShader={atmosphereVertexShader}
              fragmentShader={atmosphereFragmentShader}
              uniforms={atmoUniforms}
              transparent
              blending={THREE.AdditiveBlending}
              side={THREE.BackSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {/* Dynamic Horizon Sunburst Flare */}
      {showAtmosphere && (
        <HorizonSunFlare radius={earth.radius} color={earth.atmosphereColor} sunDirRef={sunDirRef} />
      )}
    </group>
  );
}

export default function SpaceScene(props) {
  return (
    <div className="canvas-backdrop" aria-label="Interactive 8K Earth observation viewport">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.12, 6.3], fov: 42, near: 0.1, far: 250 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={['#020611']} />
        <Suspense fallback={null}>
          <EarthRig {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
}
