import { Metric } from "../components/Metric";
import type { Report } from "../lib/types";

export function ReportPage({ report, onAgain, onHistory }: { report: Report; onAgain: () => void; onHistory: () => void }) {
  return (
    <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-gold-300 text-xs uppercase tracking-[0.2em]">Coaching report</p>
          <h1 className="font-display text-4xl mt-2">{report.title || "Session review"}</h1>
          <p className="text-white/60 mt-2">{report.summary}</p>
        </div>
        <div className="text-right">
          <div className="font-display text-5xl text-gold-300">{Math.round(report.overall_score)}</div>
          <div className="text-xs text-white/45">overall</div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <ScoreCard title="Content & depth" score={report.content.score} notes={report.content.notes} />
        <ScoreCard title="Voice & delivery" score={report.voice.score} notes={report.voice.notes} />
        <ScoreCard title="Body language" score={report.presence.score} notes={report.presence.notes} />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="glass rounded-3xl p-5 space-y-3">
          <h2 className="font-medium">Delivery snapshot</h2>
          <Metric label="Eye contact" value={report.presence.metrics.eye_contact_pct} suffix="%" />
          <Metric label="Posture" value={report.presence.metrics.posture_score} />
          <Metric label="Pace (WPM)" value={report.voice.metrics.wpm} />
          <p className="text-sm text-white/55">Fillers: {report.filler_highlights.join(", ") || "none flagged"}</p>
          <p className="text-sm text-white/55">Gaze drops: {report.gaze_drops.length}</p>
        </div>
        <div className="glass rounded-3xl p-5">
          <h2 className="font-medium mb-3">Follow-up drills</h2>
          <ol className="space-y-2 text-sm text-white/75 list-decimal pl-4">
            {report.drills.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ol>
        </div>
      </div>

      <div className="flex gap-3">
        <button onClick={onAgain} className="rounded-xl bg-gold-500 text-ink-950 px-4 py-2">
          Practice again
        </button>
        <button onClick={onHistory} className="rounded-xl bg-white/10 px-4 py-2">
          View history
        </button>
      </div>
    </div>
  );
}

function ScoreCard({ title, score, notes }: { title: string; score: number; notes: string[] }) {
  return (
    <div className="glass rounded-3xl p-5">
      <div className="flex justify-between items-baseline">
        <h2 className="font-medium">{title}</h2>
        <span className="text-gold-300 text-xl">{Math.round(score)}</span>
      </div>
      <ul className="mt-3 space-y-2 text-sm text-white/65">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
