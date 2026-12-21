import { useRef, useState } from "react";
import { BookMarked, Eye, EyeOff, FileText, FileUp, Package, Plus, ScrollText, Search, Send, Trash2 } from "lucide-react";
import { CompendiumEntrySchema, type CompendiumKind, type JournalEntry, type JournalKind } from "@vtt/shared";
import { useVttStore } from "../store";
import { isEffectiveDm } from "../lib/tactical";

export function WorldPanel() {
  const {
    me,
    viewAsPlayer,
    actors,
    journal,
    compendium,
    upsertJournal,
    deleteJournal,
    showHandout,
    takeLoot,
    importCompendium,
    addCompendiumToCampaign,
    setShownHandout,
    showToast,
  } = useVttStore();

  const [sub, setSub] = useState<"journal" | "srd">("journal");
  const [search, setSearch] = useState("");
  const [srdFilter, setSrdFilter] = useState<"all" | CompendiumKind>("all");
  const [targetActorId, setTargetActorId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newKind, setNewKind] = useState<JournalKind>("handout");
  const [newBody, setNewBody] = useState("");
  const importRef = useRef<HTMLInputElement | null>(null);
  const isDm = isEffectiveDm(me, viewAsPlayer);
  const visibleJournal = isDm ? journal : journal.filter((j) => j.sharedWithPlayers);

  const editableActors = actors.filter((a) => !a.isTemplate && (isDm || a.ownerUserId === me?.id));
  const activeTargetId = targetActorId || editableActors[0]?.id || "";

  const handleCreateJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await upsertJournal({
      kind: newKind,
      title: newTitle.trim(),
      content: newBody.trim(),
      sharedWithPlayers: newKind === "loot",
      items: newKind === "loot" ? [{ id: `it_${Date.now()}`, name: "Зелье лечения", quantity: 1, weight: 0.5, notes: "2d4+2 HP" }] : [],
      coins: newKind === "loot" ? { cp: 0, sp: 0, ep: 0, gp: 10, pp: 0 } : { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    });
    setNewTitle("");
    setNewBody("");
  };

  const handleImportSrd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text()) as unknown;
      const arr = Array.isArray(raw) ? raw : [];
      const valid = arr
        .map((item) => CompendiumEntrySchema.safeParse({ id: `imp_${Math.random()}`, ...(item as object) }))
        .filter((r) => r.success)
        .map((r) => r.data);
      if (valid.length === 0) {
        showToast("error", "Не найдено корректных записей SRD в JSON");
        return;
      }
      await importCompendium(valid);
    } catch {
      showToast("error", "Ошибка чтения JSON");
    }
  };

  const filteredSrd = compendium.filter((e) => {
    if (srdFilter !== "all" && e.kind !== srdFilter) return false;
    if (search.trim() && !e.name.toLowerCase().includes(search.toLowerCase()) && !e.subtitle.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  const renderJournalCard = (j: JournalEntry) => {
    const hasCoins = j.coins.gp > 0 || j.coins.sp > 0 || j.coins.cp > 0 || j.coins.pp > 0;
    const KindIcon = j.kind === "loot" ? Package : j.kind === "handout" ? ScrollText : FileText;
    return (
      <div key={j.id} className="rounded-lg border border-[#a88955]/25 bg-[#16141a] p-2.5 space-y-1.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => setShownHandout(j)}
            className="flex items-center gap-1.5 text-left font-medium text-[#f8eaca] hover:text-[#ffdf8d] truncate flex-1 transition-colors"
          >
            <KindIcon className="h-3.5 w-3.5 shrink-0 text-[#a88955]" />
            <span className="truncate">{j.title}</span>
          </button>
          {isDm && (
            <div className="flex shrink-0 gap-0.5">
              <button
                type="button"
                onClick={() => showHandout(j.id)}
                className="rounded p-1 text-amber-400 hover:bg-amber-500/15"
                title="Показать раздатку всем"
              >
                <Send className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  void upsertJournal({
                    id: j.id,
                    kind: j.kind,
                    title: j.title,
                    content: j.content,
                    sharedWithPlayers: !j.sharedWithPlayers,
                  })
                }
                className="rounded p-1 text-slate-400 hover:bg-slate-800"
                title="Видимость для игроков"
              >
                {j.sharedWithPlayers ? <Eye className="h-3 w-3 text-emerald-400" /> : <EyeOff className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => void deleteJournal(j.id)}
                className="rounded p-1 text-slate-500 hover:text-red-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {j.content && <div className="text-[11px] text-slate-400 line-clamp-2">{j.content}</div>}

        {j.kind === "loot" && (j.items.length > 0 || hasCoins) && (
          <div className="space-y-1 border-t border-slate-800 pt-1.5">
            {hasCoins && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-amber-300 font-mono">
                  {[
                    j.coins.pp ? `${j.coins.pp} ПМ` : "",
                    j.coins.gp ? `${j.coins.gp} ЗМ` : "",
                    j.coins.sp ? `${j.coins.sp} СМ` : "",
                    j.coins.cp ? `${j.coins.cp} ММ` : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </span>
                {activeTargetId && (
                  <button
                    type="button"
                    onClick={() => void takeLoot(j.id, activeTargetId, undefined, true)}
                    className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200 hover:bg-amber-500/30"
                  >
                    Забрать
                  </button>
                )}
              </div>
            )}
            {j.items.map((it) => (
              <div key={it.id} className="flex items-center justify-between gap-1 text-[11px]">
                <span className="truncate text-slate-200">
                  {it.name} {it.quantity > 1 ? `×${it.quantity}` : ""}
                </span>
                {activeTargetId && (
                  <button
                    type="button"
                    onClick={() => void takeLoot(j.id, activeTargetId, it.id, false)}
                    className="shrink-0 rounded bg-slate-800 border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-amber-500"
                  >
                    Взять
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-2 border-b border-slate-800 bg-slate-950/50 p-1.5 gap-1">
        <button
          type="button"
          onClick={() => setSub("journal")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-medium ${
            sub === "journal" ? "bg-slate-800 text-amber-300" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <ScrollText className="h-3 w-3" />
          Журнал / Лут
        </button>
        <button
          type="button"
          onClick={() => setSub("srd")}
          className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-medium ${
            sub === "srd" ? "bg-slate-800 text-amber-300" : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <BookMarked className="h-3 w-3" />
          SRD 5.1
        </button>
      </div>

      {editableActors.length > 0 && (
        <div className="border-b border-slate-800 px-3 py-1.5 flex items-center gap-1.5 text-[10px] text-slate-400">
          <Package className="h-3 w-3 shrink-0" />
          <span>В лист:</span>
          <select
            value={activeTargetId}
            onChange={(e) => setTargetActorId(e.target.value)}
            className="flex-1 min-w-0 rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[11px] text-slate-200"
          >
            {editableActors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {sub === "journal" ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {isDm && (
            <form onSubmit={handleCreateJournal} className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
              <div className="flex gap-1">
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as JournalKind)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1 text-[11px] text-slate-200"
                >
                  <option value="handout">Раздатка</option>
                  <option value="loot">Сундук</option>
                  <option value="note">Заметка</option>
                </select>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Заголовок..."
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-100"
                />
              </div>
              <textarea
                rows={2}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Текст заметки или описание..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
              />
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-amber-500 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Plus className="h-3.5 w-3.5" />
                Создать
              </button>
            </form>
          )}

          {visibleJournal.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
              Записей пока нет.
            </div>
          ) : (
            visibleJournal.map(renderJournalCard)
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col min-h-0">
          <div className="border-b border-slate-800 p-2.5 space-y-1.5">
            <div className="relative">
              <Search className="absolute left-2 top-1.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по SRD..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-7 pr-2 py-1 text-xs text-slate-100"
              />
            </div>
            <div className="flex gap-1">
              {(["all", "monster", "spell", "item"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSrdFilter(k)}
                  className={`flex-1 rounded py-0.5 text-[10px] border ${
                    srdFilter === k
                      ? "border-amber-500/50 bg-amber-500/20 text-amber-200"
                      : "border-slate-800 bg-slate-950 text-slate-400"
                  }`}
                >
                  {k === "all" ? "Всё" : k === "monster" ? "Монст." : k === "spell" ? "Закл." : "Предм."}
                </button>
              ))}
            </div>
            {isDm && (
              <>
                <input ref={importRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportSrd} />
                <button
                  type="button"
                  onClick={() => importRef.current?.click()}
                  className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-700 py-1 text-[10px] text-slate-300 hover:border-amber-500"
                >
                  <FileUp className="h-3 w-3" />
                  Импорт JSON-пака SRD
                </button>
              </>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {filteredSrd.map((e) => (
              <div key={e.id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-2 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-100 truncate">{e.name}</div>
                  <div className="text-[10px] text-slate-400 truncate">{e.subtitle}</div>
                </div>
                {(e.kind !== "monster" || isDm) && (
                  <button
                    type="button"
                    onClick={() => void addCompendiumToCampaign(e.id, activeTargetId || undefined)}
                    className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-amber-300 hover:bg-slate-700"
                  >
                    {e.kind === "monster" ? "+ Шаблон" : "+ В лист"}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
