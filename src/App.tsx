import { useCallback, useEffect, useRef, useState } from 'react';
import { CalibrationModal } from './components/CalibrationModal';
import { GameHUD } from './components/GameHUD';
import { MainMenu } from './components/MainMenu';
import { ModeResultModal, PauseModal } from './components/PauseAndResultModals';
import { sharedHandController } from './engine/handSteering';
import { SimulatorEngine } from './engine/SimulatorEngine';
import {
  CAR_SPECS,
  CameraMode,
  CareerStats,
  CarSpec,
  CarTuning,
  ControlMode,
  DEFAULT_CAR_TUNING,
  GameMode,
  GameSettings,
  GameTelemetry,
  HandTrackingState,
  RACE_STAGES,
  ScreenState,
  TimeOfDay,
  WeatherMode,
} from './types/game';

const CAREER_STORAGE_KEY = 'apex-drive-career-v1';

const DEFAULT_CAREER: CareerStats = {
  bestScore: 0,
  totalDistanceKm: 0,
  totalDrifts: 0,
  totalAirtimeCount: 0,
  stagesCleared: [],
};

function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(CAREER_STORAGE_KEY);
    if (!raw) return DEFAULT_CAREER;
    return { ...DEFAULT_CAREER, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CAREER;
  }
}

const INITIAL_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  masterVolume: 0.65,
  musicEnabled: false,
  steeringSensitivity: 1.0,
  deadzone: 0.05,
  cameraFov: 68,
  autoCruiseInCameraMode: true,
  isFullscreen: false,
};

