import * as THREE from 'three';
import { HeroTextures } from './textures';

export interface StationHandles {
  group: THREE.Group;
  solarPivot: THREE.Group;
  piezoTiles: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; baseY: number; glow: number }[];
  pidMat: THREE.MeshStandardMaterial;
  batteryBars: THREE.MeshStandardMaterial[];
  wifiRings: THREE.Mesh[];
  canopyStripMat: THREE.MeshStandardMaterial;
  energyOrbs: { mesh: THREE.Mesh; lane: 'solar' | 'piezo' | 'road'; t: number }[];
  walkingPerson: {
    group: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
  };
  sittingPerson: THREE.Group;
  standingPerson: THREE.Group;
}

export interface BusHandles {
  group: THREE.Group;
  wheels: THREE.Group[];
  brakeMats: THREE.MeshStandardMaterial[];
  rfidTagMat: THREE.MeshStandardMaterial;
  headlightCones: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
}

export interface CarHandles {
  group: THREE.Group;
  wheels: THREE.Group[];
  shadowPlane: THREE.Mesh;
}

export interface EnvironmentHandles {
  group: THREE.Group;
  rfidWaves: THREE.Mesh[];
  rfidBeaconMat: THREE.MeshStandardMaterial;
  roadVoltStrips: THREE.MeshStandardMaterial[];
  clouds: { group: THREE.Group; speed: number; baseX: number }[];
  sunGroup: THREE.Group;
  lampGlowMats: THREE.MeshStandardMaterial[];
}

function createRoundedBoxShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createPersonModel(
  shirtColor: number,
  pantsColor: number,
  skinColor: number,
  backpackColor?: number
): {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
} {
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.68, metalness: 0.02 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.78, metalness: 0.04 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.85, metalness: 0.02 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.1 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

  // Legs pivoted at hips (y = 0.78)
  const makeLeg = (xOff: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.78, 0);
    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.48, 6, 10), pantsMat);
    legMesh.position.y = -0.34;
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.28), shoeMat);
    shoe.position.set(0, -0.73, 0.05);
    shoe.castShadow = true;
    legPivot.add(legMesh, shoe);
    return legPivot;
  };

  const leftLeg = makeLeg(-0.11);
  const rightLeg = makeLeg(0.11);
  group.add(leftLeg, rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.36, 8, 12), shirtMat);
  torso.scale.set(1.05, 1, 0.74);
  torso.position.y = 1.06;
  torso.castShadow = true;
  group.add(torso);

  // Optional backpack
  if (backpackColor !== undefined) {
    const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.7, metalness: 0.08 });
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), packMat);
    pack.position.set(0, 1.08, -0.17);
    pack.castShadow = true;
    group.add(pack);
  }

  // Arms pivoted at shoulders (y = 1.24)
  const makeArm = (xOff: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOff, 1.24, 0);
    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.36, 6, 8), shirtMat);
    armMesh.position.y = -0.22;
    armMesh.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
    hand.position.y = -0.45;
    armPivot.add(armMesh, hand);
    return armPivot;
  };

  const leftArm = makeArm(-0.24);
  const rightArm = makeArm(0.24);
  group.add(leftArm, rightArm);

  // Head + Hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), skinMat);
  head.position.y = 1.52;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.152, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.position.set(0, 1.54, -0.015);
  hair.rotation.x = -0.18;
  group.add(head, hair);

  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

