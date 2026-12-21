import { Crosshair } from "lucide-react";
import { useVttStore, type ToolMode } from "../store";

const TOOL_NAMES: Record<ToolMode, string> = {
  select: "Выбор • клик по двери открывает",
  ruler: "Линейка • тяните для замера",
  ping: "Пинг • клик чтобы указать",
  pan: "Камера • перетаскивание карты",
  wall: "Стена • ПКМ удаляет сегмент",
  door: "Дверь • ПКМ удаляет",
  template: "Шаблон заклинания",
  draw: "Свободное рисование",
  fogReveal: "Открыть туман (область)",
  fogHide: "Скрыть туман (область)",
  calibrate: "Калибровка • обведите 1 клетку",
};

export function StatusBar() {
  const { tool, zoomPercent, hoverCell, activeScene, recenterCamera } = useVttStore();

  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-2">
      <div className="vtt-glass pointer-events-auto flex items-center gap-3 rounded-xl px-3 py-1.5 text-[11px] text-slate-300">
        <span className="font-medium text-amber-200">{TOOL_NAMES[tool]}</span>
        {hoverCell && activeScene && (
          <span className="border-l border-white/10 pl-3 font-mono text-slate-400">
            [{hoverCell.col}, {hoverCell.row}]
          </span>
        )}
        <span className="border-l border-white/10 pl-3 font-mono text-slate-400">
          {zoomPercent}%
        </span>
        <button
          type="button"
          onClick={recenterCamera}
          className="flex items-center gap-1 border-l border-white/10 pl-3 text-slate-300 hover:text-amber-300 transition"
          title="Центрировать камеру на карте"
        >
          <Crosshair className="h-3.5 w-3.5" />
          Центр
        </button>
      </div>
    </div>
  );
}
