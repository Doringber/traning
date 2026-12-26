import { useEffect, useRef, useState, type RefObject } from "react";
import type { BodyMetrics } from "../lib/types";

type VisionState = {
  ready: boolean;
  source: "mediapipe" | "simulated";
  metrics: BodyMetrics;
  error?: string;
};

const defaultMetrics: BodyMetrics = {
  eye_contact_pct: 74,
  posture_score: 78,
  head_stability: 80,
  nod_count: 0,
  expression: "neutral",
  smile_score: 22,
  tension_score: 18,
  gesture_activity: 24,
  source: "simulated",
};

function clamp(n: number, a = 0, b = 100) {
  return Math.max(a, Math.min(b, n));
}

export function useVision(videoRef: RefObject<HTMLVideoElement>, overlayRef: RefObject<HTMLCanvasElement>, active: boolean) {
  const [state, setState] = useState<VisionState>({ ready: false, source: "simulated", metrics: defaultMetrics });
  const nodCount = useRef(0);
  const lastPitch = useRef(0);
  const history = useRef<number[]>([]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let faceLandmarker: any = null;
    let poseLandmarker: any = null;
    let handLandmarker: any = null;
    let lastVideoTime = -1;

    const simulate = () => {
      const t = performance.now() / 1000;
      const metrics: BodyMetrics = {
        eye_contact_pct: clamp(76 + Math.sin(t * 0.7) * 8),
        posture_score: clamp(80 + Math.sin(t * 0.4) * 5),
        head_stability: clamp(82 + Math.cos(t * 0.5) * 4),
        nod_count: Math.floor(t / 7),
        expression: Math.sin(t * 0.3) > 0.4 ? "smile" : "neutral",
        smile_score: clamp(28 + Math.sin(t * 0.3) * 12),
        tension_score: clamp(16 + Math.cos(t * 0.2) * 6),
        gesture_activity: clamp(26 + Math.sin(t * 1.1) * 10),
        source: "simulated",
      };
      setState({ ready: true, source: "simulated", metrics });
      drawSimOverlay(overlayRef.current, t);
      raf = requestAnimationFrame(simulate);
    };

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
        if (cancelled) return;
        const video = videoRef.current;
        if (!video) throw new Error("no video");
        video.srcObject = stream;
        await video.play();
        await new Promise((r) => setTimeout(r, 250));
        if (looksLikePlaceholderFeed(video)) {
          stream.getTracks().forEach((t) => t.stop());
          video.srcObject = null;
          throw new Error("placeholder camera feed");
        }

        const vision = await import("@mediapipe/tasks-vision");
        const fileset = await vision.FilesetResolver.forVisionTasks("/mediapipe/wasm");
        faceLandmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/mediapipe/face_landmarker.task" },
          runningMode: "VIDEO",
          numFaces: 1,
          outputFaceBlendshapes: true,
        });
        poseLandmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/mediapipe/pose_landmarker_lite.task" },
          runningMode: "VIDEO",
          numPoses: 1,
        });
        handLandmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/mediapipe/hand_landmarker.task" },
          runningMode: "VIDEO",
          numHands: 2,
        });

        const loop = () => {
          if (cancelled) return;
          const videoEl = videoRef.current;
          if (videoEl && videoEl.currentTime !== lastVideoTime && videoEl.readyState >= 2) {
            lastVideoTime = videoEl.currentTime;
            const now = performance.now();
            const face = faceLandmarker.detectForVideo(videoEl, now);
            const pose = poseLandmarker.detectForVideo(videoEl, now);
            const hands = handLandmarker.detectForVideo(videoEl, now);
            const metrics = computeMetrics(face, pose, hands, nodCount, lastPitch, history);
            setState({ ready: true, source: "mediapipe", metrics });
            drawOverlay(overlayRef.current, videoEl, face, pose, hands);
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (err) {
        if (!cancelled) {
          setState((s) => ({ ...s, error: String(err), source: "simulated" }));
          simulate();
        }
      }
    };

    start();
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      faceLandmarker?.close?.();
      poseLandmarker?.close?.();
      handLandmarker?.close?.();
    };
  }, [active, overlayRef, videoRef]);

  return state;
}

