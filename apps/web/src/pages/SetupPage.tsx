import { useEffect, useMemo, useState } from "react";
import type { Mode, Preset } from "../lib/types";
import { api } from "../lib/api";

type Props = {
  mode: Mode;
  presets: Preset[];
  busy: boolean;
  onStart: (context: Record<string, string>) => void;
};

export function SetupPage({ mode, presets, busy, onStart }: Props) {
  const filtered = useMemo(() => presets.filter((p) => p.mode === mode), [presets, mode]);
  const [presetId, setPresetId] = useState("");
  const [cv, setCv] = useState("");
  const [jd, setJd] = useState("");
  const [topic, setTopic] = useState("");
  const [study, setStudy] = useState("");
  const [notes, setNotes] = useState("");

  const applyPreset = (id: string) => {
    setPresetId(id);
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    setCv(p.cv_text || "");
    setJd(p.job_description || "");
    setTopic(p.topic || "");
    setStudy(p.study_text || "");
  };

  useEffect(() => {
    const first = filtered[0];
    if (first) applyPreset(first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, filtered[0]?.id]);

  const onFile = async (file: File | undefined, target: "cv" | "jd" | "study") => {
    if (!file) return;
    const parsed = await api.parseFile(file);
    if (target === "cv") setCv(parsed.text);
    if (target === "jd") setJd(parsed.text);
    if (target === "study") setStudy(parsed.text);
  };

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 grid lg:grid-cols-[1.1fr_0.9fr] gap-8">
      <section>
        <p className="text-gold-300 text-xs uppercase tracking-[0.22em] mb-3">Private · local · free</p>
        <h1 className="font-display text-4xl md:text-5xl leading-tight mb-4">
          Practice face to face with Emma, without sending a single token to the cloud.
        </h1>
        <p className="text-white/65 max-w-xl leading-relaxed">
          Paste a CV and job description, or drop in study notes. Emma interviews or tutors you live, watches delivery
          and presence, and writes a coaching report you can keep on this machine.
        </p>

        <div className="mt-8 grid sm:grid-cols-2 gap-3">
          {filtered.map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`text-left glass rounded-2xl p-4 ${presetId === p.id ? "ring-1 ring-gold-400/70" : ""}`}
            >
              <div className="font-medium">{p.title}</div>
              <div className="text-sm text-white/55 mt-1">{p.summary}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="glass rounded-3xl p-5 space-y-4">
        {mode === "interview" ? (
          <>
            <Field label="CV / resume" value={cv} onChange={setCv} onFile={(f) => onFile(f, "cv")} />
            <Field label="Job description" value={jd} onChange={setJd} onFile={(f) => onFile(f, "jd")} />
          </>
        ) : (
          <>
            <label className="block text-sm text-white/60">
              Topic
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1 w-full rounded-xl bg-ink-900 border border-white/10 px-3 py-2 text-white"
                placeholder="e.g. Transformer attention"
              />
            </label>
            <Field label="Study material" value={study} onChange={setStudy} onFile={(f) => onFile(f, "study")} />
          </>
        )}
        <Field label="Notes for Emma" value={notes} onChange={setNotes} rows={3} />
        <button
          disabled={busy}
          onClick={() =>
            onStart({
              preset_id: presetId,
              cv_text: cv,
              job_description: jd,
              topic,
              study_text: study,
              notes,
            })
          }
          className="w-full rounded-2xl bg-gold-500 text-ink-950 font-medium py-3 disabled:opacity-60"
        >
          {busy ? "Opening the studio…" : "Start live session"}
        </button>
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  onFile,
  rows = 7,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  onFile?: (f: File | undefined) => void;
  rows?: number;
}) {
  return (
    <label className="block text-sm text-white/60">
      <span className="flex justify-between">
        {label}
        {onFile && (
          <input
            type="file"
            accept=".txt,.md,.pdf,.markdown"
            className="text-xs"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        )}
      </span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        className="mt-1 w-full rounded-xl bg-ink-900 border border-white/10 px-3 py-2 text-white/90 leading-relaxed"
      />
    </label>
  );
}
