import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Archive,
  Database,
  Eye,
  EyeOff,
  LogOut,
  Map as MapIcon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  QrCode,
  RefreshCw,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { useVttStore } from "../store";
import { isEffectiveDm } from "../lib/tactical";
import { InviteModal } from "./InviteModal";
import { MapPresetsModal } from "./MapPresetsModal";

export function TopBar() {
  const {
    me,
    users,
    scenes,
    activeScene,
    connected,
    connectionStatus,
    dmPin,
    rightPanelOpen,
    viewAsPlayer,
    demoMode,
    setRightPanelOpen,
    setViewAsPlayer,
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

  const realDm = me?.role === "dm";
  const isDm = isEffectiveDm(me, viewAsPlayer);
  const hasOnlineDm = users.some((u) => u.role === "dm" && u.online);

  useEffect(() => {
    if (!settingsOpen || !settingsBtnRef.current) return;
    const rect = settingsBtnRef.current.getBoundingClientRect();
    setPopoverPos({
      top: rect.bottom + 8,
      right: Math.max(12, window.innerWidth - rect.right),
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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
    const url =
      kind === "zip"
        ? `/api/backup/zip?pin=${encodeURIComponent(pin)}`
        : `/api/backup/db?pin=${encodeURIComponent(pin)}`;
    window.open(url, "_blank");
  };

  const onlineUsers = users.filter((u) => u.online);

  return (
    <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#a88955]/50 bg-gradient-to-b from-[#231d24] to-[#16131c] px-3">
      {/* Left: Brand + Connection + Scene tabs */}
      <div className="flex min-w-0 items-center gap-2 overflow-x-auto">
        <div className="flex shrink-0 items-center gap-2 pr-2 border-r border-[#695037]">
          {connectionStatus === "reconnecting" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#ffdf8d]" />
          ) : (
            <span
              className={`h-2 w-2 rounded-full ${
                connected
                  ? "bg-[#6bd597]"
                  : "bg-[#e44451]"
              }`}
            />
          )}
          <span className="vtt-serif text-sm font-normal tracking-wide text-[#e6c48b]">LAN VTT</span>
          {!isDm && !hasOnlineDm && (
            <span className="hidden lg:inline rounded border border-[#2a6b4d] bg-[#132920] px-1.5 py-0.5 text-[11px] font-medium text-[#6bd597]">
              Без мастера · автономно
            </span>
          )}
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
                  title={s.name}
                  className={`flex max-w-[170px] items-center gap-1.5 border-b-2 px-2.5 py-1 text-[13px] font-medium whitespace-nowrap transition ${
                    active
                      ? "border-[#e6c48b] bg-[#936527]/20 text-[#ffdf8d]"
                      : "border-transparent text-[#dccbdc] hover:text-[#f8eaca] disabled:opacity-80"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5 shrink-0 opacity-75" />
                  <span className="vtt-serif truncate">{s.name}</span>
                </button>
                {isDm && !demoMode && users.some((u) => u.role === "player" && u.online) && (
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

          {isDm && !demoMode && !addingScene && (
            <button
              type="button"
              onClick={() => setAddingScene(true)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-dashed border-[#a88955]/40 text-[#b5a795] hover:border-[#ffdf8d] hover:text-[#ffdf8d] transition-colors"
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
                className="w-36 rounded-md border border-[#a88955]/50 bg-[#141218] px-2 py-1 text-xs text-[#f8eaca] focus:border-[#ffdf8d] focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md border border-[#d6b77f] bg-[#452a18] px-2 py-1 text-xs font-medium text-[#ffdf8d] hover:brightness-115"
              >
                OK
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Right: Player preview toggle + Online avatars + DM utilities + panel toggle */}
      <div className="flex shrink-0 items-center gap-1.5">
        {realDm && (
          <button
            type="button"
            onClick={() => setViewAsPlayer(!viewAsPlayer)}
            aria-pressed={viewAsPlayer}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              viewAsPlayer
                ? "border-[#7eb8d6]/70 bg-[#1b2733] text-[#dce6f2]"
                : "border-[#a88955]/30 bg-[#16141a] text-[#dcd2c0] hover:border-[#a88955]/60 hover:text-[#ffdf8d]"
            }`}
            title="Переключить предпросмотр глазами игрока"
          >
            {viewAsPlayer ? <Eye className="h-3.5 w-3.5 text-[#7eb8d6]" /> : <EyeOff className="h-3.5 w-3.5 text-[#b5a795]" />}
            <span className="hidden md:inline">
              {viewAsPlayer ? "Глазами игрока (вкл.)" : "Глазами игрока"}
            </span>
          </button>
        )}

        <div className="hidden xl:flex items-center -space-x-1.5 pr-1">
          {onlineUsers.map((u) => (
            <div
              key={u.id}
              title={`${u.name} (${u.role === "dm" ? "ДМ" : "Игрок"})`}
              className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#131217] text-[11px] font-semibold text-white shadow"
              style={{ backgroundColor: u.color }}
            >
              {u.name.slice(0, 1).toUpperCase()}
            </div>
          ))}
        </div>

        {isDm && !demoMode && (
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
              className="hidden sm:flex items-center gap-1.5 rounded-md border border-[#a88955]/35 bg-[#1a1715] px-2.5 py-1.5 text-xs font-medium text-[#e6c48b] hover:border-[#ffdf8d] hover:text-[#ffdf8d] transition-colors"
              title="Галерея готовых локаций"
            >
              <MapIcon className="h-3.5 w-3.5" />
              Локации
            </button>
            <button
              type="button"
              onClick={() => mapInputRef.current?.click()}
              className="hidden sm:flex items-center gap-1.5 rounded-md border border-[#a88955]/30 bg-[#16141a] px-2.5 py-1.5 text-xs font-medium text-[#f8eaca] hover:border-[#a88955]/70 hover:text-[#ffdf8d] transition-colors"
              title="Загрузить фон карты (IMG / WebM / MP4)"
            >
              <Upload className="h-3.5 w-3.5 text-[#d6b77f]" />
              Карта
            </button>

            <div className="relative">
              <button
                ref={settingsBtnRef}
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  settingsOpen
                    ? "border-[#ffdf8d] bg-[#2c2317] text-[#ffdf8d]"
                    : "border-[#a88955]/30 bg-[#16141a] text-[#f8eaca] hover:border-[#a88955]/70 hover:text-[#ffdf8d]"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-[#d6b77f]" />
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
                      role="dialog"
                      aria-label={`Настройки: ${activeScene.name}`}
                      style={{ top: popoverPos.top, right: popoverPos.right }}
                      className="vtt-metal vtt-pop fixed z-[90] w-72 rounded-md p-4 space-y-3"
                    >
                      <div className="vtt-serif text-sm font-normal text-[#ffdf8d] truncate">
                        Настройки: {activeScene.name}
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <label className="flex items-center justify-between text-[#f8eaca] cursor-pointer">
                          <span>Туман войны</span>
                          <input
                            type="checkbox"
                            checked={activeScene.fogEnabled}
                            onChange={(e) => void updateScene({ id: activeScene.id, fogEnabled: e.target.checked })}
                            className="accent-[#e6c48b]"
                          />
                        </label>
                        <label className="flex items-center justify-between text-[#f8eaca] cursor-pointer">
                          <span>Стены и зрение</span>
                          <input
                            type="checkbox"
                            checked={activeScene.lightingEnabled}
                            onChange={(e) => void updateScene({ id: activeScene.id, lightingEnabled: e.target.checked })}
                            className="accent-[#e6c48b]"
                          />
                        </label>
                        <label className="flex items-center justify-between text-[#f8eaca] cursor-pointer">
                          <span>Общий свет</span>
                          <input
                            type="checkbox"
                            checked={activeScene.globalLight}
                            onChange={(e) => void updateScene({ id: activeScene.id, globalLight: e.target.checked })}
                            className="accent-[#e6c48b]"
                          />
                        </label>
                      </div>

                      <div className="space-y-2 border-t border-white/10 pt-2.5 text-xs">
                        <select
                          value={activeScene.weather}
                          onChange={(e) =>
                            void updateScene({ id: activeScene.id, weather: e.target.value as typeof activeScene.weather })
                          }
                          className="w-full rounded-md border border-[#a88955]/35 bg-[#131117] px-2.5 py-1.5 text-xs text-[#f8eaca] focus:border-[#d6b77f] focus:outline-none"
                        >
                          <option value="none">Погода: нет</option>
                          <option value="rain">Погода: Дождь</option>
                          <option value="snow">Погода: Снег</option>
                          <option value="fog">Погода: Дымка</option>
                          <option value="embers">Погода: Угли / искры</option>
                        </select>

                        <div>
                          <div className="flex justify-between text-[#b5a795] mb-0.5">
                            <span>Размер клетки</span>
                            <span className="font-mono tabular-nums text-[#f8eaca]">{activeScene.gridSize} px</span>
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
                          <div className="flex justify-between text-[#b5a795] mb-0.5">
                            <span>Прозрачность сетки</span>
                            <span className="font-mono tabular-nums text-[#f8eaca]">{Math.round(activeScene.gridOpacity * 100)}%</span>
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
                            className="w-full rounded-md border border-[#a88955]/30 bg-[#141218] py-1.5 text-xs text-[#f8eaca] hover:border-[#d6b77f]"
                          >
                            Сбросить ручной туман
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
                        <button
                          type="button"
                          onClick={() => downloadBackup("db")}
                          className="flex items-center justify-center gap-1 rounded-md border border-[#a88955]/30 bg-[#141218] py-1.5 text-xs text-[#f8eaca] hover:border-[#d6b77f]"
                        >
                          <Database className="h-3.5 w-3.5 text-[#d6b77f]" />
                          SQLite
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadBackup("zip")}
                          className="flex items-center justify-center gap-1 rounded-md border border-[#a88955]/30 bg-[#141218] py-1.5 text-xs text-[#f8eaca] hover:border-[#d6b77f]"
                        >
                          <Archive className="h-3.5 w-3.5 text-[#d6b77f]" />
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
              className="flex items-center gap-1.5 rounded-md border border-[#a88955]/45 bg-[#201b16] px-2.5 py-1.5 text-xs font-medium text-[#e6c48b] hover:border-[#ffdf8d] hover:text-[#ffdf8d] transition-colors"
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
          className="flex items-center gap-1 rounded-md border border-[#a88955]/30 bg-[#16141a] px-2.5 py-1.5 text-xs text-[#dcd2c0] hover:border-[#a88955]/70 hover:text-[#ffdf8d] transition-colors"
          title={rightPanelOpen ? "Скрыть боковую панель" : "Показать боковую панель"}
          aria-label={rightPanelOpen ? "Скрыть боковую панель" : "Показать боковую панель"}
        >
          {rightPanelOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
          <span className="hidden xl:inline">{rightPanelOpen ? "Скрыть" : "Панель"}</span>
        </button>

        <button
          type="button"
          onClick={logout}
          className="rounded-md p-1.5 text-[#b5a795] hover:bg-white/10 hover:text-[#f28c96] transition-colors"
          title={demoMode ? "Выйти из демо" : "Выйти"}
          aria-label={demoMode ? "Выйти из демо" : "Выйти"}
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>

      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <MapPresetsModal open={presetsOpen} onClose={() => setPresetsOpen(false)} />
    </header>
  );
}
