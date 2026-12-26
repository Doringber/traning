import type { Session } from "../lib/types";

export function HistoryPage({
  sessions,
  onOpen,
}: {
  sessions: Session[];
  onOpen: (s: Session) => void;
}) {
  return (
    <div className="max-w-4xl mx-auto px-6 py-8">
      <h1 className="font-display text-4xl mb-2">Session history</h1>
      <p className="text-white/55 mb-6">Stored locally in SQLite on this machine.</p>
      <div className="space-y-3">
        {sessions.length === 0 && <div className="glass rounded-2xl p-6 text-white/50">No sessions yet.</div>}
        {sessions.map((s) => (
          <button key={s.id} onClick={() => onOpen(s)} className="w-full text-left glass rounded-2xl p-4 flex justify-between">
            <span>
              <span className="block font-medium">{s.title}</span>
              <span className="text-xs text-white/45">
                {s.mode} · {new Date(s.created_at).toLocaleString()} · {s.status}
              </span>
            </span>
            <span className="text-gold-300">{s.overall_score != null ? Math.round(s.overall_score) : "—"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
