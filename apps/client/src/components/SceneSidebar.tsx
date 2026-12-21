import { useRef, useState } from "react";
import {
  Archive,
  BrickWall,
  Database,
  DoorClosed,
  Eraser,
  Eye,
  EyeOff,
  Flame,
  Grid,
  Hand,
  LogOut,
  Map as MapIcon,
  MousePointer2,
  Pencil,
  Plus,
  QrCode,
  Radio,
  Ruler,
  Undo2,
  Upload,
  Users,
} from "lucide-react";
import { useVttStore, type TemplateKind, type ToolMode } from "../store";
import { InviteModal } from "./InviteModal";

const BASE_TOOLS: { id: ToolMode; label: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Выбор", icon: MousePointer2 },
  { id: "ruler", label: "Линейка", icon: Ruler },
  { id: "ping", label: "Пинг", icon: Radio },
  { id: "pan", label: "Камера", icon: Hand },
  { id: "template", label: "Шаблон", icon: Flame },
  { id: "draw", label: "Рисунок", icon: Pencil },
];

const DM_TOOLS: { id: ToolMode; label: string; icon: typeof MousePointer2 }[] = [
  { id: "wall", label: "Стена", icon: BrickWall },
  { id: "door", label: "Дверь", icon: DoorClosed },
  { id: "fogReveal", label: "Открыть", icon: Eye },
  { id: "fogHide", label: "Скрыть", icon: EyeOff },
  { id: "calibrate", label: "Калибровка", icon: Grid },
];

const TEMPLATE_KINDS: { id: TemplateKind; label: string }[] = [
  { id: "circle", label: "Сфера" },
  { id: "cone", label: "Конус" },
  { id: "cube", label: "Куб" },
  { id: "line", label: "Линия" },
];

