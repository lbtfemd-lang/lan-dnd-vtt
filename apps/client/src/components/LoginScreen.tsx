import { useState } from "react";
import { Dices, Shield, Sparkles, Sword } from "lucide-react";
import { useVttStore } from "../store";
import type { UserRole } from "@vtt/shared";

const PALETTE = ["#3b82f6", "#10b981", "#d9a441", "#ec4899", "#8b5cf6", "#06b6d4", "#e05a3a"];

export function LoginScreen() {
  const { connectAndJoin, joining, authError } = useVttStore();
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("player");
  const [pin, setPin] = useState("");
  const [color, setColor] = useState(PALETTE[2]!);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await connectAndJoin({ name: name.trim(), role, pin: role === "dm" ? pin : undefined, color });
  };

  return (
    <div className="relative h-full w-full flex items-center justify-center overflow-hidden bg-[#0b0c10] p-4">
      <div className="pointer-events-none absolute -top-32 left-1/2 h-96 w-[760px] -translate-x-1/2 rounded-full bg-amber-500/10 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-96 rounded-full bg-sky-500/8 blur-[120px]" />

      <div className="vtt-glass vtt-pop relative z-10 w-full max-w-md rounded-3xl p-8">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300 shadow-[0_0_30px_rgba(217,164,65,0.2)]">
            <Dices className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">LAN D&amp;D VTT</h1>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <Sparkles className="h-3 w-3 text-amber-400" />
            Виртуальный стол для локальной сети • D&amp;D 5e
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRole("player")}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-semibold transition ${
                role === "player"
                  ? "border-sky-400/60 bg-sky-500/15 text-sky-200 shadow-inner"
                  : "border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
              }`}
            >
              <Sword className="h-5 w-5" />
              Игрок
            </button>
            <button
              type="button"
              onClick={() => setRole("dm")}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-semibold transition ${
                role === "dm"
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200 shadow-inner"
                  : "border-white/10 bg-white/5 text-slate-400 hover:bg-white/10 hover:text-slate-200"
              }`}
            >
              <Shield className="h-5 w-5" />
              Мастер (ДМ)
            </button>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Ваше имя</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={role === "dm" ? "Мастер подземелий" : "Имя игрока или героя"}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
              autoFocus
              required
            />
          </div>

          {role === "dm" && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                PIN-код ДМа <span className="text-slate-500 font-normal">(по умолчанию 1234)</span>
              </label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-sm tracking-widest text-slate-100 placeholder:text-slate-500 focus:border-amber-400/70 focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">Цвет маркера</label>
            <div className="flex justify-between">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c
                      ? "ring-2 ring-white ring-offset-2 ring-offset-[#101219] scale-110"
                      : "opacity-70 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {authError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={joining || !name.trim()}
            className="mt-2 w-full rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110 disabled:opacity-50"
          >
            {joining ? "Подключение..." : "Сесть за стол"}
          </button>
        </form>
      </div>
    </div>
  );
}
