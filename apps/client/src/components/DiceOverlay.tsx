import { useEffect, useState } from "react";
import { useVttStore } from "../store";

interface ActiveRollVisual {
  id: string;
  authorName: string;
  authorColor: string;
  label: string;
  total: number;
  formula: string;
  isCritSuccess: boolean;
  isCritFail: boolean;
}

export function DiceOverlay() {
  const messages = useVttStore((s) => s.messages);
  const [visual, setVisual] = useState<ActiveRollVisual | null>(null);
  const [lastSeenId, setLastSeenId] = useState<string | null>(null);

  useEffect(() => {
    const latest = messages[messages.length - 1];
    if (!latest || latest.id === lastSeenId) return;
    // Skip initial history burst
    if (lastSeenId === null) {
      setLastSeenId(latest.id);
      return;
    }
    setLastSeenId(latest.id);
    if (latest.kind !== "roll" || !latest.rollData) return;

    const next: ActiveRollVisual = {
      id: latest.id,
      authorName: latest.authorName,
      authorColor: latest.authorColor,
      label: latest.rollData.label?.split("\n")[0] || latest.rollData.formula,
      total: latest.rollData.total,
      formula: latest.rollData.formula,
      isCritSuccess: latest.rollData.isCritSuccess,
      isCritFail: latest.rollData.isCritFail,
    };
    setVisual(next);
    const t = window.setTimeout(() => {
      setVisual((cur) => (cur?.id === next.id ? null : cur));
    }, 2800);
    return () => window.clearTimeout(t);
  }, [messages, lastSeenId]);

  if (!visual) return null;

  return (
    <div className="pointer-events-none absolute top-4 right-4 z-30 flex items-center gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-4 py-3 shadow-2xl backdrop-blur animate-in fade-in zoom-in-95 duration-200">
      <div
        className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl font-black shadow-lg transition-transform ${
          visual.isCritSuccess
            ? "bg-emerald-500/25 text-emerald-300 ring-2 ring-emerald-400"
            : visual.isCritFail
            ? "bg-red-500/25 text-red-300 ring-2 ring-red-400"
            : "bg-amber-500/20 text-amber-200 ring-2 ring-amber-400/70"
        }`}
        style={{
          transform: "perspective(400px) rotateX(12deg) rotateY(-12deg)",
          animation: "spin 0.45s cubic-bezier(.2,.9,.3,1) 1",
        }}
      >
        {visual.total}
      </div>
      <div className="min-w-0 max-w-52">
        <div className="text-[11px] font-semibold" style={{ color: visual.authorColor }}>
          {visual.authorName}
        </div>
        <div className="truncate text-xs font-medium text-slate-100">{visual.label}</div>
        <div className="font-mono text-[10px] text-slate-400">
          {visual.formula}
          {visual.isCritSuccess && " • КРИТ!"}
          {visual.isCritFail && " • КРИТ. ПРОВАЛ!"}
        </div>
      </div>
    </div>
  );
}
