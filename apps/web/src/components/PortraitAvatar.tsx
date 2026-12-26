import { useEffect, useRef, useState } from "react";
import type { AvatarMood } from "../lib/types";

type Props = {
  mood: AvatarMood;
  speaking: boolean;
  amplitude: number;
};

const NEUTRAL = "/avatars/emma/emma-neutral.jpg";
const SPEAKING = "/avatars/emma/emma-speaking.jpg";
const BLINK = "/avatars/emma/emma-blink.jpg";

function clamp(n: number, a = 0, b = 1) {
  return Math.max(a, Math.min(b, n));
}

export function PortraitAvatar({ mood, speaking, amplitude }: Props) {
  const [speakMix, setSpeakMix] = useState(0);
  const [blink, setBlink] = useState(false);
  const [motion, setMotion] = useState({ x: 0, y: 0, scale: 1, rot: 0 });
  const mixRef = useRef(0);
  const ampRef = useRef(amplitude);
  const speakingRef = useRef(speaking);
  const moodRef = useRef(mood);
  ampRef.current = amplitude;
  speakingRef.current = speaking;
  moodRef.current = mood;

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const target = speakingRef.current ? clamp(0.28 + ampRef.current * 0.9) : 0;
      mixRef.current += (target - mixRef.current) * 0.12;
      setSpeakMix(mixRef.current);

      const t = performance.now() / 1000;
      const breath = Math.sin(t * 1.15) * 0.006;
      const sway = Math.sin(t * 0.37) * 4.5;
      const listening = moodRef.current === "listening";
      const nod = listening ? Math.sin(t * 2.05) * 5.5 : Math.sin(t * 0.55) * 1.4;
      const rot = listening ? Math.sin(t * 1.7) * 0.35 : Math.sin(t * 0.29) * 0.18;
      setMotion({
        x: sway,
        y: nod + breath * 40,
        scale: 1.035 + breath,
        rot,
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    let blinkTimer = 0;
    let closeTimer = 0;
    const schedule = () => {
      const wait = 3000 + Math.random() * 2000;
      blinkTimer = window.setTimeout(() => {
        setBlink(true);
        closeTimer = window.setTimeout(() => {
          setBlink(false);
          schedule();
        }, 140);
      }, wait);
    };
    schedule();
    return () => {
      window.clearTimeout(blinkTimer);
      window.clearTimeout(closeTimer);
    };
  }, []);

  const ring = 18 + (speaking ? amplitude * 22 : 4);
  const imgClass = "absolute inset-0 h-full w-full object-cover object-[center_18%] select-none pointer-events-none";

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#1a1410]">
      <div
        className="absolute inset-[-3%] will-change-transform"
        style={{
          transform: `translate3d(${motion.x}px, ${motion.y}px, 0) scale(${motion.scale}) rotate(${motion.rot}deg)`,
        }}
      >
        <img src={NEUTRAL} alt="Emma" className={imgClass} draggable={false} />
        <img
          src={SPEAKING}
          alt=""
          className={imgClass}
          draggable={false}
          style={{ opacity: speakMix, transition: "opacity 80ms linear" }}
        />
        <img
          src={BLINK}
          alt=""
          className={imgClass}
          draggable={false}
          style={{ opacity: blink ? 1 : 0, transition: blink ? "opacity 40ms ease-out" : "opacity 70ms ease-in" }}
        />
      </div>

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10" />

      <div className="absolute right-4 top-16 flex items-center gap-2">
        <div
          className="relative grid place-items-center rounded-full"
          style={{ width: 42, height: 42 }}
          aria-hidden
        >
          <span
            className="absolute inset-0 rounded-full border border-gold-300/70"
            style={{
              transform: `scale(${ring / 22})`,
              opacity: speaking ? 0.85 : 0.28,
              boxShadow: speaking ? "0 0 18px rgba(232,213,163,0.35)" : "none",
              transition: "transform 90ms ease-out, opacity 160ms ease",
            }}
          />
          <span className="h-2 w-2 rounded-full bg-gold-300/90" />
        </div>
      </div>
    </div>
  );
}
