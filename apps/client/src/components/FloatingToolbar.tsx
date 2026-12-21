import { useState } from "react";
import {
  BrickWall,
  ChevronLeft,
  ChevronRight,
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
  Shield,
  Undo2,
} from "lucide-react";
import { useVttStore, type TemplateKind, type ToolMode } from "../store";
import { isEffectiveDm } from "../lib/tactical";

const BASE_TOOLS: {
  id: ToolMode;
  label: string;
  hint?: string;
  title?: string;
  icon: typeof MousePointer2;
}[] = [
  {
    id: "pan",
    label: "Камера",
    hint: "Space",
    title: "Камера по умолчанию: тяните карту, двигайте героя, клик — выбор/дверь, зажатие — пинг",
    icon: Hand,
  },
  {
    id: "select",
    label: "Выбор",
    hint: "V",
    title: "Выбор и перемещение токенов без перетаскивания карты ЛКМ (V)",
    icon: MousePointer2,
  },
  { id: "ruler", label: "Линейка", hint: "M", title: "Линейка дистанции (M)", icon: Ruler },
  { id: "ping", label: "Пинг", hint: "P", title: "Указать точку на карте (P)", icon: Radio },
  { id: "template", label: "Шаблон", title: "Магические шаблоны", icon: Flame },
  { id: "draw", label: "Рисунок", title: "Рисунок от руки", icon: Pencil },
];

