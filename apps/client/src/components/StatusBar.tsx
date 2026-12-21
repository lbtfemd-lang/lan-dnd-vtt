import { Crosshair, Maximize2, Minimize2 } from "lucide-react";
import { useVttStore, type ToolMode } from "../store";

const TOOL_NAMES: Record<ToolMode, string> = {
  pan: "Камера • клик: выбор • зажми: пинг",
  select: "Выбор • клик по двери/токену",
  ruler: "Линейка",
  ping: "Пинг",
  wall: "Стена (ПКМ удал.)",
  door: "Дверь (ПКМ удал.)",
  template: "Шаблон",
  draw: "Рисунок",
  fogReveal: "Открыть туман",
  fogHide: "Скрыть туман",
  calibrate: "Калибровка",
};

const TOOL_SHORT: Record<ToolMode, string> = {
  pan: "Камера",
  select: "Выбор",
  ruler: "Линейка",
  ping: "Пинг",
  wall: "Стена",
  door: "Дверь",
  template: "Шаблон",
  draw: "Рисунок",
  fogReveal: "Туман +",
  fogHide: "Туман −",
  calibrate: "Сетка",
};

export function StatusBar() {
  const {
    tool,
    zoomPercent,
    hoverCell,
    activeScene,
    rightPanelOpen,
    toolbarCollapsed,
    recenterCamera,
    setRightPanelOpen,
    setToolbarCollapsed,
  } = useVttStore();

  const panelsHidden = !rightPanelOpen && toolbarCollapsed;

  const toggleAllSecondary = () => {
    if (panelsHidden) {
      setRightPanelOpen(true);
      setToolbarCollapsed(false);
    } else {
      setRightPanelOpen(false);
      setToolbarCollapsed(true);
    }
  };

  return (
    <div className="vtt-metal pointer-events-auto flex shrink-0 items-center gap-2 rounded-md px-2.5 py-1.5 text-[12px] text-[#f8eaca] 2xl:gap-3 2xl:px-3.5 2xl:py-2 2xl:text-[13px]">
      <span className="font-medium text-[#e6c48b]" title={TOOL_NAMES[tool]}>
        <span className="2xl:hidden">{TOOL_SHORT[tool]}</span>
        <span className="hidden 2xl:inline">{TOOL_NAMES[tool]}</span>
      </span>
      {hoverCell && activeScene && (
        <span className="border-l border-[#695037] pl-2 text-[#cab6ce]">
          [{hoverCell.col},{hoverCell.row}]
        </span>
      )}
      <span className="border-l border-[#695037] pl-2 text-[#f8eaca]" data-testid="zoom-readout">
        {zoomPercent}%
      </span>
      <button
        type="button"
        onClick={recenterCamera}
        aria-label="Центр"
        className="flex items-center gap-1 border-l border-[#695037] pl-2 text-[#f8eaca] hover:text-[#ffdf8d] transition"
        title="Центрировать камеру на карте"
      >
        <Crosshair className="h-3.5 w-3.5 text-[#e6c48b]" />
        <span className="hidden 2xl:inline">Центр</span>
      </button>
      <button
        type="button"
        onClick={toggleAllSecondary}
        aria-label={panelsHidden ? "Панели" : "Чистая карта"}
        className="flex items-center gap-1 border-l border-[#695037] pl-2 text-[#f8eaca] hover:text-[#ffdf8d] transition"
        title={panelsHidden ? "Вернуть панели" : "Свернуть второстепенные панели"}
      >
        {panelsHidden ? (
          <Minimize2 className="h-3.5 w-3.5 text-[#e6c48b]" />
        ) : (
          <Maximize2 className="h-3.5 w-3.5 text-[#e6c48b]" />
        )}
        <span className="hidden 2xl:inline">{panelsHidden ? "Панели" : "Чистая карта"}</span>
      </button>
    </div>
  );
}
