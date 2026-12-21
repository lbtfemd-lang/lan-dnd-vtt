import { BookUser, Dices, Music, Swords } from "lucide-react";
import { useVttStore, type RightTab } from "../store";
import { ChatPanel } from "./ChatPanel";
import { EncounterPanel } from "./EncounterPanel";
import { ActorsPanel } from "./ActorsPanel";
import { AudioPanel } from "./AudioPanel";

const TABS: { id: RightTab; label: string; icon: typeof Dices }[] = [
  { id: "chat", label: "Чат", icon: Dices },
  { id: "combat", label: "Бой", icon: Swords },
  { id: "actors", label: "Листы", icon: BookUser },
  { id: "audio", label: "Звук", icon: Music },
];

export function RightPanel() {
  const { rightTab, setRightTab, encounter, ambient } = useVttStore();

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95">
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/40">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = rightTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setRightTab(t.id)}
              className={`relative flex items-center justify-center gap-1 py-2.5 text-[11px] font-medium border-b-2 transition ${
                active
                  ? "border-amber-400 text-amber-300 bg-slate-900"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
              {t.id === "combat" && encounter?.active && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
              )}
              {t.id === "audio" && ambient.playing && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {rightTab === "chat" && <ChatPanel />}
        {rightTab === "combat" && <EncounterPanel />}
        {rightTab === "actors" && <ActorsPanel />}
        {rightTab === "audio" && <AudioPanel />}
      </div>
    </aside>
  );
}