const INITIAL_TELEMETRY: GameTelemetry = {
  speedKmh: 0,
  rpm: 900,
  maxRpm: 8200,
  gear: 'N',
  steeringAngle: 0,
  throttle: 0,
  brake: 0,
  handbrake: false,
  distanceMeters: 0,
  score: 0,
  comboMultiplier: 1,
  modeTimeSeconds: 0,
  timeRemainingSeconds: null,
  checkpointsCleared: 0,
  totalCheckpoints: 8,
  bestLapSeconds: null,
  nearMissCount: 0,
  collisionCount: 0,
  lastEventText: null,
  parkingAccuracy: 0,
  parkingAligned: false,
  playerX: 0,
  playerZ: 180,
  playerHeading: 0,
  cameraMode: 'chase',
  weather: 'clear',
  timeOfDay: 'day',
  minimapEntities: [],
  modeCompleted: false,
  modeResultReason: null,
  missionStage: 1,
  missionStageName: RACE_STAGES[0].name,
  distanceToFinishMeters: 0,
  nextGateBearingDeg: 0,
  racePosition: 1,
  totalRacers: 4,
  nitroAmount: 100,
  nitroActive: false,
  countdownValue: null,
  missionSuccess: false,
  isDrifting: false,
  activeDriftPoints: 0,
  totalDriftScore: 0,
  isAirborne: false,
  highBeams: false,
  hornActive: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SimulatorEngine | null>(null);

  const [loading, setLoading] = useState(true);
  const [screenState, setScreenState] = useState<ScreenState>('menu');
  const [selectedCar, setSelectedCar] = useState<CarSpec>(CAR_SPECS[0]);
  const [selectedColor, setSelectedColor] = useState<string>(CAR_SPECS[0].defaultColor);
  const [carTuning, setCarTuning] = useState<CarTuning>(DEFAULT_CAR_TUNING);
  const [careerStats, setCareerStats] = useState<CareerStats>(() => loadCareerStats());
  const [gameMode, setGameMode] = useState<GameMode>('race-mission');
  const [missionStage, setMissionStage] = useState<number>(1);
  const [controlMode, setControlMode] = useState<ControlMode>('ai-camera');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [settings, setSettings] = useState<GameSettings>(INITIAL_SETTINGS);
  const [telemetry, setTelemetry] = useState<GameTelemetry>(INITIAL_TELEMETRY);
  const [handState, setHandState] = useState<HandTrackingState>(() =>
    sharedHandController.getState()
  );

  const screenStateRef = useRef<ScreenState>(screenState);
  screenStateRef.current = screenState;

  // Initialize Three.js Simulator Engine once in isolated mount container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new SimulatorEngine(
      container,
      CAR_SPECS[0],
      CAR_SPECS[0].defaultColor,
      INITIAL_SETTINGS,
      {
        onTelemetry: (t) => {
          setTelemetry(t);
          if (t.modeCompleted && screenStateRef.current === 'playing') {
            setScreenState('results');
            engine.setScreenState('results');
            setCareerStats((prev) => {
              const next: CareerStats = {
                bestScore: Math.max(prev.bestScore, t.score),
                totalDistanceKm: Number((prev.totalDistanceKm + t.distanceMeters / 1000).toFixed(2)),
                totalDrifts: prev.totalDrifts + (t.totalDriftScore > 0 ? 1 : 0),
                totalAirtimeCount: prev.totalAirtimeCount,
                stagesCleared:
                  t.missionSuccess && !prev.stagesCleared.includes(t.missionStage)
                    ? [...prev.stagesCleared, t.missionStage]
                    : prev.stagesCleared,
              };
              try {
                localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(next));
              } catch {
                // Ignore storage quota errors
              }
              return next;
            });
          }
        },
        onPauseToggle: () => {
          if (screenStateRef.current === 'playing') {
            setScreenState('paused');
            engine.setScreenState('paused');
          } else if (screenStateRef.current === 'paused') {
            setScreenState('playing');
            engine.setScreenState('playing');
          }
        },
      }
    );

    engineRef.current = engine;
    const readyTimer = window.setTimeout(() => setLoading(false), 320);

    return () => {
      window.clearTimeout(readyTimer);
      sharedHandController.stop();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Subscribe to AI Hand Steering state updates
  useEffect(() => {
    sharedHandController.setOnStateChange((next) => {
      setHandState(next);
    });
  }, []);

  // Sync hand steering sensitivity/deadzone/autoCruise settings
  useEffect(() => {
    sharedHandController.updateSettings(
      settings.steeringSensitivity,
      settings.deadzone,
      settings.autoCruiseInCameraMode
    );
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setCarTuning(carTuning);
  }, [carTuning]);

  // Enter / Exit AI Camera processing cleanly
  const syncCameraLifecycle = useCallback(
    async (nextControlMode: ControlMode, nextScreen: ScreenState, triggerCalib: boolean) => {
      if (
        nextControlMode === 'ai-camera' &&
        (nextScreen === 'playing' || nextScreen === 'calibrating')
      ) {
        const ok = await sharedHandController.start();
        if (ok && triggerCalib) {
          sharedHandController.startCalibration();
        }
      } else {
        sharedHandController.stop();
      }
    },
    []
  );

  const handlePlayFromMenu = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.initAudioOnGesture();
    engine.setCar(selectedCar, selectedColor);
    engine.setControlMode(controlMode);
    engine.setCameraMode(cameraMode);
    engine.setAtmosphere(weather, timeOfDay);
    engine.startGameMode(gameMode, missionStage);

    if (controlMode === 'ai-camera' && !handState.calibrated) {
      setScreenState('calibrating');
      engine.setScreenState('calibrating');
      await syncCameraLifecycle('ai-camera', 'calibrating', true);
    } else {
      setScreenState('playing');
      engine.setScreenState('playing');
      await syncCameraLifecycle(controlMode, 'playing', false);
    }
  };

  const handleFinishCalibration = () => {
    setScreenState('playing');
    engineRef.current?.setScreenState('playing');
  };

  const handleSwitchControlMode = async (mode: ControlMode) => {
    setControlMode(mode);
    engineRef.current?.setControlMode(mode);
    if (screenState === 'calibrating' && mode !== 'ai-camera') {
      setScreenState('playing');
      engineRef.current?.setScreenState('playing');
    }
    await syncCameraLifecycle(mode, screenState === 'calibrating' && mode !== 'ai-camera' ? 'playing' : screenState, mode === 'ai-camera' && !handState.calibrated);
  };

  const handleSelectCar = (car: CarSpec, colorHex: string) => {
    setSelectedCar(car);
    setSelectedColor(colorHex);
    engineRef.current?.setCar(car, colorHex);
  };

  const handleSelectAtmosphere = (w: WeatherMode, t: TimeOfDay) => {
    setWeather(w);
    setTimeOfDay(t);
    engineRef.current?.setAtmosphere(w, t);
  };

  const handleCycleWeather = () => {
    const order: WeatherMode[] = ['clear', 'rain', 'fog'];
    const next = order[(order.indexOf(weather) + 1) % order.length];
    handleSelectAtmosphere(next, timeOfDay);
  };

  const handleCycleTime = () => {
    const order: TimeOfDay[] = ['day', 'sunset', 'night'];
    const next = order[(order.indexOf(timeOfDay) + 1) % order.length];
    handleSelectAtmosphere(weather, next);
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleReturnMenu = () => {
    sharedHandController.stop();
    setScreenState('menu');
    engineRef.current?.setScreenState('menu');
  };

  const handleRestartMode = () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.startGameMode(gameMode, missionStage);
    setScreenState('playing');
    engine.setScreenState('playing');
  };

  const handleNextStage = () => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextStage = Math.min(RACE_STAGES.length, telemetry.missionStage + 1);
    setMissionStage(nextStage);
    engine.startGameMode('race-mission', nextStage);
    setScreenState('playing');
    engine.setScreenState('playing');
  };

  const dummyTouch = useRef({
    steer: 0,
    throttle: 0,
    brake: 0,
    reverse: false,
    handbrake: false,
    nitro: false,
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-neutral-950">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Initial Loading Screen */}
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-neutral-950 text-white">
          <div className="text-2xl font-black tracking-widest">
            APEX DRIVE <span className="text-sky-400">3D</span>
          </div>
          <div className="mt-3 h-1.5 w-52 overflow-hidden rounded-full bg-neutral-800">
            <div className="h-full w-2/3 bg-sky-400" />
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Compiling PBR shaders & generating open-world city...
          </p>
        </div>
      )}

      {/* Main Menu */}
      {!loading && screenState === 'menu' && (
        <MainMenu
          selectedCar={selectedCar}
          selectedColor={selectedColor}
          carTuning={carTuning}
          careerStats={careerStats}
          selectedMode={gameMode}
          selectedStage={missionStage}
          controlMode={controlMode}
          cameraMode={cameraMode}
          weather={weather}
          timeOfDay={timeOfDay}
          settings={settings}
          onSelectCar={handleSelectCar}
          onUpdateTuning={setCarTuning}
          onSelectMode={setGameMode}
          onSelectStage={(stage) => {
            setMissionStage(stage);
            engineRef.current?.setMissionStage(stage);
          }}
          onSelectControlMode={(m) => {
            setControlMode(m);
            engineRef.current?.setControlMode(m);
          }}
          onSelectCameraMode={(cm) => {
            setCameraMode(cm);
            engineRef.current?.setCameraMode(cm);
          }}
          onSelectAtmosphere={handleSelectAtmosphere}
          onUpdateSettings={setSettings}
          onToggleFullscreen={handleToggleFullscreen}
          onPlay={() => void handlePlayFromMenu()}
        />
      )}

      {/* AI Camera Hand-Gesture Calibration Modal */}
      {screenState === 'calibrating' && (
        <CalibrationModal
          handState={handState}
          onFinishCalibration={handleFinishCalibration}
          onSwitchControlMode={(m) => void handleSwitchControlMode(m)}
          onCancel={handleReturnMenu}
        />
      )}

      {/* Active Driving HUD */}
      {(screenState === 'playing' || screenState === 'paused') && (
        <GameHUD
          telemetry={telemetry}
          gameMode={gameMode}
          controlMode={controlMode}
          handState={handState}
          settings={settings}
          touchInput={engineRef.current?.touchInput ?? dummyTouch.current}
          onCycleCamera={() => {
            const nextCam = engineRef.current?.cycleCameraMode();
            if (nextCam) setCameraMode(nextCam);
          }}
          onResetVehicle={() => engineRef.current?.resetVehicle()}
          onPause={() => {
            setScreenState('paused');
            engineRef.current?.setScreenState('paused');
          }}
          onCycleWeather={handleCycleWeather}
          onCycleTime={handleCycleTime}
          onToggleMusic={() =>
            setSettings((s) => ({ ...s, musicEnabled: !s.musicEnabled }))
          }
          onToggleMute={() =>
            setSettings((s) => ({
              ...s,
              masterVolume: s.masterVolume > 0 ? 0 : 0.65,
            }))
          }
          onSwitchControlMode={(m) => void handleSwitchControlMode(m)}
          onRecalibrate={() => {
            setScreenState('calibrating');
            engineRef.current?.setScreenState('calibrating');
            void sharedHandController.start().then((ok) => {
              if (ok) sharedHandController.startCalibration();
            });
          }}
          onRetryCamera={() => {
            void sharedHandController.start();
          }}
          onToggleHighBeams={() => {
            engineRef.current?.toggleHighBeams();
          }}
          onHorn={(active) => {
            engineRef.current?.setHornActive(active);
          }}
        />
      )}

      {/* Pause Modal */}
      {screenState === 'paused' && (
        <PauseModal
          onResume={() => {
            setScreenState('playing');
            engineRef.current?.setScreenState('playing');
          }}
          onRestart={handleRestartMode}
          onOpenMenu={handleReturnMenu}
        />
      )}

      {/* Mode Result Summary Modal */}
      {screenState === 'results' && (
        <ModeResultModal
          gameMode={gameMode}
          telemetry={telemetry}
          onRestart={handleRestartMode}
          onNextStage={handleNextStage}
          onOpenMenu={handleReturnMenu}
        />
      )}
    </div>
  );
}