export function SceneSidebar() {
  const {
    me,
    users,
    scenes,
    activeScene,
    tool,
    templateKind,
    drawColor,
    connected,
    setTool,
    setTemplateKind,
    setDrawColor,
    switchScene,
    createScene,
    updateScene,
    createToken,
    clearDrawings,
    resetFog,
    undoLast,
    uploadAsset,
    logout,
  } = useVttStore();

  const [newSceneName, setNewSceneName] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const mapInputRef = useRef<HTMLInputElement | null>(null);
  const isDm = me?.role === "dm";

  const handleUploadMap = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeScene) return;
    const asset = await uploadAsset(file, "map");
    if (!asset) return;
    await updateScene({
      id: activeScene.id,
      backgroundAssetId: asset.id,
      width: asset.width ?? activeScene.width,
      height: asset.height ?? activeScene.height,
    });
  };

  const handleCreateScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSceneName.trim()) return;
    const created = await createScene(newSceneName.trim());
    setNewSceneName("");
    if (created) await switchScene(created.id);
  };

  const handleAddQuickToken = async () => {
    if (!activeScene) return;
    await createToken({
      name: "Токен",
      x: Math.round(activeScene.width / 2 / activeScene.gridSize) * activeScene.gridSize + activeScene.gridSize / 2,
      y: Math.round(activeScene.height / 2 / activeScene.gridSize) * activeScene.gridSize + activeScene.gridSize / 2,
      color: "#ef4444",
      hpCurrent: 15,
      hpMax: 15,
    });
  };

  const renderToolBtn = (t: { id: ToolMode; label: string; icon: typeof MousePointer2 }) => {
    const Icon = t.icon;
    const active = tool === t.id;
    return (
      <button
        key={t.id}
        type="button"
        onClick={() => setTool(t.id)}
        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition ${
          active
            ? "border-amber-500/60 bg-amber-500/15 text-amber-300"
            : "border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700"
        }`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{t.label}</span>
      </button>
    );
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900/95">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 truncate">
            <span
              className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-red-500"}`}
            />
            {me?.name}
          </div>
          <div className="text-[11px] text-slate-400">
            {isDm ? "Мастер (ДМ)" : "Игрок"}
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          title="Выйти"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      {/* Tools */}
      <div className="border-b border-slate-800 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Инструменты
          </span>
          <button
            type="button"
            onClick={() => void undoLast()}
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            title="Отменить (Ctrl+Z)"
          >
            <Undo2 className="h-3 w-3" />
            Ctrl+Z
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {BASE_TOOLS.map(renderToolBtn)}
          {isDm && DM_TOOLS.map(renderToolBtn)}
        </div>

        {(tool === "template" || tool === "draw") && (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2 space-y-1.5">
            {tool === "template" && (
              <div className="grid grid-cols-2 gap-1">
                {TEMPLATE_KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setTemplateKind(k.id)}
                    className={`rounded-md py-1 text-[10px] font-medium border transition ${
                      templateKind === k.id
                        ? "border-amber-500/50 bg-amber-500/20 text-amber-300"
                        : "border-slate-800 bg-slate-900 text-slate-400"
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {["#f97316", "#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#eab308"].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setDrawColor(c)}
                    className={`h-4 w-4 rounded-full ${drawColor === c ? "ring-2 ring-white" : "opacity-70"}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              {isDm && (
                <button
                  type="button"
                  onClick={() => void clearDrawings(tool === "template" ? "templates" : "drawings")}
                  className="text-slate-400 hover:text-red-300"
                  title="Очистить слой"
                >
                  <Eraser className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {isDm && (
          <button
            type="button"
            onClick={() => void handleAddQuickToken()}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Добавить токен
          </button>
        )}
      </div>

      {/* Scenes (DM controls) */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <MapIcon className="h-3 w-3" />
            Сцены
          </div>

          <div className="space-y-1">
            {scenes.map((s) => {
              const active = s.id === activeScene?.id;
              return (
                <div key={s.id} className="flex gap-1">
                  <button
                    type="button"
                    disabled={!isDm}
                    onClick={() => isDm && void switchScene(s.id)}
                    className={`flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-left text-xs truncate transition ${
                      active
                        ? "border-amber-500/50 bg-amber-500/10 text-amber-200 font-medium"
                        : "border-slate-800 bg-slate-950/40 text-slate-300 hover:border-slate-700 disabled:hover:border-slate-800"
                    }`}
                  >
                    {s.name}
                  </button>
                  {isDm && users.some((u) => u.role === "player" && u.online) && (
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) void switchScene(s.id, [e.target.value]);
                      }}
                      className="w-6 shrink-0 rounded-lg border border-slate-800 bg-slate-950 text-[10px] text-slate-400"
                      title="Отправить отдельного игрока на эту сцену"
                    >
                      <option value="">→</option>
                      {users
                        .filter((u) => u.role === "player")
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>

          {isDm && (
            <>
              <form onSubmit={handleCreateScene} className="flex gap-1 pt-1">
                <input
                  type="text"
                  value={newSceneName}
                  onChange={(e) => setNewSceneName(e.target.value)}
                  placeholder="Новая сцена..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-800 border border-slate-700 px-2 text-slate-200 hover:bg-slate-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>

              {activeScene && (
                <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/50 p-2.5 pt-2">
                  <input
                    ref={mapInputRef}
                    type="file"
                    accept="image/*,video/webm,video/mp4"
                    className="hidden"
                    onChange={handleUploadMap}
                  />
                  <button
                    type="button"
                    onClick={() => mapInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-600 px-2 py-1.5 text-xs text-slate-300 hover:border-amber-500 hover:text-amber-300 transition"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Карта (IMG/WebM/MP4)
                  </button>

                  <select
                    value={activeScene.weather}
                    onChange={(e) =>
                      void updateScene({
                        id: activeScene.id,
                        weather: e.target.value as typeof activeScene.weather,
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                    title="Погодный эффект на сцене"
                  >
                    <option value="none">Погода: нет</option>
                    <option value="rain">Погода: Дождь</option>
                    <option value="snow">Погода: Снег</option>
                    <option value="fog">Погода: Дымка</option>
                    <option value="embers">Погода: Угли / искры</option>
                  </select>

                  {/* Fog & Lighting toggles */}
                  <div className="space-y-1 pt-1 border-t border-slate-800/80 text-[11px]">
                    <label className="flex items-center justify-between text-slate-300 cursor-pointer">
                      <span>Туман войны</span>
                      <input
                        type="checkbox"
                        checked={activeScene.fogEnabled}
                        onChange={(e) =>
                          void updateScene({ id: activeScene.id, fogEnabled: e.target.checked })
                        }
                        className="accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center justify-between text-slate-300 cursor-pointer">
                      <span>Стены и зрение</span>
                      <input
                        type="checkbox"
                        checked={activeScene.lightingEnabled}
                        onChange={(e) =>
                          void updateScene({ id: activeScene.id, lightingEnabled: e.target.checked })
                        }
                        className="accent-amber-500"
                      />
                    </label>
                    <label className="flex items-center justify-between text-slate-300 cursor-pointer">
                      <span>Общий свет</span>
                      <input
                        type="checkbox"
                        checked={activeScene.globalLight}
                        onChange={(e) =>
                          void updateScene({ id: activeScene.id, globalLight: e.target.checked })
                        }
                        className="accent-amber-500"
                      />
                    </label>
                    {activeScene.fogEnabled && (
                      <button
                        type="button"
                        onClick={() => void resetFog()}
                        className="w-full rounded-md border border-slate-700 bg-slate-800 py-0.5 text-[10px] text-slate-300 hover:bg-slate-700"
                      >
                        Сбросить ручной туман
                      </button>
                    )}
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                      <span>Клетка (px)</span>
                      <span>{activeScene.gridSize}</span>
                    </div>
                    <input
                      type="range"
                      min={30}
                      max={160}
                      value={activeScene.gridSize}
                      onChange={(e) =>
                        void updateScene({ id: activeScene.id, gridSize: Number(e.target.value) })
                      }
                      className="w-full accent-amber-500"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                      <span>Прозрачность сетки</span>
                      <span>{Math.round(activeScene.gridOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(activeScene.gridOpacity * 100)}
                      onChange={(e) =>
                        void updateScene({
                          id: activeScene.id,
                          gridOpacity: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-amber-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const pin = window.prompt("PIN ДМа для бэкапа SQLite:", "1234");
                        if (!pin) return;
                        window.open(`/api/backup/db?pin=${encodeURIComponent(pin)}`, "_blank");
                      }}
                      className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1 text-[10px] text-slate-300 hover:bg-slate-700"
                    >
                      <Database className="h-3 w-3" />
                      SQLite
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const pin = window.prompt("PIN ДМа для полного экспорта ZIP:", "1234");
                        if (!pin) return;
                        window.open(`/api/backup/zip?pin=${encodeURIComponent(pin)}`, "_blank");
                      }}
                      className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 py-1 text-[10px] text-slate-300 hover:bg-slate-700"
                    >
                      <Archive className="h-3 w-3" />
                      ZIP
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInviteOpen(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Пригласить (QR)
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Users */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            <Users className="h-3 w-3" />
            За столом ({users.filter((u) => u.online).length})
          </div>
          <div className="space-y-1">
            {users.map((u) => (
              <div
                key={u.id}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs ${
                  u.online ? "text-slate-200" : "text-slate-600"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: u.color, opacity: u.online ? 1 : 0.35 }}
                />
                <span className="truncate flex-1">{u.name}</span>
                {u.role === "dm" && (
                  <span className="rounded bg-amber-500/20 px-1 text-[10px] text-amber-300">
                    DM
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Hints */}
      <div className="border-t border-slate-800 px-3 py-2 text-[10px] text-slate-500 leading-relaxed">
        Клик по двери — открыть • ПКМ — пинг • WASD — шаг
      </div>
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
    </aside>
  );
}