export function buildBusStation(textures: HeroTextures, isSoftwareGl: boolean): StationHandles {
  const group = new THREE.Group();
  // Grounded on raised platform y = 0.18
  group.position.set(0, 0.18, -2.35);

  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e242b,
    roughness: 0.32,
    metalness: 0.78,
  });
  const brushedAluminumMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.24,
    metalness: 0.85,
  });
  const accentEmeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.35,
    metalness: 0.4,
    emissive: 0x059669,
    emissiveIntensity: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    roughness: 0.08,
    metalness: 0.05,
    transmission: isSoftwareGl ? 0 : 0.72,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 0.92,
    ior: 1.5,
    thickness: 0.15,
    depthWrite: false,
  });

  // 1. Station concrete pad insert
  const padMesh = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 0.04, 3.2),
    new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.88, metalness: 0.04 })
  );
  padMesh.position.set(0, 0.02, 0);
  padMesh.receiveShadow = true;
  group.add(padMesh);

  // 2. StepVolt Piezoelectric Kinetic Floor Tiles (6 glowing tiles along boarding apron)
  const piezoTiles: StationHandles['piezoTiles'] = [];
  for (let i = 0; i < 6; i++) {
    const px = -2.3 + i * 0.92;
    const pz = 1.05;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.84), steelDarkMat);
    tray.position.set(px, 0.04, pz);
    group.add(tray);

    const tileMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.28,
      metalness: 0.35,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.25,
    });
    const tileMesh = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.76), tileMat);
    const baseY = 0.062;
    tileMesh.position.set(px, baseY, pz);
    tileMesh.receiveShadow = true;
    group.add(tileMesh);
    piezoTiles.push({ mesh: tileMesh, mat: tileMat, baseY, glow: 0.25 });
  }

  // 3. Structural Columns (3 cantilevered columns with base plates & gussets)
  const columnXs = [-3.4, 0, 3.4];
  columnXs.forEach((cx) => {
    const colGroup = new THREE.Group();
    colGroup.position.set(cx, 0.04, -1.08);

    const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), brushedAluminumMat);
    basePlate.position.y = 0.03;
    colGroup.add(basePlate);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.95, 0.22), steelDarkMat);
    post.position.y = 1.5;
    post.castShadow = true;
    post.receiveShadow = true;
    colGroup.add(post);

    // Emerald trim inlay
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.6, 0.235), accentEmeraldMat);
    trim.position.y = 1.48;
    colGroup.add(trim);

    // Cantilevered roof arm extending forward
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 2.55), steelDarkMat);
    arm.position.set(0, 2.92, 1.05);
    arm.rotation.x = -0.06;
    arm.castShadow = true;
    colGroup.add(arm);

    group.add(colGroup);
  });

  // 4. Sculpted Curved Glass & Aluminum Roof Canopy
  const canopyFrame = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.11, 2.75), steelDarkMat);
  canopyFrame.position.set(0, 3.04, 0.05);
  canopyFrame.rotation.x = -0.06;
  canopyFrame.castShadow = true;
  group.add(canopyFrame);

  const canopyGlass = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.05, 2.45), glassMat);
  canopyGlass.position.set(0, 3.09, 0.05);
  canopyGlass.rotation.x = -0.06;
  canopyGlass.renderOrder = 2;
  group.add(canopyGlass);

  // Under-canopy warm/emerald LED light strip
  const canopyStripMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.75,
    roughness: 0.2,
  });
  const canopyStrip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.035, 0.08), canopyStripMat);
  canopyStrip.position.set(0, 2.96, 0.65);
  group.add(canopyStrip);

  // Overhead Station Name Fascia Sign
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.34, 0.14), steelDarkMat);
  fascia.position.set(-1.3, 3.24, 1.32);
  const fasciaAccent = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.22, 0.03),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    })
  );
  fasciaAccent.position.set(-1.3, 3.24, 1.39);
  group.add(fascia, fasciaAccent);

  // 5. Rear Architectural Glass Panels + Route Map Board
  [-1.7, 1.7].forEach((gx) => {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(3.15, 2.35, 0.05), glassMat);
    panel.position.set(gx, 1.45, -1.06);
    panel.renderOrder = 2;
    group.add(panel);
  });

  // Route Map Glass Box (left bay)
  const mapHousing = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.15, 0.12), steelDarkMat);
  mapHousing.position.set(-1.7, 1.52, -0.98);
  mapHousing.castShadow = true;
  const mapFace = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 1.0),
    new THREE.MeshStandardMaterial({
      map: textures.routeMap,
      emissive: 0xffffff,
      emissiveMap: textures.routeMap,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    })
  );
  mapFace.position.set(-1.7, 1.52, -0.91);
  group.add(mapHousing, mapFace);

  // 6. SunStride Live e-Paper / LED PID Screen (right bay)
  const pidHousing = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.25, 0.16), steelDarkMat);
  pidHousing.position.set(1.7, 1.62, -0.94);
  pidHousing.castShadow = true;

  const pidMat = new THREE.MeshStandardMaterial({
    map: textures.pidTexture,
    emissive: 0xffffff,
    emissiveMap: textures.pidTexture,
    emissiveIntensity: 0.65,
    roughness: 0.2,
  });
  const pidScreen = new THREE.Mesh(new THREE.PlaneGeometry(2.18, 1.08), pidMat);
  pidScreen.position.set(1.7, 1.62, -0.855);
  group.add(pidHousing, pidScreen);

  // 7. Ergonomic Teak Bench
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-1.4, 0.04, -0.45);
  const teakMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.62, metalness: 0.05 });
  [-0.95, 0, 0.95].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.48), steelDarkMat);
    leg.position.set(lx, 0.22, 0);
    leg.castShadow = true;
    benchGroup.add(leg);
  });
  for (let s = 0; s < 4; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.05, 0.1), teakMat);
    slat.position.set(0, 0.46, -0.18 + s * 0.12);
    slat.castShadow = true;
    benchGroup.add(slat);
  }
  group.add(benchGroup);

  // 8. SunTrack Articulating Solar Rooftop Array
  const solarMountBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.26, 12), brushedAluminumMat);
  solarMountBase.position.set(0.6, 3.19, -0.05);
  group.add(solarMountBase);

  const solarPivot = new THREE.Group();
  solarPivot.position.set(0.6, 3.36, -0.05);

  const panelSupportBar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.14), brushedAluminumMat);
  solarPivot.add(panelSupportBar);

  [-1.25, 1.25].forEach((px) => {
    const panelBacking = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.65), brushedAluminumMat);
    panelBacking.position.set(px, 0.04, 0);
    panelBacking.castShadow = true;
    solarPivot.add(panelBacking);

    const cells = new THREE.Mesh(
      new THREE.PlaneGeometry(2.08, 1.54),
      new THREE.MeshPhysicalMaterial({
        map: textures.solar,
        roughness: 0.16,
        metalness: 0.35,
        clearcoat: 0.95,
        clearcoatRoughness: 0.08,
      })
    );
    cells.rotation.x = -Math.PI / 2;
    cells.position.set(px, 0.073, 0);
    solarPivot.add(cells);
  });
  group.add(solarPivot);

  // 9. SunStride Station Core & Battery Cabinet (Right column flank)
  const coreBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.35, 0.42), steelDarkMat);
  coreBox.position.set(3.4, 0.72, -0.58);
  coreBox.castShadow = true;
  group.add(coreBox);

  const coreFacePlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 1.12, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 })
  );
  coreFacePlate.position.set(3.4, 0.74, -0.36);
  group.add(coreFacePlate);

  // 4 Battery Charge Bars on Core Box
  const batteryBars: THREE.MeshStandardMaterial[] = [];
  for (let b = 0; b < 4; b++) {
    const barMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0.8,
      roughness: 0.2,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.03), barMat);
    bar.position.set(3.4, 0.45 + b * 0.15, -0.335);
    group.add(bar);
    batteryBars.push(barMat);
  }

  // 10. ESP8266 2.4 GHz Local Wi-Fi Mast + Pulsing Rings
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.95, 10), brushedAluminumMat);
  mast.position.set(3.4, 3.45, -0.95);
  const mastTip = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.2,
      roughness: 0.2,
    })
  );
  mastTip.position.set(3.4, 3.94, -0.95);
  group.add(mast, mastTip);

  const wifiRings: THREE.Mesh[] = [];
  for (let r = 0; r < 3; r++) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(3.4, 3.94, -0.95);
    group.add(ring);
    wifiRings.push(ring);
  }

  // 11. Animated Energy Flow Orbs (Solar -> Battery, Piezo -> Battery, RoadVolt -> Battery)
  const energyOrbs: StationHandles['energyOrbs'] = [];
  for (let i = 0; i < 4; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    group.add(orb);
    energyOrbs.push({ mesh: orb, lane: 'solar', t: i * 0.25 });
  }
  for (let i = 0; i < 3; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee })
    );
    group.add(orb);
    energyOrbs.push({ mesh: orb, lane: 'piezo', t: i * 0.33 });
  }
  for (let i = 0; i < 3; i++) {
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    group.add(orb);
    energyOrbs.push({ mesh: orb, lane: 'road', t: i * 0.33 });
  }

  // 12. Stylized Commuters (1 walking on StepVolt tiles, 1 sitting, 1 waiting near PID)
  const walkingPerson = createPersonModel(0xf59e0b, 0x1e3a8a, 0xd99b72, 0x0f766e);
  walkingPerson.group.position.set(-2.4, 0.08, 1.05);
  walkingPerson.group.rotation.y = Math.PI / 2;
  group.add(walkingPerson.group);

  const sittingModel = createPersonModel(0xec4899, 0x334155, 0xc6865c);
  sittingModel.group.position.set(-1.35, 0.2, -0.45);
  sittingModel.leftLeg.rotation.x = -Math.PI / 2.2;
  sittingModel.rightLeg.rotation.x = -Math.PI / 2.2;
  group.add(sittingModel.group);

  const standingModel = createPersonModel(0x0ea5e9, 0x1e293b, 0xe0ac82, 0xf59e0b);
  standingModel.group.position.set(1.5, 0.04, -0.15);
  standingModel.group.rotation.y = Math.PI * 0.9;
  group.add(standingModel.group);

  return {
    group,
    solarPivot,
    piezoTiles,
    pidMat,
    batteryBars,
    wifiRings,
    canopyStripMat,
    energyOrbs,
    walkingPerson,
    sittingPerson: sittingModel.group,
    standingPerson: standingModel.group,
  };
}

