import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  CameraMode,
  CarSpec,
  CarTuning,
  ControlMode,
  DEFAULT_CAR_TUNING,
  GameMode,
  GameSettings,
  GameTelemetry,
  GraphicsQuality,
  MinimapEntity,
  RACE_STAGES,
  ScreenState,
  TimeOfDay,
  WeatherMode,
} from '../types/game';
import { ProceduralAudioEngine } from './audioEngine';
import { sharedHandController } from './handSteering';
import {
  createInitialPhysicsState,
  stepVehiclePhysics,
  VehiclePhysicsInput,
  VehiclePhysicsState,
} from './physics';
import {
  createProceduralTextures,
  ProceduralTextureSet,
  updateCockpitDashboardTexture,
} from './proceduralTextures';
import { TrafficSystem } from './trafficSystem';
import {
  applyVehicleUnderglow,
  buildPlayerVehicle,
  buildTrafficVehicle,
  PlayerVehicleRig,
  TrafficCarMesh,
} from './vehicleBuilder';
import { VfxSystem } from './vfxSystem';
import { buildOpenWorld, WorldContext } from './worldBuilder';

// Pre-allocated math helpers outside render loop (Zero GC)
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _worldPosTmp = new THREE.Vector3();
const _fwdTmp = new THREE.Vector3();

export interface TouchInputState {
  steer: number; // -1..1
  throttle: number; // 0..1
  brake: number; // 0..1
  reverse: boolean;
  handbrake: boolean;
  nitro?: boolean;
}

interface RivalRacer {
  mesh: TrafficCarMesh;
  x: number;
  z: number;
  heading: number;
  speed: number;
  baseSpeed: number;
  wpIdx: number;
  finished: boolean;
}

