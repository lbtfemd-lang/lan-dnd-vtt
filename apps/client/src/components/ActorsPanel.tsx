import { useRef } from "react";
import { Copy, FileDown, FileUp, MapPin, Plus, Shield, Skull, Trash2, User } from "lucide-react";
import { ActorKindSchema, ActorStatsSchema, type Actor } from "@vtt/shared";
import { useVttStore } from "../store";
import { isEffectiveDm } from "../lib/tactical";

export function ActorsPanel() {
  const {
    me,
    viewAsPlayer,
    actors,
    activeScene,
    createActor,
    duplicateActor,
    deleteActor,
    spawnActorToken,
    setOpenActorId,
    showToast,
  } = useVttStore();

  const importRef = useRef<HTMLInputElement | null>(null);
  const isDm = isEffectiveDm(me, viewAsPlayer);
  const visibleActors = isDm ? actors : actors.filter((a) => a.visibility !== "hidden");

  const pcs = visibleActors.filter((a) => a.kind === "pc" && !a.isTemplate);
  const npcs = visibleActors.filter((a) => a.kind !== "pc" && !a.isTemplate);
  const templates = isDm ? visibleActors.filter((a) => a.isTemplate) : [];

  const handleCreate = async (kind: "pc" | "monster", isTemplate = false) => {
    const name = kind === "pc" ? "Новый герой" : isTemplate ? "Шаблон монстра" : "Новый NPC";
    const created = await createActor({ name, kind, isTemplate });
    if (created) setOpenActorId(created.id);
  };

  const handleSpawn = async (actor: Actor) => {
    if (!activeScene) return;
    await spawnActorToken(actor.id, activeScene.width / 2, activeScene.height / 2, false);
  };

  const handleExport = (actor: Actor) => {
    const payload = {
      name: actor.name,
      kind: actor.kind,
      isTemplate: actor.isTemplate,
      stats: actor.stats,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${actor.name.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text()) as Record<string, unknown>;
      const name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : "Импорт";
      const kindParsed = ActorKindSchema.safeParse(raw.kind);
      const kind = kindParsed.success ? kindParsed.data : "pc";
      const stats = ActorStatsSchema.parse(raw.stats ?? {});
      const isTemplate = Boolean(raw.isTemplate);
      const created = await createActor({ name, kind, isTemplate, stats });
      if (created) {
        setOpenActorId(created.id);
        showToast("info", `Импортирован лист: ${created.name}`);
      }
    } catch {
      showToast("error", "Не удалось прочитать JSON листа");
    }
  };

  const renderGroup = (title: string, list: Actor[], icon: React.ReactNode) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#b5a795]">
          {icon}
          {title} ({list.length})
        </div>
        <div className="space-y-1.5">
          {list.map((a) => (
            <div
              key={a.id}
              onClick={() => setOpenActorId(a.id)}
              className="rounded-lg border border-[#a88955]/25 bg-[#16141a] p-2.5 cursor-pointer hover:border-[#d6b77f]/60 transition-colors space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-100 truncate">{a.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {a.stats.subtitle || "—"} • КД {a.stats.ac} • HP {a.stats.hp.current}/{a.stats.hp.max}
                  </div>
                </div>
              </div>
              <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                {isDm && (
                  <button
                    type="button"
                    onClick={() => void handleSpawn(a)}
                    className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-700"
                    title="Выставить токен на текущую карту"
                  >
                    <MapPin className="h-3 w-3" />
                    На карту
                  </button>
                )}
                {isDm && (
                  <button
                    type="button"
                    onClick={() => void duplicateActor(a.id)}
                    className="rounded-md border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
                    title="Дублировать"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleExport(a)}
                  className="rounded-md border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"
                  title="Экспорт JSON"
                >
                  <FileDown className="h-3 w-3" />
                </button>
                {(isDm || a.ownerUserId === me?.id) && (
                  <button
                    type="button"
                    onClick={() => void deleteActor(a.id)}
                    className="ml-auto rounded-md border border-red-500/30 bg-red-500/10 p-1 text-red-300 hover:bg-red-500/20"
                    title="Удалить лист"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-800 p-3 space-y-1.5">
        <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImport} />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void handleCreate("pc", false)}
            className="flex items-center justify-center gap-1 rounded-lg bg-amber-500 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Герой
          </button>
          {isDm ? (
            <button
              type="button"
              onClick={() => void handleCreate("monster", true)}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Шаблон
            </button>
          ) : (
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
            >
              <FileUp className="h-3.5 w-3.5" />
              Импорт
            </button>
          )}
        </div>
        {isDm && (
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-700 py-1 text-[11px] text-slate-300 hover:border-amber-500 hover:text-amber-300"
          >
            <FileUp className="h-3 w-3" />
            Импорт листа из JSON
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {actors.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            Листов пока нет. Создай героя или импортируй JSON.
          </div>
        )}
        {renderGroup("Персонажи", pcs, <User className="h-3 w-3" />)}
        {renderGroup("NPC и монстры", npcs, <Shield className="h-3 w-3" />)}
        {renderGroup("Шаблоны", templates, <Skull className="h-3 w-3" />)}
      </div>
    </div>
  );
}
