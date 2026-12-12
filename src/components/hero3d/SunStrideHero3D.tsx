import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Sunset,
} from 'lucide-react';
import { createAllHeroTextures, drawPidScreen } from './textures';
import { buildBusStation, buildCityCar, buildEnvironment, buildSmartBus } from './builders';

type CameraPresetId = 'overview' | 'solar' | 'rfid' | 'bay';
type LightingMode = 'day' | 'golden';

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  { id: 'overview', label: 'Station', position: [10.4, 6.2, 13.8], target: [-0.2, 1.4, 0.2] },
  { id: 'solar', label: 'SunTrack', position: [5.2, 6.4, 5.8], target: [0.6, 3.2, -2.3] },
  { id: 'rfid', label: 'RFID Gate', position: [-11.4, 3.6, 6.6], target: [-4.6, 1.4, 0.2] },
  { id: 'bay', label: 'Bus Bay', position: [4.8, 2.7, 5.6], target: [0.4, 1.4, -1.4] },
];

// Reusable math scratch objects outside render loop (zero GC)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _fogDay = new THREE.Color(0xcde7fb);
const _fogGolden = new THREE.Color(0xf6c58f);
const _zenithDay = new THREE.Color(0x1d6fd6);
const _horizonDay = new THREE.Color(0xddf2ff);
const _zenithGolden = new THREE.Color(0x312e81);
const _horizonGolden = new THREE.Color(0xfdb97d);

function smoothStep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