export function buildSmartBus(textures: HeroTextures, isSoftwareGl: boolean): BusHandles {
  const group = new THREE.Group();

  // Vibrant teal-emerald & crisp white + amber transit livery
  const tealMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d9488,
    roughness: 0.24,
    metalness: 0.35,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12,
  });
  const whiteUpperMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 0.8,
    clearcoatRoughness: 0.14,
  });
  const amberTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.32,
    metalness: 0.25,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.65,
    metalness: 0.25,
  });
  const windowMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.85 : 0.88,
  });

  // 1. Lower sculpted chassis body (length 7.6m along X, height 1.15m, width 2.25m along Z)
  const lowerShape = createRoundedBoxShape(7.6, 1.18, 0.24);
  const lowerGeo = new THREE.ExtrudeGeometry(lowerShape, {
    depth: 2.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  lowerGeo.center();
  const lowerBody = new THREE.Mesh(lowerGeo, tealMat);
  lowerBody.position.set(0, 1.02, 0);
  lowerBody.castShadow = true;
  lowerBody.receiveShadow = true;
  group.add(lowerBody);

  // 2. Upper cabin section
  const upperShape = createRoundedBoxShape(7.35, 1.32, 0.22);
  const upperGeo = new THREE.ExtrudeGeometry(upperShape, {
    depth: 2.08,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 3,
  });
  upperGeo.center();
  const upperBody = new THREE.Mesh(upperGeo, whiteUpperMat);
  upperBody.position.set(-0.06, 2.18, 0);
  upperBody.castShadow = true;
  group.add(upperBody);

  // 3. Vibrant amber waist belt + skirt bumper
  const belt = new THREE.Mesh(new THREE.BoxGeometry(7.72, 0.14, 2.34), amberTrimMat);
  belt.position.set(0, 1.56, 0);
  group.add(belt);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 2.28), darkTrimMat);
  frontBumper.position.set(3.8, 0.56, 0);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 2.28), darkTrimMat);
  rearBumper.position.set(-3.8, 0.56, 0);
  group.add(frontBumper, rearBumper);

  // 4. Panoramic Windshield & Side Windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 1.92), windowMat);
  windshield.position.set(3.67, 2.14, 0);
  windshield.rotation.z = 0.08;
  group.add(windshield);

  [-1.11, 1.11].forEach((sideZ) => {
    for (let w = 0; w < 4; w++) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.86, 0.06), windowMat);
      win.position.set(-2.35 + w * 1.58, 2.18, sideZ);
      group.add(win);
    }
  });

  // 5. Front Digital LED Destination Header ("24A · SUNSTRIDE EXPRESS")
  const signBox = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.36),
    new THREE.MeshStandardMaterial({
      map: textures.busSign,
      emissive: 0xffffff,
      emissiveMap: textures.busSign,
      emissiveIntensity: 0.78,
      roughness: 0.2,
    })
  );
  signBox.rotation.y = Math.PI / 2;
  signBox.position.set(3.74, 2.7, 0);
  group.add(signBox);

  // Side route sign facing station
  const sideSign = signBox.clone();
  sideSign.rotation.y = Math.PI;
  sideSign.position.set(0.4, 2.75, -1.12);
  group.add(sideSign);

  // 6. Roof EV Battery & HVAC Pod + Solar Assist Strip
  const roofPod = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.26, 1.55), darkTrimMat);
  roofPod.position.set(-0.4, 2.98, 0);
  roofPod.castShadow = true;
  const roofSolar = new THREE.Mesh(
    new THREE.PlaneGeometry(3.5, 1.35),
    new THREE.MeshStandardMaterial({ map: textures.solar, roughness: 0.18, metalness: 0.4 })
  );
  roofSolar.rotation.x = -Math.PI / 2;
  roofSolar.position.set(-0.4, 3.115, 0);
  group.add(roofPod, roofSolar);

  // 7. RFID Passive Tag Transponder Unit on Nose & Left Side
  const rfidTagMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const rfidTag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.44), rfidTagMat);
  rfidTag.position.set(3.84, 1.12, -0.68);
  group.add(rfidTag);

  // 8. Headlights + Volumetric Light Cones
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfef08a,
    emissiveIntensity: 1.5,
  });
  const headlightCones: THREE.Mesh[] = [];
  [-0.78, 0.78].forEach((lz) => {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.34), headlightMat);
    lamp.position.set(3.88, 0.85, lz);
    group.add(lamp);

    const coneGeo = new THREE.ConeGeometry(0.65, 3.4, 16, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.z = Math.PI / 2;
    cone.position.set(5.55, 0.72, lz);
    group.add(cone);
    headlightCones.push(cone);
  });

  // 9. Tail / Brake Lights
  const brakeMats: THREE.MeshStandardMaterial[] = [];
  [-0.82, 0.82].forEach((lz) => {
    const brakeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.7,
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.3), brakeMat);
    tail.position.set(-3.87, 0.95, lz);
    group.add(tail);
    brakeMats.push(brakeMat);
  });

  // 10. Side Mirrors
  [-1.22, 1.22].forEach((mz) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.2), darkTrimMat);
    arm.position.set(3.68, 2.05, mz);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.14), darkTrimMat);
    mirror.position.set(3.8, 1.94, mz * 1.06);
    group.add(arm, mirror);
  });

  // 11. 4 Articulated Wheels (Rubber Tire + Silver Alloy Hub + Lug Cap)
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.85 });
  const wheels: THREE.Group[] = [];

  const wheelCoords = [
    [2.3, 0.42, -1.04],
    [2.3, 0.42, 1.04],
    [-2.25, 0.42, -1.04],
    [-2.25, 0.42, 1.04],
  ];

  wheelCoords.forEach(([wx, wy, wz]) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, wy, wz);

    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 22), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wGroup.add(tire);

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.3, 14), rimMat);
    rim.rotation.x = Math.PI / 2;
    wGroup.add(rim);

    // Cross spokes so wheel spin is unmistakably visible!
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.31), amberTrimMat);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.31), amberTrimMat);
    wGroup.add(spoke1, spoke2);

    group.add(wGroup);
    wheels.push(wGroup);
  });

  // Soft contact shadow directly under bus
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 3.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.02, 0);
  group.add(shadowPlane);

  return { group, wheels, brakeMats, rfidTagMat, headlightCones, shadowPlane };
}

