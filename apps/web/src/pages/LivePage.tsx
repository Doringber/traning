import { useEffect, useMemo, useRef, useState } from "react";
import { AvatarStage } from "../components/AvatarStage";
import { Metric } from "../components/Metric";
import { useVision } from "../hooks/useVision";
import { playTts, useVoice } from "../hooks/useVoice";
import { api } from "../lib/api";
import type { AvatarMood, LiveMetrics, Message, Session, TtsResult, VoiceMetrics } from "../lib/types";

type Props = {
  session: Session;
  openingTts: TtsResult | null;
  onSession: (s: Session) => void;
  onEnded: () => void;
};

export function LivePage({ session, openingTts, onSession, onEnded }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const vision = useVision(videoRef, overlayRef, true);
  const [handsFree, setHandsFree] = useState(true);
  const [mood, setMood] = useState<AvatarMood>("speaking");
  const [speaking, setSpeaking] = useState(false);
  const [amp, setAmp] = useState(0);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<"transcript" | "metrics" | "context">("transcript");
  const [typed, setTyped] = useState("");
  const [voice, setVoice] = useState<VoiceMetrics>({});
  const [customAvatar, setCustomAvatar] = useState<string | null>(null);
  const abortRef = useRef(false);
  const started = useRef(Date.now());
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const liveMetrics = useMemo<LiveMetrics>(
    () => ({
      t_ms: Date.now() - started.current,
      voice,
      body: vision.metrics,
    }),
    [voice, vision.metrics],
  );

  const speak = async (text: string, tts: TtsResult | null) => {
    setSpeaking(true);
    setMood("speaking");
    abortRef.current = false;
    await playTts(tts, text, (w, a) => {
      setWord(w);
      setAmp(a);
    }, abortRef);
    setSpeaking(false);
    setAmp(0);
    setWord("");
    setMood("idle");
  };

  const bargeIn = () => {
    if (!speaking) return;
    abortRef.current = true;
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setMood("listening");
  };

  const handleUtterance = async (text: string, v: VoiceMetrics) => {
    if (busy) return;
    setBusy(true);
    setVoice(v);
    setMood("thinking");
    bargeIn();
    try {
      const webcam = captureJpeg(videoRef.current);
      const res = await api.turn(sessionRef.current.id, text, { ...liveMetrics, voice: v }, webcam);
      onSession(res.session);
      await speak(res.reply, res.tts);
    } finally {
      setBusy(false);
    }
  };

  const voiceApi = useVoice({
    handsFree,
    speaking,
    onUtterance: handleUtterance,
    onBargeIn: bargeIn,
  });

  useEffect(() => {
    const opening = session.messages.find((m) => m.role === "assistant")?.content;
    if (opening) speak(opening, openingTts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!speaking && voiceApi.listening) setMood("listening");
  }, [speaking, voiceApi.listening]);

  useEffect(() => {
    const id = window.setInterval(() => {
      api.metrics(session.id, { ...liveMetrics, t_ms: Date.now() - started.current }).catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(id);
  }, [liveMetrics, session.id]);

  return (
    <div className="h-[calc(100%-57px)] grid lg:grid-cols-[1fr_340px]">
      <section className="relative p-4">
        <div className="relative h-full rounded-[28px] overflow-hidden shadow-stage bg-[#0b1016] border border-white/5">
          <AvatarStage mood={mood} speaking={speaking} amplitude={amp} currentWord={word} customUrl={customAvatar} />
          <div className="absolute left-4 top-4 glass rounded-full px-3 py-1 text-xs text-white/70">
            {mood === "listening" ? "Listening" : mood === "thinking" ? "Thinking" : mood === "speaking" ? "Emma is speaking" : "Ready"}
          </div>
          <div className="absolute right-4 top-4 flex gap-2">
            <label className="glass rounded-full px-3 py-1 text-xs cursor-pointer">
              Custom GLB
              <input
                type="file"
                accept=".glb,.gltf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) setCustomAvatar(URL.createObjectURL(f));
                }}
              />
            </label>
          </div>

          <div className="absolute left-4 bottom-4 w-52 rounded-2xl overflow-hidden border border-white/10 bg-black/40">
            <div className="relative aspect-[4/3] bg-[#121820]">
              <video
                ref={videoRef}
                className={`absolute inset-0 w-full h-full object-cover opacity-90 ${vision.source === "simulated" ? "invisible" : ""}`}
                muted
                playsInline
              />
              <canvas ref={overlayRef} className="absolute inset-0 w-full h-full" />
              {vision.source === "simulated" && (
                <div className="absolute inset-0 bg-gradient-to-b from-[#2a3848] to-[#141c26]">
                  <div className="absolute left-1/2 top-[18%] h-[52%] w-[42%] -translate-x-1/2 rounded-[46%] bg-[#c9a58a] shadow-inner" />
                  <div className="absolute left-[38%] top-[38%] h-1.5 w-1.5 rounded-full bg-[#2a211c]" />
                  <div className="absolute right-[38%] top-[38%] h-1.5 w-1.5 rounded-full bg-[#2a211c]" />
                  <div className="absolute left-1/2 top-[58%] h-10 w-[58%] -translate-x-1/2 rounded-t-[40%] bg-[#314254]" />
                  <div className="absolute inset-x-0 bottom-0 bg-black/45 text-center text-[10px] text-white/70 px-2 py-1">
                    Demo presence · enable camera
                  </div>
                </div>
              )}
            </div>
            <div className="px-2 py-1.5 text-[11px] flex justify-between text-white/60">
              <span>Eye {Math.round(vision.metrics.eye_contact_pct || 0)}%</span>
              <span>Posture {Math.round(vision.metrics.posture_score || 0)}</span>
            </div>
          </div>

          <div className="absolute right-4 bottom-4 flex items-center gap-2">
            <button
              onClick={() => setHandsFree((v) => !v)}
              className={`glass rounded-full px-3 py-2 text-xs ${handsFree ? "text-gold-300" : "text-white/60"}`}
            >
              {handsFree ? "Hands-free VAD" : "Push to talk"}
            </button>
            {!handsFree && (
              <button
                onMouseDown={voiceApi.startPtt}
                onMouseUp={voiceApi.stopPtt}
                onTouchStart={voiceApi.startPtt}
                onTouchEnd={voiceApi.stopPtt}
                className="rounded-full bg-gold-500 text-ink-950 px-4 py-2 text-sm"
              >
                Hold to talk
              </button>
            )}
          </div>
        </div>
      </section>

      <aside className="border-l border-white/5 p-4 flex flex-col gap-3 min-h-0">
        <div className="flex gap-1 glass rounded-full p-1 text-xs">
          {(["transcript", "metrics", "context"] as const).map((p) => (
            <button key={p} onClick={() => setPanel(p)} className={`flex-1 rounded-full py-1.5 capitalize ${panel === p ? "bg-white/10 text-gold-300" : "text-white/55"}`}>
              {p}
            </button>
          ))}
        </div>

        {panel === "transcript" && (
          <div className="flex-1 overflow-auto space-y-3 pr-1">
            {session.messages.map((m: Message) => (
              <div key={m.id} className={`rounded-2xl px-3 py-2 text-sm leading-relaxed ${m.role === "assistant" ? "bg-white/5" : "bg-gold-500/10"}`}>
                <div className="text-[10px] uppercase tracking-wider text-white/40 mb-1">{m.role === "assistant" ? "Emma" : "You"}</div>
                {m.content}
              </div>
            ))}
            {voiceApi.partial && <div className="text-sm text-white/50 italic">{voiceApi.partial}</div>}
          </div>
        )}

        {panel === "metrics" && (
          <div className="space-y-3">
            <Metric label="Eye contact" value={vision.metrics.eye_contact_pct} suffix="%" />
            <Metric label="Posture" value={vision.metrics.posture_score} />
            <Metric label="Head stability" value={vision.metrics.head_stability} />
            <Metric label="Gesture activity" value={vision.metrics.gesture_activity} />
            <Metric label="Words per minute" value={voice.wpm ?? null} />
            <Metric label="Filler words" value={voice.filler_count ?? 0} />
            <div className="text-xs text-white/50">Expression: {vision.metrics.expression} · source: {vision.source}</div>
          </div>
        )}

        {panel === "context" && (
          <div className="text-sm text-white/70 space-y-3 overflow-auto">
            <p className="text-white/45 text-xs uppercase tracking-wider">{session.title}</p>
            <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed">
              {session.mode === "interview"
                ? `${session.context.cv_text || ""}\n\n${session.context.job_description || ""}`
                : `${session.context.topic || ""}\n\n${session.context.study_text || ""}`}
            </pre>
          </div>
        )}

        <form
          className="mt-auto flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!typed.trim()) return;
            voiceApi.submitTyped(typed.trim());
            setTyped("");
          }}
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Or type an answer…"
            className="flex-1 rounded-xl bg-ink-900 border border-white/10 px-3 py-2 text-sm"
          />
          <button className="rounded-xl bg-white/10 px-3 text-sm">Send</button>
        </form>
        <button onClick={onEnded} className="text-xs text-white/40 hover:text-white/70">
          End session
        </button>
      </aside>
    </div>
  );
}

function captureJpeg(video: HTMLVideoElement | null): string | null {
  if (!video || !video.videoWidth) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 240;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, 320, 240);
  return canvas.toDataURL("image/jpeg", 0.6);
}