function computeMetrics(face: any, pose: any, hands: any, nodCount: { current: number }, lastPitch: { current: number }, history: { current: number[] }): BodyMetrics {
  const landmarks = face?.faceLandmarks?.[0];
  let eye = 55;
  let expression = "neutral";
  let smile = 10;
  let tension = 20;
  let headStab = 70;
  if (landmarks) {
    const left = landmarks[33];
    const right = landmarks[263];
    const nose = landmarks[1];
    const midX = (left.x + right.x) / 2;
    const yaw = Math.abs(nose.x - midX);
    const pitch = nose.y - (left.y + right.y) / 2;
    eye = clamp(100 - yaw * 420 - Math.abs(pitch - 0.12) * 180);
    history.current.push(nose.x + nose.y);
    if (history.current.length > 30) history.current.shift();
    const mean = history.current.reduce((a, b) => a + b, 0) / history.current.length;
    const variance = history.current.reduce((a, b) => a + (b - mean) ** 2, 0) / history.current.length;
    headStab = clamp(100 - variance * 18000);
    if (pitch - lastPitch.current > 0.025) nodCount.current += 1;
    lastPitch.current = pitch;
    const shapes = face?.faceBlendshapes?.[0]?.categories || [];
    const get = (name: string) => shapes.find((c: any) => c.categoryName === name)?.score || 0;
    smile = clamp((get("mouthSmileLeft") + get("mouthSmileRight")) * 50);
    tension = clamp((get("browDownLeft") + get("browDownRight") + get("mouthFrownLeft") + get("mouthFrownRight")) * 40);
    expression = smile > 35 ? "smile" : tension > 35 ? "tense" : "neutral";
  }

  let posture = 70;
  const poseLm = pose?.landmarks?.[0];
  if (poseLm) {
    const ls = poseLm[11];
    const rs = poseLm[12];
    const shoulderTilt = Math.abs(ls.y - rs.y);
    const slouch = (ls.y + rs.y) / 2;
    posture = clamp(100 - shoulderTilt * 280 - Math.max(0, slouch - 0.42) * 120);
  }

  const handCount = hands?.landmarks?.length || 0;
  let gesture = 8;
  if (handCount) {
    const pts = hands.landmarks.flat();
    const motion = pts.reduce((acc: number, p: any) => acc + Math.abs(p.x - 0.5) + Math.abs(p.y - 0.5), 0) / pts.length;
    gesture = clamp(handCount * 18 + motion * 40);
  }

  return {
    eye_contact_pct: Math.round(eye),
    posture_score: Math.round(posture),
    head_stability: Math.round(headStab),
    nod_count: nodCount.current,
    expression,
    smile_score: Math.round(smile),
    tension_score: Math.round(tension),
    gesture_activity: Math.round(gesture),
    source: "mediapipe",
  };
}

function drawOverlay(canvas: HTMLCanvasElement | null, video: HTMLVideoElement, face: any, pose: any, hands: any) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(232, 213, 163, 0.85)";
  ctx.lineWidth = 1.4;
  const plot = (pts: any[], color: string) => {
    ctx.fillStyle = color;
    for (const p of pts || []) {
      ctx.beginPath();
      ctx.arc(p.x * canvas.width, p.y * canvas.height, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  if (face?.faceLandmarks?.[0]) plot(face.faceLandmarks[0].filter((_: any, i: number) => i % 3 === 0), "rgba(232,213,163,0.8)");
  if (pose?.landmarks?.[0]) plot(pose.landmarks[0], "rgba(143,180,201,0.9)");
  if (hands?.landmarks) hands.landmarks.forEach((h: any) => plot(h, "rgba(255,255,255,0.8)"));
}

function looksLikePlaceholderFeed(video: HTMLVideoElement): boolean {
  if (!video.videoWidth) return false;
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 24;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  ctx.drawImage(video, 0, 0, 32, 24);
  const data = ctx.getImageData(0, 0, 32, 24).data;
  let g = 0;
  let n = 0;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const y = (data[i] + data[i + 1] + data[i + 2]) / 3;
    min = Math.min(min, y);
    max = Math.max(max, y);
    if (data[i + 1] > 140 && data[i] < 80 && data[i + 2] < 80) g += 1;
    n += 1;
  }
  return g / n > 0.55 || max - min < 12;
}

function drawSimOverlay(canvas: HTMLCanvasElement | null, t: number) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = 640;
  canvas.height = 480;
  ctx.clearRect(0, 0, 640, 480);
  ctx.strokeStyle = "rgba(232,213,163,0.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(320 + Math.sin(t) * 6, 210, 70, 88, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(250, 310);
  ctx.quadraticCurveTo(320, 340 + Math.sin(t * 1.2) * 4, 390, 310);
  ctx.stroke();
}
