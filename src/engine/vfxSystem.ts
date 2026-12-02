import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

const MAX_SMOKE = 180;
const MAX_SPARKS = 140;
const MAX_SKIDMARKS = 260;
const SPEED_LINE_COUNT = 44;

function createSoftCircleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.45, 'rgba(226,232,240,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export class VfxSystem {
  private scene: THREE.Scene;
  private softTex: THREE.CanvasTexture;

  // Smoke / Spray pool
  private smokePool: Particle[] = [];
  private smokePositions = new Float32Array(MAX_SMOKE * 3);
  private smokeColors = new Float32Array(MAX_SMOKE * 3);
  private smokeGeo: THREE.BufferGeometry;
  private smokeMat: THREE.PointsMaterial;
  private smokePoints: THREE.Points;
  private smokeCursor = 0;

  // Sparks / Nitro Embers pool
  private sparkPool: Particle[] = [];
  private sparkPositions = new Float32Array(MAX_SPARKS * 3);
  private sparkColors = new Float32Array(MAX_SPARKS * 3);
  private sparkGeo: THREE.BufferGeometry;
  private sparkMat: THREE.PointsMaterial;
  private sparkPoints: THREE.Points;
  private sparkCursor = 0;

  // Skidmarks InstancedMesh
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;
  private skidMesh: THREE.InstancedMesh;
  private skidCursor = 0;
  private skidDummy = new THREE.Object3D();
  private lastSkidPos = new THREE.Vector3(9999, 0, 9999);

  // Speed lines (attached to camera)
  private speedLinesGeo: THREE.BufferGeometry;
  private speedLinesMat: THREE.LineBasicMaterial;
  private speedLines: THREE.LineSegments;
  private speedLineCoords = new Float32Array(SPEED_LINE_COUNT * 6);
  private speedLineSeeds: Array<{ x: number; y: number; z: number; len: number }> = [];

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.softTex = createSoftCircleTexture();

    // 1. Smoke / Spray
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokePool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
      });
      this.smokePositions[i * 3 + 1] = -999;
    }
    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.smokePositions, 3));
    this.smokeGeo.setAttribute('color', new THREE.BufferAttribute(this.smokeColors, 3));
    this.smokeMat = new THREE.PointsMaterial({
      size: 1.35,
      map: this.softTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.smokePoints = new THREE.Points(this.smokeGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
    scene.add(this.smokePoints);

    // 2. Sparks / Nitro Embers
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkPool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
      });
      this.sparkPositions[i * 3 + 1] = -999;
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sparkPositions, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sparkColors, 3));
    this.sparkMat = new THREE.PointsMaterial({
      size: 0.45,
      map: this.softTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;
    scene.add(this.sparkPoints);

    // 3. Skidmarks
    this.skidGeo = new THREE.PlaneGeometry(0.32, 1.15);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x09090b,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.skidMesh = new THREE.InstancedMesh(this.skidGeo, this.skidMat, MAX_SKIDMARKS);
    this.skidMesh.frustumCulled = false;
    this.skidDummy.position.set(0, -50, 0);
    this.skidDummy.updateMatrix();
    for (let i = 0; i < MAX_SKIDMARKS; i++) {
      this.skidMesh.setMatrixAt(i, this.skidDummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.skidMesh);

    // 4. Camera Speed Lines
    for (let i = 0; i < SPEED_LINE_COUNT; i++) {
      const angle = Math.random() * Math.PI * 2;
      const rad = 2.6 + Math.random() * 4.5;
      this.speedLineSeeds.push({
        x: Math.cos(angle) * rad,
        y: Math.sin(angle) * rad * 0.65,
        z: -4 - Math.random() * 14,
        len: 1.5 + Math.random() * 2.5,
      });
    }
    this.speedLinesGeo = new THREE.BufferGeometry();
    this.speedLinesGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.speedLineCoords, 3)
    );
    this.speedLinesMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.speedLines = new THREE.LineSegments(this.speedLinesGeo, this.speedLinesMat);
    this.speedLines.frustumCulled = false;
    camera.add(this.speedLines);
  }

  public spawnSmoke(x: number, y: number, z: number, vx: number, vy: number, vz: number, isRainSpray: boolean) {
    const p = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = isRainSpray ? 0.35 + Math.random() * 0.2 : 0.65 + Math.random() * 0.35;

    const idx = this.smokePool.indexOf(p);
    if (isRainSpray) {
      this.smokeColors[idx * 3] = 0.72;
      this.smokeColors[idx * 3 + 1] = 0.85;
      this.smokeColors[idx * 3 + 2] = 0.96;
    } else {
      const g = 0.82 + Math.random() * 0.14;
      this.smokeColors[idx * 3] = g;
      this.smokeColors[idx * 3 + 1] = g;
      this.smokeColors[idx * 3 + 2] = g;
    }
  }

  public spawnSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    maxLife = 0.4
  ) {
    const idx = this.sparkCursor;
    const p = this.sparkPool[idx];
    this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    this.sparkColors[idx * 3] = r;
    this.sparkColors[idx * 3 + 1] = g;
    this.sparkColors[idx * 3 + 2] = b;
  }

  public emitCollisionBurst(x: number, y: number, z: number, intensity: number) {
    const count = Math.round(12 + intensity * 22);
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 12 * intensity;
      this.spawnSpark(
        x + (Math.random() - 0.5) * 1.2,
        y + 0.5 + Math.random() * 0.5,
        z + (Math.random() - 0.5) * 1.2,
        Math.cos(ang) * spd,
        2.5 + Math.random() * 6,
        Math.sin(ang) * spd,
        1.0,
        0.55 + Math.random() * 0.4,
        0.15,
        0.35 + Math.random() * 0.25
      );
    }
  }

  public recordSkidPair(
    lx: number,
    lz: number,
    rx: number,
    rz: number,
    y: number,
    heading: number
  ) {
    if (this.lastSkidPos.distanceToSquared(new THREE.Vector3(lx, y, lz)) < 0.65) {
      return;
    }
    this.lastSkidPos.set(lx, y, lz);

    for (const [px, pz] of [
      [lx, lz],
      [rx, rz],
    ]) {
      this.skidDummy.position.set(px, y + 0.035, pz);
      this.skidDummy.rotation.set(0, heading, 0);
      this.skidDummy.scale.set(1, 1, 1);
      this.skidDummy.updateMatrix();
      this.skidMesh.setMatrixAt(this.skidCursor, this.skidDummy.matrix);
      this.skidCursor = (this.skidCursor + 1) % MAX_SKIDMARKS;
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  public clearSkidmarks() {
    this.skidDummy.position.set(0, -50, 0);
    this.skidDummy.updateMatrix();
    for (let i = 0; i < MAX_SKIDMARKS; i++) {
      this.skidMesh.setMatrixAt(i, this.skidDummy.matrix);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number, speedKmh: number, nitroActive: boolean) {
    // Update Smoke
    for (let i = 0; i < MAX_SMOKE; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.smokePositions[i * 3 + 1] = -999;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.96;
      p.vz *= 0.96;
      this.smokePositions[i * 3] = p.x;
      this.smokePositions[i * 3 + 1] = p.y;
      this.smokePositions[i * 3 + 2] = p.z;
    }
    this.smokeGeo.attributes.position.needsUpdate = true;
    this.smokeGeo.attributes.color.needsUpdate = true;

    // Update Sparks
    for (let i = 0; i < MAX_SPARKS; i++) {
      const p = this.sparkPool[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.sparkPositions[i * 3 + 1] = -999;
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      this.sparkPositions[i * 3] = p.x;
      this.sparkPositions[i * 3 + 1] = p.y;
      this.sparkPositions[i * 3 + 2] = p.z;
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;

    // Update Speed Lines
    const speedFactor = nitroActive
      ? Math.min(1, 0.55 + speedKmh / 320)
      : Math.max(0, (speedKmh - 135) / 170);
    this.speedLinesMat.opacity = speedFactor * (nitroActive ? 0.55 : 0.35);
    this.speedLinesMat.color.setHex(nitroActive ? 0x38bdf8 : 0xe2e8f0);
    this.speedLines.visible = speedFactor > 0.02;

    if (this.speedLines.visible) {
      const streakVel = (24 + speedKmh * 0.25) * (nitroActive ? 1.5 : 1.0);
      for (let i = 0; i < SPEED_LINE_COUNT; i++) {
        const s = this.speedLineSeeds[i];
        s.z += streakVel * dt;
        if (s.z > 0.5) {
          s.z = -16 - Math.random() * 6;
        }
        const len = s.len * (0.6 + speedFactor * 1.4);
        this.speedLineCoords[i * 6] = s.x;
        this.speedLineCoords[i * 6 + 1] = s.y;
        this.speedLineCoords[i * 6 + 2] = s.z;
        this.speedLineCoords[i * 6 + 3] = s.x;
        this.speedLineCoords[i * 6 + 4] = s.y;
        this.speedLineCoords[i * 6 + 5] = s.z - len;
      }
      this.speedLinesGeo.attributes.position.needsUpdate = true;
    }
  }

  public dispose() {
    this.scene.remove(this.smokePoints, this.sparkPoints, this.skidMesh);
    this.speedLines.parent?.remove(this.speedLines);
    this.softTex.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
    this.speedLinesGeo.dispose();
    this.speedLinesMat.dispose();
  }
}
