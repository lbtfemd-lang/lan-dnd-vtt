import { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Axe,
  Backpack,
  Crosshair,
  Crown,
  Flame,
  FlaskConical,
  Gem,
  Hammer,
  KeyRound,
  Link2,
  Minus,
  Plus,
  ScrollText,
  Shield,
  ShieldCheck,
  Sparkles,
  Sword,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import type { Actor, ActorItem, ActorStats, ItemCategory } from "@vtt/shared";
import { useVttStore } from "../store";

const CATEGORY_META: Record<
  ItemCategory,
  { label: string; icon: typeof Sword; badge: string; accent: string }
> = {
  weapon: {
    label: "Оружие",
    icon: Sword,
    badge: "bg-red-500/15 text-red-300 border-red-500/30",
    accent: "border-l-red-500/70",
  },
  armor: {
    label: "Доспех",
    icon: Shield,
    badge: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    accent: "border-l-sky-500/70",
  },
  potion: {
    label: "Зелье",
    icon: FlaskConical,
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    accent: "border-l-emerald-500/70",
  },
  magic: {
    label: "Магия",
    icon: Sparkles,
    badge: "bg-[#222834] text-[#9ec0d9] border-[#6984a1]/40",
    accent: "border-l-[#7eb8d6]/75",
  },
  gear: {
    label: "Снаряжение",
    icon: Backpack,
    badge: "bg-amber-500/10 text-amber-200 border-amber-500/25",
    accent: "border-l-amber-500/50",
  },
};

function getItemVisual(item: ActorItem): {
  icon: typeof Sword;
  badge: string;
  accent: string;
  isPotion: boolean;
} {
  const n = item.name.toLowerCase();
  const isPotion = item.category === "potion" || /зелье|эликсир|настой|флакон/.test(n);
  if (isPotion) {
    return {
      icon: FlaskConical,
      badge: "bg-rose-500/15 text-rose-300 border-rose-500/35",
      accent: "border-l-rose-500/80",
      isPotion: true,
    };
  }
  if (/факел|фонарь|свеч|ламп|огон/.test(n)) {
    return {
      icon: Flame,
      badge: "bg-orange-500/15 text-orange-300 border-orange-500/35",
      accent: "border-l-orange-500/80",
      isPotion: false,
    };
  }
  if (/вер[её]вк|цепь|крюк/.test(n)) {
    return {
      icon: Link2,
      badge: "bg-amber-600/15 text-amber-300 border-amber-500/35",
      accent: "border-l-amber-600/80",
      isPotion: false,
    };
  }
  if (/рацион|еда|па[её]к|фляг|сыр|мяс|хлеб|вино|эль/.test(n)) {
    return {
      icon: UtensilsCrossed,
      badge: "bg-lime-500/15 text-lime-300 border-lime-500/35",
      accent: "border-l-lime-500/75",
      isPotion: false,
    };
  }
  if (/кольц|амулет|медальон|ожерел|кристалл|жемчуг|рубин|амул/.test(n)) {
    return {
      icon: Gem,
      badge: "bg-[#25211a] text-[#e6c48b] border-[#a88955]/40",
      accent: "border-l-[#d6b77f]/80",
      isPotion: false,
    };
  }
  if (/инструмент|отмыч|ключ|замок/.test(n)) {
    return {
      icon: KeyRound,
      badge: "bg-yellow-500/15 text-yellow-300 border-yellow-500/35",
      accent: "border-l-yellow-500/75",
      isPotion: false,
    };
  }
  if (/щит|баклер/.test(n)) {
    return {
      icon: Shield,
      badge: "bg-sky-500/15 text-sky-300 border-sky-500/35",
      accent: "border-l-sky-500/80",
      isPotion: false,
    };
  }
  if (/доспех|кольчуг|лат|кирас|кожан|шлем|плащ/.test(n)) {
    return {
      icon: ShieldCheck,
      badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/35",
      accent: "border-l-cyan-500/80",
      isPotion: false,
    };
  }
  if (/топор|секир|алебард/.test(n)) {
    return {
      icon: Axe,
      badge: "bg-red-500/15 text-red-300 border-red-500/35",
      accent: "border-l-red-500/80",
      isPotion: false,
    };
  }
  if (/молот|булав|палиц|кистен/.test(n)) {
    return {
      icon: Hammer,
      badge: "bg-stone-400/15 text-stone-200 border-stone-400/35",
      accent: "border-l-stone-400/80",
      isPotion: false,
    };
  }
  if (/лук|арбалет|стрел|дротик|пращ/.test(n)) {
    return {
      icon: Crosshair,
      badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
      accent: "border-l-emerald-500/80",
      isPotion: false,
    };
  }
  if (/меч|клинок|рапир|сабл|кинжал|скимитар|копь|посох/.test(n)) {
    return {
      icon: Sword,
      badge: "bg-red-500/15 text-red-300 border-red-500/35",
      accent: "border-l-red-500/80",
      isPotion: false,
    };
  }
  if (/книг|свиток|гримуар|карт|записк|журнал/.test(n)) {
    return {
      icon: ScrollText,
      badge: "bg-amber-400/15 text-amber-200 border-amber-400/35",
      accent: "border-l-amber-400/80",
      isPotion: false,
    };
  }
  if (/корон|диадем|золотой|реликв/.test(n)) {
    return {
      icon: Crown,
      badge: "bg-yellow-400/15 text-yellow-200 border-yellow-400/35",
      accent: "border-l-yellow-400/80",
      isPotion: false,
    };
  }
  const fallback = CATEGORY_META[item.category ?? "gear"];
  return { icon: fallback.icon, badge: fallback.badge, accent: fallback.accent, isPotion: false };
}

const QUICK_ITEMS: Omit<ActorItem, "id">[] = [
  { name: "Зелье лечения", quantity: 1, weight: 0.5, notes: "2d4+2 HP", category: "potion", equipped: false, attuned: false },
  { name: "Факел", quantity: 3, weight: 1, notes: "Свет 20/40 фт.", category: "gear", equipped: false, attuned: false },
  { name: "Верёвка (50 фт.)", quantity: 1, weight: 10, notes: "Пеньковая", category: "gear", equipped: false, attuned: false },
  { name: "Инструменты вора", quantity: 1, weight: 1, notes: "Взлом замков", category: "gear", equipped: false, attuned: false },
  { name: "Рационы", quantity: 5, weight: 2, notes: "Дневной паёк", category: "gear", equipped: false, attuned: false },
  { name: "Щит", quantity: 1, weight: 6, notes: "+2 к КД", category: "armor", equipped: false, attuned: false },
  { name: "Кольцо защиты", quantity: 1, weight: 0, notes: "+1 КД и спасбр.", category: "magic", equipped: false, attuned: true },
];

const COIN_META: { key: keyof ActorStats["coins"]; label: string; color: string }[] = [
  { key: "pp", label: "ПМ", color: "from-slate-200 to-slate-400 text-slate-950" },
  { key: "gp", label: "ЗМ", color: "from-amber-300 to-amber-600 text-slate-950" },
  { key: "ep", label: "ЭМ", color: "from-sky-200 to-sky-400 text-slate-950" },
  { key: "sp", label: "СМ", color: "from-zinc-300 to-zinc-500 text-slate-950" },
  { key: "cp", label: "ММ", color: "from-orange-400 to-orange-700 text-white" },
];

interface InventoryTabProps {
  actor: Actor;
  draftStats: ActorStats;
  canEdit: boolean;
  isDm: boolean;
  setDraftStats: (next: ActorStats) => void;
  commit: (next: ActorStats) => void;
  quickRoll: (formula: string, label: string) => void;
}

export function InventoryTab({
  actor,
  draftStats,
  canEdit,
  isDm,
  setDraftStats,
  commit,
  quickRoll,
}: InventoryTabProps) {
  const { actors, transferItem } = useVttStore();
  const [filter, setFilter] = useState<"all" | ItemCategory>("all");
  const [transferringId, setTransferringId] = useState<string | null>(null);

  const otherActors = actors.filter((a) => a.id !== actor.id && !a.isTemplate);

  const totalWeight = Number(
    draftStats.inventory.reduce((acc, it) => acc + it.weight * Math.max(0, it.quantity), 0).toFixed(1)
  );
  const carryCapacity = Math.max(15, draftStats.abilities.str * 15);
  const weightPct = Math.min(100, (totalWeight / carryCapacity) * 100);
  const overloaded = totalWeight > carryCapacity;

  const equippedItems = draftStats.inventory.filter((it) => it.equipped);
  const attunedCount = draftStats.inventory.filter((it) => it.attuned).length;

  const filtered =
    filter === "all"
      ? draftStats.inventory
      : draftStats.inventory.filter((it) => (it.category ?? "gear") === filter);

  const updateItem = (itemId: string, patch: Partial<ActorItem>) => {
    commit({
      ...draftStats,
      inventory: draftStats.inventory.map((x) => (x.id === itemId ? { ...x, ...patch } : x)),
    });
  };

  const addItem = (template: Omit<ActorItem, "id">) => {
    commit({
      ...draftStats,
      inventory: [...draftStats.inventory, { ...template, id: `it_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` }],
    });
  };

  const usePotion = (it: ActorItem) => {
    const match = it.notes.match(/(\d+d\d+(?:[+-]\d+)?)/i);
    if (match?.[1]) {
      quickRoll(match[1], `Выпивает ${it.name}`);
    } else {
      quickRoll("2d4+2", `Выпивает ${it.name}`);
    }
    if (canEdit && it.quantity > 0) {
      updateItem(it.id, { quantity: it.quantity - 1 });
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Overview: Equipped slots + Coins + Weight & Attunement */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Coin Pouch */}
        <div className="rounded-lg border border-[#a88955]/30 bg-[#17141a] p-3 space-y-2">
          <div className="text-xs font-medium text-[#e6c48b]">
            Кошель
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {COIN_META.map((c) => (
              <div key={c.key} className="flex flex-col items-center gap-1">
                <div
                  className={`flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br text-[10px] font-semibold shadow ${c.color}`}
                >
                  {c.label}
                </div>
                <input
                  type="number"
                  min={0}
                  disabled={!canEdit}
                  value={draftStats.coins[c.key]}
                  onChange={(e) =>
                    commit({
                      ...draftStats,
                      coins: {
                        ...draftStats.coins,
                        [c.key]: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                      },
                    })
                  }
                  className="w-full rounded-md border border-white/10 bg-black/40 py-0.5 text-center font-mono text-xs font-semibold tabular-nums text-[#f8eaca] focus:border-[#d6b77f] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Weight & Attunement */}
        <div className="rounded-lg border border-[#a88955]/25 bg-[#16141a] p-3 flex flex-col justify-between gap-2.5">
          <div>
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="text-[#b5a795] font-medium">Нагрузка</span>
              <span className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${overloaded ? "text-red-400" : "text-[#f8eaca]"}`}>
                {totalWeight} / {carryCapacity} фнт.
                {overloaded && <AlertTriangle className="h-3.5 w-3.5 text-[#e44451]" aria-label="Перегруз" />}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#100e13]">
              <div
                className={`h-full transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  overloaded ? "bg-[#e44451]" : weightPct > 66 ? "bg-[#d6b77f]" : "bg-[#6bd597]"
                }`}
                style={{ width: `${weightPct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-white/10 pt-2">
            <span className="text-xs text-[#b5a795] font-medium">Настройка (магия)</span>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <span
                  key={n}
                  className={`h-3.5 w-3.5 rotate-45 rounded-[3px] border transition-colors ${
                    attunedCount >= n
                      ? attunedCount > 3
                        ? "border-red-400 bg-red-500"
                        : "border-[#ffdf8d] bg-[#e6c48b]"
                      : "border-[#4b3e33] bg-[#131117]"
                  }`}
                />
              ))}
              <span className={`ml-1 font-mono text-xs font-semibold tabular-nums ${attunedCount > 3 ? "text-red-400" : "text-[#e6c48b]"}`}>
                {attunedCount}/3
              </span>
            </div>
          </div>
        </div>

        {/* Equipped quick showcase */}
        <div className="rounded-lg border border-[#a88955]/25 bg-[#16141a] p-3 space-y-1.5">
          <div className="text-xs font-medium text-[#6bd597]">
            Надето ({equippedItems.length})
          </div>
          {equippedItems.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-2">Ничего не экипировано.</div>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-16 overflow-y-auto">
              {equippedItems.map((it) => {
                const vis = getItemVisual(it);
                const Icon = vis.icon;
                return (
                  <span
                    key={it.id}
                    className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium ${vis.badge}`}
                  >
                    <Icon className="h-3 w-3" />
                    {it.name}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Quick add chips */}
      {canEdit && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[#b5a795] mr-1">Быстро добавить:</span>
          {QUICK_ITEMS.map((qi) => (
            <button
              key={qi.name}
              type="button"
              onClick={() => addItem(qi)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-slate-300 hover:border-amber-400/40 hover:text-amber-200 transition"
            >
              + {qi.name}
            </button>
          ))}
        </div>
      )}

      {/* Filter bar + Create custom */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
              filter === "all"
                ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                : "border-white/10 bg-white/5 text-slate-400"
            }`}
          >
            Всё ({draftStats.inventory.length})
          </button>
          {(Object.keys(CATEGORY_META) as ItemCategory[]).map((cat) => {
            const count = draftStats.inventory.filter((it) => (it.category ?? "gear") === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  filter === cat
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                    : "border-white/10 bg-white/5 text-slate-400"
                }`}
              >
                {CATEGORY_META[cat].label} {count > 0 ? `(${count})` : ""}
              </button>
            );
          })}
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() =>
              addItem({
                name: "Новый предмет",
                quantity: 1,
                weight: 1,
                notes: "",
                category: filter === "all" ? "gear" : filter,
                equipped: false,
                attuned: false,
              })
            }
            className="flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            Свой предмет
          </button>
        )}
      </div>

      {/* Item Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-xs text-slate-500">
          В этой категории пока пусто.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filtered.map((it) => {
            const catKey = it.category ?? "gear";
            const vis = getItemVisual(it);
            const Icon = vis.icon;
            return (
              <div
                key={it.id}
                className={`flex flex-col gap-2 rounded-2xl border border-white/10 border-l-4 ${vis.accent} bg-black/35 p-3 transition hover:border-white/20`}
              >
                <div className="flex items-start gap-2.5">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${vis.badge}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <input
                      disabled={!canEdit}
                      value={it.name}
                      onChange={(e) => updateItem(it.id, { name: e.target.value })}
                      className="w-full bg-transparent text-xs font-bold text-slate-100 focus:outline-none"
                    />
                    <div className="mt-0.5 flex items-center gap-2 text-[10px]">
                      <select
                        disabled={!canEdit}
                        value={catKey}
                        onChange={(e) => updateItem(it.id, { category: e.target.value as ItemCategory })}
                        className="rounded bg-white/5 px-1 py-0.5 text-slate-300 focus:outline-none"
                      >
                        {(Object.keys(CATEGORY_META) as ItemCategory[]).map((k) => (
                          <option key={k} value={k}>
                            {CATEGORY_META[k].label}
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-500 font-mono">
                        {(it.weight * Math.max(0, it.quantity)).toFixed(1)} фнт.
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        disabled={!canEdit}
                        value={it.weight}
                        onChange={(e) => updateItem(it.id, { weight: Math.max(0, Number.parseFloat(e.target.value) || 0) })}
                        className="w-10 rounded bg-white/5 px-1 py-0.5 text-center font-mono text-slate-400 focus:outline-none"
                        title="Вес за 1 шт."
                      />
                    </div>
                  </div>

                  {/* Quantity stepper */}
                  <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-slate-950/70 p-0.5">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => updateItem(it.id, { quantity: Math.max(0, it.quantity - 1) })}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                    )}
                    <span className="min-w-6 text-center font-mono text-xs font-bold text-slate-100">
                      {it.quantity}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => updateItem(it.id, { quantity: it.quantity + 1 })}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <input
                  disabled={!canEdit}
                  value={it.notes}
                  placeholder="Описание / свойства / формула (напр. 2d4+2 HP)"
                  onChange={(e) => updateItem(it.id, { notes: e.target.value })}
                  className="w-full rounded-lg border border-white/5 bg-slate-950/50 px-2.5 py-1 text-[11px] text-slate-300 placeholder:text-slate-600 focus:border-amber-400/40 focus:outline-none"
                />

                {/* Card footer actions */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateItem(it.id, { equipped: !it.equipped })}
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                      it.equipped
                        ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                        : "border-white/10 bg-white/5 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {it.equipped ? "Надето" : "Надеть"}
                  </button>

                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => updateItem(it.id, { attuned: !it.attuned })}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      it.attuned
                        ? "border-[#d6b77f]/60 bg-[#2b2317] text-[#ffdf8d]"
                        : "border-white/10 bg-white/5 text-[#b5a795] hover:text-[#f8eaca]"
                    }`}
                  >
                    {it.attuned ? "Настроено" : "Настроить"}
                  </button>

                  {vis.isPotion && (
                    <button
                      type="button"
                      disabled={it.quantity <= 0}
                      onClick={() => usePotion(it)}
                      className="rounded-md border border-rose-400/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/25 disabled:opacity-40"
                    >
                      Выпить
                    </button>
                  )}

                  {canEdit && otherActors.length > 0 && (
                    <div className="relative">
                      {transferringId === it.id ? (
                        <select
                          autoFocus
                          value=""
                          onBlur={() => setTransferringId(null)}
                          onChange={(e) => {
                            if (e.target.value) {
                              void transferItem(actor.id, e.target.value, it.id);
                            }
                            setTransferringId(null);
                          }}
                          className="rounded-md border border-sky-400/50 bg-slate-950 px-1.5 py-0.5 text-[10px] text-sky-200"
                        >
                          <option value="">Кому...</option>
                          {otherActors.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setTransferringId(it.id)}
                          className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-slate-400 hover:text-sky-200"
                          title="Передать предмет другому персонажу"
                        >
                          <ArrowRightLeft className="h-2.5 w-2.5" />
                          Передать
                        </button>
                      )}
                    </div>
                  )}

                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        commit({ ...draftStats, inventory: draftStats.inventory.filter((x) => x.id !== it.id) })
                      }
                      className="ml-auto rounded p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                      title="Удалить предмет"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Notes */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
        <div>
          <div className="text-xs font-medium text-[#b5a795] mb-1">
            Заметки персонажа
          </div>
          <textarea
            disabled={!canEdit}
            rows={4}
            value={draftStats.notes}
            onChange={(e) => setDraftStats({ ...draftStats, notes: e.target.value })}
            onBlur={() => commit(draftStats)}
            className="w-full rounded-lg border border-white/10 bg-[#141218] p-3 text-xs text-[#f8eaca] focus:outline-none"
          />
        </div>
        {isDm && (
          <div>
            <div className="text-xs font-medium text-[#e6c48b] mb-1">
              Секретные заметки ДМа
            </div>
            <textarea
              rows={4}
              value={draftStats.gmNotes}
              onChange={(e) => setDraftStats({ ...draftStats, gmNotes: e.target.value })}
              onBlur={() => commit(draftStats)}
              className="w-full rounded-lg border border-[#a88955]/35 bg-[#1b1713] p-3 text-xs text-[#f8eaca] focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
}
