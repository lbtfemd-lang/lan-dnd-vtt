import { useRef, useState } from "react";
import {
  Hand,
  LogOut,
  Map as MapIcon,
  MousePointer2,
  Plus,
  Radio,
  Ruler,
  Upload,
  Users,
} from "lucide-react";
import { useVttStore, type ToolMode } from "../store";

const TOOLS: { id: ToolMode; label: string; key: string; icon: typeof MousePointer2 }[] = [
  { id: "select", label: "Выбор", key: "V", icon: MousePointer2 },
  { id: "ruler", label: "Линейка", key: "M", icon: Ruler },
  { id: "ping", label: "Пинг", key: "P", icon: Radio },
  { id: "pan", label: "Камера", key: "Space", icon: Hand },
];

export function SceneSidebar() {
  const {
    me,
    users,
    scenes,
    activeScene,
    tool,
    connected,
    setTool,
    switchScene,
    createScene,
    updateScene,
    createToken,
    uploadAsset,
    logout,
  } = useVttStore();

  const [newSceneName, setNewSceneName] = useState("");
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
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Инструменты
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {TOOLS.map((t) => {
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
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{t.label}</span>
              </button>
            );
          })}
        </div>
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
                <button
                  key={s.id}
                  type="button"
                  disabled={!isDm}
                  onClick={() => isDm && void switchScene(s.id)}
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-left text-xs truncate transition ${
                    active
                      ? "border-amber-500/50 bg-amber-500/10 text-amber-200 font-medium"
                      : "border-slate-800 bg-slate-950/40 text-slate-300 hover:border-slate-700 disabled:hover:border-slate-800"
                  }`}
                >
                  {s.name}
                </button>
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
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadMap}
                  />
                  <button
                    type="button"
                    onClick={() => mapInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-600 px-2 py-1.5 text-xs text-slate-300 hover:border-amber-500 hover:text-amber-300 transition"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Загрузить карту
                  </button>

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
        ПКМ — пинг • Колесо — зум • Alt — без сетки
        {isDm && " • Drag&Drop PNG → токен"}
      </div>
    </aside>
  );
}
