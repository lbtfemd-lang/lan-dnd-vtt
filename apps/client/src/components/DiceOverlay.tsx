import { useEffect, useState } from "react";
import { useVttStore } from "../store";
import { isEffectiveDm } from "../lib/tactical";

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
  const me = useVttStore((s) => s.me);
  const viewAsPlayer = useVttStore((s) => s.viewAsPlayer);
  const encounter = useVttStore((s) => s.encounter);
  const [visual, setVisual] = useState<ActiveRollVisual | null>(null);
  const [lastSeenId, setLastSeenId] = useState<string | null>(null);
  const effectiveDm = isEffectiveDm(me, viewAsPlayer);

  useEffect(() => {
    const latest = messages[messages.length - 1];
    if (!latest || latest.id === lastSeenId) return;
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

  // Player combat shows short result at the target and full roll details in Chat/Journal (no second popup over tray)
  if (!visual || (!effectiveDm && encounter?.active)) return null;

  const cleanLabel = visual.label.startsWith(`${visual.authorName}:`)
    ? visual.label.slice(visual.authorName.length + 1).trim()
    : visual.label;

  return (
    <div
      aria-live="polite"
      className="vtt-metal vtt-pop pointer-events-none flex items-center gap-3 rounded-md px-3.5 py-2 2xl:px-4 2xl:py-2.5"
    >
      <div
        className={`vtt-dice-anim relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-lg font-bold 2xl:h-12 2xl:w-12 2xl:text-xl ${
          visual.isCritSuccess
            ? "border-[#6bd597] bg-[#132920] text-[#6bd597]"
            : visual.isCritFail
            ? "border-[#e44451] bg-[#3b1523] text-[#fecdd3]"
            : "border-[#e6c48b] bg-[#2a211b] text-[#ffdf8d]"
        }`}
      >
        {visual.total}
      </div>
      <div className="min-w-0 max-w-52 2xl:max-w-64">
        <div className="text-[12px] font-semibold truncate 2xl:text-[13px]" style={{ color: visual.authorColor }}>
          {visual.authorName}
        </div>
        <div className="vtt-serif truncate text-[13px] text-[#f8eaca] 2xl:text-[14px]">{cleanLabel}</div>
        <div className="text-[11px] text-[#cab6ce] 2xl:text-[12px]">
          {visual.formula}
          {visual.isCritSuccess && " • КРИТ"}
          {visual.isCritFail && " • КРИТ. ПРОВАЛ"}
        </div>
      </div>
    </div>
  );
}