export const SunStrideHero3D: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [lightingMode, setLightingMode] = useState<LightingMode>('day');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isFallbackFullscreen, setIsFallbackFullscreen] = useState<boolean>(false);
  const [livePhase, setLivePhase] = useState<string>('Bus 24A Approaching');
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  // Mutable refs read inside animation loop without recreating WebGL context
  const isPlayingRef = useRef<boolean>(true);
  const lightingModeRef = useRef<LightingMode>('day');
  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS[0].position),
    target: new THREE.Vector3(...CAMERA_PRESETS[0].target),
  });

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    lightingModeRef.current = lightingMode;
  }, [lightingMode]);

  const handleSelectPreset = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    cameraTransitionRef.current.pos.set(...preset.position);
    cameraTransitionRef.current.target.set(...preset.target);
    cameraTransitionRef.current.active = true;
  };

  useEffect(() => {
    const syncNativeFs = () => {
      const fsDoc = document as Document & { webkitFullscreenElement?: Element | null };
      const activeEl = document.fullscreenElement || fsDoc.webkitFullscreenElement || null;
      const inNative = activeEl === viewportRef.current;
      if (inNative) {
        setIsFullscreen(true);
        setIsFallbackFullscreen(false);
      } else if (!isFallbackFullscreen) {
        setIsFullscreen(false);
      }
      window.dispatchEvent(new Event('resize'));
    };

    document.addEventListener('fullscreenchange', syncNativeFs);
    document.addEventListener('webkitfullscreenchange', syncNativeFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncNativeFs);
      document.removeEventListener('webkitfullscreenchange', syncNativeFs);
    };
  }, [isFallbackFullscreen]);

  useEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    if (!isFallbackFullscreen) return () => cancelAnimationFrame(raf);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFallbackFullscreen(false);
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    };
  }, [isFallbackFullscreen]);

  const handleToggleFullscreen = async () => {
    const el = viewportRef.current as (HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    }) | null;
    const fsDoc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenEnabled?: boolean;
    };

    if (isFullscreen) {
      if (document.fullscreenElement || fsDoc.webkitFullscreenElement) {
        try {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (fsDoc.webkitExitFullscreen) await fsDoc.webkitExitFullscreen();
        } catch {
          // Ignore exit errors and reset local state
        }
      }
      setIsFallbackFullscreen(false);
      setIsFullscreen(false);
      return;
    }

    if (!el) return;
    const canNative = Boolean(
      (document.fullscreenEnabled && el.requestFullscreen) ||
        (fsDoc.webkitFullscreenEnabled && el.webkitRequestFullscreen)
    );

    if (canNative) {
      try {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
        setIsFullscreen(true);
        setIsFallbackFullscreen(false);
        return;
      } catch {
        // Blocked by iframe policy — smoothly expand to full viewport overlay
      }
    }

    setIsFallbackFullscreen(true);
    setIsFullscreen(true);
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL probe
    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    // 2. Scene, Fog & Studio IBL Environment
    const scene = new THREE.Scene();
    scene.background = _fogDay.clone();
    scene.fog = new THREE.FogExp2(0xcde7fb, 0.014);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // 3. Sky Gradient Dome Shader
    const skyUniforms = {
      uZenith: { value: _zenithDay.clone() },
      uHorizon: { value: _horizonDay.clone() },
    };
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(115, 28, 18),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;
          void main() {
            float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
            vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      })
    );
    scene.add(skyDome);

    // 4. Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 220);
    camera.position.set(...CAMERA_PRESETS[0].position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS[0].target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5.5;
    controls.maxDistance = 32;
    controls.minPolarAngle = 0.18;
    controls.maxPolarAngle = Math.PI * 0.465; // stay above ground
    controls.enablePan = true;
    controls.update();

    const onControlStart = () => {
      cameraTransitionRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // 5. Three-Point Warm/Cool Studio + Daylight Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x9bd5ff, 0x3b6e35, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.4);
    sunLight.position.set(-14, 18, 12);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 55;
    sunLight.shadow.camera.left = -18;
    sunLight.shadow.camera.right = 18;
    sunLight.shadow.camera.top = 14;
    sunLight.shadow.camera.bottom = -14;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.75);
    rimLight.position.set(14, 9, -14);
    scene.add(rimLight);

    // 6. Procedural Textures & Composite 3D Assemblies
    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const textures = createAllHeroTextures(maxAnisotropy);
    const environment = buildEnvironment(textures);
    const station = buildBusStation(textures, isSoftwareGl);
    const bus = buildSmartBus(textures, isSoftwareGl);
    const car = buildCityCar(textures, 0xf97316);

    scene.add(environment.group, station.group, bus.group, car.group);

    // Compile shaders upfront on GPU devices to avoid first-frame hitch
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 7. ResizeObserver for responsive container sizing
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 280);
      const h = Math.max(container.clientHeight, 280);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    // 8. Pause animation loop cleanly when browser tab is hidden
    let isTabHidden = document.hidden;
    const onVisibilityChange = () => {
      isTabHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // 9. Animation State & Frame Loop
    let frameId = 0;
    let disposed = false;
    let simTime = 2.6; // start right as Bus 24A approaches RFID zone so first glance is dynamic!
    let lastClockMs = performance.now();
    let prevBusX = -14;
    let prevCarX = 16;
    let lastPidState = '';
    let goldenBlend = 0; // 0 = sunny day, 1 = golden hour

    const setPhaseText = (label: string) => {
      setLivePhase((prev) => (prev === label ? prev : label));
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastClockMs) / 1000));
      lastClockMs = now;

      if (isPlayingRef.current && !isTabHidden) {
        simTime += rawDt;
      }

      // Smooth Day <-> Golden Hour Lighting Interpolation
      const targetBlend = lightingModeRef.current === 'golden' ? 1 : 0;
      goldenBlend = THREE.MathUtils.damp(goldenBlend, targetBlend, 4.5, rawDt);

      skyUniforms.uZenith.value.copy(_zenithDay).lerp(_zenithGolden, goldenBlend);
      skyUniforms.uHorizon.value.copy(_horizonDay).lerp(_horizonGolden, goldenBlend);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_fogDay).lerp(_fogGolden, goldenBlend);
      }
      (scene.background as THREE.Color).copy(_fogDay).lerp(_fogGolden, goldenBlend);

      sunLight.intensity = THREE.MathUtils.lerp(2.4, 2.0, goldenBlend);
      sunLight.color.setHex(0xfff4d6).lerp(new THREE.Color(0xff9b4a), goldenBlend);
      sunLight.position.set(
        THREE.MathUtils.lerp(-14, -22, goldenBlend),
        THREE.MathUtils.lerp(18, 7.5, goldenBlend),
        12
      );
      hemiLight.intensity = THREE.MathUtils.lerp(0.88, 0.55, goldenBlend);

      environment.sunGroup.position.set(
        THREE.MathUtils.lerp(-16, -24, goldenBlend),
        THREE.MathUtils.lerp(16, 6.2, goldenBlend),
        -24
      );

      // Streetlamp & Bus Headlight brightness boost in Golden Hour
      environment.lampGlowMats.forEach((m) => {
        m.emissiveIntensity = THREE.MathUtils.lerp(0.35, 1.9, goldenBlend);
      });
      bus.headlightCones.forEach((cone) => {
        const mat = cone.material as THREE.MeshBasicMaterial;
        mat.opacity = THREE.MathUtils.lerp(0.08, 0.28, goldenBlend);
      });
      station.canopyStripMat.emissiveIntensity = THREE.MathUtils.lerp(0.65, 1.5, goldenBlend);

      // SunTrack Solar Panels gentle sun-seeking oscillation
      const sunTrackAngle = Math.sin(simTime * 0.45) * 0.16 + goldenBlend * 0.22;
      station.solarPivot.rotation.z = sunTrackAngle;
      station.solarPivot.rotation.x = 0.18;

      // Drifting Clouds
      environment.clouds.forEach((c) => {
        const xPos = ((c.baseX + simTime * c.speed + 35) % 70) - 35;
        c.group.position.x = xPos;
      });

      // -----------------------------------------------------------------------
      // BUS TRANSIT KINEMATICS (16-Second Smooth Loop)
      // -----------------------------------------------------------------------
      const cycle = simTime % 16;
      let busX = -26;
      let busZ = 1.65;
      let busYaw = 0;
      let isBraking = false;
      let rfidActive = false;
      let roadVoltActive = false;
      let pidStateKey = 'approaching';

      if (cycle < 5.0) {
        // Phase 1: Cruising approach (-26 -> -5.5)
        const p = cycle / 5.0;
        busX = THREE.MathUtils.lerp(-26, -5.5, p);
        busZ = 1.65;
        rfidActive = busX > -11.5 && busX < -4.5;
        pidStateKey = rfidActive ? 'rfid' : 'approaching';
      } else if (cycle < 7.2) {
        // Phase 2: Pull-in bay + RoadVolt speed-breaker pass (-5.5 -> +0.2)
        const p = smoothStep01((cycle - 5.0) / 2.2);
        busX = THREE.MathUtils.lerp(-5.5, 0.2, p);
        busZ = THREE.MathUtils.lerp(1.65, 1.12, p);
        busYaw = Math.sin(p * Math.PI) * 0.1;
        isBraking = p > 0.35;
        roadVoltActive = busX > -6.5 && busX < -2.2;
        pidStateKey = 'arriving';
      } else if (cycle < 11.2) {
        // Phase 3: Docked at SunStride Bus Shelter
        busX = 0.2;
        busZ = 1.12;
        busYaw = 0;
        isBraking = true;
        pidStateKey = 'docked';
      } else {
        // Phase 4: Smooth acceleration & departure (+0.2 -> +28)
        const rawP = (cycle - 11.2) / 4.8;
        const p = rawP * rawP * (1.75 - 0.75 * rawP);
        busX = THREE.MathUtils.lerp(0.2, 28, p);
        const mergeP = smoothStep01(rawP * 2.5);
        busZ = THREE.MathUtils.lerp(1.12, 1.65, mergeP);
        busYaw = -Math.sin(mergeP * Math.PI) * 0.08;
        pidStateKey = 'departed';
      }

      bus.group.position.set(busX, 0.025, busZ);
      bus.group.rotation.y = busYaw;

      // Wheel angular spin synchronized with real distance covered
      const busDeltaX = busX - prevBusX;
      if (Math.abs(busDeltaX) < 12) {
        const rotDelta = -busDeltaX / 0.42;
        bus.wheels.forEach((w) => {
          w.rotation.z += rotDelta;
        });
      }
      prevBusX = busX;

      // Brake lights glow
      bus.brakeMats.forEach((m) => {
        m.emissiveIntensity = isBraking ? 2.1 : 0.65;
      });

      // RFID Scanner Waves & Pylon Beacon
      environment.rfidBeaconMat.emissiveIntensity = rfidActive ? 2.2 : 0.75;
      bus.rfidTagMat.emissiveIntensity = rfidActive ? 2.4 : 0.85;
      environment.rfidWaves.forEach((wave, idx) => {
        const waveT = (simTime * 1.45 + idx * 0.33) % 1;
        const scale = 0.7 + waveT * 4.2;
        wave.scale.setScalar(scale);
        wave.position.z = -0.15 + waveT * 1.85;
        const mat = wave.material as THREE.MeshBasicMaterial;
        mat.opacity = rfidActive ? (1 - waveT) * 0.75 : (1 - waveT) * 0.18;
      });

      // RoadVolt Speed-Breaker Kinetic Strip Glow
      environment.roadVoltStrips.forEach((mat) => {
        const targetGlow = roadVoltActive ? 2.2 : 0.28;
        mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, targetGlow, 10, rawDt);
      });

      // Station Live PID Canvas Update (only redraws on phase change!)
      if (pidStateKey !== lastPidState) {
        lastPidState = pidStateKey;
        if (pidStateKey === 'rfid') {
          drawPidScreen(
            textures.pidCtx,
            textures.pidTexture,
            'RFID TAG DETECTED',
            '#34D399',
            'BUS 24A · ARRIVING IN 4s',
            '12.4W NET'
          );
          setPhaseText('RFID Locked · Bus 24A');
        } else if (pidStateKey === 'arriving') {
          drawPidScreen(
            textures.pidCtx,
            textures.pidTexture,
            'PULLING INTO BAY',
            '#FBBF24',
            'ROADVOLT ACTIVE · 12m',
            '13.8W PEAK'
          );
          setPhaseText('RoadVolt Active · Pulling In');
        } else if (pidStateKey === 'docked') {
          drawPidScreen(
            textures.pidCtx,
            textures.pidTexture,
            'BUS 24A AT STATION',
            '#10B981',
            'BOARDING NOW · DOORS OPEN',
            '12.9W NET'
          );
          setPhaseText('Boarding · StepVolt Active');
        } else if (pidStateKey === 'departed') {
          drawPidScreen(
            textures.pidCtx,
            textures.pidTexture,
            'BUS 24A DEPARTED',
            '#38BDF8',
            'NEXT EXPRESS: 6 MIN',
            '12.4W NET'
          );
          setPhaseText('Departing · Monitoring');
        } else {
          drawPidScreen(
            textures.pidCtx,
            textures.pidTexture,
            'BUS 24A EN ROUTE',
            '#38BDF8',
            'SCANNING RFID LOOP...',
            '12.4W NET'
          );
          setPhaseText('Bus 24A Approaching');
        }
      }

      // -----------------------------------------------------------------------
      // OPPOSITE LANE CITY CAR KINEMATICS
      // -----------------------------------------------------------------------
      const carCycle = (simTime * 0.9) % 10;
      const carX = THREE.MathUtils.lerp(28, -28, carCycle / 10);
      car.group.position.set(carX, 0.025, 4.8);
      const carDeltaX = carX - prevCarX;
      if (Math.abs(carDeltaX) < 12) {
        const carRot = -carDeltaX / 0.3;
        car.wheels.forEach((w) => {
          w.rotation.z += carRot;
        });
      }
      prevCarX = carX;

      // -----------------------------------------------------------------------
      // WALKING COMMUTER + STEPVOLT PIEZOELECTRIC FLOOR RESPONSE
      // -----------------------------------------------------------------------
      const walkPingPong = Math.sin(simTime * 0.95); // -1 .. +1 across tiles
      const walkX = walkPingPong * 2.15;
      const walkDir = Math.cos(simTime * 0.95) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      station.walkingPerson.group.position.x = walkX;
      station.walkingPerson.group.rotation.y = walkDir;

      const stridePhase = simTime * 4.5;
      station.walkingPerson.leftLeg.rotation.x = Math.sin(stridePhase) * 0.48;
      station.walkingPerson.rightLeg.rotation.x = -Math.sin(stridePhase) * 0.48;
      station.walkingPerson.leftArm.rotation.x = -Math.sin(stridePhase) * 0.35;
      station.walkingPerson.rightArm.rotation.x = Math.sin(stridePhase) * 0.35;
      station.walkingPerson.group.position.y = 0.08 + Math.abs(Math.sin(stridePhase)) * 0.025;

      station.piezoTiles.forEach((tile) => {
        const dist = Math.abs(tile.mesh.position.x - walkX);
        const isStepped = dist < 0.56;
        const targetY = isStepped ? tile.baseY - 0.022 : tile.baseY;
        const targetEmissive = isStepped ? 1.85 : 0.25;
        tile.mesh.position.y = THREE.MathUtils.damp(tile.mesh.position.y, targetY, 16, rawDt);
        tile.mat.emissiveIntensity = THREE.MathUtils.damp(
          tile.mat.emissiveIntensity,
          targetEmissive,
          12,
          rawDt
        );
      });

      // -----------------------------------------------------------------------
      // WI-FI HOTSPOT RINGS & ENERGY FLOW ORBS
      // -----------------------------------------------------------------------
      station.wifiRings.forEach((ring, idx) => {
        const wt = (simTime * 0.65 + idx * 0.33) % 1;
        ring.scale.setScalar(1 + wt * 6.5);
        ring.position.y = 3.94 + wt * 0.25;
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - wt) * 0.52;
      });

      station.energyOrbs.forEach((orb) => {
        if (isPlayingRef.current && !isTabHidden) {
          orb.t = (orb.t + rawDt * 0.42) % 1;
        }
        const u = orb.t;
        if (orb.lane === 'solar') {
          // Solar roof -> Station battery box
          orb.mesh.position.set(
            THREE.MathUtils.lerp(0.6, 3.4, u),
            THREE.MathUtils.lerp(3.3, 0.85, u),
            THREE.MathUtils.lerp(-0.1, -0.58, u)
          );
        } else if (orb.lane === 'piezo') {
          // Piezo floor tiles -> Station battery box
          orb.mesh.position.set(
            THREE.MathUtils.lerp(walkX, 3.4, u),
            0.12 + Math.sin(u * Math.PI) * 0.45 + u * 0.55,
            THREE.MathUtils.lerp(1.05, -0.58, u)
          );
        } else {
          // RoadVolt strip -> Station battery box
          orb.mesh.visible = roadVoltActive || u < 0.7;
          orb.mesh.position.set(
            THREE.MathUtils.lerp(-4.8, 3.4, u),
            0.1 + Math.sin(u * Math.PI) * 0.5 + u * 0.6,
            THREE.MathUtils.lerp(3.4, -0.58, u)
          );
        }
      });

      // Battery bars gentle charge ripple
      station.batteryBars.forEach((barMat, bIdx) => {
        const pulse = 0.65 + Math.sin(simTime * 2.5 - bIdx * 0.7) * 0.35;
        barMat.emissiveIntensity = pulse;
      });

      // -----------------------------------------------------------------------
      // SMOOTH DAMPED CAMERA PRESET INTERPOLATION
      // -----------------------------------------------------------------------
      if (cameraTransitionRef.current.active) {
        _camGoalPos.copy(cameraTransitionRef.current.pos);
        _camGoalTarget.copy(cameraTransitionRef.current.target);

        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoalPos.x, 5.5, rawDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoalPos.y, 5.5, rawDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoalPos.z, 5.5, rawDt);

        controls.target.x = THREE.MathUtils.damp(controls.target.x, _camGoalTarget.x, 5.5, rawDt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _camGoalTarget.y, 5.5, rawDt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _camGoalTarget.z, 5.5, rawDt);

        if (
          camera.position.distanceTo(_camGoalPos) < 0.04 &&
          controls.target.distanceTo(_camGoalTarget) < 0.04
        ) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    // 10. Clean disposal on unmount
    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      controls.removeEventListener('start', onControlStart);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      textures.dispose();
      envTarget.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else if (mesh.material) {
            mesh.material.dispose();
          }
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div className="w-full h-[440px] sm:h-[500px] lg:h-[520px] rounded-2xl bg-[#14171C] text-white border border-neutral-800 flex flex-col items-center justify-center p-6 text-center space-y-2">
        <span className="font-mono text-xs text-amber-400 font-bold">SUNSTRIDE 3D STATION SCENE</span>
        <p className="text-sm text-neutral-300 max-w-md">
          Interactive WebGL rendering is unavailable on this browser environment. Explore the Interactive Lab for full interactive schematics.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={viewportRef}
      id="hero-3d-station-viewport"
      className={
        isFallbackFullscreen
          ? 'fixed inset-0 z-[9999] w-screen h-screen overflow-hidden bg-[#CDE7FB] select-none'
          : isFullscreen
          ? 'relative w-full h-full overflow-hidden bg-[#CDE7FB] select-none'
          : 'relative w-full h-[440px] sm:h-[500px] lg:h-[525px] rounded-2xl overflow-hidden border border-[#CBD5E1] shadow-2xl bg-[#CDE7FB] select-none'
      }
    >
      {/* Dedicated isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Minimal Top-Left Unobtrusive Scene Title & Live Phase Readout (No pulsing dots) */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 flex flex-col gap-1 z-10">
        <div
          className="px-3 py-1.5 rounded-lg border border-white/25 text-white font-mono text-[11px] font-semibold tracking-wide shadow-sm"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.84)' }}
        >
          <span>SunStride 3D Transit Hub</span>
          <span className="mx-2 text-slate-400">·</span>
          <span className="text-emerald-300">{livePhase}</span>
        </div>
      </div>

      {/* Exit Fullscreen Quick Button (shown only while expanded in fullscreen) */}
      {isFullscreen && (
        <button
          id="hero-3d-exit-fullscreen-top"
          onClick={handleToggleFullscreen}
          className="absolute top-3.5 right-3.5 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/25 text-white hover:text-amber-300 font-mono text-[11px] font-bold cursor-pointer shadow-sm transition-colors"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          aria-label="Exit fullscreen 3D view"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Exit Fullscreen</span>
        </button>
      )}

      {/* Collapsible Bottom Control Dock (Zero Viewport Occlusion, Zero backdrop-blur) */}
      <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center w-[95%] max-w-[660px]">
        <button
          id="hero-3d-dock-toggle"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg rounded-b-md text-[10px] font-mono font-bold text-white border border-white/20 cursor-pointer transition-colors"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.88)' }}
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3 h-3 text-amber-300" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3 text-amber-300" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        <div
          className={`w-full transition-all duration-200 ease-out overflow-hidden ${
            dockCollapsed ? 'max-h-0 opacity-0 pointer-events-none' : 'max-h-32 opacity-100'
          }`}
        >
          <div
            className="w-full rounded-xl border border-white/20 px-2.5 py-2 shadow-lg flex flex-wrap items-center justify-between gap-2"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.90)' }}
          >
            {/* Camera View Presets */}
            <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Camera views">
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 pl-1 pr-1.5">
                <Camera className="w-3 h-3 text-emerald-400" />
              </span>
              {CAMERA_PRESETS.map((preset) => {
                const isActive = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    id={`hero-cam-${preset.id}`}
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Playback & Lighting Controls */}
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                id="hero-3d-lighting-toggle"
                onClick={() => setLightingMode((m) => (m === 'day' ? 'golden' : 'day'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-amber-300 text-[11px] font-mono font-semibold cursor-pointer transition-colors"
                title="Switch Day / Golden Hour lighting"
              >
                {lightingMode === 'day' ? (
                  <>
                    <Sun className="w-3.5 h-3.5" />
                    <span>Daylight</span>
                  </>
                ) : (
                  <>
                    <Sunset className="w-3.5 h-3.5" />
                    <span>Golden</span>
                  </>
                )}
              </button>

              <button
                id="hero-3d-play-toggle"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-mono font-bold cursor-pointer transition-colors"
                aria-label={isPlaying ? 'Pause 3D animation' : 'Play 3D animation'}
              >
                {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>

              <button
                id="hero-3d-reset-cam"
                onClick={() => handleSelectPreset(CAMERA_PRESETS[0])}
                className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 text-slate-200 cursor-pointer transition-colors"
                title="Reset camera angle"
                aria-label="Reset camera angle"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                id="hero-3d-fullscreen-toggle"
                onClick={handleToggleFullscreen}
                className="p-1.5 rounded-md bg-slate-800/90 hover:bg-slate-700 text-emerald-300 cursor-pointer transition-colors"
                title={isFullscreen ? 'Exit fullscreen' : 'View fullscreen'}
                aria-label={isFullscreen ? 'Exit fullscreen 3D scene' : 'Open 3D scene in fullscreen'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
