export type ControlMode = 'ai-camera' | 'keyboard' | 'touch';

export type GameMode =
  | 'race-mission'
  | 'free-roam'
  | 'highway'
  | 'time-trial'
  | 'traffic'
  | 'parking';

export type CameraMode = 'cockpit' | 'chase' | 'hood' | 'cinematic';

export type WeatherMode = 'clear' | 'rain' | 'fog';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export type ScreenState = 'menu' | 'calibrating' | 'playing' | 'paused' | 'results';

export type CarCategory = 'sports' | 'supercar' | 'sedan';

export interface CarSpec {
  id: string;
  name: string;
  category: CarCategory;
  tagline: string;
  topSpeedKmh: number;
  acceleration: number; // m/s^2 base thrust factor
  handling: number; // 1-10 rating & grip multiplier
  braking: number; // 1-10
  massKg: number;
  maxRpm: number;
  wheelbase: number;
  trackWidth: number;
  bodyLength: number;
  bodyWidth: number;
  bodyHeight: number;
  defaultColor: string;
  palette: { name: string; hex: string }[];
}

export const CAR_SPECS: CarSpec[] = [
  {
    id: 'apex-gtr',
    name: 'APEX GT-R',
    category: 'sports',
    tagline: 'Twin-turbo track-tuned coupe with razor-sharp cornering balance.',
    topSpeedKmh: 285,
    acceleration: 17.5,
    handling: 9.0,
    braking: 8.8,
    massKg: 1460,
    maxRpm: 8200,
    wheelbase: 2.74,
    trackWidth: 1.66,
    bodyLength: 4.55,
    bodyWidth: 1.94,
    bodyHeight: 1.28,
    defaultColor: '#e11d48',
    palette: [
      { name: 'Crimson Track', hex: '#e11d48' },
      { name: 'Cobalt Blue', hex: '#2563eb' },
      { name: 'Glacier White', hex: '#f1f5f9' },
      { name: 'Obsidian Gray', hex: '#334155' },
    ],
  },
  {
    id: 'valkyrie-rs',
    name: 'VALKYRIE RS',
    category: 'supercar',
    tagline: 'Mid-engine V10 aero hypercar built for extreme highway velocity.',
    topSpeedKmh: 342,
    acceleration: 22.0,
    handling: 9.5,
    braking: 9.6,
    massKg: 1320,
    maxRpm: 9000,
    wheelbase: 2.70,
    trackWidth: 1.74,
    bodyLength: 4.68,
    bodyWidth: 2.02,
    bodyHeight: 1.16,
    defaultColor: '#f59e0b',
    palette: [
      { name: 'Solar Amber', hex: '#f59e0b' },
      { name: 'Emerald Carbon', hex: '#10b981' },
      { name: 'Titanium Silver', hex: '#94a3b8' },
      { name: 'Stealth Black', hex: '#18181b' },
    ],
  },
  {
    id: 'aurelia-s8',
    name: 'AURELIA S8',
    category: 'sedan',
    tagline: 'Refined V8 executive grand tourer with plush suspension composure.',
    topSpeedKmh: 255,
    acceleration: 14.5,
    handling: 7.8,
    braking: 8.2,
    massKg: 1780,
    maxRpm: 7200,
    wheelbase: 2.92,
    trackWidth: 1.64,
    bodyLength: 4.92,
    bodyWidth: 1.92,
    bodyHeight: 1.42,
    defaultColor: '#0f766e',
    palette: [
      { name: 'British Teal', hex: '#0f766e' },
      { name: 'Midnight Navy', hex: '#1e3a8a' },
      { name: 'Champagne Gold', hex: '#b45309' },
      { name: 'Pearl Ivory', hex: '#e2e8f0' },
    ],
  },
];

export type HandStatusMessage =
  | 'Camera not detected'
  | 'Please allow camera permission'
  | 'Initializing AI vision...'
  | 'Both hands detected'
  | 'Keep both hands visible'
  | 'Steering calibrated'
  | 'Tracking lost';

