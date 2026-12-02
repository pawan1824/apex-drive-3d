import * as THREE from 'three';
import { GraphicsQuality, TimeOfDay, WeatherMode } from '../types/game';
import { StuntRamp } from './physics';
import { ProceduralTextureSet } from './proceduralTextures';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label: string;
}

export interface TrafficSignalController {
  x: number;
  z: number;
  nsGreenMat: THREE.MeshStandardMaterial;
  nsYellowMat: THREE.MeshStandardMaterial;
  nsRedMat: THREE.MeshStandardMaterial;
  ewGreenMat: THREE.MeshStandardMaterial;
  ewYellowMat: THREE.MeshStandardMaterial;
  ewRedMat: THREE.MeshStandardMaterial;
}

export interface CheckpointGate {
  index: number;
  x: number;
  z: number;
  heading: number;
  radius: number;
  group: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
}

export interface ParkingTarget {
  x: number;
  z: number;
  heading: number;
  width: number;
  length: number;
  markerGroup: THREE.Group;
  padMat: THREE.MeshBasicMaterial;
}

export interface WorldContext {
  colliders: BoxCollider[];
  ramps: StuntRamp[];
  signals: TrafficSignalController[];
  checkpoints: CheckpointGate[];
  missionGates: CheckpointGate[];
  finishGateGroup: THREE.Group;
  parkingTarget: ParkingTarget;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  roadMat: THREE.MeshStandardMaterial;
  highwayMat: THREE.MeshStandardMaterial;
  streetLightBulbMat: THREE.MeshStandardMaterial;
  rainPoints: THREE.Points;
  rainPositions: Float32Array;
  signalPhaseTimer: number;
  nsState: 'green' | 'yellow' | 'red';
  ewState: 'green' | 'yellow' | 'red';
  applyAtmosphere: (
    scene: THREE.Scene,
    timeOfDay: TimeOfDay,
    weather: WeatherMode,
    quality: GraphicsQuality
  ) => void;
  update: (
    dt: number,
    playerX: number,
    playerZ: number,
    weather: WeatherMode,
    timeOfDay: TimeOfDay
  ) => void;
  dispose: () => void;
}

export function groundHeightAt(x: number, z: number): number {
  // River canyon under the North Highway Bridge (z around -320, x around 0)
  const inRiverBand = Math.abs(x) < 42 && z < -250 && z > -390;
  if (inRiverBand) {
    // Smooth dip down to -4.2m under the bridge
    const dx = Math.max(0, 1 - Math.abs(x) / 42);
    return -4.2 * dx;
  }

  // Flat playable city & highway basin inside |x|, |z| <= 365
  const distFromCenter = Math.max(Math.abs(x), Math.abs(z));
  if (distFromCenter <= 365) {
    return 0;
  }

  // Rolling countryside & mountain ridge perimeter
  const rim = distFromCenter - 365;
  const ridge =
    Math.sin(x * 0.021) * Math.cos(z * 0.019) * 14 +
    Math.sin(x * 0.045 + z * 0.03) * 6;
  return Math.min(72, rim * 0.24 + Math.max(0, ridge));
}

export function isOnDrivableRoad(x: number, z: number): boolean {
  const onCityNS =
    (Math.abs(x + 120) < 9 || Math.abs(x) < 9 || Math.abs(x - 120) < 9) &&
    Math.abs(z) <= 330;
  const onCityEW =
    (Math.abs(z + 120) < 9 || Math.abs(z) < 9 || Math.abs(z - 120) < 9) &&
    Math.abs(x) <= 330;
  const onHwNS = Math.abs(Math.abs(x) - 320) < 12 && Math.abs(z) <= 332;
  const onHwEW = Math.abs(Math.abs(z) - 320) < 12 && Math.abs(x) <= 332;
  return onCityNS || onCityEW || onHwNS || onHwEW;
}

