import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import { countFillers, wordCount } from "../lib/fillers";
import type { TtsResult, VoiceMetrics, WordTiming } from "../lib/types";

type Options = {
  handsFree: boolean;
  onUtterance: (text: string, metrics: VoiceMetrics) => void;
  onBargeIn: () => void;
  speaking: boolean;
};

export function useVoice({ handsFree, onUtterance, onBargeIn, speaking }: Options) {
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [partial, setPartial] = useState("");
  const [ptt, setPtt] = useState(false);
  const mediaRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const speechRef = useRef<SpeechRecognition | null>(null);
  const startedAt = useRef(0);
  const pauseMs = useRef(0);
  const lastVoice = useRef(0);
  const longPauses = useRef(0);
  const energies = useRef<number[]>([]);
  const speakingRef = useRef(speaking);
  speakingRef.current = speaking;
  const onUtteranceRef = useRef(onUtterance);
  onUtteranceRef.current = onUtterance;
  const bargeRef = useRef(onBargeIn);
  bargeRef.current = onBargeIn;
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const pttRef = useRef(ptt);
  pttRef.current = ptt;
  const collecting = useRef(false);
  const partialRef = useRef("");

  const ensureMic = useCallback(async () => {
    if (mediaRef.current) return mediaRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    mediaRef.current = stream;
    const ctx = new AudioContext();
    audioCtxRef.current = ctx;
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    src.connect(analyser);
    analyserRef.current = analyser;
    return stream;
  }, []);

  const rms = () => {
    const analyser = analyserRef.current;
    if (!analyser) return 0;
    const data = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (const v of data) {
      const n = (v - 128) / 128;
      sum += n * n;
    }
    return Math.sqrt(sum / data.length);
  };

  const finishUtterance = useCallback(async (textHint?: string) => {
    if (!collecting.current) return;
    collecting.current = false;
    setListening(false);
    recRef.current?.state === "recording" && recRef.current.stop();
    speechRef.current?.stop();
    const duration = Math.max(0.4, (performance.now() - startedAt.current) / 1000);
    const pauseRatio = Math.min(0.9, pauseMs.current / (duration * 1000));
    const energy = energies.current;
    const mean = energy.reduce((a, b) => a + b, 0) / Math.max(energy.length, 1);
    const variance = energy.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(energy.length, 1);
    const consistency = Math.max(0, Math.min(1, 1 - Math.sqrt(variance) * 4));

    let text = (textHint || partialRef.current).trim();
    if (!text && chunks.current.length) {
      const blob = new Blob(chunks.current, { type: "audio/webm" });
      try {
        const stt = await api.stt(blob);
        if (stt.text) text = stt.text;
      } catch {
        /* browser fallback already attempted */
      }
    }
    chunks.current = [];
    partialRef.current = "";
    setPartial("");
    if (!text) return;
    const fillers = countFillers(text);
    const wc = wordCount(text);
    onUtteranceRef.current(text, {
      wpm: Math.round((wc / duration) * 60),
      pause_ratio: Number(pauseRatio.toFixed(3)),
      long_pauses: longPauses.current,
      filler_count: fillers.count,
      filler_words: fillers.words,
      energy_consistency: Number(consistency.toFixed(3)),
      duration_s: Number(duration.toFixed(2)),
      word_count: wc,
    });
  }, []);

  const beginCollect = useCallback(async () => {
    await ensureMic();
    collecting.current = true;
    setListening(true);
    startedAt.current = performance.now();
    pauseMs.current = 0;
    lastVoice.current = performance.now();
    longPauses.current = 0;
    energies.current = [];
    chunks.current = [];
    const stream = mediaRef.current!;
    try {
      const rec = new MediaRecorder(stream);
      recRef.current = rec;
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.start();
    } catch {
      /* ignore */
    }
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (Ctor) {
      const rec = new Ctor();
      speechRef.current = rec;
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        let text = "";
        for (let i = 0; i < ev.results.length; i++) text += ev.results[i][0].transcript;
        partialRef.current = text;
        setPartial(text);
      };
      rec.onend = () => {
        if (collecting.current && (handsFreeRef.current || pttRef.current)) {
          try {
            rec.start();
          } catch {
            /* already started */
          }
        }
      };
      try {
        rec.start();
      } catch {
        /* ignore */
      }
    }
  }, [ensureMic]);

  useEffect(() => {
    let raf = 0;
    let alive = true;
    const loop = async () => {
      if (!alive) return;
      try {
        await ensureMic();
      } catch {
        raf = requestAnimationFrame(loop);
        return;
      }
      const v = rms();
      setLevel(v);
      const now = performance.now();
      if (speakingRef.current && v > 0.08) {
        bargeRef.current();
      }
      const active = handsFreeRef.current || pttRef.current;
      if (active && !speakingRef.current) {
        if (v > 0.045) {
          if (!collecting.current) beginCollect();
          lastVoice.current = now;
          energies.current.push(v);
        } else if (collecting.current) {
          pauseMs.current += 16;
          if (now - lastVoice.current > 700) longPauses.current += 1;
          const silenceLimit = handsFreeRef.current ? 1100 : 400;
          if (!pttRef.current && now - lastVoice.current > silenceLimit) {
            const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
            finishUtterance();
            void Ctor;
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [beginCollect, ensureMic, finishUtterance]);

  const startPtt = async () => {
    setPtt(true);
    await beginCollect();
  };
  const stopPtt = async () => {
    setPtt(false);
    await finishUtterance();
  };

  const submitTyped = (text: string) => {
    const fillers = countFillers(text);
    onUtteranceRef.current(text, {
      wpm: 140,
      filler_count: fillers.count,
      filler_words: fillers.words,
      word_count: wordCount(text),
      duration_s: Math.max(2, wordCount(text) / 2.3),
      pause_ratio: 0.12,
      energy_consistency: 0.7,
    });
  };

  return { listening, level, partial, startPtt, stopPtt, submitTyped, ptt };
}

export async function playTts(
  tts: TtsResult | null,
  text: string,
  onWord: (word: string, amplitude: number) => void,
  abort: { current: boolean },
): Promise<void> {
  abort.current = false;
  if (tts?.audio_wav_b64) {
    const audio = new Audio(`data:audio/wav;base64,${tts.audio_wav_b64}`);
    const ctx = new AudioContext();
    const src = ctx.createMediaElementSource(audio);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    src.connect(analyser);
    analyser.connect(ctx.destination);
    const data = new Uint8Array(analyser.fftSize);
    await audio.play();
    await new Promise<void>((resolve) => {
      const tick = () => {
        if (abort.current) {
          audio.pause();
          resolve();
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += Math.abs(v - 128);
        const amp = Math.min(1, sum / data.length / 40);
        const t = audio.currentTime;
        const word = (tts.words || []).find((w: WordTiming) => t >= w.start && t <= w.end)?.word || "";
        onWord(word, amp);
        if (audio.ended) resolve();
        else requestAnimationFrame(tick);
      };
      audio.onended = () => resolve();
      tick();
    });
    await ctx.close();
    return;
  }

  await new Promise<void>((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = 1.02;
    const words = tts?.words?.length ? tts.words : text.split(/\s+/).map((word, i) => ({ word, start: i * 0.38, end: i * 0.38 + 0.36 }));
    const started = performance.now();
    const iv = window.setInterval(() => {
      if (abort.current) {
        window.speechSynthesis.cancel();
        window.clearInterval(iv);
        resolve();
        return;
      }
      const t = (performance.now() - started) / 1000;
      const word = words.find((w) => t >= w.start && t <= w.end)?.word || "";
      onWord(word, 0.45 + Math.random() * 0.3);
    }, 50);
    u.onend = () => {
      window.clearInterval(iv);
      resolve();
    };
    u.onerror = () => {
      window.clearInterval(iv);
      resolve();
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  });
}
