import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Map as MapIcon, X } from "lucide-react";
import {
  BUILTIN_MAP_PRESETS,
  generatePresetMapCanvas,
  type BuiltinMapPresetMeta,
} from "../lib/starterMap";
import { useVttStore } from "../store";

function PresetThumb({ preset }: { preset: BuiltinMapPresetMeta }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const full = generatePresetMapCanvas(preset.id, preset.width, preset.height, preset.defaultGrid);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(full, 0, 0, el.width, el.height);
  }, [preset]);

  return (
    <canvas
      ref={ref}
      width={360}
      height={240}
      className="h-36 w-full rounded-xl object-cover border border-white/10"
    />
  );
}

interface MapPresetsModalProps {
  open: boolean;
  onClose: () => void;
}

export function MapPresetsModal({ open, onClose }: MapPresetsModalProps) {
  const { createScene, switchScene, upsertWall, showToast } = useVttStore();

  if (!open) return null;

  const handlePick = async (preset: BuiltinMapPresetMeta) => {
    const created = await createScene(preset.name, null, preset.width, preset.height);
    if (!created) return;
    await switchScene(created.id);
    if (preset.defaultWalls) {
      for (const w of preset.defaultWalls) {
        await upsertWall({
          x1: w.x1,
          y1: w.y1,
          x2: w.x2,
          y2: w.y2,
          kind: w.kind,
          doorState: w.doorState ?? (w.kind === "door" ? "closed" : null),
        });
      }
    }
    showToast("info", `Создана сцена «${preset.name}»`);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="vtt-glass vtt-pop flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
              <MapIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-50">Готовые локации</h2>
              <p className="text-[11px] text-slate-400">
                Встроенные оффлайн-карты — клик мгновенно создаст сцену
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 overflow-y-auto pr-1">
          {BUILTIN_MAP_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => void handlePick(p)}
              className="group flex flex-col gap-2 rounded-2xl border border-white/10 bg-black/30 p-2.5 text-left transition hover:border-amber-400/60 hover:bg-amber-500/[0.06]"
            >
              <PresetThumb preset={p} />
              <div className="px-1 pb-1">
                <div className="text-xs font-bold text-slate-100 group-hover:text-amber-200 transition">
                  {p.name}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                  {p.description}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