export function buildOpenWorld(
  scene: THREE.Scene,
  textures: ProceduralTextureSet,
  quality: GraphicsQuality,
  isSoftwareGl: boolean
): WorldContext {
  const disposables: Array<{ dispose: () => void }> = [];
  const colliders: BoxCollider[] = [];
  const signals: TrafficSignalController[] = [];

  // 1. Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.75);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
  sunLight.position.set(120, 180, 90);
  sunLight.castShadow = !isSoftwareGl && quality !== 'low';
  const shadowSize = quality === 'ultra' ? 2048 : quality === 'high' ? 1024 : 512;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 360;
  const d = 65;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // 2. Sculpted Terrain Mesh (1300m x 1300m)
  const terrainGeo = new THREE.PlaneGeometry(1300, 1300, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.grassMap,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.12,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat);

  // River water plane under North Bridge
  const waterGeo = new THREE.PlaneGeometry(76, 150);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e4d64,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.set(0, -2.8, -320);
  scene.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // 3. Road Network
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.asphaltMap,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.1,
  });
  const highwayMat = new THREE.MeshStandardMaterial({
    map: textures.highwayMap,
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.1,
  });
  const roadSegmentMats: THREE.MeshStandardMaterial[] = [];
  disposables.push(roadMat, highwayMat);

  const addRoadSegment = (
    x: number,
    z: number,
    width: number,
    length: number,
    rotateY: boolean,
    isHighway: boolean,
    yOffset = 0.025
  ) => {
    const tex = (isHighway ? textures.highwayMap : textures.asphaltMap).clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.max(1, Math.round(length / 18)));
    const mat = (isHighway ? highwayMat : roadMat).clone();
    mat.map = tex;
    roadSegmentMats.push(mat);
    const geo = new THREE.PlaneGeometry(width, length);
    geo.rotateX(-Math.PI / 2);
    if (rotateY) geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yOffset, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    disposables.push(geo, mat, tex);
  };

  // City Grid NS & EW avenues (spanning -312 to +312 so they connect cleanly to outer highway)
  for (const cx of [-120, 0, 120]) {
    addRoadSegment(cx, 0, 14, 628, false, false, 0.025);
  }
  for (const cz of [-120, 0, 120]) {
    addRoadSegment(0, cz, 14, 628, true, false, 0.032);
  }

  // Outer 4-Lane Highway Loop at ±320
  addRoadSegment(-320, 0, 20, 660, false, true, 0.04);
  addRoadSegment(320, 0, 20, 660, false, true, 0.04);
  addRoadSegment(0, -320, 20, 660, true, true, 0.048);
  addRoadSegment(0, 320, 20, 660, true, true, 0.048);

  // Intersection patches (clean asphalt squares so road lines don't clash)
  const interGeo = new THREE.PlaneGeometry(14.5, 14.5);
  interGeo.rotateX(-Math.PI / 2);
  const interMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e24,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.1,
  });
  roadSegmentMats.push(interMat);
  for (const ix of [-120, 0, 120]) {
    for (const iz of [-120, 0, 120]) {
      const patch = new THREE.Mesh(interGeo, interMat);
      patch.position.set(ix, 0.038, iz);
      patch.receiveShadow = true;
      scene.add(patch);
    }
  }
  disposables.push(interGeo, interMat);

  // 4. North Highway Cable-Stayed Bridge (x in [-44, 44], z = -320)
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.85,
    metalness: 0.1,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.3,
    metalness: 0.85,
  });
  disposables.push(concreteMat, steelMat);

  // Bridge Parapet Walls & Pylons
  for (const sz of [-330.6, -309.4]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(92, 1.3, 0.8), concreteMat);
    wall.position.set(0, 0.65, sz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    colliders.push({
      minX: -46,
      maxX: 46,
      minZ: sz - 0.5,
      maxZ: sz + 0.5,
      label: 'Bridge Rail',
    });

    for (const px of [-24, 24]) {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.6, 22, 1.6), steelMat);
      pylon.position.set(px, 11, sz);
      pylon.castShadow = true;
      scene.add(pylon);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(50, 1.2, 1.2), steelMat);
    crossBeam.position.set(0, 19, sz);
    scene.add(crossBeam);
  }

  // 5. East Highway Mountain Tunnel (x = 320, z in [-55, 55])
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.94,
    metalness: 0.04,
  });
  const tunnelWallMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.75,
  });
  const tunnelLampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
  });
  disposables.push(rockMat, tunnelWallMat, tunnelLampMat);

  // Tunnel Concrete Side Walls & Roof Slab
  for (const sx of [309.2, 330.8]) {
    const tWall = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8.5, 110), tunnelWallMat);
    tWall.position.set(sx, 4.25, 0);
    tWall.receiveShadow = true;
    scene.add(tWall);
    colliders.push({
      minX: sx - 0.9,
      maxX: sx + 0.9,
      minZ: -55,
      maxZ: 55,
      label: 'Tunnel Wall',
    });
  }
  const tunnelRoof = new THREE.Mesh(new THREE.BoxGeometry(23.2, 1.8, 110), tunnelWallMat);
  tunnelRoof.position.set(320, 8.8, 0);
  scene.add(tunnelRoof);

  // Sculpted Mountain Peak over the Tunnel
  const ridgeGeo = new THREE.ConeGeometry(46, 36, 7);
  const ridgeA = new THREE.Mesh(ridgeGeo, rockMat);
  ridgeA.position.set(320, 22, -14);
  ridgeA.scale.set(0.95, 1, 1.45);
  scene.add(ridgeA);
  const ridgeB = new THREE.Mesh(ridgeGeo, rockMat);
  ridgeB.position.set(324, 20, 22);
  ridgeB.scale.set(0.9, 0.9, 1.3);
  scene.add(ridgeB);
  disposables.push(ridgeGeo);

  // Glowing Ceiling Strip Lamps inside Tunnel
  for (let tz = -45; tz <= 45; tz += 15) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 1.4), tunnelLampMat);
    lamp.position.set(320, 7.8, tz);
    scene.add(lamp);
  }

  // 6. Downtown City Blocks, Skyscrapers, Shops & Sidewalks
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.9,
  });
  const glassBuildingMat = new THREE.MeshStandardMaterial({
    map: textures.buildingGlassMap,
    roughness: 0.28,
    metalness: 0.65,
  });
  const shopBuildingMat = new THREE.MeshStandardMaterial({
    map: textures.shopFacadeMap,
    roughness: 0.65,
    metalness: 0.1,
  });
  disposables.push(sidewalkMat, glassBuildingMat, shopBuildingMat);

  // City quadrants around intersections (-120, 0, 120) -> blocks centered at ±60, ±180
  const blockCenters = [
    [-60, -60],
    [60, -60],
    [-60, 60],
    // (60, 60) reserved for Parking Challenge Plaza!
    [-180, -60],
    [-180, 60],
    [180, -60],
    [180, 60],
    [-60, -180],
    [60, -180],
    [-60, 180],
    [60, 180],
  ];

  for (const [bx, bz] of blockCenters) {
    // Raised Sidewalk Plaza
    const sw = new THREE.Mesh(new THREE.BoxGeometry(92, 0.14, 92), sidewalkMat);
    sw.position.set(bx, 0.05, bz);
    sw.receiveShadow = true;
    scene.add(sw);

    // 2 to 3 buildings per block with varied heights and facades
    const subOffsets = [
      [-22, -22, 28, 28],
      [22, -20, 26, 30],
      [-20, 22, 30, 24],
      [22, 22, 26, 26],
    ];
    for (let k = 0; k < subOffsets.length; k++) {
      const [ox, oz, bw, bd] = subOffsets[k];
      const isTower = (Math.abs(bx) + Math.abs(bz) + k * 7) % 3 !== 0;
      const bh = isTower
        ? 26 + ((Math.abs(bx * 3 + oz * 5 + k * 11) % 5) * 11)
        : 12 + ((Math.abs(bx + bz + k * 3) % 3) * 5);

      const bMat = isTower ? glassBuildingMat : shopBuildingMat;
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      bMesh.position.set(bx + ox, bh * 0.5 + 0.12, bz + oz);
      bMesh.castShadow = quality !== 'low' && !isSoftwareGl;
      bMesh.receiveShadow = true;
      scene.add(bMesh);

      // Rooftop HVAC / Helipad / Crown accent
      if (isTower) {
        const crown = new THREE.Mesh(
          new THREE.BoxGeometry(bw * 0.65, 2.2, bd * 0.65),
          concreteMat
        );
        crown.position.set(bx + ox, bh + 1.2, bz + oz);
        scene.add(crown);
      }

      colliders.push({
        minX: bx + ox - bw * 0.5,
        maxX: bx + ox + bw * 0.5,
        minZ: bz + oz - bd * 0.5,
        maxZ: bz + oz + bd * 0.5,
        label: 'Building',
      });
    }
  }

  // 7. Downtown Parking Challenge Plaza at (60, 60)
  const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(92, 0.08, 92), sidewalkMat);
  plazaPad.position.set(60, 0.03, 60);
  plazaPad.receiveShadow = true;
  scene.add(plazaPad);

  const parkingLotSurface = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 76),
    new THREE.MeshStandardMaterial({ color: 0x1f242d, roughness: 0.85 })
  );
  parkingLotSurface.rotation.x = -Math.PI / 2;
  parkingLotSurface.position.set(60, 0.085, 60);
  parkingLotSurface.receiveShadow = true;
  scene.add(parkingLotSurface);

  // Painted parking bay lines
  const bayLineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  for (let px = 36; px <= 84; px += 8) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 7.5), bayLineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(px, 0.095, 48);
    scene.add(line);
  }

  // Highlighted Target Bay at (60, 48)
  const parkingMarkerGroup = new THREE.Group();
  parkingMarkerGroup.position.set(60, 0.11, 48);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0x10b981,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  });
  const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 6.8), padMat);
  padMesh.rotation.x = -Math.PI / 2;
  parkingMarkerGroup.add(padMesh);

  // Corner beacons around parking bay
  const beaconGeo = new THREE.CylinderGeometry(0.12, 0.16, 1.3, 10);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.4,
  });
  for (const [cx, cz] of [
    [-2.2, -3.5],
    [2.2, -3.5],
    [-2.2, 3.5],
    [2.2, 3.5],
  ]) {
    const post = new THREE.Mesh(beaconGeo, beaconMat);
    post.position.set(cx, 0.65, cz);
    parkingMarkerGroup.add(post);
  }
  parkingMarkerGroup.visible = false;
  scene.add(parkingMarkerGroup);

  const parkingTarget: ParkingTarget = {
    x: 60,
    z: 48,
    heading: 0,
    width: 4.2,
    length: 6.8,
    markerGroup: parkingMarkerGroup,
    padMat,
  };

  // 8. Traffic Signals at City Intersections
  const interCoords = [
    [-120, -120],
    [120, -120],
    [-120, 120],
    [120, 120],
    [0, 0],
  ];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.4 });
  disposables.push(poleMat);

  for (const [ix, iz] of interCoords) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.5, 10), poleMat);
    post.position.set(ix + 9, 3.25, iz + 9);
    scene.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.22, 0.22), poleMat);
    arm.position.set(ix + 6, 6.2, iz + 9);
    scene.add(arm);

    const nsHousing = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.5, 0.5), poleMat);
    nsHousing.position.set(ix + 4, 5.5, iz + 9);
    scene.add(nsHousing);

    const nsRedMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 0 });
    const nsYellowMat = new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0 });
    const nsGreenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 2.0 });
    const ewRedMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xef4444, emissiveIntensity: 2.0 });
    const ewYellowMat = new THREE.MeshStandardMaterial({ color: 0x78350f, emissive: 0xf59e0b, emissiveIntensity: 0 });
    const ewGreenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, emissive: 0x22c55e, emissiveIntensity: 0 });

    const lensGeo = new THREE.CircleGeometry(0.16, 12);
    const addLens = (mat: THREE.MeshStandardMaterial, lx: number, ly: number, lz: number, ry: number) => {
      const m = new THREE.Mesh(lensGeo, mat);
      m.position.set(lx, ly, lz);
      m.rotation.y = ry;
      scene.add(m);
    };
    addLens(nsRedMat, ix + 4, 5.95, iz + 9.26, 0);
    addLens(nsYellowMat, ix + 4, 5.5, iz + 9.26, 0);
    addLens(nsGreenMat, ix + 4, 5.05, iz + 9.26, 0);

    addLens(ewRedMat, ix + 3.69, 5.95, iz + 9, -Math.PI / 2);
    addLens(ewYellowMat, ix + 3.69, 5.5, iz + 9, -Math.PI / 2);
    addLens(ewGreenMat, ix + 3.69, 5.05, iz + 9, -Math.PI / 2);

    signals.push({
      x: ix,
      z: iz,
      nsGreenMat,
      nsYellowMat,
      nsRedMat,
      ewGreenMat,
      ewYellowMat,
      ewRedMat,
    });
  }

  // 9. Instanced Trees & Streetlamps (Performance Optimization!)
  const treeCount = quality === 'low' ? 180 : quality === 'medium' ? 280 : 420;
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 7);
  trunkGeo.translate(0, 1.6, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
  const crownGeo = new THREE.ConeGeometry(2.6, 7.2, 7);
  crownGeo.translate(0, 6.2, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  const trunkInstances = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownInstances = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  crownInstances.castShadow = quality === 'high' || quality === 'ultra';

  const dummy = new THREE.Object3D();
  const treeColor = new THREE.Color();
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < treeCount * 8) {
    attempts++;
    const tx = (Math.random() - 0.5) * 980;
    const tz = (Math.random() - 0.5) * 980;
    // Keep off roads, city blocks interior, and river channel
    if (isOnDrivableRoad(tx, tz)) continue;
    if (Math.abs(tx) < 220 && Math.abs(tz) < 220) continue;
    if (Math.abs(tx) < 50 && tz < -245 && tz > -395) continue;
    if (Math.abs(tx - 320) < 42 && Math.abs(tz) < 70) continue; // Tunnel mountain

    const ty = groundHeightAt(tx, tz);
    if (ty > 45) continue;

    const sc = 0.85 + Math.random() * 0.45;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.y = Math.random() * Math.PI * 2;
    dummy.scale.set(sc, sc * (0.9 + Math.random() * 0.25), sc);
    dummy.updateMatrix();
    trunkInstances.setMatrixAt(placed, dummy.matrix);
    crownInstances.setMatrixAt(placed, dummy.matrix);

    treeColor.setHSL(0.27 + (Math.random() - 0.5) * 0.05, 0.45, 0.22 + Math.random() * 0.12);
    crownInstances.setColorAt(placed, treeColor);
    placed++;
  }
  trunkInstances.count = placed;
  crownInstances.count = placed;
  trunkInstances.instanceMatrix.needsUpdate = true;
  crownInstances.instanceMatrix.needsUpdate = true;
  if (crownInstances.instanceColor) crownInstances.instanceColor.needsUpdate = true;
  trunkInstances.computeBoundingSphere();
  crownInstances.computeBoundingSphere();
  scene.add(trunkInstances);
  scene.add(crownInstances);
  disposables.push(trunkGeo, trunkMat, crownGeo, crownMat);

  // Streetlamps along City Boulevards (InstancedMesh)
  const lampPositions: Array<[number, number]> = [];
  for (let dPos = -280; dPos <= 280; dPos += 40) {
    if (Math.abs(dPos) % 120 < 16) continue;
    lampPositions.push([-8.5, dPos], [8.5, dPos], [dPos, -8.5], [dPos, 8.5]);
  }
  const lampPoleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6.2, 8);
  lampPoleGeo.translate(0, 3.1, 0);
  const lampBulbGeo = new THREE.SphereGeometry(0.28, 8, 8);
  lampBulbGeo.translate(0, 6.3, 0);
  const streetLightBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.2,
  });
  const lampPoles = new THREE.InstancedMesh(lampPoleGeo, poleMat, lampPositions.length);
  const lampBulbs = new THREE.InstancedMesh(lampBulbGeo, streetLightBulbMat, lampPositions.length);
  lampPositions.forEach(([lx, lz], idx) => {
    dummy.position.set(lx, 0, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(idx, dummy.matrix);
    lampBulbs.setMatrixAt(idx, dummy.matrix);
  });
  lampPoles.computeBoundingSphere();
  lampBulbs.computeBoundingSphere();
  scene.add(lampPoles);
  scene.add(lampBulbs);
  disposables.push(lampPoleGeo, lampBulbGeo, streetLightBulbMat);

  // 10. Time Trial Checkpoint Gates (8-Gate Circuit around City & Highway)
  const gateCoords: Array<[number, number, number]> = [
    [0, -120, 0],
    [0, -320, Math.PI / 2],
    [220, -320, Math.PI / 2],
    [320, -140, 0],
    [320, 140, 0],
    [160, 320, Math.PI / 2],
    [-160, 320, Math.PI / 2],
    [-120, 0, 0],
  ];
  const checkpoints: CheckpointGate[] = gateCoords.map(([gx, gz, gh], idx) => {
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);
    group.rotation.y = gh;

    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.6,
      transparent: true,
      opacity: 0.8,
    });
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.28, 10, 28, Math.PI),
      ringMat
    );
    group.add(arch);

    const floorStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(13.4, 1.4),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );
    floorStrip.rotation.x = -Math.PI / 2;
    floorStrip.position.y = 0.08;
    group.add(floorStrip);

    group.visible = false;
    scene.add(group);
    return {
      index: idx,
      x: gx,
      z: gz,
      heading: gh,
      radius: 9.0,
      group,
      ringMat,
    };
  });

  // 10b. Mission Waypoint Gate Pool (up to 10 gates for Race Mission stages)
  const missionGates: CheckpointGate[] = [];
  for (let i = 0; i < 10; i++) {
    const group = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.35,
      transparent: true,
      opacity: 0.75,
    });
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.28, 10, 28, Math.PI),
      ringMat
    );
    group.add(arch);

    // Tall vertical beacon pillars so player spots the next turn far ahead
    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.24, 14, 10);
    for (const sx of [-6.8, 6.8]) {
      const p = new THREE.Mesh(pillarGeo, ringMat);
      p.position.set(sx, 7, 0);
      group.add(p);
    }

    const floorStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(13.6, 1.8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.4 })
    );
    floorStrip.rotation.x = -Math.PI / 2;
    floorStrip.position.y = 0.08;
    group.add(floorStrip);

    group.visible = false;
    scene.add(group);
    missionGates.push({
      index: i,
      x: 0,
      z: 0,
      heading: 0,
      radius: 10.5,
      group,
      ringMat,
    });
  }

  // 10c. Grand Checkered FINISH LINE Banner Arch
  const finishGateGroup = new THREE.Group();
  const finishCanvas = document.createElement('canvas');
  finishCanvas.width = 512;
  finishCanvas.height = 128;
  const fctx = finishCanvas.getContext('2d')!;
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      fctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#ffffff' : '#0f172a';
      fctx.fillRect(x, y, sq, sq);
    }
  }
  fctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
  fctx.fillRect(140, 28, 232, 72);
  fctx.fillStyle = '#ffffff';
  fctx.font = '900 44px sans-serif';
  fctx.textAlign = 'center';
  fctx.textBaseline = 'middle';
  fctx.fillText('FINISH', 256, 65);
  const finishTex = new THREE.CanvasTexture(finishCanvas);
  finishTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(finishTex);

  const finishBanner = new THREE.Mesh(
    new THREE.BoxGeometry(15.2, 2.5, 0.6),
    new THREE.MeshBasicMaterial({ map: finishTex })
  );
  finishBanner.position.set(0, 6.2, 0);
  finishGateGroup.add(finishBanner);

  const finishPillarMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });
  for (const sx of [-7.4, 7.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 15, 12), finishPillarMat);
    post.position.set(sx, 7.5, 0);
    finishGateGroup.add(post);
  }
  const finishFloorStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(14.5, 3.0),
    new THREE.MeshBasicMaterial({ map: finishTex })
  );
  finishFloorStrip.rotation.x = -Math.PI / 2;
  finishFloorStrip.position.y = 0.085;
  finishGateGroup.add(finishFloorStrip);
  finishGateGroup.visible = false;
  scene.add(finishGateGroup);

  // 11. World Outer Guardrail Perimeter Colliders (keep player safely inside mountain valley)
  colliders.push(
    { minX: -375, maxX: -362, minZ: -375, maxZ: 375, label: 'West Ridge Barrier' },
    { minX: 362, maxX: 375, minZ: -375, maxZ: 375, label: 'East Ridge Barrier' },
    { minX: -375, maxX: 375, minZ: -375, maxZ: -362, label: 'North Ridge Barrier' },
    { minX: -375, maxX: 375, minZ: 362, maxZ: 375, label: 'South Ridge Barrier' }
  );

  // 11b. Stunt Ramps (Glowing Neon Launch Ramps)
  const ramps: StuntRamp[] = [
    { x: 0, z: -200, heading: 0, width: 6.2, length: 13, height: 2.6 },
    { x: 320, z: -60, heading: Math.PI, width: 7.2, length: 15, height: 3.1 },
    { x: -320, z: 40, heading: 0, width: 7.2, length: 15, height: 3.1 },
    { x: -60, z: 320, heading: -Math.PI / 2, width: 6.8, length: 14, height: 2.9 },
  ];

  const rampDeckMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.5,
  });
  const rampNeonMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });
  const rampChevronMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
  });
  disposables.push(rampDeckMat, rampNeonMat, rampChevronMat);

  for (const r of ramps) {
    const rGroup = new THREE.Group();
    rGroup.position.set(r.x, 0, r.z);
    rGroup.rotation.y = r.heading;

    // Wedge profile extruded along width
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-r.length * 0.5, 0);
    wedgeShape.lineTo(r.length * 0.5, 0);
    wedgeShape.lineTo(r.length * 0.5, r.height);
    wedgeShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: r.width,
      bevelEnabled: false,
    });
    // Rotate so +X_shape becomes -Z (forward) and extrusion depth centers on X
    wedgeGeo.translate(0, 0, -r.width * 0.5);
    wedgeGeo.rotateY(Math.PI / 2);
    const wedgeMesh = new THREE.Mesh(wedgeGeo, rampDeckMat);
    wedgeMesh.castShadow = true;
    wedgeMesh.receiveShadow = true;
    rGroup.add(wedgeMesh);
    disposables.push(wedgeGeo);

    // Neon side rails along ramp slope
    const slopeLen = Math.hypot(r.length, r.height);
    const slopeAngle = Math.atan2(r.height, r.length);
    const railGeo = new THREE.BoxGeometry(0.18, 0.24, slopeLen);
    disposables.push(railGeo);
    for (const sx of [-r.width * 0.5 + 0.1, r.width * 0.5 - 0.1]) {
      const rail = new THREE.Mesh(railGeo, rampNeonMat);
      rail.position.set(sx, r.height * 0.5 + 0.12, 0);
      rail.rotation.x = slopeAngle;
      rGroup.add(rail);
    }

    // Glowing boost chevrons on ramp deck
    const barGeo = new THREE.BoxGeometry(r.width * 0.55, 0.06, 0.42);
    disposables.push(barGeo);
    for (const t of [0.25, 0.52, 0.78]) {
      const bar = new THREE.Mesh(barGeo, rampChevronMat);
      const localZ = (0.5 - t) * r.length;
      const localY = t * r.height + 0.04;
      bar.position.set(0, localY, localZ);
      bar.rotation.x = slopeAngle;
      rGroup.add(bar);
    }

    scene.add(rGroup);
  }

  // 11c. Procedural Gradient Sky Dome & Night Starfield
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x1d4ed8) },
    uHorizonColor: { value: new THREE.Color(0x93c5fd) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.65, 0.35).normalize() },
    uSunColor: { value: new THREE.Color(0xfffbeb) },
    uSunIntensity: { value: 1.0 },
  };
  const skyGeo = new THREE.SphereGeometry(760, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunIntensity;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 24.0) * 0.45 * uSunIntensity;
        col += uSunColor * smoothstep(0.996, 0.9992, sunAmt) * 1.4 * uSunIntensity;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);
  disposables.push(skyGeo, skyMat);

  const starCount = 520;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.12 + Math.random() * 0.88);
    const rad = 700;
    starPositions[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = rad * Math.cos(phi);
    starPositions[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xf8fafc,
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  scene.add(starPoints);
  disposables.push(starGeo, starMat);

  // 12. Rain Particle System
  const rainCount = 1400;
  const rainPositions = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPositions[i * 3] = (Math.random() - 0.5) * 90;
    rainPositions[i * 3 + 1] = Math.random() * 28;
    rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.24,
    transparent: true,
    opacity: 0.62,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.frustumCulled = false;
  rainPoints.visible = false;
  scene.add(rainPoints);
  disposables.push(rainGeo, rainMat);

  const applyAtmosphere = (
    targetScene: THREE.Scene,
    timeOfDay: TimeOfDay,
    weather: WeatherMode,
    q: GraphicsQuality
  ) => {
    let skyHex = 0x7ec0ee;
    let fogDensity = 0.0022;

    if (timeOfDay === 'day') {
      skyHex = weather === 'rain' ? 0x526072 : weather === 'fog' ? 0x7a8899 : 0x4b89c4;
      sunLight.color.setHex(0xfff4df);
      sunLight.intensity = weather === 'rain' ? 0.72 : weather === 'fog' ? 0.65 : 1.02;
      hemiLight.color.setHex(0x93c5fd);
      hemiLight.groundColor.setHex(0x232924);
      hemiLight.intensity = 0.36;
      streetLightBulbMat.emissiveIntensity = 0.15;
    } else if (timeOfDay === 'sunset') {
      skyHex = weather === 'rain' ? 0x475569 : 0xc25e1e;
      sunLight.color.setHex(0xfdba74);
      sunLight.intensity = weather === 'rain' ? 0.65 : 0.92;
      hemiLight.color.setHex(0xfdba74);
      hemiLight.groundColor.setHex(0x27272a);
      hemiLight.intensity = 0.36;
      streetLightBulbMat.emissiveIntensity = 1.6;
    } else {
      skyHex = weather === 'fog' ? 0x1e293b : 0x070b14;
      sunLight.color.setHex(0x93c5fd);
      sunLight.intensity = 0.38;
      hemiLight.color.setHex(0x1e293b);
      hemiLight.groundColor.setHex(0x09090b);
      hemiLight.intensity = 0.36;
      streetLightBulbMat.emissiveIntensity = 2.6;
    }

    if (weather === 'fog') {
      fogDensity = 0.011;
    } else if (weather === 'rain') {
      fogDensity = 0.0052;
    } else if (q === 'low') {
      fogDensity = 0.0032;
    }

    const skyColor = new THREE.Color(skyHex);
    targetScene.background = skyColor;
    targetScene.fog = new THREE.FogExp2(skyHex, fogDensity);

    // Update Procedural Sky Dome & Starfield
    if (timeOfDay === 'day') {
      skyUniforms.uTopColor.value.setHex(weather === 'rain' ? 0x334155 : weather === 'fog' ? 0x64748b : 0x1d4ed8);
      skyUniforms.uHorizonColor.value.setHex(skyHex);
      skyUniforms.uSunDir.value.set(0.45, 0.72, 0.35).normalize();
      skyUniforms.uSunColor.value.setHex(0xfffbeb);
      skyUniforms.uSunIntensity.value = weather === 'clear' ? 1.0 : 0.15;
      starMat.opacity = 0;
    } else if (timeOfDay === 'sunset') {
      skyUniforms.uTopColor.value.setHex(weather === 'rain' ? 0x1e293b : 0x311042);
      skyUniforms.uHorizonColor.value.setHex(weather === 'rain' ? 0x475569 : 0xea580c);
      skyUniforms.uSunDir.value.set(0.75, 0.18, -0.55).normalize();
      skyUniforms.uSunColor.value.setHex(0xfb923c);
      skyUniforms.uSunIntensity.value = weather === 'clear' ? 1.35 : 0.25;
      starMat.opacity = weather === 'clear' ? 0.28 : 0;
    } else {
      skyUniforms.uTopColor.value.setHex(0x020617);
      skyUniforms.uHorizonColor.value.setHex(weather === 'fog' ? 0x1e293b : 0x0f172a);
      skyUniforms.uSunDir.value.set(-0.4, 0.55, 0.4).normalize();
      skyUniforms.uSunColor.value.setHex(0xcbd5e1);
      skyUniforms.uSunIntensity.value = weather === 'clear' ? 0.55 : 0.1;
      starMat.opacity = weather === 'clear' ? 0.85 : 0.15;
    }
    skyDome.visible = weather !== 'fog';
    starPoints.visible = starMat.opacity > 0.02;

    // Wet roads in rain, glare-free matte asphalt in dry conditions
    const roadRough = weather === 'rain' ? 0.38 : 0.92;
    const roadEnv = weather === 'rain' ? 0.28 : 0.08;
    roadMat.roughness = roadRough;
    roadMat.envMapIntensity = roadEnv;
    highwayMat.roughness = roadRough;
    highwayMat.envMapIntensity = roadEnv;
    for (const m of roadSegmentMats) {
      m.roughness = roadRough;
      m.envMapIntensity = roadEnv;
    }
    rainPoints.visible = weather === 'rain';
  };

  let signalPhaseTimer = 0;
  let nsState: 'green' | 'yellow' | 'red' = 'green';
  let ewState: 'green' | 'yellow' | 'red' = 'red';

  const update = (
    dt: number,
    playerX: number,
    playerZ: number,
    weather: WeatherMode,
    timeOfDay: TimeOfDay
  ) => {
    // Sun shadow frustum follows player car smoothly at high angle to avoid road glare
    const sunOffX = timeOfDay === 'sunset' ? 125 : timeOfDay === 'night' ? -60 : 85;
    const sunOffY = timeOfDay === 'sunset' ? 88 : timeOfDay === 'night' ? 110 : 175;
    const sunOffZ = timeOfDay === 'sunset' ? -95 : 70;
    sunLight.position.set(playerX + sunOffX, sunOffY, playerZ + sunOffZ);
    sunLight.target.position.set(playerX, 0, playerZ);
    sunLight.target.updateMatrixWorld();

    // Update Traffic Signals (14s cycle: 6s NS green, 1.5s NS yellow, 6s EW green, 1.5s EW yellow)
    signalPhaseTimer = (signalPhaseTimer + dt) % 15;
    if (signalPhaseTimer < 6) {
      nsState = 'green';
      ewState = 'red';
    } else if (signalPhaseTimer < 7.5) {
      nsState = 'yellow';
      ewState = 'red';
    } else if (signalPhaseTimer < 13.5) {
      nsState = 'red';
      ewState = 'green';
    } else {
      nsState = 'red';
      ewState = 'yellow';
    }

    for (const sig of signals) {
      sig.nsGreenMat.emissiveIntensity = nsState === 'green' ? 2.2 : 0;
      sig.nsYellowMat.emissiveIntensity = nsState === 'yellow' ? 2.2 : 0;
      sig.nsRedMat.emissiveIntensity = nsState === 'red' ? 2.2 : 0;
      sig.ewGreenMat.emissiveIntensity = ewState === 'green' ? 2.2 : 0;
      sig.ewYellowMat.emissiveIntensity = ewState === 'yellow' ? 2.2 : 0;
      sig.ewRedMat.emissiveIntensity = ewState === 'red' ? 2.2 : 0;
    }

    // Rain particle update centered around player
    if (weather === 'rain') {
      rainPoints.position.set(playerX, 0, playerZ);
      for (let i = 0; i < rainCount; i++) {
        rainPositions[i * 3 + 1] -= 34 * dt;
        if (rainPositions[i * 3 + 1] < 0) {
          rainPositions[i * 3 + 1] = 26 + Math.random() * 4;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    }
  };

  return {
    colliders,
    ramps,
    signals,
    checkpoints,
    missionGates,
    finishGateGroup,
    parkingTarget,
    sunLight,
    hemiLight,
    roadMat,
    highwayMat,
    streetLightBulbMat,
    rainPoints,
    rainPositions,
    signalPhaseTimer,
    nsState,
    ewState,
    applyAtmosphere,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
