import { useState } from "react";
import { Shield, Sword, Dices } from "lucide-react";
import { useVttStore } from "../store";
import type { UserRole } from "@vtt/shared";

const PALETTE = ["#3b82f6", "#10b981", "#f59e0b", "#ec4899", "#8b5cf6", "#06b6d4", "#f97316"];

export function LoginScreen() {
  const { connectAndJoin, joining, authError } = useVttStore();
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("player");
  const [pin, setPin] = useState("");
  const [color, setColor] = useState(PALETTE[0]!);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await connectAndJoin({ name: name.trim(), role, pin: role === "dm" ? pin : undefined, color });
  };

  return (
    <div className="h-full w-full flex items-center justify-center bg-radial from-slate-900 via-slate-950 to-black p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-7 shadow-2xl backdrop-blur">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <Dices className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-50">LAN D&D VTT</h1>
            <p className="text-xs text-slate-400">Локальный виртуальный стол • v0.1</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Роль</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRole("player")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                  role === "player"
                    ? "border-blue-500 bg-blue-500/15 text-blue-300"
                    : "border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-600"
                }`}
              >
                <Sword className="h-4 w-4" />
                Игрок
              </button>
              <button
                type="button"
                onClick={() => setRole("dm")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                  role === "dm"
                    ? "border-amber-500 bg-amber-500/15 text-amber-300"
                    : "border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-600"
                }`}
              >
                <Shield className="h-4 w-4" />
                Мастер (ДМ)
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Имя</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={role === "dm" ? "Мастер подземелий" : "Имя игрока или героя"}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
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
                className="w-full rounded-xl border border-slate-700 bg-slate-950/70 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Цвет маркера</label>
            <div className="flex gap-2">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c ? "ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110" : "opacity-75 hover:opacity-100"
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
            className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
          >
            {joining ? "Подключение..." : "Войти за стол"}
          </button>
        </form>
      </div>
    </div>
  );
}