export type CalibrationStep =
  | 'idle'
  | 'detect-hands'
  | 'neutral'
  | 'turn-left'
  | 'turn-right'
  | 'complete';

export interface HandPoint {
  x: number;
  y: number;
}

export interface HandTrackingState {
  active: boolean;
  permissionState: 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';
  status: HandStatusMessage;
  leftHandDetected: boolean;
  rightHandDetected: boolean;
  steeringInput: number; // -1 (left) to +1 (right)
  steeringAngleDeg: number; // virtual wheel visual angle (-135 to +135)
  rawHandAngleDeg: number;
  centerAngleDeg: number;
  calibrated: boolean;
  calibrationStep: CalibrationStep;
  calibrationProgress: number; // 0 to 1
  sensitivityScale: number;
  leftHandLandmarks: HandPoint[] | null;
  rightHandLandmarks: HandPoint[] | null;
  leftHandCenter: HandPoint | null;
  rightHandCenter: HandPoint | null;
  autoThrottleActive: boolean;
  errorDetail?: string;
}

export interface CarTuning {
  engineStage: 'stock' | 'sport' | 'race';
  tireStage: 'street' | 'semi-slick' | 'track';
  underglowHex: string | null;
}

export const DEFAULT_CAR_TUNING: CarTuning = {
  engineStage: 'sport',
  tireStage: 'semi-slick',
  underglowHex: '#06b6d4',
};

export const UNDERGLOW_OPTIONS: Array<{ name: string; hex: string | null }> = [
  { name: 'Off', hex: null },
  { name: 'Cyber Cyan', hex: '#06b6d4' },
  { name: 'Solar Amber', hex: '#f59e0b' },
  { name: 'Crimson', hex: '#ef4444' },
  { name: 'Hyper Violet', hex: '#a855f7' },
  { name: 'Neon Emerald', hex: '#10b981' },
];

export interface CareerStats {
  bestScore: number;
  totalDistanceKm: number;
  totalDrifts: number;
  totalAirtimeCount: number;
  stagesCleared: number[];
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  masterVolume: number; // 0..1
  musicEnabled: boolean;
  steeringSensitivity: number; // 0.5..2.0
  deadzone: number; // 0..0.15
  cameraFov: number; // 55..85
  autoCruiseInCameraMode: boolean;
  isFullscreen: boolean;
}

export interface MinimapEntity {
  x: number;
  z: number;
  type: 'traffic' | 'checkpoint' | 'parking' | 'finish' | 'rival';
}

export interface RaceStageSpec {
  stage: number;
  name: string;
  subtitle: string;
  targetTimeSec: number;
  spawn: { x: number; z: number; heading: number };
  waypoints: Array<{ x: number; z: number; heading: number }>;
}

export const RACE_STAGES: RaceStageSpec[] = [
  {
    stage: 1,
    name: 'Downtown Sprint',
    subtitle: 'Stage 1 · City Grand Prix to Civic Finish Arch',
    targetTimeSec: 55,
    spawn: { x: 0, z: 180, heading: 0 },
    waypoints: [
      { x: 0, z: 60, heading: 0 },
      { x: 0, z: -120, heading: 0 },
      { x: 120, z: -120, heading: -Math.PI / 2 },
      { x: 120, z: 40, heading: Math.PI },
      { x: 120, z: 220, heading: Math.PI },
    ],
  },
  {
    stage: 2,
    name: 'Bridge & Tunnel GP',
    subtitle: 'Stage 2 · North Cable Bridge & Mountain Tunnel Run',
    targetTimeSec: 78,
    spawn: { x: -210, z: -320, heading: -Math.PI / 2 },
    waypoints: [
      { x: -60, z: -320, heading: -Math.PI / 2 },
      { x: 40, z: -320, heading: -Math.PI / 2 },
      { x: 240, z: -320, heading: -Math.PI / 2 },
      { x: 320, z: -150, heading: Math.PI },
      { x: 320, z: 10, heading: Math.PI },
      { x: 320, z: 210, heading: Math.PI },
    ],
  },
  {
    stage: 3,
    name: 'Apex Championship',
    subtitle: 'Stage 3 · Full Highway & Downtown Finish Circuit',
    targetTimeSec: 105,
    spawn: { x: -320, z: 220, heading: 0 },
    waypoints: [
      { x: -320, z: 0, heading: 0 },
      { x: -320, z: -260, heading: 0 },
      { x: 0, z: -320, heading: -Math.PI / 2 },
      { x: 320, z: -240, heading: Math.PI },
      { x: 320, z: 120, heading: Math.PI },
      { x: 140, z: 320, heading: Math.PI / 2 },
      { x: 0, z: 120, heading: 0 },
      { x: 0, z: -80, heading: 0 },
    ],
  },
];

