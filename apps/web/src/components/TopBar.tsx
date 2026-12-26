import type { Health, Mode } from "../lib/types";

type Props = {
  mode: Mode;
  onMode: (m: Mode) => void;
  onHistory: () => void;
  onHome: () => void;
  onEnd?: () => void;
  live: boolean;
  health?: Health | null;
};

export function TopBar({ mode, onMode, onHistory, onHome, onEnd, live, health }: Props) {
  return (
    <header className="flex items-center justify-between gap-4 px-5 py-3 border-b border-white/5">
      <button onClick={onHome} className="flex items-center gap-3 text-left">
        <span className="h-9 w-9 rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-ink-950 grid place-items-center font-display text-lg">
          E
        </span>
        <span>
          <span className="block font-display text-lg leading-none">Emma</span>
          <span className="text-[11px] uppercase tracking-[0.18em] text-white/45">Local coach</span>
        </span>
      </button>

      <div className="flex items-center gap-2 glass rounded-full p-1">
        {(["interview", "study"] as Mode[]).map((m) => (
          <button
            key={m}
            onClick={() => onMode(m)}
            className={`px-4 py-1.5 rounded-full text-sm capitalize ${mode === m ? "bg-white/10 text-gold-300" : "text-white/60"}`}
          >
            {m === "interview" ? "Job interview" : "Study"}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="hidden md:inline text-xs text-white/45">
          {health?.coach_mode === "ollama" ? `Ollama · ${health.ollama.model}` : "Demo coach · offline-ready"}
        </span>
        <button onClick={onHistory} className="px-3 py-2 rounded-xl text-sm text-white/75 hover:bg-white/5">
          Session history
        </button>
        {live && onEnd && (
          <button onClick={onEnd} className="px-4 py-2 rounded-xl text-sm bg-gold-500 text-ink-950 font-medium">
            End & review
          </button>
        )}
      </div>
    </header>
  );
}
