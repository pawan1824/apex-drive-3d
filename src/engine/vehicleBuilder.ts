import * as THREE from 'three';
import { CarSpec } from '../types/game';
import { ProceduralTextureSet } from './proceduralTextures';

export interface PlayerVehicleRig {
  root: THREE.Group;
  chassisPivot: THREE.Group;
  steeringWheelPivot: THREE.Group;
  flSteerPivot: THREE.Group;
  frSteerPivot: THREE.Group;
  wheelMeshes: THREE.Group[]; // [FL, FR, RL, RR] spin around X
  wheelBasePositions: THREE.Vector3[];
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat: THREE.MeshStandardMaterial;
  headlightLeft: THREE.SpotLight;
  headlightRight: THREE.SpotLight;
  headlightLensMat: THREE.MeshStandardMaterial;
  paintMat: THREE.MeshPhysicalMaterial;
  nitroFlames: THREE.Mesh[];
  underglowMat: THREE.MeshBasicMaterial;
  underglowLight: THREE.PointLight | null;
  cockpitAnchor: THREE.Object3D;
  hoodAnchor: THREE.Object3D;
  wheelRadius: number;
}

function createBodyProfileShape(spec: CarSpec): THREE.Shape {
  const L = spec.bodyLength;
  const H = spec.bodyHeight;
  const halfL = L * 0.5;
  const shape = new THREE.Shape();

  // Profile drawn in (z_forward_negative -> x_2d, y_up -> y_2d)
  // After extruding along +X and rotating Y by -Math.PI/2, +X_shape becomes -Z (forward)!
  // Wait: let's keep it crystal clear:
  // Draw profile with x = forward (+halfL is front bumper, -halfL is rear bumper), y = height from ground.
  // Then rotate mesh by rotation.y = Math.PI / 2 so +X_shape points along -Z (car forward)!
  const groundClearance = 0.16;
  shape.moveTo(-halfL, groundClearance + 0.08);
  shape.lineTo(halfL - 0.12, groundClearance);

  if (spec.category === 'supercar') {
    // Low aggressive wedge nose
    shape.lineTo(halfL, groundClearance + 0.24);
    shape.lineTo(halfL - 0.55, groundClearance + 0.44);
    shape.lineTo(halfL - 1.45, groundClearance + 0.56);
    shape.lineTo(halfL - 2.15, H); // Steep windshield
    shape.lineTo(-halfL + 1.35, H);
    shape.lineTo(-halfL + 0.22, groundClearance + 0.62); // Engine deck
    shape.lineTo(-halfL, groundClearance + 0.55);
  } else if (spec.category === 'sports') {
    // Classic long-hood fastback coupe
    shape.lineTo(halfL, groundClearance + 0.28);
    shape.lineTo(halfL - 0.45, groundClearance + 0.52);
    shape.lineTo(halfL - 1.55, groundClearance + 0.64);
    shape.lineTo(halfL - 2.25, H);
    shape.lineTo(-halfL + 1.25, H - 0.02);
    shape.lineTo(-halfL + 0.2, groundClearance + 0.66);
    shape.lineTo(-halfL, groundClearance + 0.56);
  } else {
    // Executive Sedan 3-box silhouette
    shape.lineTo(halfL, groundClearance + 0.34);
    shape.lineTo(halfL - 0.4, groundClearance + 0.58);
    shape.lineTo(halfL - 1.45, groundClearance + 0.68);
    shape.lineTo(halfL - 2.1, H);
    shape.lineTo(-halfL + 1.15, H);
    shape.lineTo(-halfL + 0.65, groundClearance + 0.72);
    shape.lineTo(-halfL + 0.08, groundClearance + 0.68);
    shape.lineTo(-halfL, groundClearance + 0.52);
  }
  shape.closePath();
  return shape;
}

