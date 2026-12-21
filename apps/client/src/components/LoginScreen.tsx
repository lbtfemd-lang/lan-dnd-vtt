import { useState } from "react";
import { Dices, Shield, Sword } from "lucide-react";
import { useVttStore } from "../store";
import type { UserRole } from "@vtt/shared";

const PALETTE = ["#3b82f6", "#10b981", "#d9a441", "#ec4899", "#8b5cf6", "#06b6d4", "#e05a3a"];

export function LoginScreen() {
  const { connectAndJoin, enterDemoMode, joining, authError } = useVttStore();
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
    <div className="relative h-full w-full flex items-center justify-center overflow-hidden bg-[#100b15] p-4">
      <div className="vtt-metal vtt-pop relative z-10 w-full max-w-md rounded-md p-8">
        <div className="flex flex-col items-center text-center mb-7">
          <div className="vtt-brass-circle mb-3 flex h-14 w-14 items-center justify-center text-[#ffdf8d]">
            <Dices className="h-7 w-7" />
          </div>
          <h1 className="vtt-serif text-3xl font-normal tracking-tight text-[#ffda90]">LAN D&amp;D VTT</h1>
          <p className="mt-1.5 text-[13px] text-[#cab6ce]">
            Виртуальный стол для локальной сети · D&amp;D 2024
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRole("player")}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded border px-3 py-2.5 text-[13px] font-semibold transition ${
                role === "player"
                  ? "border-[#ffdf8d] bg-[#936527]/35 text-[#ffdf8d]"
                  : "border-[#695037] bg-[#141218] text-[#cab6ce] hover:text-[#f8eaca]"
              }`}
            >
              <Sword className="h-5 w-5" />
              Игрок
            </button>
            <button
              type="button"
              onClick={() => setRole("dm")}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded border px-3 py-2.5 text-[13px] font-semibold transition ${
                role === "dm"
                  ? "border-[#ffdf8d] bg-[#936527]/35 text-[#ffdf8d]"
                  : "border-[#695037] bg-[#141218] text-[#cab6ce] hover:text-[#f8eaca]"
              }`}
            >
              <Shield className="h-5 w-5" />
              Мастер (ДМ)
            </button>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-[#e6c48b] mb-1.5">Ваше имя</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={role === "dm" ? "Мастер подземелий" : "Имя игрока или героя"}
              className="w-full rounded border border-[#a88955] bg-[#100d12] px-4 py-2.5 text-sm text-[#f8eaca] placeholder:text-[#7c6e78] focus:border-[#ffdf8d] focus:outline-none"
              autoFocus
              required
            />
          </div>

          {role === "dm" && (
            <div>
              <label className="block text-[13px] font-medium text-[#e6c48b] mb-1.5">
                PIN-код ДМа <span className="text-[#cab6ce] font-normal">(по умолчанию 1234)</span>
              </label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full rounded border border-[#a88955] bg-[#100d12] px-4 py-2.5 text-sm tracking-widest text-[#f8eaca] placeholder:text-[#7c6e78] focus:border-[#ffdf8d] focus:outline-none"
                required
              />
            </div>
          )}

          <div>
            <label className="block text-[13px] font-medium text-[#e6c48b] mb-2">Цвет маркера</label>
            <div className="flex justify-between">
              {PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-7 w-7 rounded-full border transition ${
                    color === c
                      ? "border-[#ffdf8d] ring-2 ring-[#ffdf8d] scale-110"
                      : "border-black/60 opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {authError && (
            <div className="rounded border border-[#b83244] bg-[#321421] px-3.5 py-2 text-xs text-[#fecdd3]">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={joining || !name.trim()}
            className="mt-2 min-h-[46px] w-full rounded border border-[#d6b77f] bg-gradient-to-b from-[#693817] to-[#28150c] px-4 py-3 text-sm font-bold text-[#fff2da] transition hover:brightness-115 disabled:opacity-50"
          >
            {joining ? "Подключение..." : "Сесть за стол"}
          </button>
        </form>

        <div className="mt-4 border-t border-[#695037]/60 pt-3 text-center">
          <button
            type="button"
            onClick={() => enterDemoMode("explore", "normal", "duo")}
            className="min-h-[42px] w-full rounded border border-[#695037] bg-[#141218] px-3 py-2 text-[13px] font-medium text-[#e6c48b] hover:border-[#ffdf8d] hover:text-[#ffdf8d] transition"
          >
            Открыть изолированный демо-стенд (3 состояния)
          </button>
        </div>
      </div>
    </div>
  );
}