export function buildCityCar(textures: HeroTextures, bodyColor: number): CarHandles {
  const group = new THREE.Group();

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.22,
    metalness: 0.45,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.58, 1.56), paintMat);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;
  group.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.52, 1.38), glassMat);
  cabin.position.set(0.1, 1.06, 0);
  cabin.castShadow = true;
  group.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 1.34), paintMat);
  roof.position.set(0.1, 1.33, 0);
  group.add(roof);

  // Lights (car moves along -X so front is -X)
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfef08a, emissiveIntensity: 1.2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 });
  [-0.54, 0.54].forEach((lz) => {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22), headMat);
    h.position.set(-1.7, 0.58, lz);
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.22), tailMat);
    t.position.set(1.7, 0.58, lz);
    group.add(h, t);
  });

  const wheels: THREE.Group[] = [];
  [
    [-1.02, 0.3, -0.78],
    [-1.02, 0.3, 0.78],
    [1.02, 0.3, -0.78],
    [1.02, 0.3, 0.78],
  ].forEach(([wx, wy, wz]) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16), tireMat);
    tire.rotation.x = Math.PI / 2;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.22, 10), rimMat);
    rim.rotation.x = Math.PI / 2;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.23), rimMat);
    wg.add(tire, rim, bar);
    group.add(wg);
    wheels.push(wg);
  });

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(4.0, 2.1),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  group.add(shadowPlane);

  return { group, wheels, shadowPlane };
}