function buildWheelAssembly(
  radius: number,
  width: number,
  rimColor: number,
  caliperColor: number
): THREE.Group {
  const wheelGroup = new THREE.Group();

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.22,
    metalness: 0.92,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.35,
    metalness: 0.88,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.35,
    metalness: 0.4,
  });

  // Tire cylinder (aligned along X axis)
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  // Sidewall bevel rings
  const rimRadius = radius * 0.66;
  const barrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width * 0.92, 20);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  wheelGroup.add(barrel);

  // 5-Spoke Alloy Rim
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spokeGeo = new THREE.BoxGeometry(width * 0.96, rimRadius * 0.19, rimRadius * 1.85);
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.rotation.x = angle;
    wheelGroup.add(spoke);
  }

  // Center Hub Cap
  const hubGeo = new THREE.CylinderGeometry(rimRadius * 0.24, rimRadius * 0.24, width * 1.02, 16);
  hubGeo.rotateZ(Math.PI / 2);
  wheelGroup.add(new THREE.Mesh(hubGeo, rimMat));

  // Brake Rotor + Caliper
  const rotorGeo = new THREE.CylinderGeometry(rimRadius * 0.78, rimRadius * 0.78, width * 0.35, 18);
  rotorGeo.rotateZ(Math.PI / 2);
  wheelGroup.add(new THREE.Mesh(rotorGeo, discMat));

  const caliperGeo = new THREE.BoxGeometry(width * 0.48, radius * 0.34, radius * 0.26);
  const caliper = new THREE.Mesh(caliperGeo, caliperMat);
  caliper.position.set(0, radius * 0.22, -radius * 0.24);
  wheelGroup.add(caliper);

  return wheelGroup;
}

