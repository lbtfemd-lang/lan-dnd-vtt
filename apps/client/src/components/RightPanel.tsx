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
    <aside
      aria-label="Боковая панель"
      className="flex h-full w-[308px] xl:w-[332px] shrink-0 flex-col border-l border-[#a88955]/60 bg-[#17151c] text-[#f8eaca]"
    >
      <div className="grid grid-cols-5 border-b border-[#695037] bg-[#121016]" role="tablist">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = rightTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRightTab(t.id)}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium border-b-2 transition ${
                active
                  ? "border-[#e6c48b] text-[#ffdf8d] bg-[#936527]/20"
                  : "border-transparent text-[#cab6ce] hover:text-[#f8eaca] hover:bg-white/[0.03]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
              {t.id === "combat" && encounter?.active && (
                <span className="absolute top-1.5 right-2 h-1.5 w-1.5 rounded-full bg-[#e6c48b]" />
              )}
              {t.id === "audio" && ambient.playing && (
                <span className="absolute top-1.5 right-2 h-1.5 w-1.5 rounded-full bg-[#6bd597]" />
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