export interface GameTelemetry {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: string; // 'R', 'N', '1'..'6'
  steeringAngle: number; // -1..1
  throttle: number; // 0..1
  brake: number; // 0..1
  handbrake: boolean;
  distanceMeters: number;
  score: number;
  comboMultiplier: number;
  modeTimeSeconds: number;
  timeRemainingSeconds: number | null;
  checkpointsCleared: number;
  totalCheckpoints: number;
  bestLapSeconds: number | null;
  nearMissCount: number;
  collisionCount: number;
  lastEventText: string | null;
  parkingAccuracy: number; // 0..100
  parkingAligned: boolean;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  cameraMode: CameraMode;
  weather: WeatherMode;
  timeOfDay: TimeOfDay;
  minimapEntities: MinimapEntity[];
  modeCompleted: boolean;
  modeResultReason: string | null;
  missionStage: number;
  missionStageName: string;
  distanceToFinishMeters: number;
  nextGateBearingDeg: number; // relative to car heading (-180..+180)
  racePosition: number;
  totalRacers: number;
  nitroAmount: number; // 0..100
  nitroActive: boolean;
  countdownValue: string | null; // '3' | '2' | '1' | 'GO!' | null
  missionSuccess: boolean;
  isDrifting: boolean;
  activeDriftPoints: number;
  totalDriftScore: number;
  isAirborne: boolean;
  highBeams: boolean;
  hornActive: boolean;
}

export interface GameModeInfo {
  id: GameMode;
  name: string;
  subtitle: string;
  objective: string;
  durationLabel: string;
}

export const GAME_MODES: GameModeInfo[] = [
  {
    id: 'race-mission',
    name: 'Apex Race Mission',
    subtitle: 'Race to the Finish Line',
    objective: 'Follow glowing racing gates, overtake rival cars, and cross the checkered Finish Line before time runs out!',
    durationLabel: '3 Stages',
  },
  {
    id: 'time-trial',
    name: 'Time Trial',
    subtitle: '8-Gate Circuit Sprint',
    objective: 'Pass through all 8 illuminated apex gates around the city & highway circuit as fast as possible.',
    durationLabel: 'Timed Lap',
  },
  {
    id: 'highway',
    name: 'Highway Velocity',
    subtitle: 'High-Speed Endurance',
    objective: 'Maintain over 130 km/h along the expressway loop and stack clean high-speed distance.',
    durationLabel: '90s Run',
  },
  {
    id: 'traffic',
    name: 'Traffic Challenge',
    subtitle: 'Precision Overtaking',
    objective: 'Weave cleanly past live AI traffic for near-miss combos while avoiding collisions.',
    durationLabel: '75s Blitz',
  },
  {
    id: 'parking',
    name: 'Parking Challenge',
    subtitle: 'Precision Bay Alignment',
    objective: 'Navigate to the highlighted downtown plaza bay and come to a full stop inside the target zone.',
    durationLabel: 'Precision',
  },
  {
    id: 'free-roam',
    name: 'Free Roam',
    subtitle: 'Open World Exploration',
    objective: 'Explore downtown avenues, highway loops, bridges, tunnels, and mountain roads freely.',
    durationLabel: 'Endless',
  },
];
