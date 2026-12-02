import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  CalibrationStep,
  HandPoint,
  HandStatusMessage,
  HandTrackingState,
} from '../types/game';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const MODEL_ASSET_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandSteeringController {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private previewCanvases: Set<HTMLCanvasElement> = new Set();
  private rafId = 0;
  private running = false;
  private initializing = false;
  private lastVideoTime = -1;
  private lastProcessTime = 0;

  private state: HandTrackingState = {
    active: false,
    permissionState: 'idle',
    status: 'Please allow camera permission',
    leftHandDetected: false,
    rightHandDetected: false,
    steeringInput: 0,
    steeringAngleDeg: 0,
    rawHandAngleDeg: 0,
    centerAngleDeg: 0,
    calibrated: false,
    calibrationStep: 'idle',
    calibrationProgress: 0,
    sensitivityScale: 1.0,
    leftHandLandmarks: null,
    rightHandLandmarks: null,
    leftHandCenter: null,
    rightHandCenter: null,
    autoThrottleActive: true,
  };

  private sensitivityMultiplier = 1.0;
  private deadzoneRatio = 0.05;
  private smoothedSteer = 0;
  private hadBothHands = false;
  private lostHandsTimer = 0;

  // Calibration accumulators
  private calTimer = 0;
  private calSamples: number[] = [];
  private calNeutralDeg = 0;
  private calLeftDeg = -28;
  private calRightDeg = 28;

  private onStateChange?: (s: HandTrackingState) => void;
  private lastUiNotify = 0;

  public setOnStateChange(cb: (s: HandTrackingState) => void) {
    this.onStateChange = cb;
  }

  public attachPreviewCanvas(canvas: HTMLCanvasElement | null) {
    if (canvas) {
      this.previewCanvases.add(canvas);
    }
  }

  public detachPreviewCanvas(canvas: HTMLCanvasElement | null) {
    if (canvas) {
      this.previewCanvases.delete(canvas);
    }
  }

  public updateSettings(sensitivity: number, deadzone: number, autoThrottle: boolean) {
    this.sensitivityMultiplier = sensitivity;
    this.deadzoneRatio = deadzone;
    this.state.autoThrottleActive = autoThrottle;
  }

  public getState(): HandTrackingState {
    return this.state;
  }

  public getSteeringInput(): number {
    return this.state.steeringInput;
  }

  public async start(): Promise<boolean> {
    if (this.running || this.initializing) return true;
    this.initializing = true;
    this.state.active = true;
    this.state.permissionState = 'requesting';
    this.state.status = 'Please allow camera permission';
    this.emitState(true);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        this.state.permissionState = 'unavailable';
        this.state.status = 'Camera not detected';
        this.state.errorDetail = 'Browser webcam API is unavailable in this environment.';
        this.initializing = false;
        this.emitState(true);
        return false;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
        audio: false,
      });

      this.stream = stream;
      this.state.permissionState = 'granted';
      this.state.status = 'Initializing AI vision...';
      this.emitState(true);

      const video = document.createElement('video');
      video.srcObject = stream;
      video.playsInline = true;
      video.muted = true;
      await video.play();
      this.videoEl = video;

      if (!this.landmarker) {
        const vision = await FilesetResolver.forVisionTasks('/wasm');
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_ASSET_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        }).catch(async () => {
          // Fallback to CPU delegate if GPU delegate fails
          return HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_ASSET_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          });
        });
      }

      this.running = true;
      this.initializing = false;
      this.state.status = 'Keep both hands visible';
      this.emitState(true);
      this.loop();
      return true;
    } catch (err) {
      this.initializing = false;
      this.state.active = false;
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        this.state.permissionState = 'unavailable';
        this.state.status = 'Camera not detected';
        this.state.errorDetail = 'No webcam hardware detected on this device.';
      } else if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        this.state.permissionState = 'denied';
        this.state.status = 'Please allow camera permission';
        this.state.errorDetail = 'Camera access was denied. Enable permission in browser settings.';
      } else {
        this.state.permissionState = 'unavailable';
        this.state.status = 'Camera not detected';
        this.state.errorDetail = err instanceof Error ? err.message : 'Unable to start camera.';
      }
      this.emitState(true);
      return false;
    }
  }

  public startCalibration() {
    this.state.calibrated = false;
    this.state.calibrationStep = 'detect-hands';
    this.state.calibrationProgress = 0;
    this.calTimer = 0;
    this.calSamples = [];
    this.emitState(true);
  }

  public skipCalibration() {
    this.calNeutralDeg = 0;
    this.state.centerAngleDeg = 0;
    this.state.sensitivityScale = 1.0;
    this.state.calibrated = true;
    this.state.calibrationStep = 'complete';
    this.state.calibrationProgress = 1;
    this.state.status = 'Steering calibrated';
    this.emitState(true);
  }

  public stop() {
    this.running = false;
    this.initializing = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    this.state.active = false;
    this.state.leftHandDetected = false;
    this.state.rightHandDetected = false;
    this.state.steeringInput = 0;
    this.state.steeringAngleDeg = 0;
    this.smoothedSteer = 0;
    this.emitState(true);
  }

  private loop = () => {
    if (!this.running || !this.videoEl || !this.landmarker) return;

    const now = performance.now();
    // Cap vision inference to ~30 Hz for smooth 60fps 3D rendering without CPU overload
    if (now - this.lastProcessTime >= 30 && this.videoEl.readyState >= 2) {
      const dt = Math.min(0.1, (now - (this.lastProcessTime || now)) / 1000);
      this.lastProcessTime = now;

      if (this.videoEl.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.videoEl.currentTime;
        const result = this.landmarker.detectForVideo(this.videoEl, now);
        this.processResult(result.landmarks || [], dt);
      }

      this.drawPreviews();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private processResult(
    landmarksList: Array<Array<{ x: number; y: number; z: number }>>,
    dt: number
  ) {
    let leftPts: HandPoint[] | null = null;
    let rightPts: HandPoint[] | null = null;
    let leftCenter: HandPoint | null = null;
    let rightCenter: HandPoint | null = null;

    if (landmarksList.length >= 2) {
      // Mirror X so user's left hand is on left side of preview
      const mapped = landmarksList.slice(0, 2).map((lms) => {
        const pts = lms.map((p) => ({ x: 1 - p.x, y: p.y }));
        const cx = (pts[0].x + pts[9].x) * 0.5;
        const cy = (pts[0].y + pts[9].y) * 0.5;
        return { pts, center: { x: cx, y: cy } };
      });
      mapped.sort((a, b) => a.center.x - b.center.x);
      leftPts = mapped[0].pts;
      leftCenter = mapped[0].center;
      rightPts = mapped[1].pts;
      rightCenter = mapped[1].center;
    } else if (landmarksList.length === 1) {
      const pts = landmarksList[0].map((p) => ({ x: 1 - p.x, y: p.y }));
      const cx = (pts[0].x + pts[9].x) * 0.5;
      const cy = (pts[0].y + pts[9].y) * 0.5;
      if (cx < 0.5) {
        leftPts = pts;
        leftCenter = { x: cx, y: cy };
      } else {
        rightPts = pts;
        rightCenter = { x: cx, y: cy };
      }
    }

    this.state.leftHandDetected = leftCenter !== null;
    this.state.rightHandDetected = rightCenter !== null;
    this.state.leftHandLandmarks = leftPts;
    this.state.rightHandLandmarks = rightPts;
    this.state.leftHandCenter = leftCenter;
    this.state.rightHandCenter = rightCenter;

    const bothVisible = leftCenter !== null && rightCenter !== null;

    if (bothVisible && leftCenter && rightCenter) {
      this.hadBothHands = true;
      this.lostHandsTimer = 0;

      const dx = Math.max(0.05, rightCenter.x - leftCenter.x);
      const dy = rightCenter.y - leftCenter.y;
      const rawAngleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      this.state.rawHandAngleDeg = rawAngleDeg;

      // Handle Calibration State Machine
      if (
        this.state.calibrationStep !== 'idle' &&
        this.state.calibrationStep !== 'complete'
      ) {
        this.stepCalibration(rawAngleDeg, dt);
      } else {
        this.state.status = this.state.calibrated
          ? 'Steering calibrated'
          : 'Both hands detected';
      }

      // Compute Normalized Steering Input [-1..1]
      const deltaDeg = rawAngleDeg - this.state.centerAngleDeg;
      const maxRangeDeg = 42 / (this.state.sensitivityScale * this.sensitivityMultiplier);
      let normalized = Math.max(-1, Math.min(1, deltaDeg / maxRangeDeg));

      // Dead-zone filtering
      if (Math.abs(normalized) < this.deadzoneRatio) {
        normalized = 0;
      } else {
        const sign = Math.sign(normalized);
        normalized =
          (sign * (Math.abs(normalized) - this.deadzoneRatio)) /
          (1 - this.deadzoneRatio);
      }

      // Exponential smoothing to remove jitter
      const alpha = 1 - Math.exp(-14 * dt);
      this.smoothedSteer = this.smoothedSteer + (normalized - this.smoothedSteer) * alpha;
      this.state.steeringInput = this.smoothedSteer;
      this.state.steeringAngleDeg = this.smoothedSteer * 115;
    } else {
      this.lostHandsTimer += dt;
      // Smoothly return wheel toward center if hands lost
      const alpha = 1 - Math.exp(-5 * dt);
      this.smoothedSteer = this.smoothedSteer * (1 - alpha);
      this.state.steeringInput = Math.abs(this.smoothedSteer) < 0.01 ? 0 : this.smoothedSteer;
      this.state.steeringAngleDeg = this.state.steeringInput * 115;

      if (this.hadBothHands && this.lostHandsTimer < 2.2) {
        this.state.status = 'Tracking lost';
      } else {
        this.state.status = 'Keep both hands visible';
      }
    }

    this.emitState(false);
  }

  private stepCalibration(rawAngleDeg: number, dt: number) {
    const step: CalibrationStep = this.state.calibrationStep;
    this.calTimer += dt;

    if (step === 'detect-hands') {
      this.state.status = 'Both hands detected';
      this.state.calibrationProgress = Math.min(1, this.calTimer / 0.9);
      if (this.calTimer >= 0.9) {
        this.state.calibrationStep = 'neutral';
        this.calTimer = 0;
        this.calSamples = [];
      }
    } else if (step === 'neutral') {
      this.calSamples.push(rawAngleDeg);
      this.state.calibrationProgress = Math.min(1, this.calTimer / 1.4);
      if (this.calTimer >= 1.4 && this.calSamples.length > 0) {
        const avg =
          this.calSamples.reduce((acc, v) => acc + v, 0) / this.calSamples.length;
        this.calNeutralDeg = avg;
        this.state.centerAngleDeg = avg;
        this.state.calibrationStep = 'turn-left';
        this.calTimer = 0;
        this.calSamples = [];
      }
    } else if (step === 'turn-left') {
      this.calSamples.push(rawAngleDeg);
      this.state.calibrationProgress = Math.min(1, this.calTimer / 1.5);
      if (this.calTimer >= 1.5 && this.calSamples.length > 0) {
        // Minimum angle (most negative relative to neutral)
        const minAngle = Math.min(...this.calSamples);
        this.calLeftDeg = minAngle;
        this.state.calibrationStep = 'turn-right';
        this.calTimer = 0;
        this.calSamples = [];
      }
    } else if (step === 'turn-right') {
      this.calSamples.push(rawAngleDeg);
      this.state.calibrationProgress = Math.min(1, this.calTimer / 1.5);
      if (this.calTimer >= 1.5 && this.calSamples.length > 0) {
        const maxAngle = Math.max(...this.calSamples);
        this.calRightDeg = maxAngle;

        const leftSpan = Math.abs(this.calNeutralDeg - this.calLeftDeg);
        const rightSpan = Math.abs(this.calRightDeg - this.calNeutralDeg);
        const avgSpan = Math.max(15, (leftSpan + rightSpan) * 0.5);
        this.state.sensitivityScale = Math.max(0.65, Math.min(1.85, 38 / avgSpan));
        this.state.calibrated = true;
        this.state.calibrationStep = 'complete';
        this.state.calibrationProgress = 1;
        this.state.status = 'Steering calibrated';
      }
    }
  }

  private drawPreviews() {
    if (!this.videoEl || this.previewCanvases.size === 0) return;

    for (const canvas of this.previewCanvases) {
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      const w = canvas.width;
      const h = canvas.height;

      ctx.save();
      // Draw mirrored live webcam frame
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.videoEl, 0, 0, w, h);
      ctx.restore();

      // Slight dark vignette for crisp skeleton contrast
      ctx.fillStyle = 'rgba(8, 12, 20, 0.22)';
      ctx.fillRect(0, 0, w, h);

      // Draw virtual steering bar connecting left & right palm centers
      if (this.state.leftHandCenter && this.state.rightHandCenter) {
        const lx = this.state.leftHandCenter.x * w;
        const ly = this.state.leftHandCenter.y * h;
        const rx = this.state.rightHandCenter.x * w;
        const ry = this.state.rightHandCenter.y * h;
        const mx = (lx + rx) * 0.5;
        const my = (ly + ry) * 0.5;
        const wheelRadius = Math.max(24, Math.hypot(rx - lx, ry - ly) * 0.52);

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(mx, my, wheelRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }

      // Draw Hand Landmarks
      const drawHand = (pts: HandPoint[] | null, color: string) => {
        if (!pts) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        for (const [a, b] of HAND_CONNECTIONS) {
          ctx.beginPath();
          ctx.moveTo(pts[a].x * w, pts[a].y * h);
          ctx.lineTo(pts[b].x * w, pts[b].y * h);
          ctx.stroke();
        }
        ctx.fillStyle = '#ffffff';
        for (const p of pts) {
          ctx.beginPath();
          ctx.arc(p.x * w, p.y * h, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      drawHand(this.state.leftHandLandmarks, '#34d399');
      drawHand(this.state.rightHandLandmarks, '#38bdf8');
    }
  }

  private emitState(force: boolean) {
    const now = performance.now();
    if (!force && now - this.lastUiNotify < 50) return;
    this.lastUiNotify = now;
    if (this.onStateChange) {
      this.onStateChange({ ...this.state });
    }
  }
}

export const sharedHandController = new HandSteeringController();
export type { HandStatusMessage };
