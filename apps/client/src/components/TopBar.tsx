import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  Database,
  LogOut,
  Map as MapIcon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  QrCode,
  SlidersHorizontal,
  Sparkles,
  Upload,
} from "lucide-react";
import { useVttStore } from "../store";
import { InviteModal } from "./InviteModal";
import { MapPresetsModal } from "./MapPresetsModal";

export function TopBar() {
  const {
    me,
    users,
    scenes,
    activeScene,
    connected,
    dmPin,
    rightPanelOpen,
    setRightPanelOpen,
    switchScene,
    createScene,
    updateScene,
    resetFog,
    uploadAsset,
    showToast,
    logout,
  } = useVttStore();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addingScene, setAddingScene] = useState(false);
  const [newSceneName, setNewSceneName] = useState("");
  const [popoverPos, setPopoverPos] = useState<{ top: number; right: number }>({ top: 52, right: 12 });
  const mapInputRef = useRef<HTMLInputElement | null>(null);
  const settingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDm = me?.role === "dm";

  useEffect(() => {
    if (!settingsOpen || !settingsBtnRef.current) return;
    const rect = settingsBtnRef.current.getBoundingClientRect();
    setPopoverPos({
      top: rect.bottom + 8,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  }, [settingsOpen]);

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
    showToast("info", "Карта сцены обновлена");
  };

  const handleCreateScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSceneName.trim()) return;
    const created = await createScene(newSceneName.trim());
    setNewSceneName("");
    setAddingScene(false);
    if (created) await switchScene(created.id);
  };

  const downloadBackup = (kind: "db" | "zip") => {
    const pin = dmPin || window.prompt("Введите PIN ДМа:", "1234");
    if (!pin) return;
    const url = kind === "zip" ? `/api/backup/zip?pin=${encodeURIComponent(pin)}` : `/api/backup/db?pin=${encodeURIComponent(pin)}`;
    window.open(url, "_blank");
  };

  const onlineUsers = users.filter((u) => u.online);

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#101219]/95 px-3 backdrop-blur-md">
      {/* Left: Brand + Scene tabs */}
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
        <div className="flex shrink-0 items-center gap-2 pr-2 border-r border-white/10">
          <span className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-red-500"}`} />
          <span className="text-xs font-bold tracking-wide text-amber-300 uppercase">LAN VTT</span>
        </div>

        <div className="flex items-center gap-1">
          {scenes.map((s) => {
            const active = s.id === activeScene?.id;
            return (
              <div key={s.id} className="flex items-center">
                <button
                  type="button"
                  disabled={!isDm}
                  onClick={() => isDm && void switchScene(s.id)}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition ${
                    active
                      ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40"
                      : "text-slate-300 hover:bg-white/5 hover:text-white disabled:opacity-60"
                  }`}
                >
                  <MapIcon className="h-3 w-3 opacity-70" />
                  {s.name}
                </button>
                {isDm && users.some((u) => u.role === "player" && u.online) && (
                  <select
                    value=""
                    onChange={(e) => {
                      if (e.target.value) void switchScene(s.id, [e.target.value]);
                    }}
                    className="ml-0.5 w-5 rounded bg-transparent text-[10px] text-slate-500 hover:text-amber-300 cursor-pointer"
                    title="Перенести отдельного игрока на эту сцену"
                  >
                    <option value="">↳</option>
                    {users
                      .filter((u) => u.role === "player")
                      .map((u) => (
                        <option key={u.id} value={u.id} className="bg-slate-900 text-slate-100">
                          {u.name}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            );
          })}

          {isDm && !addingScene && (
            <button
              type="button"
              onClick={() => setAddingScene(true)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/15 text-slate-400 hover:border-amber-400/50 hover:text-amber-300 transition"
              title="Новая сцена"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}

          {isDm && addingScene && (
            <form onSubmit={handleCreateScene} className="flex items-center gap-1">
              <input
                autoFocus
                type="text"
                value={newSceneName}
                onChange={(e) => setNewSceneName(e.target.value)}
                onBlur={() => !newSceneName.trim() && setAddingScene(false)}
                placeholder="Название сцены..."
                className="w-36 rounded-lg border border-amber-400/40 bg-slate-950 px-2 py-1 text-xs text-slate-100 focus:outline-none"
              />
              <button type="submit" className="rounded-lg bg-amber-500 px-2 py-1 text-[11px] font-semibold text-slate-950">
                OK
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Right: Online avatars + DM utilities + panel toggle */}
      <div className="flex shrink-0 items-center gap-2">
        <div className="hidden md:flex items-center -space-x-1.5 pr-1">
          {onlineUsers.map((u) => (
            <div
              key={u.id}
              title={`${u.name} (${u.role === "dm" ? "ДМ" : "Игрок"})`}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#101219] text-[10px] font-bold text-white shadow"
              style={{ backgroundColor: u.color }}
            >
              {u.name.slice(0, 1).toUpperCase()}
            </div>
          ))}
        </div>

        {isDm && (
          <>
            <input
              ref={mapInputRef}
              type="file"
              accept="image/*,video/webm,video/mp4"
              className="hidden"
              onChange={handleUploadMap}
            />
            <button
              type="button"
              onClick={() => setPresetsOpen(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200 hover:bg-amber-500/20 transition"
              title="Галерея готовых локаций"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Локации
            </button>
            <button
              type="button"
              onClick={() => mapInputRef.current?.click()}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 transition"
              title="Загрузить фон карты (IMG / WebM / MP4)"
            >
              <Upload className="h-3.5 w-3.5 text-amber-300" />
              Карта
            </button>

            <div className="relative">
              <button
                ref={settingsBtnRef}
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                  settingsOpen
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Сцена</span>
              </button>

              {settingsOpen &&
                activeScene &&
                createPortal(
                  <>
                    <div
                      className="fixed inset-0 z-[85]"
                      onClick={() => setSettingsOpen(false)}
                    />
                    <div
                      style={{ top: popoverPos.top, right: popoverPos.right }}
                      className="vtt-pop fixed z-[90] w-72 rounded-2xl border border-white/15 bg-[#12141d] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.8)] space-y-3"
                    >
                      <div className="text-xs font-bold text-amber-200 truncate">
                        Настройки: {activeScene.name}
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                          <span>Туман войны</span>
                          <input
                            type="checkbox"
                            checked={activeScene.fogEnabled}
                            onChange={(e) => void updateScene({ id: activeScene.id, fogEnabled: e.target.checked })}
                            className="accent-amber-500"
                          />
                        </label>
                        <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                          <span>Стены и зрение</span>
                          <input
                            type="checkbox"
                            checked={activeScene.lightingEnabled}
                            onChange={(e) => void updateScene({ id: activeScene.id, lightingEnabled: e.target.checked })}
                            className="accent-amber-500"
                          />
                        </label>
                        <label className="flex items-center justify-between text-slate-200 cursor-pointer">
                          <span>Общий свет</span>
                          <input
                            type="checkbox"
                            checked={activeScene.globalLight}
                            onChange={(e) => void updateScene({ id: activeScene.id, globalLight: e.target.checked })}
                            className="accent-amber-500"
                          />
                        </label>
                      </div>

                      <div className="space-y-2 border-t border-white/10 pt-2.5 text-[11px]">
                        <select
                          value={activeScene.weather}
                          onChange={(e) =>
                            void updateScene({ id: activeScene.id, weather: e.target.value as typeof activeScene.weather })
                          }
                          className="w-full rounded-lg border border-white/10 bg-[#0b0d14] px-2.5 py-1.5 text-xs text-slate-100"
                        >
                          <option value="none">Погода: нет</option>
                          <option value="rain">Погода: Дождь</option>
                          <option value="snow">Погода: Снег</option>
                          <option value="fog">Погода: Дымка</option>
                          <option value="embers">Погода: Угли / искры</option>
                        </select>

                        <div>
                          <div className="flex justify-between text-slate-400 mb-0.5">
                            <span>Размер клетки</span>
                            <span className="font-mono text-slate-200">{activeScene.gridSize} px</span>
                          </div>
                          <input
                            type="range"
                            min={30}
                            max={160}
                            value={activeScene.gridSize}
                            onChange={(e) => void updateScene({ id: activeScene.id, gridSize: Number(e.target.value) })}
                            className="w-full"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-slate-400 mb-0.5">
                            <span>Прозрачность сетки</span>
                            <span className="font-mono text-slate-200">{Math.round(activeScene.gridOpacity * 100)}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round(activeScene.gridOpacity * 100)}
                            onChange={(e) => void updateScene({ id: activeScene.id, gridOpacity: Number(e.target.value) / 100 })}
                            className="w-full"
                          />
                        </div>

                        {activeScene.fogEnabled && (
                          <button
                            type="button"
                            onClick={() => void resetFog()}
                            className="w-full rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
                          >
                            Сбросить ручной туман
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
                        <button
                          type="button"
                          onClick={() => downloadBackup("db")}
                          className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
                        >
                          <Database className="h-3.5 w-3.5" />
                          SQLite
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadBackup("zip")}
                          className="flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-white/5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          ZIP
                        </button>
                      </div>
                    </div>
                  </>,
                  document.body
                )}
            </div>

            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition"
              title="Пригласить друзей (QR и LAN-ссылки)"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">QR</span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setRightPanelOpen(!rightPanelOpen)}
          className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
          title={rightPanelOpen ? "Скрыть панель" : "Показать панель"}
        >
          {rightPanelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={logout}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-300 transition"
          title="Выйти"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <MapPresetsModal open={presetsOpen} onClose={() => setPresetsOpen(false)} />
    </header>
  );
}
