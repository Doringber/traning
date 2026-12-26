export type Mode = "interview" | "study";

export type VoiceMetrics = {
  wpm?: number | null;
  pause_ratio?: number | null;
  long_pauses?: number | null;
  filler_count?: number | null;
  filler_words?: string[];
  energy_consistency?: number | null;
  duration_s?: number | null;
  word_count?: number | null;
};

export type BodyMetrics = {
  eye_contact_pct?: number | null;
  posture_score?: number | null;
  head_stability?: number | null;
  nod_count?: number | null;
  expression?: string | null;
  smile_score?: number | null;
  tension_score?: number | null;
  gesture_activity?: number | null;
  source?: string | null;
};

export type LiveMetrics = {
  voice: VoiceMetrics;
  body: BodyMetrics;
  t_ms?: number;
};

export type Message = {
  id: string;
  role: "user" | "assistant" | string;
  content: string;
  created_at: string;
  meta?: Record<string, unknown>;
};

export type Session = {
  id: string;
  mode: Mode;
  title: string;
  status: string;
  created_at: string;
  ended_at?: string | null;
  context: Record<string, string | null | undefined>;
  messages: Message[];
  overall_score?: number | null;
};

export type Preset = {
  id: string;
  mode: Mode;
  title: string;
  summary: string;
  cv_text?: string;
  job_description?: string;
  study_text?: string;
  topic?: string;
};

export type WordTiming = { word: string; start: number; end: number };

export type TtsResult = {
  engine: string;
  fallback: boolean;
  audio_wav_b64?: string | null;
  words: WordTiming[];
  duration_s: number;
  reason?: string;
};

export type Report = {
  overall_score: number;
  mode: Mode;
  title?: string;
  summary: string;
  content: { score: number; notes: string[]; star?: Record<string, boolean> };
  voice: { score: number; notes: string[]; metrics: VoiceMetrics };
  presence: { score: number; notes: string[]; metrics: BodyMetrics };
  gaze_drops: { t_ms?: number; eye_contact_pct?: number }[];
  filler_highlights: string[];
  drills: string[];
  timeline: { t_ms?: number; eye_contact_pct?: number; wpm?: number; posture_score?: number }[];
  turn_count: number;
};

export type Health = {
  ok: boolean;
  coach_mode: string;
  ollama: { available: boolean; model: string };
  tts: { engine: string };
  stt: { engine: string; fallback: boolean };
};

export type AvatarMood = "idle" | "listening" | "thinking" | "speaking";
