import { useEffect, useRef, useState } from "react";
import { Dices, EyeOff, Send } from "lucide-react";
import { useVttStore } from "../store";
import type { ChatVisibility } from "@vtt/shared";

const QUICK_DICE = ["1d4", "1d6", "1d8", "1d10", "1d12", "1d20", "1d100"];

export function ChatPanel() {
  const { messages, sendChat, rollDice, me } = useVttStore();
  const [input, setInput] = useState("");
  const [visibility, setVisibility] = useState<ChatVisibility>("public");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    await sendChat(text, visibility);
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-slate-800 bg-slate-900/95">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Dices className="h-4 w-4 text-amber-400" />
          Лог и кубики
        </div>
        {me?.role === "dm" && (
          <button
            type="button"
            onClick={() => setVisibility((v) => (v === "dm" ? "public" : "dm"))}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
              visibility === "dm"
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-slate-800 text-slate-400 border border-slate-700 hover:text-slate-200"
            }`}
            title="Режим скрытого броска/сообщения"
          >
            <EyeOff className="h-3 w-3" />
            {visibility === "dm" ? "Только ДМ" : "Общий"}
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            Напиши сообщение или брось кубы через кнопку ниже или команду{" "}
            <code className="text-slate-300">/r 1d20+5</code>
          </div>
        )}

        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl border p-2.5 text-xs ${
              m.visibility === "dm"
                ? "border-amber-500/35 bg-amber-500/10"
                : "border-slate-800 bg-slate-950/60"
            }`}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="font-semibold" style={{ color: m.authorColor }}>
                {m.authorName}
              </span>
              <span className="text-[10px] text-slate-500 flex items-center gap-1">
                {m.visibility === "dm" && (
                  <span className="rounded bg-amber-500/20 px-1 text-amber-300">DM</span>
                )}
                {new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>

            {m.kind === "roll" && m.rollData ? (
              <div>
                {m.rollData.label && (
                  <div className="text-slate-300 mb-1">{m.rollData.label}</div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="font-mono text-[11px] text-slate-400 break-all">
                    {m.rollData.output}
                  </div>
                  <div
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-base font-bold ${
                      m.rollData.isCritSuccess
                        ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                        : m.rollData.isCritFail
                        ? "bg-red-500/20 text-red-300 ring-1 ring-red-500/40"
                        : "bg-slate-800 text-slate-100"
                    }`}
                  >
                    {m.rollData.total}
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-slate-200 whitespace-pre-wrap break-words">{m.content}</div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Quick dice */}
      <div className="border-t border-slate-800 px-3 pt-2.5 pb-1.5 space-y-1.5">
        <div className="grid grid-cols-4 gap-1">
          {QUICK_DICE.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => void rollDice(d, undefined, visibility)}
              className="rounded-lg border border-slate-700/80 bg-slate-800/70 py-1 text-[11px] font-mono text-slate-200 hover:border-amber-500/50 hover:bg-slate-800 transition"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void rollDice("2d20kh1", "Преим.", visibility)}
            className="rounded-lg border border-emerald-700/60 bg-emerald-950/50 py-1 text-[10px] font-medium text-emerald-300 hover:bg-emerald-900/50 transition"
          >
            Преим.
          </button>
        </div>
        <button
          type="button"
          onClick={() => void rollDice("2d20kl1", "Помеха", visibility)}
          className="w-full rounded-lg border border-rose-700/60 bg-rose-950/40 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-900/40 transition"
        >
          Помеха (2d20kl1)
        </button>
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-1.5 p-3 pt-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Чат или /r 4d6kh3 Сила"
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 transition"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </aside>
  );
}
