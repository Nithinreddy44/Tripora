"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import countriesAtlas from "world-atlas/countries-110m.json";
import type { DestinationSummary } from "@tripora/shared-types";

function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

/**
 * Renders a 2048x1024 realistic Earth texture from Natural Earth 110m vector boundaries,
 * complete with ocean bathymetry, landmass shading, luminous coastlines, and city-light clusters.
 */
function createRealisticEarthTexture(): THREE.CanvasTexture {
  const width = 2048;
  const height = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Deep ocean bathymetry gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  oceanGrad.addColorStop(0, "#05111b");
  oceanGrad.addColorStop(0.25, "#091e2e");
  oceanGrad.addColorStop(0.5, "#0d2a3f");
  oceanGrad.addColorStop(0.75, "#091e2e");
  oceanGrad.addColorStop(1, "#040d15");
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle lat/lon cartographic graticules
  ctx.strokeStyle = "rgba(168, 184, 176, 0.045)";
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  const project = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * width,
    ((90 - lat) / 180) * height,
  ];

  const topo = countriesAtlas as unknown as Topology<{
    countries: GeometryCollection;
  }>;
  const geo = feature(topo, topo.objects.countries);

  const traceRing = (ring: number[][]) => {
    let prevLon: number | null = null;
    ring.forEach(([lon, lat], idx) => {
      const [x, y] = project(lon, lat);
      if (idx === 0 || (prevLon !== null && Math.abs(lon - prevLon) > 180)) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      prevLon = lon;
    });
  };

  // Landmass fill with subtle emerald-forest gradient
  const landGrad = ctx.createLinearGradient(0, 0, width, height);
  landGrad.addColorStop(0, "#123830");
  landGrad.addColorStop(0.5, "#194f43");
  landGrad.addColorStop(1, "#10312a");

  ctx.fillStyle = landGrad;
  ctx.strokeStyle = "rgba(233, 184, 106, 0.34)";
  ctx.lineWidth = 1.1;

  for (const feat of geo.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    ctx.beginPath();
    if (geom.type === "Polygon") {
      geom.coordinates.forEach(traceRing);
    } else if (geom.type === "MultiPolygon") {
      geom.coordinates.forEach((poly) => poly.forEach(traceRing));
    }
    ctx.fill();
    ctx.stroke();
  }

  // Subtle warm city-light clusters across global hubs
  const hubs: Array<[number, number, number]> = [
    [9.28, 79.31, 1.3], // Rameswaram
    [13.08, 80.27, 1.0], // Chennai
    [26.91, 75.78, 1.2], // Jaipur
    [28.61, 77.2, 1.4], // Delhi
    [19.07, 72.87, 1.3], // Mumbai
    [35.01, 135.76, 1.3], // Kyoto
    [35.67, 139.65, 1.5], // Tokyo
    [40.63, 14.6, 1.2], // Amalfi
    [41.9, 12.49, 1.3], // Rome
    [48.85, 2.35, 1.4], // Paris
    [51.5, -0.12, 1.4], // London
    [40.71, -74.0, 1.5], // NYC
    [25.2, 55.27, 1.3], // Dubai
    [1.35, 103.81, 1.3], // Singapore
    [-33.86, 151.2, 1.2], // Sydney
  ];

  for (const [lat, lon, weight] of hubs) {
    const [cx, cy] = project(lon, lat);
    const rad = 18 * weight;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    glow.addColorStop(0, "rgba(233, 184, 106, 0.72)");
    glow.addColorStop(0.35, "rgba(233, 184, 106, 0.22)");
    glow.addColorStop(1, "rgba(233, 184, 106, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates matching land/ocean bump & roughness maps so oceans reflect sunlight
 * while continents have matte 3D topographic relief.
 */
function createEarthReliefMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const width = 1024;
  const height = 512;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext("2d")!;
  bCtx.fillStyle = "#181818";
  bCtx.fillRect(0, 0, width, height);

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rCtx = roughCanvas.getContext("2d")!;
  // Smooth ocean water (low roughness)
  rCtx.fillStyle = "#3a3a3a";
  rCtx.fillRect(0, 0, width, height);

  const project = (lon: number, lat: number): [number, number] => [
    ((lon + 180) / 360) * width,
    ((90 - lat) / 180) * height,
  ];

  const topo = countriesAtlas as unknown as Topology<{
    countries: GeometryCollection;
  }>;
  const geo = feature(topo, topo.objects.countries);

  const traceRing = (ctx: CanvasRenderingContext2D, ring: number[][]) => {
    let prevLon: number | null = null;
    ring.forEach(([lon, lat], idx) => {
      const [x, y] = project(lon, lat);
      if (idx === 0 || (prevLon !== null && Math.abs(lon - prevLon) > 180)) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      prevLon = lon;
    });
  };

  bCtx.fillStyle = "#d4d4d4";
  rCtx.fillStyle = "#dadada";

  for (const feat of geo.features) {
    const geom = feat.geometry;
    if (!geom) continue;
    for (const ctx of [bCtx, rCtx]) {
      ctx.beginPath();
      if (geom.type === "Polygon") {
        geom.coordinates.forEach((ring) => traceRing(ctx, ring));
      } else if (geom.type === "MultiPolygon") {
        geom.coordinates.forEach((poly) => poly.forEach((ring) => traceRing(ctx, ring)));
      }
      ctx.fill();
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = 4;
  return { bumpMap, roughnessMap };
}

/**
 * Generates soft translucent cloud wisps for a secondary rotating cloud sphere.
 */
function createCloudsTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);

  // Deterministic pseudo-random cloud bands
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 140; i++) {
    const x = rand() * width;
    const y = (0.12 + rand() * 0.76) * height;
    const rx = 28 + rand() * 75;
    const ry = 8 + rand() * 20;
    const grad = ctx.createRadialGradient(x, y, 2, x, y, rx);
    grad.addColorStop(0, "rgba(245, 243, 236, 0.14)");
    grad.addColorStop(1, "rgba(245, 243, 236, 0)");
    ctx.fillStyle = grad;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function AtmosphereGlow({ radius }: { radius: number }) {
  const shader = useMemo(
    () => ({
      uniforms: {
        glowColor: { value: new THREE.Color("#38bdf8") },
      },
      vertexShader: `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        varying vec3 vNormal;
        void main() {
          float intensity = pow(0.64 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.0);
          gl_FragColor = vec4(glowColor, 1.0) * intensity * 0.85;
        }
      `,
    }),
    []
  );

  return (
    <mesh scale={1.13}>
      <sphereGeometry args={[radius, 64, 64]} />
      <shaderMaterial
        args={[shader]}
        blending={THREE.AdditiveBlending}
        side={THREE.BackSide}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

function AnimatedFlightArc({
  from,
  to,
  radius,
  offset,
  paused,
}: {
  from: [number, number];
  to: [number, number];
  radius: number;
  offset: number;
  paused: boolean;
}) {
  const pulseRef = useRef<THREE.Mesh>(null);

  const { curve, lineObject } = useMemo(() => {
    const start = latLonToVector3(from[0], from[1], radius);
    const end = latLonToVector3(to[0], to[1], radius);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const dist = start.distanceTo(end);
    mid.normalize().multiplyScalar(radius + dist * 0.34);
    const bezier = new THREE.QuadraticBezierCurve3(start, mid, end);
    const pts = bezier.getPoints(64);
    const geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const material = new THREE.LineBasicMaterial({
      color: "#E9B86A",
      transparent: true,
      opacity: 0.42,
    });
    return { curve: bezier, lineObject: new THREE.Line(geometry, material) };
  }, [from, to, radius]);

  useFrame(({ clock }) => {
    if (paused || !pulseRef.current) return;
    const t = (clock.getElapsedTime() * 0.18 + offset) % 1;
    const pt = curve.getPointAt(t);
    pulseRef.current.position.copy(pt);
  });

  return (
    <group>
      <primitive object={lineObject} />
      <mesh ref={pulseRef}>
        <sphereGeometry args={[0.032, 12, 12]} />
        <meshBasicMaterial color="#FFF3D6" />
      </mesh>
    </group>
  );
}

function GlobeScene({
  destinations,
  selectedSlug,
  onSelect,
  paused,
  pointerOffset,
  zoomLevel,
}: {
  destinations: DestinationSummary[];
  selectedSlug: string | null;
  onSelect: (dest: DestinationSummary) => void;
  paused: boolean;
  pointerOffset: { x: number; y: number };
  zoomLevel: "earth" | "continent" | "country" | "region" | "destination";
}) {
  const earthGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const fallbackTexture = useMemo(() => createRealisticEarthTexture(), []);
  const [satelliteTexture, setSatelliteTexture] = useState<THREE.Texture | null>(null);
  const reliefMaps = useMemo(() => createEarthReliefMaps(), []);
  const cloudsTexture = useMemo(() => createCloudsTexture(), []);
  const { camera } = useThree();
  const targetCamPos = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.load(
      "/textures/earth-day.jpg",
      (tex) => {
        if (!active) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        setSatelliteTexture(tex);
      },
      undefined,
      () => {}
    );
    return () => {
      active = false;
    };
  }, []);

  const earthTexture = satelliteTexture ?? fallbackTexture;

  useEffect(() => {
    const mobileOffset = typeof window !== "undefined" && window.innerWidth < 640 ? 1.5 : 0;
    const initial = latLonToVector3(18, 76, 7.4 + mobileOffset);
    camera.position.copy(initial);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  useEffect(() => {
    const mobileOffset = typeof window !== "undefined" && window.innerWidth < 640 ? 1.5 : 0;
    const distanceMap = {
      earth: 7.4 + mobileOffset,
      continent: 6.4 + mobileOffset,
      country: 5.6 + mobileOffset,
      region: 5.0 + mobileOffset,
      destination: 4.7 + mobileOffset,
    } as const;
    const dist = distanceMap[zoomLevel] ?? 7.4;
    const found = destinations.find((d) => d.slug === selectedSlug);
    if (found) {
      targetCamPos.current = latLonToVector3(found.latitude - 6, found.longitude, dist);
    } else if (zoomLevel === "earth") {
      targetCamPos.current = latLonToVector3(18, 76, dist);
    }
  }, [selectedSlug, destinations, zoomLevel]);

  // Ambient deep-space starfield
  const starGeo = useMemo(() => {
    const count = 650;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 14 + (i % 9) * 1.4;
      const theta = i * 2.39996;
      const y = ((i / count) * 2 - 1) * r;
      const rad = Math.sqrt(Math.max(0, r * r - y * y));
      positions[i * 3] = Math.cos(theta) * rad;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = Math.sin(theta) * rad;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return g;
  }, []);

  useEffect(() => {
    return () => {
      fallbackTexture.dispose();
      satelliteTexture?.dispose();
      reliefMaps.bumpMap.dispose();
      reliefMaps.roughnessMap.dispose();
      cloudsTexture.dispose();
      starGeo.dispose();
    };
  }, [fallbackTexture, satelliteTexture, reliefMaps, cloudsTexture, starGeo]);

  useFrame((_, delta) => {
    if (!paused) {
      if (earthGroupRef.current && !selectedSlug) {
        earthGroupRef.current.rotation.y += delta * 0.045;
      }
      if (cloudsRef.current) {
        cloudsRef.current.rotation.y += delta * 0.065;
      }
    }
    if (earthGroupRef.current && !paused) {
      earthGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        earthGroupRef.current.rotation.x,
        pointerOffset.y * 0.06,
        0.04
      );
    }
    if (earthGroupRef.current && selectedSlug) {
      earthGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        earthGroupRef.current.rotation.y % (Math.PI * 2),
        0,
        0.08
      );
    }
    if (targetCamPos.current) {
      camera.position.lerp(targetCamPos.current, 0.08);
      camera.lookAt(0, 0, 0);
      if (camera.position.distanceTo(targetCamPos.current) < 0.06) {
        targetCamPos.current = null;
      }
    }
  });

  const radius = 1.92;

  return (
    <>
      <ambientLight intensity={0.68} color="#e6f4fa" />
      <hemisphereLight args={["#e0f2fe", "#0c2238", 0.55]} />
      <directionalLight position={[8, 4.5, 6]} intensity={2.4} color="#fff7e6" />
      <pointLight position={[-6, -2.5, -5]} intensity={0.9} color="#38bdf8" />

      <points geometry={starGeo}>
        <pointsMaterial size={0.035} color="#F5F3EC" transparent opacity={0.35} />
      </points>

      <group ref={earthGroupRef} position={[0, 0.34, 0]}>
        {/* Photorealistic NASA Blue Marble 3D Earth with ocean specular & landmass bump relief */}
        <mesh>
          <sphereGeometry args={[radius, 72, 72]} />
          <meshStandardMaterial
            map={earthTexture}
            bumpMap={reliefMaps.bumpMap}
            bumpScale={0.045}
            roughnessMap={reliefMaps.roughnessMap}
            roughness={0.88}
            metalness={0.12}
          />
        </mesh>

        {/* Subtle rotating cloud sphere */}
        <mesh ref={cloudsRef} scale={1.016}>
          <sphereGeometry args={[radius, 56, 56]} />
          <meshStandardMaterial
            map={cloudsTexture}
            transparent
            opacity={0.45}
            depthWrite={false}
            roughness={1}
          />
        </mesh>

        {/* Atmospheric Fresnel Halo */}
        <AtmosphereGlow radius={radius} />

        {/* Animated Great-Circle Flight Routes between flagship hubs */}
        {destinations.length >= 2 &&
          destinations.slice(0, 5).map((d, idx) => {
            const next = destinations[idx + 1];
            if (!next) return null;
            return (
              <AnimatedFlightArc
                key={`${d.slug}-${next.slug}`}
                from={[d.latitude, d.longitude]}
                to={[next.latitude, next.longitude]}
                radius={radius + 0.015}
                offset={idx * 0.31}
                paused={paused}
              />
            );
          })}

        {/* Destination Beacons across all continents */}
        {destinations.map((dest) => {
          const pos = latLonToVector3(dest.latitude, dest.longitude, radius + 0.035);
          const isSelected = dest.slug === selectedSlug;
          const showLabel =
            isSelected ||
            ["rameswaram-india", "jaipur-india", "kyoto-japan", "paris-france"].includes(
              dest.slug
            );
          return (
            <group key={dest.id} position={pos}>
              <mesh
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(dest);
                }}
              >
                <sphereGeometry args={[isSelected ? 0.062 : 0.038, 16, 16]} />
                <meshBasicMaterial color={isSelected ? "#FFFFFF" : "#E9B86A"} />
              </mesh>
              {showLabel && (
                <Html position={[0, 0.1, 0]} center zIndexRange={[10, 0]}>
                  <button
                    type="button"
                    onClick={() => onSelect(dest)}
                    className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md transition-transform hover:scale-105 cursor-pointer shadow-md ${
                      isSelected
                        ? "bg-[#E9B86A] text-[#071411] shadow-[0_0_16px_rgba(233,184,106,0.55)]"
                        : "bg-[#071411]/85 text-[#F5F3EC] border border-[#F5F3EC]/25 hover:border-[#E9B86A]"
                    }`}
                  >
                    {dest.name}
                  </button>
                </Html>
              )}
            </group>
          );
        })}
      </group>

      <OrbitControls
        enableZoom
        enableDamping
        dampingFactor={0.07}
        zoomSpeed={0.85}
        minDistance={4.2}
        maxDistance={11.5}
        enablePan={false}
        rotateSpeed={0.5}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.82}
        onStart={() => {
          targetCamPos.current = null;
        }}
      />
    </>
  );
}

export default function JourneyPortalCanvas({
  destinations,
  selectedSlug,
  onSelect,
  paused,
  pointerOffset,
  zoomLevel = "earth",
}: {
  destinations: DestinationSummary[];
  selectedSlug: string | null;
  onSelect: (dest: DestinationSummary) => void;
  paused: boolean;
  pointerOffset: { x: number; y: number };
  zoomLevel?: "earth" | "continent" | "country" | "region" | "destination";
}) {
  const [visible, setVisible] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={containerRef} className="h-full w-full">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0.1, 0.7, 7.4], fov: 36 }}
        frameloop={visible ? "always" : "demand"}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      >
        <GlobeScene
          destinations={destinations}
          selectedSlug={selectedSlug}
          onSelect={onSelect}
          paused={paused}
          pointerOffset={pointerOffset}
          zoomLevel={zoomLevel}
        />
      </Canvas>
    </div>
  );
}
