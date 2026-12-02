import * as THREE from 'three';
import { buildTrafficVehicle, TrafficCarMesh } from './vehicleBuilder';
import { WorldContext } from './worldBuilder';

interface TrafficAgent {
  mesh: TrafficCarMesh;
  x: number;
  z: number;
  heading: number;
  speed: number;
  targetSpeed: number;
  loopType: 'highway' | 'city-inner' | 'city-ns' | 'city-ew';
  laneOffset: number;
  waypointIndex: number;
  waypoints: Array<[number, number]>;
  nearMissCooldown: number;
}

export class TrafficSystem {
  public agents: TrafficAgent[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene, contactShadowMap: THREE.CanvasTexture, count = 20) {
    this.scene = scene;
    const palette = [0x3b82f6, 0xef4444, 0x10b981, 0xf59e0b, 0x8b5cf6, 0xe2e8f0, 0x475569, 0x06b6d4];
    const styles: Array<'sedan' | 'suv' | 'coupe'> = ['sedan', 'suv', 'coupe'];

    // Outer Highway Clockwise & Counter-Clockwise Loops
    const hwCW: Array<[number, number]> = [
      [-325, -325],
      [325, -325],
      [325, 325],
      [-325, 325],
    ];
    const hwCCW: Array<[number, number]> = [
      [-315, 315],
      [315, 315],
      [315, -315],
      [-315, -315],
    ];
    // Inner City Avenue Loops
    const cityLoopA: Array<[number, number]> = [
      [-123.5, -123.5],
      [123.5, -123.5],
      [123.5, 123.5],
      [-123.5, 123.5],
    ];
    const cityLoopB: Array<[number, number]> = [
      [-116.5, 116.5],
      [116.5, 116.5],
      [116.5, -116.5],
      [-116.5, -116.5],
    ];

    const routeSets = [hwCW, hwCCW, cityLoopA, cityLoopB];

    for (let i = 0; i < count; i++) {
      const style = styles[i % styles.length];
      const color = palette[i % palette.length];
      const mesh = buildTrafficVehicle(color, style, contactShadowMap);
      const route = routeSets[i % routeSets.length];
      const wpIdx = i % route.length;
      const nextIdx = (wpIdx + 1) % route.length;
      const p0 = route[wpIdx];
      const p1 = route[nextIdx];
      const t = ((i * 0.37) % 0.8) + 0.1;

      const x = THREE.MathUtils.lerp(p0[0], p1[0], t);
      const z = THREE.MathUtils.lerp(p0[1], p1[1], t);
      const heading = Math.atan2(-(p1[0] - p0[0]), -(p1[1] - p0[1]));
      const isHw = i % routeSets.length < 2;
      const targetSpeed = isHw ? 21 + (i % 4) * 2.5 : 12 + (i % 3) * 1.8;

      mesh.group.position.set(x, 0, z);
      mesh.group.rotation.y = heading;
      scene.add(mesh.group);

      this.agents.push({
        mesh,
        x,
        z,
        heading,
        speed: targetSpeed,
        targetSpeed,
        loopType: isHw ? 'highway' : 'city-inner',
        laneOffset: 0,
        waypointIndex: nextIdx,
        waypoints: route,
        nearMissCooldown: 0,
      });
    }
  }

  public getCollisionTargets(): Array<{ x: number; z: number; radius: number }> {
    return this.agents.map((a) => ({ x: a.x, z: a.z, radius: 1.95 }));
  }

  public update(
    dt: number,
    world: WorldContext,
    playerX: number,
    playerZ: number,
    playerSpeedKmh: number
  ): { nearMissTriggered: boolean } {
    const safeDt = Math.min(dt, 0.05);
    let nearMissTriggered = false;

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (a.nearMissCooldown > 0) a.nearMissCooldown -= safeDt;

      const wp = a.waypoints[a.waypointIndex];
      const dx = wp[0] - a.x;
      const dz = wp[1] - a.z;
      const distToWp = Math.hypot(dx, dz);

      if (distToWp < 6.0) {
        a.waypointIndex = (a.waypointIndex + 1) % a.waypoints.length;
      }

      const desiredHeading = Math.atan2(-dx, -dz);
      // Smooth heading turn
      let diff = desiredHeading - a.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.heading += diff * Math.min(1, safeDt * 6.5);

      // Check traffic signal & vehicle ahead
      let desiredSpd = a.targetSpeed;
      const fwdX = -Math.sin(a.heading);
      const fwdZ = -Math.cos(a.heading);

      // Stop for red lights near city intersections
      if (a.loopType === 'city-inner') {
        for (const sig of world.signals) {
          const sx = sig.x - a.x;
          const sz = sig.z - a.z;
          const forwardProj = sx * fwdX + sz * fwdZ;
          const lateralDist = Math.abs(sx * fwdZ - sz * fwdX);
          if (forwardProj > 7 && forwardProj < 22 && lateralDist < 5) {
            const movingNS = Math.abs(fwdZ) > Math.abs(fwdX);
            const sigState = movingNS ? world.nsState : world.ewState;
            if (sigState === 'red' || sigState === 'yellow') {
              desiredSpd = 0;
            }
          }
        }
      }

      // Yield to cars ahead (other traffic or player)
      for (let j = 0; j < this.agents.length; j++) {
        if (i === j) continue;
        const b = this.agents[j];
        const rx = b.x - a.x;
        const rz = b.z - a.z;
        const fwdProj = rx * fwdX + rz * fwdZ;
        const latDist = Math.abs(rx * fwdZ - rz * fwdX);
        if (fwdProj > 0 && fwdProj < 16 && latDist < 2.8) {
          desiredSpd = Math.min(desiredSpd, Math.max(0, b.speed * 0.7));
        }
      }

      // Also check player car ahead
      const px = playerX - a.x;
      const pz = playerZ - a.z;
      const pFwd = px * fwdX + pz * fwdZ;
      const pLat = Math.abs(px * fwdZ - pz * fwdX);
      if (pFwd > 0 && pFwd < 15 && pLat < 2.8) {
        desiredSpd = 0;
      }

      const prevSpd = a.speed;
      a.speed = THREE.MathUtils.damp(a.speed, desiredSpd, desiredSpd < a.speed ? 6.5 : 2.5, safeDt);

      a.x += fwdX * a.speed * safeDt;
      a.z += fwdZ * a.speed * safeDt;

      a.mesh.group.position.set(a.x, 0, a.z);
      a.mesh.group.rotation.y = a.heading;

      // Spin wheels
      const spinDelta = (a.speed / 0.33) * safeDt;
      for (const w of a.mesh.wheels) {
        w.rotation.x -= spinDelta;
      }

      // Brake lights glow when decelerating or stopped
      const isBraking = a.speed < prevSpd - 0.05 || a.speed < 1.2;
      a.mesh.brakeMat.emissiveIntensity = isBraking ? 2.4 : 0.45;

      // Near-miss detection with player at speed > 55 km/h
      const distPlayer = Math.hypot(playerX - a.x, playerZ - a.z);
      if (distPlayer > 2.3 && distPlayer < 4.5 && playerSpeedKmh > 55 && a.nearMissCooldown <= 0) {
        a.nearMissCooldown = 3.5;
        nearMissTriggered = true;
      }
    }

    return { nearMissTriggered };
  }

  public dispose() {
    for (const a of this.agents) {
      this.scene.remove(a.mesh.group);
    }
    this.agents = [];
  }
}