function createTree(scale: number, foliageTint: number): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92, metalness: 0.02 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: foliageTint, roughness: 0.76, metalness: 0.02 });
  const leafMat2 = new THREE.MeshStandardMaterial({
    color: new THREE.Color(foliageTint).offsetHSL(0.03, 0.06, 0.08),
    roughness: 0.72,
    metalness: 0.02,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.9, 8), trunkMat);
  trunk.position.y = 0.95;
  trunk.castShadow = true;
  tree.add(trunk);

  const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), leafMat1);
  crown1.position.set(0, 2.35, 0);
  crown1.castShadow = true;
  const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 1), leafMat2);
  crown2.position.set(0.55, 2.05, 0.35);
  crown2.castShadow = true;
  const crown3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), leafMat2);
  crown3.position.set(-0.5, 2.15, -0.3);
  crown3.castShadow = true;

  tree.add(crown1, crown2, crown3);
  tree.scale.setScalar(scale);
  return tree;
}

export function buildEnvironment(textures: HeroTextures): EnvironmentHandles {
  const group = new THREE.Group();

  // 1. Expansive Lush Civic Terrain Ground extending into fog
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0x5ea84f,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), terrainMat);
  terrain.rotation.x = -Math.PI / 2;
  terrain.receiveShadow = true;
  group.add(terrain);

  // Decorative landscaped grass park strips near & far
  const parkStrip = new THREE.Mesh(
    new THREE.BoxGeometry(90, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: 0x4b9440, roughness: 0.9 })
  );
  parkStrip.position.set(0, 0.02, -13.5);
  parkStrip.receiveShadow = true;
  group.add(parkStrip);

  // 2. Main 2-Lane Asphalt Road (z from 0.0 to +6.4)
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road,
    roughness: 0.82,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(96, 6.4), roadMat);
  roadMesh.rotation.x = -Math.PI / 2;
  roadMesh.position.set(0, 0.03, 3.2);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Bus Bay Pull-in Asphalt Apron right beside station
  const bayMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.8,
    metalness: 0.06,
  });
  const bayApron = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.04, 1.35), bayMat);
  bayApron.position.set(0, 0.025, 0.55);
  bayApron.receiveShadow = true;
  group.add(bayApron);

  // Zebra Crosswalk to the right of the station
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  for (let i = 0; i < 6; i++) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.015, 0.55), stripeMat);
    stripe.position.set(9.2, 0.038, 0.65 + i * 1.0);
    stripe.receiveShadow = true;
    group.add(stripe);
  }

  // 3. RoadVolt Speed-Breaker Kinetic Strip across Bus Approach Lane
  const roadVoltStrips: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 3; i++) {
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.3,
      roughness: 0.35,
      metalness: 0.4,
    });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.065, 2.65), stripMat);
    strip.position.set(-5.3 + i * 0.44, 0.045, 1.55);
    strip.castShadow = true;
    group.add(strip);
    roadVoltStrips.push(stripMat);
  }

  // 4. Raised Station Sidewalk Platform & Tactile Yellow Safety Edge
  const sidewalk = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.18, 5.2),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.85, metalness: 0.05 })
  );
  sidewalk.position.set(0, 0.09, -2.6);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const tactileStrip = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.025, 0.28),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.55, metalness: 0.1 })
  );
  tactileStrip.position.set(0, 0.19, -0.2);
  tactileStrip.receiveShadow = true;
  group.add(tactileStrip);

  // Far Sidewalk
  const farSidewalk = new THREE.Mesh(
    new THREE.BoxGeometry(44, 0.18, 3.4),
    new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.85 })
  );
  farSidewalk.position.set(0, 0.09, 8.1);
  farSidewalk.receiveShadow = true;
  group.add(farSidewalk);

  // 5. RFID Roadside Interrogation Pylon (-7.6, 0.18, -0.45)
  const pylonGroup = new THREE.Group();
  pylonGroup.position.set(-7.6, 0.18, -0.48);

  const pylonPost = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 2.35, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.78 })
  );
  pylonPost.position.y = 1.18;
  pylonPost.castShadow = true;
  pylonGroup.add(pylonPost);

  const rfidHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.65, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.6 })
  );
  rfidHead.position.y = 2.45;
  rfidHead.castShadow = true;
  pylonGroup.add(rfidHead);

  const rfidBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const rfidEmitterFace = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.05), rfidBeaconMat);
  rfidEmitterFace.position.set(0, 2.45, 0.22);
  pylonGroup.add(rfidEmitterFace);

  const pylonDome = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), rfidBeaconMat);
  pylonDome.position.set(0, 2.84, 0);
  pylonGroup.add(pylonDome);
  group.add(pylonGroup);

  // Concentric RFID Scan Wave Rings emanating toward road
  const rfidWaves: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const waveMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.34, 28), waveMat);
    wave.position.set(-7.6, 2.45, -0.15);
    wave.rotation.x = 0.25;
    group.add(wave);
    rfidWaves.push(wave);
  }

  // 6. Solar Streetlamps along the sidewalk
  const lampGlowMats: THREE.MeshStandardMaterial[] = [];
  [-12.5, 6.8, 15.0].forEach((lx) => {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(lx, 0.18, -4.4);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.1, 4.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 })
    );
    pole.position.y = 2.2;
    pole.castShadow = true;
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.8 })
    );
    arm.position.set(0, 4.35, 0.62);
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.4,
    });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.44), glowMat);
    bulb.position.set(0, 4.28, 1.15);
    const miniPv = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.04, 0.42),
      new THREE.MeshStandardMaterial({ map: textures.solar, roughness: 0.2, metalness: 0.4 })
    );
    miniPv.position.set(0, 4.48, 0.08);
    miniPv.rotation.x = 0.22;

    lampGroup.add(pole, arm, bulb, miniPv);
    group.add(lampGroup);
    lampGlowMats.push(glowMat);
  });

  // 7. Colorful Boulevard Trees & Flower Planters
  const treeSpecs: [number, number, number, number][] = [
    [-11.2, -7.2, 1.08, 0x22c55e],
    [-6.8, -8.5, 0.92, 0x16a34a],
    [6.6, -7.6, 1.15, 0x10b981],
    [12.2, -8.2, 0.96, 0x4ade80],
    [-15.5, 9.2, 1.05, 0x16a34a],
    [-3.2, 9.4, 0.9, 0x22c55e],
    [10.8, 9.1, 1.12, 0x10b981],
  ];
  treeSpecs.forEach(([tx, tz, sc, col]) => {
    const t = createTree(sc, col);
    t.position.set(tx, 0, tz);
    group.add(t);
  });

  // Marigold & Bougainvillea Planters flanking station
  [-5.2, 5.2].forEach((px) => {
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.42, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 })
    );
    planter.position.set(px, 0.39, -3.5);
    planter.castShadow = true;
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.06, 0.76),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 })
    );
    soil.position.set(px, 0.59, -3.5);
    group.add(planter, soil);

    const bloomColors = [0xf59e0b, 0xf43f5e, 0xfbbf24, 0xec4899];
    for (let b = 0; b < 5; b++) {
      const bush = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 })
      );
      bush.position.set(px - 0.46 + b * 0.23, 0.72, -3.5 + (b % 2 === 0 ? 0.1 : -0.1));
      const flower = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshStandardMaterial({ color: bloomColors[b % bloomColors.length], roughness: 0.5 })
      );
      flower.position.set(bush.position.x, 0.87, bush.position.z);
      group.add(bush, flower);
    }
  });

  // 8. Distant Pastel Civic Skyline Silhouette (adds depth & horizon richness)
  const skylineColors = [0xcbd5e1, 0xbfdbfe, 0xddd6fe, 0xbef264, 0xfde68a];
  for (let i = 0; i < 16; i++) {
    const bx = -46 + i * 6.1 + Math.sin(i * 2.1) * 1.1;
    const bh = 5.5 + ((i * 3.7) % 9.5);
    const bw = 3.2 + (i % 3) * 0.9;
    const building = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, 3.6),
      new THREE.MeshStandardMaterial({
        color: skylineColors[i % skylineColors.length],
        roughness: 0.85,
        metalness: 0.08,
      })
    );
    building.position.set(bx, bh / 2 - 0.1, -28 - (i % 2) * 5);
    group.add(building);
  }

  // 9. Stylized Multi-Puff Drifting Clouds
  const clouds: EnvironmentHandles['clouds'] = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0,
  });
  const cloudPositions: [number, number, number, number][] = [
    [-16, 13.5, -16, 0.35],
    [2, 15.2, -20, 0.25],
    [18, 12.8, -14, 0.42],
  ];
  cloudPositions.forEach(([cx, cy, cz, spd]) => {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 10), cloudMat);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.05, 12, 10), cloudMat);
    p2.position.set(1.2, -0.25, 0.1);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(0.95, 12, 10), cloudMat);
    p3.position.set(-1.15, -0.3, -0.1);
    cg.add(p1, p2, p3);
    cg.scale.set(1.4, 0.85, 0.95);
    group.add(cg);
    clouds.push({ group: cg, speed: spd, baseX: cx });
  });

  // 10. Vibrant Sun Sphere & Volumetric Halo
  const sunGroup = new THREE.Group();
  sunGroup.position.set(-16, 16, -24);
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  const sunHalo = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.25, depthWrite: false })
  );
  sunGroup.add(sunCore, sunHalo);
  group.add(sunGroup);

  return {
    group,
    rfidWaves,
    rfidBeaconMat,
    roadVoltStrips,
    clouds,
    sunGroup,
    lampGlowMats,
  };
}