const DM_TOOLS: { id: ToolMode; label: string; title: string; icon: typeof MousePointer2 }[] = [
  { id: "wall", label: "Стена", title: "Начертить стену (ПКМ удаляет)", icon: BrickWall },
  { id: "door", label: "Дверь", title: "Поставить дверь (ПКМ удаляет)", icon: DoorClosed },
  { id: "fogReveal", label: "Туман +", title: "Открыть туман войны", icon: Eye },
  { id: "fogHide", label: "Туман −", title: "Скрыть туманом войны", icon: EyeOff },
  { id: "calibrate", label: "Сетка", title: "Откалибровать сетку", icon: Grid },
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
    viewAsPlayer,
    activeScene,
    tool,
    templateKind,
    drawColor,
    toolbarCollapsed,
    setTool,
    setTemplateKind,
    setDrawColor,
    setToolbarCollapsed,
    createToken,
    clearDrawings,
    undoLast,
  } = useVttStore();

  const isDm = isEffectiveDm(me, viewAsPlayer);
  const [dmDrawerOpen, setDmDrawerOpen] = useState(false);

  if (toolbarCollapsed) {
    return (
      <div className="pointer-events-none absolute left-3 top-3 z-[28]">
        <button
          type="button"
          onClick={() => setToolbarCollapsed(false)}
          className="vtt-metal pointer-events-auto flex h-11 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium text-[#f8eaca] hover:text-[#ffdf8d] transition-colors"
          title="Развернуть панель инструментов"
        >
          <ChevronRight className="h-4 w-4 text-[#e6c48b]" />
          Инструменты
        </button>
      </div>
    );
  }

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

  const dmToolActive = DM_TOOLS.some((dt) => dt.id === tool);

  return (
    <div className="pointer-events-none absolute left-3 top-3 z-[28] flex flex-col items-start gap-2">
      {/* Compact horizontal brass dock at top-left (leaves left vertical rail completely free for PartyRail) */}
      <div className="vtt-metal pointer-events-auto flex items-center gap-1 rounded-md p-1">
        {BASE_TOOLS.map((t) => {
          const Icon = t.icon;
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTool(t.id)}
              aria-pressed={active}
              aria-label={t.hint ? `${t.label} ${t.hint}` : t.label}
              title={t.title ?? t.label}
              className={`relative flex h-9 min-w-[36px] items-center justify-center gap-1 rounded px-2 text-[12px] font-medium transition ${
                active
                  ? "border border-[#ffdf8d] bg-[#936527]/45 text-[#ffdf8d]"
                  : "border border-transparent text-[#f8eaca]/85 hover:bg-white/[0.06] hover:text-[#ffdf8d]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden 2xl:inline whitespace-nowrap">{t.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => void undoLast()}
          aria-label="Отмена Ctrl+Z"
          title="Отменить последнее действие (Ctrl+Z)"
          className="flex h-9 w-9 items-center justify-center rounded border border-transparent text-[#cab6ce] hover:bg-white/[0.06] hover:text-[#ffdf8d] transition"
        >
          <Undo2 className="h-4 w-4 shrink-0" />
        </button>

        {isDm && (
          <button
            type="button"
            onClick={() => setDmDrawerOpen((v) => !v)}
            aria-expanded={dmDrawerOpen}
            title="Инструменты мастера (стены, двери, туман, токен)"
            className={`flex h-9 items-center gap-1.5 rounded border px-2 text-[12px] font-medium transition ${
              dmDrawerOpen || dmToolActive
                ? "border-[#ffdf8d] bg-[#936527]/40 text-[#ffdf8d]"
                : "border-[#695037] bg-[#16151a] text-[#e6c48b] hover:brightness-115"
            }`}
          >
            <Shield className="h-3.5 w-3.5 shrink-0" />
            <span>Мастер</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setToolbarCollapsed(true)}
          className="flex h-9 w-7 items-center justify-center rounded text-[#cab6ce] hover:bg-white/[0.06] hover:text-[#ffdf8d] transition"
          title="Свернуть инструменты"
          aria-label="Свернуть инструменты"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Expandable DM Tools Drawer (clears PartyRail horizontally and stacks above it) */}
      {isDm && dmDrawerOpen && (
        <div
          role="region"
          aria-label="Инструменты мастера"
          className="vtt-metal vtt-pop pointer-events-auto ml-[96px] 2xl:ml-[112px] flex flex-wrap items-center gap-1.5 rounded-md p-1.5 max-w-[360px]"
        >
          {DM_TOOLS.map((dt) => {
            const Icon = dt.icon;
            const active = tool === dt.id;
            return (
              <button
                key={dt.id}
                type="button"
                onClick={() => setTool(dt.id)}
                aria-pressed={active}
                title={dt.title}
                className={`flex h-9 items-center gap-1.5 rounded border px-2.5 text-[12px] font-medium transition ${
                  active
                    ? "border-[#ffdf8d] bg-[#936527]/45 text-[#ffdf8d]"
                    : "border-[#695037]/60 bg-[#141218] text-[#f8eaca] hover:border-[#a88955]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{dt.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => void handleAddQuickToken()}
            className="flex h-9 items-center gap-1.5 rounded border border-[#2d6a4f] bg-[#132a20] px-2.5 text-[12px] font-medium text-[#6bd597] hover:brightness-115 transition"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>Токен</span>
          </button>
        </div>
      )}

      {/* Template / Drawing options popover */}
      {(tool === "template" || tool === "draw") && (
        <div className="vtt-metal vtt-pop pointer-events-auto ml-[96px] 2xl:ml-[112px] flex flex-col gap-2 rounded-md p-2.5">
          {tool === "template" && (
            <div className="grid grid-cols-2 gap-1">
              {TEMPLATE_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setTemplateKind(k.id)}
                  className={`rounded border px-2.5 py-1 text-[12px] font-medium transition ${
                    templateKind === k.id
                      ? "border-[#ffdf8d] bg-[#936527]/45 text-[#ffdf8d]"
                      : "border-[#695037]/60 bg-[#141218] text-[#f8eaca] hover:border-[#a88955]"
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
                className={`h-5 w-5 rounded-full transition-opacity ${
                  drawColor === c
                    ? "ring-2 ring-[#ffdf8d] ring-offset-1 ring-offset-[#16141a]"
                    : "opacity-75 hover:opacity-100"
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Цвет ${c}`}
              />
            ))}
            {isDm && (
              <button
                type="button"
                onClick={() => void clearDrawings(tool === "template" ? "templates" : "drawings")}
                className="ml-1 rounded p-1 text-[#cab6ce] hover:bg-red-950/60 hover:text-red-300"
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