export function buildPlayerVehicle(
  spec: CarSpec,
  paintHex: string,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): PlayerVehicleRig {
  const root = new THREE.Group();
  const chassisPivot = new THREE.Group();
  root.add(chassisPivot);

  const halfW = spec.bodyWidth * 0.5;
  const halfL = spec.bodyLength * 0.5;
  const wheelRadius = spec.category === 'sedan' ? 0.35 : 0.34;
  const wheelWidth = 0.27;

  // Materials
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paintHex),
    metalness: 0.65,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });

  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x15181e,
    roughness: 0.55,
    metalness: 0.3,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonFiberMap,
    roughness: 0.35,
    metalness: 0.2,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.1,
    metalness: 0.96,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.35,
    metalness: 0.0,
    transparent: true,
    opacity: 0.04,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: 0.0,
    envMapIntensity: 0.04,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x1e2026,
    roughness: 0.72,
    metalness: 0.08,
  });

  const headlightLensMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 1.8,
    roughness: 0.1,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });

  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.2,
  });

  // 1. Lower Chassis / Floorpan + Side Skirts (leaves upper cabin open inside for cockpit view!)
  const lowerHullGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.94, 0.36, spec.bodyLength * 0.96);
  const lowerHull = new THREE.Mesh(lowerHullGeo, paintMat);
  lowerHull.position.set(0, 0.36, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  chassisPivot.add(lowerHull);

  // Side Skirts / Carbon Rocker Panels
  const skirtGeo = new THREE.BoxGeometry(spec.bodyWidth + 0.02, 0.1, spec.bodyLength * 0.56);
  const skirt = new THREE.Mesh(skirtGeo, carbonMat);
  skirt.position.set(0, 0.2, 0);
  chassisPivot.add(skirt);

  // Front Hood Sculpted Deck (in front of cabin, z from -halfL to -0.58)
  const hoodLen = halfL - 0.52;
  const hoodGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.92, 0.24, hoodLen);
  const hood = new THREE.Mesh(hoodGeo, paintMat);
  hood.position.set(0, 0.60, -0.52 - hoodLen * 0.5);
  hood.rotation.x = 0.06;
  hood.castShadow = true;
  hood.receiveShadow = true;
  chassisPivot.add(hood);

  // Front Bumper & Splitter
  const frontBumperGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.96, 0.28, 0.26);
  const frontBumper = new THREE.Mesh(frontBumperGeo, paintMat);
  frontBumper.position.set(0, 0.34, -halfL + 0.1);
  frontBumper.castShadow = true;
  chassisPivot.add(frontBumper);

  const splitterGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.98, 0.05, 0.35);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.18, -halfL + 0.05);
  chassisPivot.add(splitter);

  // Front Grille
  const grilleGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.56, 0.18, 0.08);
  const grille = new THREE.Mesh(grilleGeo, trimDarkMat);
  grille.position.set(0, 0.36, -halfL - 0.01);
  chassisPivot.add(grille);

  // Rear Deck / Trunk + Rear Bumper + Diffuser
  const trunkLen = halfL - 0.65;
  const trunkGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.92, 0.30, trunkLen);
  const trunk = new THREE.Mesh(trunkGeo, paintMat);
  trunk.position.set(0, 0.64, 0.65 + trunkLen * 0.5);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  chassisPivot.add(trunk);

  const diffuserGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.88, 0.16, 0.18);
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.22, halfL - 0.02);
  chassisPivot.add(diffuser);

  // Twin Chrome Exhaust Tips + Nitro Exhaust Flames
  const nitroFlames: THREE.Mesh[] = [];
  const flameGeo = new THREE.ConeGeometry(0.065, 0.52, 10);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
  });
  for (const sx of [-0.54, -0.42, 0.42, 0.54]) {
    const exGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.16, 12);
    exGeo.rotateX(Math.PI / 2);
    const ex = new THREE.Mesh(exGeo, chromeMat);
    ex.position.set(sx, 0.22, halfL + 0.03);
    chassisPivot.add(ex);

    if (sx === -0.42 || sx === 0.42) {
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(sx, 0.22, halfL + 0.32);
      flame.visible = false;
      chassisPivot.add(flame);
      nitroFlames.push(flame);
    }
  }

  // Sculpted Side Doors & Fender Haunches (left & right walls leaving hollow cabin center)
  for (const side of [-1, 1]) {
    const doorGeo = new THREE.BoxGeometry(0.14, 0.36, spec.bodyLength * 0.84);
    const door = new THREE.Mesh(doorGeo, paintMat);
    door.position.set(side * (halfW - 0.08), 0.62, 0);
    door.castShadow = true;
    chassisPivot.add(door);

    // Side Mirror Stalk + Housing + Reflective Glass
    const mirrorHousing = new THREE.Mesh(
      new THREE.BoxGeometry(0.20, 0.10, 0.14),
      paintMat
    );
    mirrorHousing.position.set(side * (halfW + 0.07), 0.88, -0.58);
    mirrorHousing.castShadow = true;
    chassisPivot.add(mirrorHousing);

    const mirrorFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.075),
      chromeMat
    );
    mirrorFace.position.set(side * (halfW + 0.07), 0.88, -0.508);
    chassisPivot.add(mirrorFace);
  }

  // Cabin Roof + A/B/C Pillars (hollow interior for authentic Cockpit Camera!)
  const roofH = spec.bodyHeight;
  const roofPanelGeo = new THREE.BoxGeometry(spec.bodyWidth * 0.78, 0.06, 1.32);
  const roofPanel = new THREE.Mesh(roofPanelGeo, paintMat);
  roofPanel.position.set(0, roofH, 0.18);
  roofPanel.castShadow = true;
  chassisPivot.add(roofPanel);

  // A-Pillars (front windshield frame)
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.86),
      trimDarkMat
    );
    aPillar.position.set(side * (halfW * 0.78), roofH - 0.20, -0.68);
    aPillar.rotation.x = 0.64;
    aPillar.rotation.y = side * -0.09;
    chassisPivot.add(aPillar);

    // C-Pillars (rear slope)
    const cPillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.07, 0.92),
      paintMat
    );
    cPillar.position.set(side * (halfW * 0.79), roofH - 0.19, 1.06);
    cPillar.rotation.x = -0.58;
    chassisPivot.add(cPillar);
  }

  // Front Windshield & Rear Glass (thin clear plane with renderOrder = 5)
  const windshield = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.bodyWidth * 0.78, 0.84),
    glassMat
  );
  windshield.position.set(0, roofH - 0.20, -0.69);
  windshield.rotation.x = -Math.PI / 2 + 0.64;
  windshield.renderOrder = 5;
  chassisPivot.add(windshield);

  const rearGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.bodyWidth * 0.76, 0.88),
    glassMat
  );
  rearGlass.position.set(0, roofH - 0.18, 1.07);
  rearGlass.rotation.x = Math.PI / 2 - 0.58;
  rearGlass.renderOrder = 5;
  chassisPivot.add(rearGlass);

  // Rear Wing / Spoiler for Sports & Supercar
  if (spec.category === 'supercar' || spec.category === 'sports') {
    const wingY = spec.category === 'supercar' ? 1.04 : 0.92;
    const wingBlade = new THREE.Mesh(
      new THREE.BoxGeometry(spec.bodyWidth * 0.92, 0.04, 0.24),
      carbonMat
    );
    wingBlade.position.set(0, wingY, halfL - 0.16);
    wingBlade.rotation.x = 0.08;
    wingBlade.castShadow = true;
    chassisPivot.add(wingBlade);

    for (const sx of [-0.46, 0.46]) {
      const pylon = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, wingY - 0.74, 0.16),
        trimDarkMat
      );
      pylon.position.set(sx, 0.74 + (wingY - 0.74) * 0.5, halfL - 0.18);
      chassisPivot.add(pylon);
    }
  }

  // Headlights & Taillights
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 0.10), headlightLensMat);
    hl.position.set(side * (halfW - 0.30), 0.54, -halfL + 0.06);
    chassisPivot.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), brakeLightMat);
    tl.position.set(side * (halfW - 0.32), 0.64, halfL - 0.02);
    chassisPivot.add(tl);

    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.06), reverseLightMat);
    rl.position.set(side * (halfW - 0.62), 0.64, halfL - 0.02);
    chassisPivot.add(rl);
  }

  // Real Headlight SpotLights (controlled by TimeOfDay/Weather)
  const headlightLeft = new THREE.SpotLight(0xeef6ff, 0, 75, Math.PI / 5, 0.45, 1.3);
  headlightLeft.position.set(-0.62, 0.62, -halfL + 0.1);
  headlightLeft.target.position.set(-0.4, 0.1, -halfL - 22);
  chassisPivot.add(headlightLeft);
  chassisPivot.add(headlightLeft.target);

  const headlightRight = new THREE.SpotLight(0xeef6ff, 0, 75, Math.PI / 5, 0.45, 1.3);
  headlightRight.position.set(0.62, 0.62, -halfL + 0.1);
  headlightRight.target.position.set(0.4, 0.1, -halfL - 22);
  chassisPivot.add(headlightRight);
  chassisPivot.add(headlightRight.target);

  // ================= DETAILED COCKPIT INTERIOR =================
  // Dashboard Cowling & Console
  const dashBody = new THREE.Mesh(
    new THREE.BoxGeometry(spec.bodyWidth * 0.80, 0.24, 0.44),
    leatherMat
  );
  dashBody.position.set(0, 0.72, -0.68);
  chassisPivot.add(dashBody);

  // Center Tunnel & Gear Shifter
  const centerConsole = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.22, 1.15),
    carbonMat
  );
  centerConsole.position.set(0, 0.56, -0.10);
  chassisPivot.add(centerConsole);

  const shifterStalk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.02, 0.14, 10),
    chromeMat
  );
  shifterStalk.position.set(0, 0.72, -0.25);
  chassisPivot.add(shifterStalk);

  const shifterKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 12, 12),
    leatherMat
  );
  shifterKnob.position.set(0, 0.80, -0.25);
  chassisPivot.add(shifterKnob);

  // Live Digital Instrument Cluster Screen (facing driver at x = -0.35)
  const gaugeScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.135),
    new THREE.MeshBasicMaterial({ map: textures.gaugeTexture })
  );
  gaugeScreen.position.set(-0.35, 0.80, -0.58);
  gaugeScreen.rotation.x = -0.18;
  chassisPivot.add(gaugeScreen);

  // Driver & Passenger Bucket Seats
  for (const sx of [-0.36, 0.36]) {
    const seatBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.12, 0.48),
      leatherMat
    );
    seatBase.position.set(sx, 0.46, 0.12);
    chassisPivot.add(seatBase);

    const seatBack = new THREE.Mesh(
      new THREE.BoxGeometry(0.40, 0.56, 0.12),
      leatherMat
    );
    seatBack.position.set(sx, 0.76, 0.34);
    seatBack.rotation.x = 0.18;
    chassisPivot.add(seatBack);

    const headrest = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.18, 0.10),
      leatherMat
    );
    headrest.position.set(sx, 1.06, 0.40);
    chassisPivot.add(headrest);
  }

  // Interior Rear-View Mirror
  const interiorMirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.06, 0.04),
    trimDarkMat
  );
  interiorMirror.position.set(0, roofH - 0.10, -0.45);
  chassisPivot.add(interiorMirror);

  // Steering Column + Animated Steering Wheel Pivot
  const column = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.045, 0.26, 12),
    trimDarkMat
  );
  column.rotation.x = Math.PI / 2 - 0.32;
  column.position.set(-0.35, 0.76, -0.52);
  chassisPivot.add(column);

  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(-0.35, 0.79, -0.40);
  steeringWheelPivot.rotation.x = -0.32; // Tilted toward driver
  chassisPivot.add(steeringWheelPivot);

  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.018, 12, 28),
    leatherMat
  );
  steeringWheelPivot.add(wheelRim);

  // Red Top-Center Racing Alignment Stripe on Steering Wheel
  const topStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.024, 0.042, 0.042),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 })
  );
  topStripe.position.set(0, 0.16, 0);
  steeringWheelPivot.add(topStripe);

  // 3 Aluminum Spokes + Hub
  const swHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.046, 0.046, 0.032, 16),
    carbonMat
  );
  swHub.rotation.x = Math.PI / 2;
  steeringWheelPivot.add(swHub);

  const hSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.028, 0.014), chromeMat);
  steeringWheelPivot.add(hSpoke);

  const bSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.14, 0.014), chromeMat);
  bSpoke.position.set(0, -0.08, 0);
  steeringWheelPivot.add(bSpoke);

  // Cockpit & Hood Camera Anchors
  const cockpitAnchor = new THREE.Object3D();
  cockpitAnchor.position.set(-0.35, 1.07, 0.04); // Elevated eye position for clear road sightline
  chassisPivot.add(cockpitAnchor);

  const hoodAnchor = new THREE.Object3D();
  hoodAnchor.position.set(0, 0.94, -0.82);
  chassisPivot.add(hoodAnchor);

  // ================= 4 WHEEL ASSEMBLIES =================
  const halfTrack = spec.trackWidth * 0.5;
  const halfWb = spec.wheelbase * 0.5;
  const rimCol = spec.category === 'supercar' ? 0xd4af37 : 0xd1d5db;
  const calCol = spec.category === 'sedan' ? 0x3b82f6 : 0xef4444;

  const flSteerPivot = new THREE.Group();
  flSteerPivot.position.set(-halfTrack, wheelRadius, -halfWb);
  root.add(flSteerPivot);
  const flWheel = buildWheelAssembly(wheelRadius, wheelWidth, rimCol, calCol);
  flSteerPivot.add(flWheel);

  const frSteerPivot = new THREE.Group();
  frSteerPivot.position.set(halfTrack, wheelRadius, -halfWb);
  root.add(frSteerPivot);
  const frWheel = buildWheelAssembly(wheelRadius, wheelWidth, rimCol, calCol);
  frSteerPivot.add(frWheel);

  const rlWheel = buildWheelAssembly(wheelRadius, wheelWidth, rimCol, calCol);
  rlWheel.position.set(-halfTrack, wheelRadius, halfWb);
  root.add(rlWheel);

  const rrWheel = buildWheelAssembly(wheelRadius, wheelWidth, rimCol, calCol);
  rrWheel.position.set(halfTrack, wheelRadius, halfWb);
  root.add(rrWheel);

  // Contact Shadow Plane beneath vehicle
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.bodyWidth * 1.45, spec.bodyLength * 1.25),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: isSoftwareGl ? 0.55 : 0.68,
      depthWrite: false,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Neon Underglow Strip + Ground PointLight
  const underglowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadowMap,
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underglowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.bodyWidth * 1.18, spec.bodyLength * 0.92),
    underglowMat
  );
  underglowPlane.rotation.x = -Math.PI / 2;
  underglowPlane.position.y = 0.045;
  root.add(underglowPlane);

  let underglowLight: THREE.PointLight | null = null;
  if (!isSoftwareGl) {
    underglowLight = new THREE.PointLight(0x06b6d4, 2.2, 7.5, 1.8);
    underglowLight.position.set(0, 0.25, 0);
    root.add(underglowLight);
  }

  // Suppress unused helper warning by keeping shape utility available for future aero upgrades
  void createBodyProfileShape;

  return {
    root,
    chassisPivot,
    steeringWheelPivot,
    flSteerPivot,
    frSteerPivot,
    wheelMeshes: [flWheel, frWheel, rlWheel, rrWheel],
    wheelBasePositions: [
      flSteerPivot.position.clone(),
      frSteerPivot.position.clone(),
      rlWheel.position.clone(),
      rrWheel.position.clone(),
    ],
    brakeLightMat,
    reverseLightMat,
    headlightLeft,
    headlightRight,
    headlightLensMat,
    paintMat,
    nitroFlames,
    underglowMat,
    underglowLight,
    cockpitAnchor,
    hoodAnchor,
    wheelRadius,
  };
}

