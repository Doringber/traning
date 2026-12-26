import { useEffect, useState } from "react";
import { TopBar } from "./components/TopBar";
import { api } from "./lib/api";
import type { Health, Mode, Preset, Report, Session, TtsResult } from "./lib/types";
import { HistoryPage } from "./pages/HistoryPage";
import { LivePage } from "./pages/LivePage";
import { ReportPage } from "./pages/ReportPage";
import { SetupPage } from "./pages/SetupPage";

type View = "setup" | "live" | "report" | "history";

export default function App() {
  const [mode, setMode] = useState<Mode>("interview");
  const [view, setView] = useState<View>("setup");
  const [presets, setPresets] = useState<Preset[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [openingTts, setOpeningTts] = useState<TtsResult | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.presets().then((r) => setPresets(r.presets)).catch((e) => setError(String(e)));
    api.health().then(setHealth).catch(() => setHealth(null));
  }, []);

  const start = async (context: Record<string, string>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createSession(mode, context);
      setSession(res.session);
      setOpeningTts(res.tts);
      setView("live");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const end = async () => {
    if (!session) return;
    const res = await api.end(session.id);
    setReport(res.report);
    setSession(res.session);
    setView("report");
  };

  const openHistory = async () => {
    const res = await api.sessions();
    setHistory(res.sessions);
    setView("history");
  };

  return (
    <div className="h-full flex flex-col">
      <TopBar
        mode={mode}
        onMode={(m) => {
          setMode(m);
          if (view !== "live") setView("setup");
        }}
        onHistory={openHistory}
        onHome={() => setView("setup")}
        onEnd={end}
        live={view === "live"}
        health={health}
      />
      {error && <div className="px-5 py-2 text-sm text-red-300">{error}</div>}
      <main className="flex-1 min-h-0 overflow-auto">
        {view === "setup" && <SetupPage mode={mode} presets={presets} busy={busy} onStart={start} />}
        {view === "live" && session && (
          <LivePage session={session} openingTts={openingTts} onSession={setSession} onEnded={end} />
        )}
        {view === "report" && report && (
          <ReportPage report={report} onAgain={() => setView("setup")} onHistory={openHistory} />
        )}
        {view === "history" && (
          <HistoryPage
            sessions={history}
            onOpen={async (s) => {
              if (s.status === "completed") {
                const r = await api.report(s.id);
                setReport(r.report);
                setView("report");
              } else {
                const full = await api.session(s.id);
                setSession(full.session);
                setView("live");
              }
            }}
          />
        )}
      </main>
    </div>
  );
}