export class SimulatorEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private isSoftwareGl: boolean;

  private textures: ProceduralTextureSet;
  private world: WorldContext;
  private traffic: TrafficSystem;
  private audio: ProceduralAudioEngine;
  private vfx: VfxSystem;
  private carRig: PlayerVehicleRig;
  private rivals: RivalRacer[] = [];

  private spec: CarSpec;
  private paintHex: string;
  private tuning: CarTuning = { ...DEFAULT_CAR_TUNING };
  private physics: VehiclePhysicsState;
  private cameraMode: CameraMode = 'chase';
  private gameMode: GameMode = 'race-mission';
  private controlMode: ControlMode = 'ai-camera';
  private weather: WeatherMode = 'clear';
  private timeOfDay: TimeOfDay = 'day';
  private screenState: ScreenState = 'menu';
  private settings: GameSettings;

  // Input state
  private keysHeld = new Set<string>();
  public touchInput: TouchInputState = {
    steer: 0,
    throttle: 0,
    brake: 0,
    reverse: false,
    handbrake: false,
    nitro: false,
  };

  // Mode gameplay state
  private score = 0;
  private comboMultiplier = 1;
  private modeTime = 0;
  private timeRemaining: number | null = null;
  private nextCheckpoint = 0;
  private bestLapSeconds: number | null = null;
  private nearMissCount = 0;
  private collisionCount = 0;
  private lastEventText: string | null = null;
  private eventBannerTimer = 0;
  private parkingHoldTimer = 0;
  private modeCompleted = false;
  private modeResultReason: string | null = null;
  private missionStage = 1;
  private missionSuccess = false;
  private nitroAmount = 100;
  private nitroActive = false;
  private countdownTimer = 0;
  private countdownValue: string | null = null;
  private isDrifting = false;
  private driftGraceTimer = 0;
  private activeDriftPoints = 0;
  private totalDriftScore = 0;
  private highBeams = false;
  private hornActive = false;

  // Visual/Timing helpers
  private frameId = 0;
  private lastFrameTime = performance.now();
  private hitstopTimer = 0;
  private cameraShake = 0;
  private menuOrbitAngle = 0.65;
  private disposed = false;
  private lastDashUpdate = 0;
  private lastTelemetryEmit = 0;
  private onTelemetry?: (t: GameTelemetry) => void;
  private onPauseToggle?: () => void;

  constructor(
    container: HTMLElement,
    initialSpec: CarSpec,
    initialColor: string,
    settings: GameSettings,
    callbacks: {
      onTelemetry: (t: GameTelemetry) => void;
      onPauseToggle: () => void;
    }
  ) {
    this.container = container;
    this.spec = initialSpec;
    this.paintHex = initialColor;
    this.settings = settings;
    this.onTelemetry = callbacks.onTelemetry;
    this.onPauseToggle = callbacks.onPauseToggle;

    // 1. Software WebGL detection per Three.js skill
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 2. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsQuality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.applyPixelRatio(settings.graphicsQuality);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && settings.graphicsQuality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.cameraFov, width / height, 0.12, 950);

    // 4. Studio Environment Map (RoomEnvironment + PMREMGenerator) with controlled outdoor intensity
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.35;
    pmrem.dispose();

    // 5. Procedural Textures, Open World, Traffic, Player Vehicle & Audio
    this.textures = createProceduralTextures(this.renderer);
    this.world = buildOpenWorld(
      this.scene,
      this.textures,
      settings.graphicsQuality,
      this.isSoftwareGl
    );
    this.world.applyAtmosphere(
      this.scene,
      this.timeOfDay,
      this.weather,
      settings.graphicsQuality
    );

    const trafficCount =
      settings.graphicsQuality === 'low'
        ? 10
        : settings.graphicsQuality === 'medium'
          ? 16
          : 22;
    this.traffic = new TrafficSystem(
      this.scene,
      this.textures.contactShadowMap,
      trafficCount
    );

    this.carRig = buildPlayerVehicle(
      this.spec,
      this.paintHex,
      this.textures,
      this.isSoftwareGl
    );
    applyVehicleUnderglow(this.carRig, this.tuning.underglowHex);
    this.scene.add(this.carRig.root);

    this.vfx = new VfxSystem(this.scene, this.camera);
    this.scene.add(this.camera);

    this.physics = createInitialPhysicsState(0, 45, 0);
    this.syncCarTransform(0);

    this.audio = new ProceduralAudioEngine();
    this.audio.setVolume(settings.masterVolume);
    this.audio.setMusicEnabled(settings.musicEnabled);

    // 6. Post-Processing Composer (Bloom for headlights/taillights/checkpoints on GPU High/Ultra)
    this.setupPostProcessing(width, height);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.lastFrameTime = performance.now();
    this.tick();
  }

  private setupPostProcessing(width: number, height: number) {
    if (this.isSoftwareGl) return;
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(width / 2, height / 2),
      0.24,
      0.25,
      1.35
    );
    bloom.enabled =
      this.settings.graphicsQuality === 'high' ||
      this.settings.graphicsQuality === 'ultra';
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.bloomPass = bloom;
  }

  private applyPixelRatio(quality: GraphicsQuality) {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr =
      quality === 'low'
        ? 1
        : quality === 'medium'
          ? 1.25
          : quality === 'high'
            ? 1.75
            : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  public initAudioOnGesture() {
    this.audio.init();
  }

  public setScreenState(state: ScreenState) {
    this.screenState = state;
    if (state === 'playing') {
      this.audio.init();
    }
  }

  public setCar(spec: CarSpec, paintHex: string) {
    const sameModel = this.spec.id === spec.id;
    this.spec = spec;
    this.paintHex = paintHex;
    if (sameModel) {
      this.carRig.paintMat.color.set(paintHex);
      return;
    }
    this.scene.remove(this.carRig.root);
    this.carRig = buildPlayerVehicle(
      spec,
      paintHex,
      this.textures,
      this.isSoftwareGl
    );
    applyVehicleUnderglow(this.carRig, this.tuning.underglowHex);
    this.scene.add(this.carRig.root);
    this.syncCarTransform(0);
  }

  public setCarTuning(tuning: CarTuning) {
    this.tuning = tuning;
    applyVehicleUnderglow(this.carRig, tuning.underglowHex);
  }

  public toggleHighBeams(): boolean {
    this.highBeams = !this.highBeams;
    this.triggerBanner(this.highBeams ? 'High-Beams ON' : 'High-Beams AUTO');
    return this.highBeams;
  }

  public setHornActive(active: boolean) {
    this.hornActive = active;
    this.audio.setHorn(active);
  }

  public setControlMode(mode: ControlMode) {
    this.controlMode = mode;
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['cockpit', 'chase', 'hood', 'cinematic'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    return this.cameraMode;
  }

  public setAtmosphere(weather: WeatherMode, timeOfDay: TimeOfDay) {
    this.weather = weather;
    this.timeOfDay = timeOfDay;
    this.world.applyAtmosphere(
      this.scene,
      this.timeOfDay,
      this.weather,
      this.settings.graphicsQuality
    );
  }

  public updateSettings(newSettings: GameSettings) {
    const qualityChanged =
      newSettings.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = newSettings;
    this.audio.setVolume(newSettings.masterVolume);
    this.audio.setMusicEnabled(newSettings.musicEnabled);
    this.camera.fov = newSettings.cameraFov;
    this.camera.updateProjectionMatrix();

    if (qualityChanged) {
      this.applyPixelRatio(newSettings.graphicsQuality);
      this.renderer.shadowMap.enabled =
        !this.isSoftwareGl && newSettings.graphicsQuality !== 'low';
      this.world.sunLight.castShadow =
        !this.isSoftwareGl && newSettings.graphicsQuality !== 'low';
      if (this.bloomPass) {
        this.bloomPass.enabled =
          !this.isSoftwareGl &&
          (newSettings.graphicsQuality === 'high' ||
            newSettings.graphicsQuality === 'ultra');
      }
      this.world.applyAtmosphere(
        this.scene,
        this.timeOfDay,
        this.weather,
        newSettings.graphicsQuality
      );
    }
  }

  public setMissionStage(stage: number) {
    this.missionStage = Math.max(1, Math.min(RACE_STAGES.length, stage));
  }

  private clearRivals() {
    for (const r of this.rivals) {
      this.scene.remove(r.mesh.group);
    }
    this.rivals = [];
  }

  public startGameMode(mode: GameMode, stageOverride?: number) {
    this.gameMode = mode;
    if (stageOverride !== undefined) {
      this.missionStage = Math.max(1, Math.min(RACE_STAGES.length, stageOverride));
    }
    this.score = 0;
    this.comboMultiplier = 1;
    this.modeTime = 0;
    this.nextCheckpoint = 0;
    this.nearMissCount = 0;
    this.collisionCount = 0;
    this.parkingHoldTimer = 0;
    this.modeCompleted = false;
    this.missionSuccess = false;
    this.modeResultReason = null;
    this.lastEventText = null;
    this.eventBannerTimer = 0;
    this.nitroAmount = 100;
    this.nitroActive = false;
    this.countdownTimer = 0;
    this.countdownValue = null;
    this.isDrifting = false;
    this.driftGraceTimer = 0;
    this.activeDriftPoints = 0;
    this.totalDriftScore = 0;
    this.vfx.clearSkidmarks();

    this.clearRivals();

    // Reset Time-Trial, Parking, Mission & Finish visuals
    this.world.checkpoints.forEach((cp, idx) => {
      cp.group.visible = mode === 'time-trial';
      cp.ringMat.color.setHex(idx === 0 ? 0xfacc15 : 0x38bdf8);
      cp.ringMat.emissive.setHex(idx === 0 ? 0xf59e0b : 0x0284c7);
      cp.ringMat.opacity = idx === 0 ? 0.95 : 0.35;
    });
    this.world.missionGates.forEach((mg) => {
      mg.group.visible = false;
    });
    this.world.finishGateGroup.visible = false;
    this.world.parkingTarget.markerGroup.visible = mode === 'parking';

    // Spawn position per mode
    if (mode === 'race-mission') {
      const stageSpec = RACE_STAGES[this.missionStage - 1];
      this.physics = createInitialPhysicsState(
        stageSpec.spawn.x,
        stageSpec.spawn.z,
        stageSpec.spawn.heading
      );
      this.timeRemaining = stageSpec.targetTimeSec;
      this.countdownTimer = 1.9;
      this.countdownValue = '3';

      // Place waypoint gates & Checkered Finish Line Arch at final waypoint
      const wps = stageSpec.waypoints;
      wps.forEach((wp, idx) => {
        if (idx === wps.length - 1) {
          this.world.finishGateGroup.position.set(wp.x, 0, wp.z);
          this.world.finishGateGroup.rotation.y = wp.heading;
          this.world.finishGateGroup.visible = true;
        } else {
          const mg = this.world.missionGates[idx];
          if (mg) {
            mg.x = wp.x;
            mg.z = wp.z;
            mg.heading = wp.heading;
            mg.group.position.set(wp.x, 0, wp.z);
            mg.group.rotation.y = wp.heading;
            mg.group.visible = true;
            mg.ringMat.color.setHex(idx === 0 ? 0xfacc15 : 0x38bdf8);
            mg.ringMat.emissive.setHex(idx === 0 ? 0xf59e0b : 0x0284c7);
            mg.ringMat.opacity = idx === 0 ? 0.95 : 0.45;
          }
        }
      });

      // Spawn 3 AI Rival Racers on the starting grid ahead/beside the player
      const rivalColors = [0xef4444, 0x22c55e, 0xa855f7];
      const sinH = Math.sin(stageSpec.spawn.heading);
      const cosH = Math.cos(stageSpec.spawn.heading);
      for (let i = 0; i < 3; i++) {
        const mesh = buildTrafficVehicle(
          rivalColors[i],
          'coupe',
          this.textures.contactShadowMap
        );
        const latOff = (i % 2 === 0 ? -1 : 1) * 2.7;
        const fwdOff = (i + 1) * 6.5;
        const rx = stageSpec.spawn.x - sinH * fwdOff + cosH * latOff;
        const rz = stageSpec.spawn.z - cosH * fwdOff - sinH * latOff;
        mesh.group.position.set(rx, 0, rz);
        mesh.group.rotation.y = stageSpec.spawn.heading;
        this.scene.add(mesh.group);
        this.rivals.push({
          mesh,
          x: rx,
          z: rz,
          heading: stageSpec.spawn.heading,
          speed: 0,
          baseSpeed: 28 + i * 3.8 + this.missionStage * 2.5,
          wpIdx: 0,
          finished: false,
        });
      }
    } else if (mode === 'highway') {
      this.physics = createInitialPhysicsState(-320, 120, 0);
      this.timeRemaining = 90;
    } else if (mode === 'time-trial') {
      this.physics = createInitialPhysicsState(0, -40, 0);
      this.timeRemaining = null;
    } else if (mode === 'traffic') {
      this.physics = createInitialPhysicsState(-120, 90, 0);
      this.timeRemaining = 75;
    } else if (mode === 'parking') {
      this.physics = createInitialPhysicsState(0, 60, -Math.PI / 2);
      this.timeRemaining = null;
    } else {
      this.physics = createInitialPhysicsState(0, 45, 0);
      this.timeRemaining = null;
    }

    this.syncCarTransform(0);
    this.emitTelemetry(true);
  }

  public resetVehicle() {
    if (this.gameMode === 'race-mission') {
      const stageSpec = RACE_STAGES[this.missionStage - 1];
      const wpIdx = Math.max(0, this.nextCheckpoint - 1);
      const anchor = this.nextCheckpoint === 0 ? stageSpec.spawn : stageSpec.waypoints[wpIdx];
      this.physics = createInitialPhysicsState(anchor.x, anchor.z, anchor.heading);
    } else if (this.gameMode === 'parking') {
      this.physics = createInitialPhysicsState(0, 60, -Math.PI / 2);
    } else if (this.gameMode === 'highway') {
      this.physics = createInitialPhysicsState(-320, 120, 0);
    } else {
      const snapX = Math.abs(this.physics.x) > 220 ? Math.sign(this.physics.x) * 320 : 0;
      const snapZ = Math.abs(this.physics.x) > 220 ? 0 : 45;
      this.physics = createInitialPhysicsState(snapX, snapZ, 0);
    }
    this.triggerBanner('Vehicle Reset');
  }

  private triggerBanner(text: string) {
    this.lastEventText = text;
    this.eventBannerTimer = 2.4;
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(width / 2, height / 2);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) &&
      this.screenState === 'playing'
    ) {
      e.preventDefault();
    }
    this.keysHeld.add(code);

    if (e.repeat) return;
    if (code === 'KeyC' && this.screenState === 'playing') {
      this.cycleCameraMode();
    } else if (code === 'KeyR' && this.screenState === 'playing') {
      this.resetVehicle();
    } else if (code === 'KeyL' && this.screenState === 'playing') {
      this.toggleHighBeams();
    } else if (code === 'KeyH' && this.screenState === 'playing') {
      this.setHornActive(true);
    } else if (code === 'Escape' && (this.screenState === 'playing' || this.screenState === 'paused')) {
      this.onPauseToggle?.();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keysHeld.delete(e.code);
    if (e.code === 'KeyH') {
      this.setHornActive(false);
    }
  };

  private handleBlur = () => {
    this.keysHeld.clear();
    this.setHornActive(false);
  };

  private gatherInputs(): VehiclePhysicsInput {
    const up = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp');
    const down = this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown');
    const left = this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft');
    const right = this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight');
    const space = this.keysHeld.has('Space');

    let throttle = up ? 1 : this.touchInput.throttle;
    const brake = down ? 1 : this.touchInput.brake;
    const handbrake = space || this.touchInput.handbrake;

    let steer = 0;
    const keySteer = (right ? 1 : 0) - (left ? 1 : 0);

    if (this.controlMode === 'ai-camera') {
      const handState = sharedHandController.getState();
      // Primary: AI Camera Hand Steering; allow keyboard override only if actively pressed
      steer = keySteer !== 0 ? keySteer : handState.steeringInput;
      // Smooth auto-cruise in AI camera mode when both hands are on the virtual wheel and not braking
      if (
        this.settings.autoCruiseInCameraMode &&
        handState.leftHandDetected &&
        handState.rightHandDetected &&
        brake < 0.05 &&
        !handbrake &&
        throttle < 0.05
      ) {
        // Gentle controllable cruise up to ~110 km/h unless player holds W for full boost
        const targetCruiseMs = this.gameMode === 'parking' ? 9 : 26;
        throttle = this.physics.forwardSpeed < targetCruiseMs ? 0.58 : 0.18;
      }
    } else if (this.controlMode === 'touch') {
      steer = keySteer !== 0 ? keySteer : this.touchInput.steer;
    } else {
      steer = keySteer * this.settings.steeringSensitivity;
    }

    steer = THREE.MathUtils.clamp(steer, -1, 1);

    const shiftHeld =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      Boolean(this.touchInput.nitro);

    if (this.countdownTimer > 0.4) {
      this.nitroActive = false;
      return {
        throttle: 0,
        brake: 1,
        steer: 0,
        handbrake: true,
        reverseToggle: false,
        nitroBoost: false,
      };
    }

    const canNitro = shiftHeld && this.nitroAmount > 2 && throttle > 0.1;
    this.nitroActive = canNitro;

    return {
      throttle: THREE.MathUtils.clamp(throttle, 0, 1),
      brake: THREE.MathUtils.clamp(brake, 0, 1),
      steer,
      handbrake,
      reverseToggle: this.touchInput.reverse,
      nitroBoost: canNitro,
    };
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.screenState === 'playing' && !this.modeCompleted) {
      // Handle 3-2-1-GO launch countdown
      if (this.countdownTimer > 0) {
        this.countdownTimer = Math.max(0, this.countdownTimer - dt);
        if (this.countdownTimer > 1.3) this.countdownValue = '3';
        else if (this.countdownTimer > 0.75) this.countdownValue = '2';
        else if (this.countdownTimer > 0.25) this.countdownValue = '1';
        else if (this.countdownTimer > 0) this.countdownValue = 'GO!';
        else this.countdownValue = null;
      } else {
        this.countdownValue = null;
      }

      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        const inputs = this.gatherInputs();
        if (this.nitroActive) {
          this.nitroAmount = Math.max(0, this.nitroAmount - 26 * dt);
        } else {
          this.nitroAmount = Math.min(100, this.nitroAmount + 9 * dt);
        }

        const trafficTargets = this.traffic.getCollisionTargets();
        for (const r of this.rivals) {
          trafficTargets.push({ x: r.x, z: r.z, radius: 1.95 });
        }

        const { hitShift, hitCollision, landedAirtime } = stepVehiclePhysics(
          this.physics,
          inputs,
          this.spec,
          this.weather,
          this.world.colliders,
          trafficTargets,
          dt,
          this.world.ramps,
          this.tuning
        );

        if (hitShift) {
          this.audio.playGearShift();
        }
        if (landedAirtime > 0.32) {
          const airPts = Math.round(landedAirtime * 450);
          this.score += airPts;
          this.nitroAmount = Math.min(100, this.nitroAmount + 28);
          this.cameraShake = Math.min(0.35, landedAirtime * 0.25);
          this.audio.playLanding(landedAirtime);
          this.triggerBanner(`AIRTIME ${landedAirtime.toFixed(1)}s · +${airPts} & +Nitro!`);
        }
        if (hitCollision > 0) {
          this.collisionCount++;
          this.comboMultiplier = 1;
          this.isDrifting = false;
          this.activeDriftPoints = 0;
          this.cameraShake = Math.min(0.45, hitCollision * 0.42);
          if (hitCollision > 0.45) {
            this.hitstopTimer = 0.04;
          }
          this.vfx.emitCollisionBurst(this.physics.x, this.physics.y, this.physics.z, hitCollision);
          this.audio.playCollision(hitCollision);
          this.triggerBanner('Impact!');
        }

        // Drift Scoring & Tire Smoke / Skidmarks / Rain Spray / Nitro Embers
        const sinH = Math.sin(this.physics.heading);
        const cosH = Math.cos(this.physics.heading);
        const rearOffset = this.spec.wheelbase * 0.5;
        const halfTrack = this.spec.trackWidth * 0.5;
        const rlX = this.physics.x + sinH * rearOffset - cosH * halfTrack;
        const rlZ = this.physics.z + cosH * rearOffset + sinH * halfTrack;
        const rrX = this.physics.x + sinH * rearOffset + cosH * halfTrack;
        const rrZ = this.physics.z + cosH * rearOffset - sinH * halfTrack;

        if (!this.physics.isAirborne && this.physics.tireSlipIntensity > 0.32 && this.physics.speedKmh > 32) {
          this.isDrifting = true;
          this.driftGraceTimer = 0.72;
          this.activeDriftPoints += dt * (this.physics.speedKmh * 1.45 * this.physics.tireSlipIntensity);
          this.nitroAmount = Math.min(100, this.nitroAmount + 12 * dt);

          this.vfx.recordSkidPair(rlX, rlZ, rrX, rrZ, this.physics.y, this.physics.heading);
          if (Math.random() < 0.75) {
            this.vfx.spawnSmoke(rlX, this.physics.y + 0.2, rlZ, (Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 1.2, (Math.random() - 0.5) * 1.8, false);
            this.vfx.spawnSmoke(rrX, this.physics.y + 0.2, rrZ, (Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 1.2, (Math.random() - 0.5) * 1.8, false);
          }
        } else {
          if (this.isDrifting) {
            this.driftGraceTimer -= dt;
            if (this.driftGraceTimer <= 0) {
              this.isDrifting = false;
              if (this.activeDriftPoints >= 40) {
                const banked = Math.round(this.activeDriftPoints) * this.comboMultiplier;
                this.score += banked;
                this.totalDriftScore += banked;
                this.audio.playCheckpoint();
                this.triggerBanner(`DRIFT +${banked}!`);
              }
              this.activeDriftPoints = 0;
            }
          }
          if (!this.physics.isAirborne && this.weather === 'rain' && this.physics.speedKmh > 55 && Math.random() < 0.55) {
            this.vfx.spawnSmoke(rlX, this.physics.y + 0.15, rlZ, sinH * 2.5, 1.4 + Math.random(), cosH * 2.5, true);
            this.vfx.spawnSmoke(rrX, this.physics.y + 0.15, rrZ, sinH * 2.5, 1.4 + Math.random(), cosH * 2.5, true);
          }
        }

        if (this.nitroActive && Math.random() < 0.85) {
          const exX = this.physics.x + sinH * (this.spec.bodyLength * 0.52);
          const exZ = this.physics.z + cosH * (this.spec.bodyLength * 0.52);
          this.vfx.spawnSpark(
            exX + (Math.random() - 0.5) * 0.6,
            this.physics.y + 0.34,
            exZ + (Math.random() - 0.5) * 0.6,
            sinH * 6 + (Math.random() - 0.5) * 2,
            0.6 + Math.random() * 1.4,
            cosH * 6 + (Math.random() - 0.5) * 2,
            0.22,
            0.78,
            1.0,
            0.25
          );
        }

        const { nearMissTriggered } = this.traffic.update(
          dt,
          this.world,
          this.physics.x,
          this.physics.z,
          this.physics.speedKmh
        );
        if (nearMissTriggered) {
          this.nearMissCount++;
          this.comboMultiplier = Math.min(5, this.comboMultiplier + 1);
          const pts = 250 * this.comboMultiplier;
          this.score += pts;
          this.audio.playCheckpoint();
          this.triggerBanner(`Near Miss +${pts} (${this.comboMultiplier}x)`);
        }

        this.updateRivals(dt);
        this.updateGameModeLogic(dt);
        this.syncCarTransform(inputs.steer);
        this.audio.update(
          this.physics.rpm,
          this.spec.maxRpm,
          this.physics.speedKmh,
          inputs.throttle,
          this.physics.tireSlipIntensity,
          this.weather === 'rain',
          true,
          this.nitroActive
        );
      }

      this.vfx.update(dt, this.physics.speedKmh, this.nitroActive);

      if (this.eventBannerTimer > 0) {
        this.eventBannerTimer -= dt;
        if (this.eventBannerTimer <= 0) this.lastEventText = null;
      }

      this.world.update(
        dt,
        this.physics.x,
        this.physics.z,
        this.weather,
        this.timeOfDay
      );
      this.updateActiveCamera(dt);
      this.emitTelemetry(false);
    } else {
      // Menu / Pause / Calibration live world backdrop
      this.traffic.update(dt * 0.65, this.world, 9999, 9999, 0);
      this.world.update(
        dt,
        this.physics.x,
        this.physics.z,
        this.weather,
        this.timeOfDay
      );
      this.audio.update(900, this.spec.maxRpm, 0, 0, 0, false, false);

      if (this.screenState === 'menu' || this.screenState === 'calibrating') {
        this.menuOrbitAngle += dt * 0.22;
        const dist = 7.4;
        this.camera.position.set(
          this.physics.x + Math.sin(this.menuOrbitAngle) * dist,
          this.physics.y + 2.45,
          this.physics.z + Math.cos(this.menuOrbitAngle) * dist
        );
        this.camera.lookAt(
          this.physics.x,
          this.physics.y + 0.85,
          this.physics.z
        );
      }
    }

    // Render frame
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateRivals(dt: number) {
    if (this.gameMode !== 'race-mission' || this.rivals.length === 0) return;
    if (this.countdownTimer > 0.4) return;
    const stageSpec = RACE_STAGES[this.missionStage - 1];
    const wps = stageSpec.waypoints;

    for (const r of this.rivals) {
      if (r.finished) {
        r.speed = THREE.MathUtils.damp(r.speed, 0, 3, dt);
      } else {
        const wp = wps[r.wpIdx];
        const dx = wp.x - r.x;
        const dz = wp.z - r.z;
        if (Math.hypot(dx, dz) < 11) {
          if (r.wpIdx < wps.length - 1) {
            r.wpIdx++;
          } else {
            r.finished = true;
          }
        }
        const desiredH = Math.atan2(-dx, -dz);
        let diff = desiredH - r.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        r.heading += diff * Math.min(1, dt * 5.2);
        r.speed = THREE.MathUtils.damp(r.speed, r.baseSpeed, 1.4, dt);
      }
      r.x += -Math.sin(r.heading) * r.speed * dt;
      r.z += -Math.cos(r.heading) * r.speed * dt;
      r.mesh.group.position.set(r.x, 0, r.z);
      r.mesh.group.rotation.y = r.heading;
      for (const w of r.mesh.wheels) {
        w.rotation.x -= (r.speed / 0.33) * dt;
      }
    }
  }

  private computeRacePosition(): number {
    if (this.gameMode !== 'race-mission' || this.rivals.length === 0) return 1;
    const wps = RACE_STAGES[this.missionStage - 1].waypoints;
    const playerWp = wps[Math.min(this.nextCheckpoint, wps.length - 1)];
    const playerProgress =
      this.nextCheckpoint * 1000 - Math.hypot(this.physics.x - playerWp.x, this.physics.z - playerWp.z);
    let pos = 1;
    for (const r of this.rivals) {
      const rw = wps[r.wpIdx];
      const rProgress =
        (r.finished ? wps.length : r.wpIdx) * 1000 - Math.hypot(r.x - rw.x, r.z - rw.z);
      if (rProgress > playerProgress) pos++;
    }
    return pos;
  }

  private updateGameModeLogic(dt: number) {
    if (this.countdownTimer > 0.4) return;
    this.modeTime += dt;

    if (this.gameMode === 'race-mission') {
      const stageSpec = RACE_STAGES[this.missionStage - 1];
      const wps = stageSpec.waypoints;
      if (this.timeRemaining !== null) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.timeRemaining <= 0) {
          this.modeCompleted = true;
          this.missionSuccess = false;
          this.modeResultReason = `Time expired before reaching the Finish Line on Stage ${this.missionStage}.`;
          return;
        }
      }
      const targetWp = wps[this.nextCheckpoint];
      if (targetWp) {
        const dist = Math.hypot(this.physics.x - targetWp.x, this.physics.z - targetWp.z);
        if (dist < 12.5) {
          this.audio.playCheckpoint();
          if (this.nextCheckpoint === wps.length - 1) {
            // Crossed Checkered Finish Line!
            const pos = this.computeRacePosition();
            const posBonus = pos === 1 ? 2500 : pos === 2 ? 1500 : 800;
            const timeBonus = Math.round((this.timeRemaining ?? 0) * 80);
            this.score += posBonus + timeBonus;
            this.modeCompleted = true;
            this.missionSuccess = true;
            const ord = pos === 1 ? '1st' : pos === 2 ? '2nd' : pos === 3 ? '3rd' : '4th';
            this.modeResultReason = `FINISH LINE CROSSED! Finished ${ord} in ${this.modeTime.toFixed(1)}s!`;
          } else {
            const passedGate = this.world.missionGates[this.nextCheckpoint];
            if (passedGate) {
              passedGate.ringMat.color.setHex(0x22c55e);
              passedGate.ringMat.emissive.setHex(0x16a34a);
              passedGate.ringMat.opacity = 0.25;
            }
            this.score += 600;
            this.nitroAmount = Math.min(100, this.nitroAmount + 22);
            this.nextCheckpoint++;
            const nextGate = this.world.missionGates[this.nextCheckpoint];
            if (nextGate && this.nextCheckpoint < wps.length - 1) {
              nextGate.ringMat.color.setHex(0xfacc15);
              nextGate.ringMat.emissive.setHex(0xf59e0b);
              nextGate.ringMat.opacity = 0.95;
            }
            const remaining = wps.length - 1 - this.nextCheckpoint;
            this.triggerBanner(
              remaining === 0 ? 'FINAL STRETCH · GO FOR FINISH!' : `Gate ${this.nextCheckpoint}/${wps.length - 1} · +Nitro`
            );
          }
        }
      }
    } else if (this.gameMode === 'free-roam') {
      if (this.physics.speedKmh > 20) {
        this.score += dt * (this.physics.speedKmh * 0.45);
      }
    } else if (this.gameMode === 'highway') {
      if (this.timeRemaining !== null) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.physics.speedKmh >= 130) {
          this.score += dt * (this.physics.speedKmh * 1.8);
        } else if (this.physics.speedKmh >= 80) {
          this.score += dt * (this.physics.speedKmh * 0.5);
        }
        if (this.timeRemaining <= 0) {
          this.modeCompleted = true;
          this.missionSuccess = true;
          this.modeResultReason = `Highway run complete! Final Score: ${Math.round(this.score)}`;
        }
      }
    } else if (this.gameMode === 'traffic') {
      if (this.timeRemaining !== null) {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.physics.speedKmh > 60) {
          this.score += dt * 25;
        }
        if (this.timeRemaining <= 0) {
          this.modeCompleted = true;
          this.missionSuccess = true;
          this.modeResultReason = `Traffic blitz finished! ${this.nearMissCount} Near Misses`;
        }
      }
    } else if (this.gameMode === 'time-trial') {
      const gate = this.world.checkpoints[this.nextCheckpoint];
      if (gate) {
        const dist = Math.hypot(this.physics.x - gate.x, this.physics.z - gate.z);
        if (dist < gate.radius) {
          this.audio.playCheckpoint();
          this.score += 1000;
          gate.ringMat.color.setHex(0x22c55e);
          gate.ringMat.emissive.setHex(0x16a34a);
          gate.ringMat.opacity = 0.3;
          this.nextCheckpoint++;
          if (this.nextCheckpoint >= this.world.checkpoints.length) {
            this.modeCompleted = true;
            this.missionSuccess = true;
            if (this.bestLapSeconds === null || this.modeTime < this.bestLapSeconds) {
              this.bestLapSeconds = this.modeTime;
            }
            this.score += Math.max(500, Math.round(6000 - this.modeTime * 40));
            this.modeResultReason = `Circuit Completed in ${this.modeTime.toFixed(2)}s!`;
          } else {
            const nextGate = this.world.checkpoints[this.nextCheckpoint];
            nextGate.ringMat.color.setHex(0xfacc15);
            nextGate.ringMat.emissive.setHex(0xf59e0b);
            nextGate.ringMat.opacity = 0.95;
            this.triggerBanner(
              `Gate ${this.nextCheckpoint}/${this.world.checkpoints.length}`
            );
          }
        }
      }
    } else if (this.gameMode === 'parking') {
      const pt = this.world.parkingTarget;
      const dist = Math.hypot(this.physics.x - pt.x, this.physics.z - pt.z);
      const insideZone = dist < 2.35;
      if (insideZone && this.physics.speedKmh < 2.5) {
        this.parkingHoldTimer += dt;
        pt.padMat.color.setHex(0x22d3ee);
        if (this.parkingHoldTimer >= 1.2) {
          const accuracy = Math.max(55, Math.min(100, Math.round(100 - dist * 16)));
          this.score = accuracy * 50 + Math.max(0, Math.round(1500 - this.modeTime * 15));
          this.modeCompleted = true;
          this.missionSuccess = true;
          this.audio.playCheckpoint();
          this.modeResultReason = `Parked cleanly with ${accuracy}% bay precision!`;
        }
      } else {
        this.parkingHoldTimer = 0;
        pt.padMat.color.setHex(insideZone ? 0xfacc15 : 0x10b981);
      }
    }
  }

  private syncCarTransform(steerInput: number) {
    this.carRig.root.position.set(this.physics.x, this.physics.y, this.physics.z);
    this.carRig.root.rotation.y = this.physics.heading;

    // Suspension pitch, roll & micro-bounce on chassis pivot
    this.carRig.chassisPivot.position.y = this.physics.suspensionBounce;
    this.carRig.chassisPivot.rotation.x = this.physics.pitch;
    this.carRig.chassisPivot.rotation.z = this.physics.roll;

    // Front wheel steering & all 4 wheel rolling spin
    this.carRig.flSteerPivot.rotation.y = this.physics.steerAngle;
    this.carRig.frSteerPivot.rotation.y = this.physics.steerAngle;
    for (const wm of this.carRig.wheelMeshes) {
      wm.rotation.x = -this.physics.wheelSpinAngle;
    }

    // Rotate Cockpit Steering Wheel smoothly (clockwise = negative Z rotation when turning right)
    const targetWheelRot = -steerInput * 1.85;
    this.carRig.steeringWheelPivot.rotation.z = THREE.MathUtils.lerp(
      this.carRig.steeringWheelPivot.rotation.z,
      targetWheelRot,
      0.28
    );

    // Nitro Flames
    for (const flame of this.carRig.nitroFlames) {
      flame.visible = this.nitroActive;
      if (this.nitroActive) {
        const s = 0.8 + Math.random() * 0.55;
        flame.scale.set(1, 1, s);
      }
    }

    // Dynamic Brake, Reverse & Headlights
    this.carRig.brakeLightMat.emissiveIntensity = this.physics.isBraking ? 3.2 : 0.65;
    this.carRig.reverseLightMat.emissiveIntensity = this.physics.isReversing ? 2.5 : 0;

    const lightsOn = this.highBeams || this.timeOfDay !== 'day' || this.weather !== 'clear';
    const lightIntensity = this.highBeams ? 68 : lightsOn ? 36 : 0;
    this.carRig.headlightLeft.intensity = lightIntensity;
    this.carRig.headlightRight.intensity = lightIntensity;
    this.carRig.headlightLensMat.emissiveIntensity = this.highBeams ? 3.8 : lightsOn ? 2.6 : 1.1;

    // Refresh 3D Cockpit Instrument Cluster Texture (~20 Hz)
    const now = performance.now();
    if (now - this.lastDashUpdate > 50) {
      this.lastDashUpdate = now;
      updateCockpitDashboardTexture(
        this.textures.gaugeCtx,
        this.textures.gaugeTexture,
        this.physics.speedKmh,
        this.physics.rpm,
        this.spec.maxRpm,
        this.physics.gearLabel,
        lightsOn
      );
    }
  }

  private updateActiveCamera(dt: number) {
    this.cameraShake = Math.max(0, this.cameraShake - dt * 1.8);
    const shakeX = (Math.random() - 0.5) * this.cameraShake * 0.4;
    const shakeY = (Math.random() - 0.5) * this.cameraShake * 0.3;

    const speedRatio = Math.min(1, this.physics.speedKmh / 240);
    const nitroFovKick = this.nitroActive ? 8.5 : 0;
    const targetFov =
      (this.cameraMode === 'cockpit'
        ? this.settings.cameraFov + 4 + speedRatio * 7
        : this.settings.cameraFov + speedRatio * 14) + nitroFovKick;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
    this.camera.updateProjectionMatrix();

    const sinH = Math.sin(this.physics.heading);
    const cosH = Math.cos(this.physics.heading);
    _fwdTmp.set(-sinH, 0, -cosH);

    if (this.cameraMode === 'cockpit') {
      this.carRig.cockpitAnchor.getWorldPosition(_worldPosTmp);
      this.camera.position.set(
        _worldPosTmp.x + shakeX * 0.35,
        _worldPosTmp.y + shakeY * 0.35,
        _worldPosTmp.z
      );
      _camLookTarget
        .copy(_worldPosTmp)
        .addScaledVector(_fwdTmp, 22)
        .add(new THREE.Vector3(0, -0.45, 0));
      // Look subtly into turns in cockpit view
      const turnOffset = this.physics.steerAngle * -3.5;
      _camLookTarget.x += cosH * turnOffset;
      _camLookTarget.z += -sinH * turnOffset;
      this.camera.lookAt(_camLookTarget);
    } else if (this.cameraMode === 'hood') {
      this.carRig.hoodAnchor.getWorldPosition(_worldPosTmp);
      this.camera.position.set(
        _worldPosTmp.x + shakeX * 0.5,
        _worldPosTmp.y + shakeY * 0.4,
        _worldPosTmp.z
      );
      _camLookTarget.copy(_worldPosTmp).addScaledVector(_fwdTmp, 28);
      _camLookTarget.y -= 0.4;
      this.camera.lookAt(_camLookTarget);
    } else if (this.cameraMode === 'cinematic') {
      const t = performance.now() * 0.00045;
      const angle = this.physics.heading + Math.sin(t) * 1.15 + 0.5;
      const dist = 7.2 + speedRatio * 2.5;
      _camTargetPos.set(
        this.physics.x + Math.sin(angle) * dist,
        this.physics.y + 1.85 + Math.cos(t * 1.3) * 0.6,
        this.physics.z + Math.cos(angle) * dist
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 5, dt);
      this.camera.lookAt(this.physics.x, this.physics.y + 0.9, this.physics.z);
    } else {
      // Third-Person Chase Camera
      const chaseDist = 6.2 + speedRatio * 1.4;
      const chaseHeight = 2.25 + speedRatio * 0.35;
      _camTargetPos.set(
        this.physics.x + sinH * chaseDist,
        this.physics.y + chaseHeight,
        this.physics.z + cosH * chaseDist
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 8.5, dt) + shakeX;
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 8.5, dt) + shakeY;
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 8.5, dt);

      _camLookTarget.set(
        this.physics.x - sinH * 6.5,
        this.physics.y + 1.05,
        this.physics.z - cosH * 6.5
      );
      this.camera.lookAt(_camLookTarget);
    }
  }

  private emitTelemetry(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastTelemetryEmit < 55) return;
    this.lastTelemetryEmit = now;

    const entities: MinimapEntity[] = this.traffic.agents.map((a) => ({
      x: a.x,
      z: a.z,
      type: 'traffic',
    }));
    let totalCheckpoints = this.world.checkpoints.length;
    let distanceToFinishMeters = 0;
    let nextGateBearingDeg = 0;
    const stageSpec = RACE_STAGES[this.missionStage - 1];

    if (this.gameMode === 'race-mission') {
      const wps = stageSpec.waypoints;
      totalCheckpoints = wps.length;
      for (const r of this.rivals) {
        entities.push({ x: r.x, z: r.z, type: 'rival' });
      }
      const finishWp = wps[wps.length - 1];
      entities.push({ x: finishWp.x, z: finishWp.z, type: 'finish' });

      const nextWp = wps[Math.min(this.nextCheckpoint, wps.length - 1)];
      if (this.nextCheckpoint < wps.length - 1) {
        entities.push({ x: nextWp.x, z: nextWp.z, type: 'checkpoint' });
      }
      // Sum distance along remaining waypoints to Finish
      distanceToFinishMeters = Math.hypot(nextWp.x - this.physics.x, nextWp.z - this.physics.z);
      for (let i = this.nextCheckpoint; i < wps.length - 1; i++) {
        distanceToFinishMeters += Math.hypot(wps[i + 1].x - wps[i].x, wps[i + 1].z - wps[i].z);
      }

      const targetHeading = Math.atan2(-(nextWp.x - this.physics.x), -(nextWp.z - this.physics.z));
      let rel = targetHeading - this.physics.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      nextGateBearingDeg = -(rel * 180) / Math.PI;
    } else if (this.gameMode === 'time-trial' && this.nextCheckpoint < this.world.checkpoints.length) {
      const cp = this.world.checkpoints[this.nextCheckpoint];
      entities.push({ x: cp.x, z: cp.z, type: 'checkpoint' });
      const targetHeading = Math.atan2(-(cp.x - this.physics.x), -(cp.z - this.physics.z));
      let rel = targetHeading - this.physics.heading;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      nextGateBearingDeg = -(rel * 180) / Math.PI;
      distanceToFinishMeters = Math.hypot(cp.x - this.physics.x, cp.z - this.physics.z);
    } else if (this.gameMode === 'parking') {
      const pt = this.world.parkingTarget;
      entities.push({ x: pt.x, z: pt.z, type: 'parking' });
      distanceToFinishMeters = Math.hypot(pt.x - this.physics.x, pt.z - this.physics.z);
    }

    const pt = this.world.parkingTarget;
    const parkDist = Math.hypot(this.physics.x - pt.x, this.physics.z - pt.z);
    const parkingAccuracy = Math.max(0, Math.min(100, Math.round(100 - parkDist * 12)));

    this.onTelemetry?.({
      speedKmh: this.physics.speedKmh,
      rpm: this.physics.rpm,
      maxRpm: this.spec.maxRpm,
      gear: this.physics.gearLabel,
      steeringAngle: -this.physics.steerAngle / 0.62,
      throttle: this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : this.touchInput.throttle,
      brake: this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown') ? 1 : this.touchInput.brake,
      handbrake: this.keysHeld.has('Space') || this.touchInput.handbrake,
      distanceMeters: this.physics.distanceMeters,
      score: Math.round(this.score),
      comboMultiplier: this.comboMultiplier,
      modeTimeSeconds: this.modeTime,
      timeRemainingSeconds: this.timeRemaining,
      checkpointsCleared: this.nextCheckpoint,
      totalCheckpoints,
      bestLapSeconds: this.bestLapSeconds,
      nearMissCount: this.nearMissCount,
      collisionCount: this.collisionCount,
      lastEventText: this.lastEventText,
      parkingAccuracy,
      parkingAligned: parkDist < 2.35,
      playerX: this.physics.x,
      playerZ: this.physics.z,
      playerHeading: this.physics.heading,
      cameraMode: this.cameraMode,
      weather: this.weather,
      timeOfDay: this.timeOfDay,
      minimapEntities: entities,
      modeCompleted: this.modeCompleted,
      modeResultReason: this.modeResultReason,
      missionStage: this.missionStage,
      missionStageName: stageSpec.name,
      distanceToFinishMeters: Math.round(distanceToFinishMeters),
      nextGateBearingDeg,
      racePosition: this.computeRacePosition(),
      totalRacers: this.rivals.length + 1,
      nitroAmount: Math.round(this.nitroAmount),
      nitroActive: this.nitroActive,
      countdownValue: this.countdownValue,
      missionSuccess: this.missionSuccess,
      isDrifting: this.isDrifting,
      activeDriftPoints: Math.round(this.activeDriftPoints),
      totalDriftScore: Math.round(this.totalDriftScore),
      isAirborne: this.physics.isAirborne,
      highBeams: this.highBeams,
      hornActive: this.hornActive,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.clearRivals();
    this.vfx.dispose();
    this.audio.dispose();
    this.traffic.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
