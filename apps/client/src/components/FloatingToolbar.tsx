import {
  BrickWall,
  DoorClosed,
  Eraser,
  Eye,
  EyeOff,
  Flame,
  Grid,
  Hand,
  MousePointer2,
  Pencil,
  Plus,
  Radio,
  Ruler,
  Undo2,
} from "lucide-react";
import { useVttStore, type TemplateKind, type ToolMode } from "../store";

const BASE_TOOLS: { id: ToolMode; label: string; hint: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Выбор", hint: "V", icon: MousePointer2 },
  { id: "ruler", label: "Линейка", hint: "M", icon: Ruler },
  { id: "ping", label: "Пинг", hint: "P", icon: Radio },
  { id: "pan", label: "Камера", hint: "Space", icon: Hand },
  { id: "template", label: "Шаблон заклинания", hint: "", icon: Flame },
  { id: "draw", label: "Рисунок", hint: "", icon: Pencil },
];

const DM_TOOLS: { id: ToolMode; label: string; hint: string; icon: typeof MousePointer2 }[] = [
  { id: "wall", label: "Стена (ПКМ удалить)", hint: "", icon: BrickWall },
  { id: "door", label: "Дверь (клик открыть)", hint: "", icon: DoorClosed },
  { id: "fogReveal", label: "Открыть туман", hint: "", icon: Eye },
  { id: "fogHide", label: "Скрыть туман", hint: "", icon: EyeOff },
  { id: "calibrate", label: "Калибровка сетки", hint: "", icon: Grid },
];

const TEMPLATE_KINDS: { id: TemplateKind; label: string }[] = [
  { id: "circle", label: "Сфера" },
  { id: "cone", label: "Конус" },
  { id: "cube", label: "Куб" },
  { id: "line", label: "Линия" },
];

const COLORS = ["#d9a441", "#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#f97316"];

export function FloatingToolbar() {
  const {
    me,
    activeScene,
    tool,
    templateKind,
    drawColor,
    setTool,
    setTemplateKind,
    setDrawColor,
    createToken,
    clearDrawings,
    undoLast,
  } = useVttStore();

  const isDm = me?.role === "dm";

  const handleAddQuickToken = async () => {
    if (!activeScene) return;
    await createToken({
      name: "Токен",
      x: Math.round(activeScene.width / 2 / activeScene.gridSize) * activeScene.gridSize + activeScene.gridSize / 2,
      y: Math.round(activeScene.height / 2 / activeScene.gridSize) * activeScene.gridSize + activeScene.gridSize / 2,
      color: "#c0392b",
      hpCurrent: 15,
      hpMax: 15,
    });
  };

  const renderBtn = (t: { id: ToolMode; label: string; hint: string; icon: typeof MousePointer2 }) => {
    const Icon = t.icon;
    const active = tool === t.id;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => setTool(t.id)}
        title={t.hint ? `${t.label} (${t.hint})` : t.label}
        className={`group relative flex h-9 w-9 items-center justify-center rounded-xl transition ${
          active
            ? "bg-amber-500/25 text-amber-300 ring-1 ring-amber-400/50 shadow-inner"
            : "text-slate-300 hover:bg-white/10 hover:text-white"
        }`}
      >
        <Icon className="h-4 w-4" />
      </button>
    );
  };

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-20 flex items-start gap-2">
      <div className="vtt-glass pointer-events-auto flex flex-col gap-1 rounded-2xl p-1.5">
        {BASE_TOOLS.map(renderBtn)}

        {isDm && (
          <>
            <div className="my-0.5 h-px bg-white/10" />
            {DM_TOOLS.map(renderBtn)}
            <div className="my-0.5 h-px bg-white/10" />
            <button
              type="button"
              onClick={() => void handleAddQuickToken()}
              title="Добавить новый токен"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-emerald-300 hover:bg-emerald-500/15 transition"
            >
              <Plus className="h-4 w-4" />
            </button>
          </>
        )}

        <div className="my-0.5 h-px bg-white/10" />
        <button
          type="button"
          onClick={() => void undoLast()}
          title="Отменить (Ctrl+Z)"
          className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition"
        >
          <Undo2 className="h-4 w-4" />
        </button>
      </div>

      {/* Contextual sub-bar for template / draw */}
      {(tool === "template" || tool === "draw") && (
        <div className="vtt-glass vtt-pop pointer-events-auto flex flex-col gap-2 rounded-2xl p-2.5">
          {tool === "template" && (
            <div className="grid grid-cols-2 gap-1">
              {TEMPLATE_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setTemplateKind(k.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    templateKind === k.id
                      ? "bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50"
                      : "bg-white/5 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  {k.label}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setDrawColor(c)}
                className={`h-5 w-5 rounded-full transition ${
                  drawColor === c ? "ring-2 ring-white scale-110" : "opacity-75 hover:opacity-100"
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
            {isDm && (
              <button
                type="button"
                onClick={() => void clearDrawings(tool === "template" ? "templates" : "drawings")}
                className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                title="Очистить слой"
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