export function applyVehicleUnderglow(rig: PlayerVehicleRig, hex: string | null) {
  if (!hex) {
    rig.underglowMat.opacity = 0;
    if (rig.underglowLight) rig.underglowLight.intensity = 0;
    return;
  }
  rig.underglowMat.color.set(hex);
  rig.underglowMat.opacity = 0.75;
  if (rig.underglowLight) {
    rig.underglowLight.color.set(hex);
    rig.underglowLight.intensity = 2.4;
  }
}

export interface TrafficCarMesh {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  brakeMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
}

export function buildTrafficVehicle(
  colorHex: number,
  style: 'sedan' | 'suv' | 'coupe',
  contactShadowMap: THREE.CanvasTexture
): TrafficCarMesh {
  const group = new THREE.Group();
  const w = style === 'suv' ? 1.98 : 1.84;
  const l = style === 'coupe' ? 4.3 : style === 'suv' ? 4.65 : 4.5;
  const cabinH = style === 'suv' ? 0.64 : 0.48;

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: 0.55,
    roughness: 0.3,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.12,
    metalness: 0.7,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.85 });
  const brakeMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xef4444,
    emissiveIntensity: 0.5,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xfef9c3,
    emissiveIntensity: 1.0,
  });

  // Lower body
  const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.52, l), bodyMat);
  lower.position.y = 0.48;
  lower.castShadow = true;
  lower.receiveShadow = true;
  group.add(lower);

  // Cabin upper
  const cabinLen = style === 'suv' ? l * 0.66 : l * 0.52;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(w * 0.84, cabinH, cabinLen), bodyMat);
  cabin.position.set(0, 0.74 + cabinH * 0.5, style === 'suv' ? 0.25 : 0.12);
  cabin.castShadow = true;
  group.add(cabin);

  // Window wrap
  const winWrap = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.86, cabinH * 0.72, cabinLen * 0.96),
    glassMat
  );
  winWrap.position.copy(cabin.position);
  group.add(winWrap);

  // Lights
  for (const sx of [-w * 0.34, w * 0.34]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.06), headMat);
    hl.position.set(sx, 0.54, -l * 0.5 - 0.01);
    group.add(hl);

    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.06), brakeMat);
    bl.position.set(sx, 0.58, l * 0.5 + 0.01);
    group.add(bl);
  }

  // 4 Wheels
  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.25, 12);
  hubGeo.rotateZ(Math.PI / 2);

  for (const [wx, wz] of [
    [-w * 0.48, -l * 0.31],
    [w * 0.48, -l * 0.31],
    [-w * 0.48, l * 0.31],
    [w * 0.48, l * 0.31],
  ]) {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.33, wz);
    tire.add(new THREE.Mesh(hubGeo, rimMat));
    group.add(tire);
    wheels.push(tire);
  }

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.35, l * 1.2),
    new THREE.MeshBasicMaterial({ map: contactShadowMap, transparent: true, opacity: 0.55, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  return { group, wheels, brakeMat, headMat };
}
