import type { Health, LiveMetrics, Mode, Preset, Report, Session, TtsResult } from "./types";

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => fetch("/api/health").then((r) => json<Health>(r)),
  presets: () => fetch("/api/presets").then((r) => json<{ presets: Preset[] }>(r)),
  sessions: () => fetch("/api/sessions").then((r) => json<{ sessions: Session[] }>(r)),
  session: (id: string) => fetch(`/api/sessions/${id}`).then((r) => json<{ session: Session }>(r)),
  parseFile: async (file: File) => {
    const body = new FormData();
    body.append("file", file);
    return json<{ text: string; filename: string }>(await fetch("/api/context/parse", { method: "POST", body }));
  },
  createSession: (mode: Mode, context: Record<string, string>) =>
    fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, context }),
    }).then((r) => json<{ session: Session; opening: string; tts: TtsResult; engine: string }>(r)),
  turn: (id: string, text: string, metrics: LiveMetrics, webcam?: string | null) =>
    fetch(`/api/sessions/${id}/turn`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, metrics, webcam_jpeg_b64: webcam, speak: true }),
    }).then((r) => json<{ reply: string; engine: string; tts: TtsResult; session: Session }>(r)),
  metrics: (id: string, metrics: LiveMetrics) =>
    fetch(`/api/sessions/${id}/metrics`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t_ms: metrics.t_ms ?? 0, metrics }),
    }),
  end: (id: string) =>
    fetch(`/api/sessions/${id}/end`, { method: "POST" }).then((r) => json<{ report: Report; session: Session }>(r)),
  report: (id: string) => fetch(`/api/sessions/${id}/report`).then((r) => json<{ report: Report }>(r)),
  tts: (text: string) =>
    fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    }).then((r) => json<TtsResult>(r)),
  stt: async (blob: Blob) => {
    const body = new FormData();
    body.append("file", blob, "speech.wav");
    return json<{ engine: string; fallback: boolean; text: string }>(
      await fetch("/api/stt", { method: "POST", body }),
    );
  },
};
