import { BookUser, Dices, Music, ScrollText, Swords } from "lucide-react";
import { useVttStore, type RightTab } from "../store";
import { ChatPanel } from "./ChatPanel";
import { EncounterPanel } from "./EncounterPanel";
import { ActorsPanel } from "./ActorsPanel";
import { WorldPanel } from "./WorldPanel";
import { AudioPanel } from "./AudioPanel";

const TABS: { id: RightTab; label: string; icon: typeof Dices }[] = [
  { id: "chat", label: "Чат", icon: Dices },
  { id: "combat", label: "Бой", icon: Swords },
  { id: "actors", label: "Листы", icon: BookUser },
  { id: "world", label: "Мир", icon: ScrollText },
  { id: "audio", label: "Звук", icon: Music },
];

export function RightPanel() {
  const { rightTab, rightPanelOpen, setRightTab, encounter, ambient } = useVttStore();

  if (!rightPanelOpen) return null;

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-white/10 bg-[#101219]/95 backdrop-blur-md">
      <div className="grid grid-cols-5 border-b border-white/10 bg-black/25">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = rightTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setRightTab(t.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium border-b-2 transition ${
                active
                  ? "border-amber-400 text-amber-300 bg-white/[0.04]"
                  : "border-transparent text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
              {t.id === "combat" && encounter?.active && (
                <span className="absolute top-1.5 right-2 h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
              )}
              {t.id === "audio" && ambient.playing && (
                <span className="absolute top-1.5 right-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {rightTab === "chat" && <ChatPanel />}
        {rightTab === "combat" && <EncounterPanel />}
        {rightTab === "actors" && <ActorsPanel />}
        {rightTab === "world" && <WorldPanel />}
        {rightTab === "audio" && <AudioPanel />}
      </div>
    </aside>
  );
}
